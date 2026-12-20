<#
.SYNOPSIS
    Comprehensive QA + 8-screenshot suite for Chibi Passport Anime Stylized 288m Open World.
#>
[CmdletBinding()]
param(
    [string]$RootDir = '',
    [string]$OutDir = ''
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($RootDir)) { $RootDir = Split-Path -Parent $PSScriptRoot }
if ([string]::IsNullOrWhiteSpace($OutDir)) {
    $OutDir = 'C:\Users\Cong Quyen\.gemini\antigravity\brain\bc77d558-15c9-49f5-a125-1b6446f52f33\scratch\qa_anime_288'
}
New-Item -ItemType Directory -Path $OutDir -Force | Out-Null

# 0a. Zero bare 'three' imports
$jsFiles = Get-ChildItem -Path (Join-Path $RootDir 'js') -Recurse -File -Filter '*.js'
$bareHits = @()
foreach ($jf in $jsFiles) {
    $hits = Select-String -Path $jf.FullName -Pattern "from\s+['""]three['""]"
    if ($hits) { $bareHits += $hits }
}
Write-Host "Bare 'three' imports: $($bareHits.Count)" -ForegroundColor Cyan
if ($bareHits.Count -gt 0) { throw "Found bare 'three' import!" }

# 0b. Zero orphan vocabIds
$sgJson = Get-Content (Join-Path $RootDir 'data\cities\singapore.json') -Raw | ConvertFrom-Json
$validVocab = [System.Collections.Generic.HashSet[string]]::new()
foreach ($v in $sgJson.vocabBank) { [void]$validVocab.Add($v.id) }
$src3d = Get-Content (Join-Path $RootDir 'js\world3d\singapore3dData.js') -Raw
$vMatches = [regex]::Matches($src3d, 'v_sg_[a-z0-9_]+')
$seenVocab = [System.Collections.Generic.HashSet[string]]::new()
$orphans = New-Object System.Collections.Generic.List[string]
foreach ($m in $vMatches) {
    if ($seenVocab.Add($m.Value) -and -not $validVocab.Contains($m.Value)) {
        $orphans.Add($m.Value)
    }
}
Write-Host "Vocab Check: $($seenVocab.Count) unique 3D vocabIds checked, Orphans: $($orphans.Count)" -ForegroundColor Cyan
if ($orphans.Count -gt 0) { throw "Orphan vocabIds: $($orphans -join ', ')" }

function Get-FreeTcpPort {
    $tl = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, 0)
    $tl.Start()
    $p = ([System.Net.IPEndPoint]$tl.LocalEndpoint).Port
    $tl.Stop()
    return $p
}

function Find-BrowserExe {
    foreach ($c in @(
        'C:\Program Files\Google\Chrome\Application\chrome.exe',
        'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe',
        'C:\Program Files\Microsoft\Edge\Application\msedge.exe',
        'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
    )) { if (Test-Path -LiteralPath $c) { return $c } }
    throw 'Neither Chrome nor Edge found.'
}

$readyFile = Join-Path $OutDir ("port_" + [guid]::NewGuid().ToString('N') + ".txt")
$profileDir = Join-Path $OutDir ("prof_" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $profileDir -Force | Out-Null

$serverProc = $null
$browserProc = $null
$ws = $null
$script:CmdId = 0
$script:ConsoleErrors = New-Object System.Collections.Generic.List[string]
$script:PageErrors = New-Object System.Collections.Generic.List[string]
$script:HttpErrors = New-Object System.Collections.Generic.List[string]

function Record-Event {
    param($Msg)
    switch ($Msg.method) {
        'Runtime.consoleAPICalled' {
            if ($Msg.params.type -eq 'error') {
                $parts = @($Msg.params.args | ForEach-Object {
                    if ($_.PSObject.Properties.Name -contains 'value') { "$($_.value)" }
                    elseif ($_.PSObject.Properties.Name -contains 'description') { "$($_.description)" }
                    else { "$($_.type)" }
                })
                $script:ConsoleErrors.Add(($parts -join ' '))
            }
        }
        'Runtime.exceptionThrown' {
            $d = $Msg.params.exceptionDetails
            $t = if ($d.exception -and $d.exception.description) { $d.exception.description } else { $d.text }
            $script:PageErrors.Add("$t")
        }
        'Network.responseReceived' {
            if ([int]$Msg.params.response.status -ge 400) {
                $script:HttpErrors.Add("HTTP $($Msg.params.response.status) $($Msg.params.response.url)")
            }
        }
        'Network.loadingFailed' {
            if (-not $Msg.params.canceled) {
                $script:HttpErrors.Add("NET_FAIL $($Msg.params.errorText)")
            }
        }
    }
}

function Recv-Cdp {
    param([int]$TimeoutMs = 30000)
    $cts = New-Object System.Threading.CancellationTokenSource($TimeoutMs)
    $mem = New-Object System.IO.MemoryStream
    $buf = New-Object byte[] 65536
    try {
        while ($true) {
            $seg = New-Object System.ArraySegment[byte](, $buf)
            $r = $ws.ReceiveAsync($seg, $cts.Token).GetAwaiter().GetResult()
            if ($r.Count -gt 0) { $mem.Write($buf, 0, $r.Count) }
            if ($r.EndOfMessage) { break }
        }
        return ([System.Text.Encoding]::UTF8.GetString($mem.ToArray()) | ConvertFrom-Json)
    } finally { $cts.Dispose(); $mem.Dispose() }
}

function Call-Cdp {
    param([string]$Method, [hashtable]$Params = @{}, [int]$TimeoutMs = 30000)
    $script:CmdId++
    $myId = $script:CmdId
    $payload = (@{ id = $myId; method = $Method; params = $Params } | ConvertTo-Json -Depth 10 -Compress)
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($payload)
    $seg = New-Object System.ArraySegment[byte](, $bytes)
    $cts = New-Object System.Threading.CancellationTokenSource($TimeoutMs)
    try { [void]($ws.SendAsync($seg, [System.Net.WebSockets.WebSocketMessageType]::Text, $true, $cts.Token).GetAwaiter().GetResult()) }
    finally { $cts.Dispose() }
    while ($true) {
        $msg = Recv-Cdp -TimeoutMs $TimeoutMs
        if ($msg.PSObject.Properties.Name -contains 'id' -and [int]$msg.id -eq $myId) {
            if ($msg.PSObject.Properties.Name -contains 'error' -and $null -ne $msg.error) {
                throw "CDP error on ${Method}: $($msg.error.message)"
            }
            return $msg.result
        } else {
            Record-Event $msg
        }
    }
}

function Eval-Js {
    param([string]$Expr)
    $res = Call-Cdp 'Runtime.evaluate' @{ expression = $Expr; awaitPromise = $true; returnByValue = $true }
    if ($res.PSObject.Properties.Name -contains 'exceptionDetails' -and $null -ne $res.exceptionDetails) {
        throw "JS Exception: $($res.exceptionDetails.text) $($res.exceptionDetails.exception.description)"
    }
    if ($res.result -and ($res.result.PSObject.Properties.Name -contains 'value')) { return $res.result.value }
    return $null
}

function Save-Shot {
    param([string]$Name)
    $shot = Call-Cdp 'Page.captureScreenshot' @{ format = 'png' }
    $p = Join-Path $OutDir $Name
    [System.IO.File]::WriteAllBytes($p, [System.Convert]::FromBase64String($shot.data))
    Write-Host "  [SHOT] $p" -ForegroundColor Gray
}

try {
    $serveScript = Join-Path $PSScriptRoot 'serve-subpath.ps1'
    $serverProc = Start-Process -FilePath 'powershell.exe' -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$serveScript`" -Port 0 -RootDir `"$RootDir`" -ReadyFile `"$readyFile`" -MaxSeconds 180" -WindowStyle Hidden -PassThru
    $waitEnd = (Get-Date).AddSeconds(10)
    while (-not (Test-Path -LiteralPath $readyFile) -and (Get-Date) -lt $waitEnd) { Start-Sleep -Milliseconds 100 }
    $port = [int](Get-Content -LiteralPath $readyFile -Raw).Trim()
    $url = "http://127.0.0.1:$port/english-web-game/index.html"
    Write-Host "Testing URL: $url" -ForegroundColor Cyan

    $cdpPort = Get-FreeTcpPort
    $exe = Find-BrowserExe
    $browserProc = Start-Process -FilePath $exe -ArgumentList "--headless=new --remote-debugging-port=$cdpPort --user-data-dir=`"$profileDir`" --no-first-run --no-default-browser-check --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --window-size=1280,800 about:blank" -PassThru

    $wsUrl = $null
    $end = (Get-Date).AddSeconds(15)
    while ((Get-Date) -lt $end) {
        try {
            $t = Invoke-RestMethod -Uri "http://127.0.0.1:$cdpPort/json/list" -TimeoutSec 2
            $pg = @($t | Where-Object { $_.type -eq 'page' -and $_.webSocketDebuggerUrl }) | Select-Object -First 1
            if ($pg) { $wsUrl = $pg.webSocketDebuggerUrl; break }
        } catch {}
        Start-Sleep -Milliseconds 150
    }
    if (-not $wsUrl) { throw 'Could not acquire CDP WebSocket URL.' }

    $ws = New-Object System.Net.WebSockets.ClientWebSocket
    $wsCts = New-Object System.Threading.CancellationTokenSource(10000)
    [void]($ws.ConnectAsync([Uri]$wsUrl, $wsCts.Token).GetAwaiter().GetResult())
    $wsCts.Dispose()

    [void](Call-Cdp 'Runtime.enable')
    [void](Call-Cdp 'Page.enable')
    [void](Call-Cdp 'Network.enable')
    [void](Call-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = 1280; height = 800; deviceScaleFactor = 1; mobile = $false })

    [void](Call-Cdp 'Page.navigate' @{ url = $url })
    Start-Sleep -Seconds 2

    # 1. Init & Core Feature Assertions
    $init = Eval-Js @'
(async () => {
  const start = Date.now();
  while (Date.now() - start < 10000) {
    if (window.__chibi3d && document.querySelector('.explore3d-canvas-host canvas')) break;
    await new Promise(r => setTimeout(r, 80));
  }
  await new Promise(r => setTimeout(r, 650));
  return window.__chibi3d?.getDebugState() || null;
})()
'@
    Write-Host "Init Debug: $($init | ConvertTo-Json -Compress)" -ForegroundColor Green
    if (-not $init -or -not $init.hasGltfLoader -or -not $init.bloomEnabled -or $init.worldSize -lt 260 -or $init.npcCount -lt 20 -or $init.instancedBatchCount -lt 5) {
        throw "Feature gate check failed! $($init | ConvertTo-Json -Compress)"
    }
    if ($init.bloomStrength -lt 0.2 -or $init.bloomStrength -gt 0.3) {
        throw "Bloom strength out of [0.2, 0.3]: $($init.bloomStrength)"
    }
    Save-Shot '01_arrival_terminal_day.png'

    # 2. Roaming NPC movement, head-tracking, Telex/blur safety & Jump
    $aiAndPhys = Eval-Js @'
(async () => {
  const p0 = window.__chibi3d.getNpcDebugPosition('npc_roam_noah');
  await new Promise(r => setTimeout(r, 950));
  const p1 = window.__chibi3d.getNpcDebugPosition('npc_roam_noah');
  const roamDist = Number(Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(3));

  // Proximity 2.5m check & head-tracking check at Officer Marcus (6.2, 50.5)
  window.__chibi3d.teleportPlayer(6.2, 54.7, Math.PI); // 4.2m away
  await new Promise(r => setTimeout(r, 250));
  const farNear = window.__chibi3d.getDebugState().nearestId;

  window.__chibi3d.teleportPlayer(6.2, 52.6, Math.PI); // 2.1m away
  await new Promise(r => setTimeout(r, 450));
  const closeNear = window.__chibi3d.getDebugState().nearestId;
  const promptText = document.querySelector('.explore3d-interact-btn')?.textContent || '';
  const marcusPose = window.__chibi3d.getNpcDebugPosition('npc_sec_marcus');

  // Telex IME + Blur reset check
  window.__chibi3d.teleportPlayer(0, 74, Math.PI);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', code: 'KeyW' }));
  await new Promise(r => setTimeout(r, 380));
  window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ư', code: 'KeyW' }));
  await new Promise(r => setTimeout(r, 150));
  const t1 = window.__chibi3d.getDebugState();
  await new Promise(r => setTimeout(r, 350));
  const t2 = window.__chibi3d.getDebugState();

  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD' }));
  await new Promise(r => setTimeout(r, 220));
  window.dispatchEvent(new Event('blur'));
  await new Promise(r => setTimeout(r, 150));
  const b1 = window.__chibi3d.getDebugState();
  await new Promise(r => setTimeout(r, 350));
  const b2 = window.__chibi3d.getDebugState();

  window.__chibi3d.triggerJump();
  await new Promise(r => setTimeout(r, 340));
  const j = window.__chibi3d.getDebugState();

  return {
    roamDist,
    farNear,
    closeNear,
    promptText,
    marcusHeadYaw: marcusPose?.headYaw,
    telexDrift: Number(Math.hypot(t2.playerX - t1.playerX, t2.playerZ - t1.playerZ).toFixed(3)),
    blurDrift: Number(Math.hypot(b2.playerX - b1.playerX, b2.playerZ - b1.playerZ).toFixed(3)),
    maxJumpHeight: j.maxJumpHeight
  };
})()
'@
    Write-Host "AI & Physics: $($aiAndPhys | ConvertTo-Json -Compress)" -ForegroundColor Green

    # 3. Khu C: Grand Stone Plaza & 24m Jewel Rain Vortex
    [void](Eval-Js "window.__chibi3d.teleportPlayer(0, 21.5, Math.PI); window.__chibi3d.setCameraAngles(0, 0.14, 7.2);")
    Start-Sleep -Milliseconds 650
    Save-Shot '02_grand_plaza_vortex.png'

    # 4. Clara shuffled sentence_builder check
    $claraRes = Eval-Js @'
(async () => {
  window.__chibi3d.teleportPlayer(-11.5, 17.0, Math.PI);
  window.__chibi3d.interactById('npc_sg_clara');
  await new Promise(r => setTimeout(r, 250));
  document.querySelector('.npc-quest-choice')?.click();
  await new Promise(r => setTimeout(r, 250));
  const chips = Array.from(document.querySelectorAll('.rpg-overlay .token-pool button')).map(b => b.textContent.trim());
  const expected = ['Excuse', 'me,', 'could', 'you', 'take', 'a', 'photo?'];
  const isShuffled = chips.length === expected.length && chips.join(' ') !== expected.join(' ');
  document.querySelector('.rpg-overlay button[aria-label]')?.click();
  return { chips, isShuffled };
})()
'@
    Write-Host "Clara Shuffle: $($claraRes | ConvertTo-Json -Compress)" -ForegroundColor Green

    # 5. Khu B: Security & Immigration Hall screenshot
    [void](Eval-Js "window.__chibi3d.teleportPlayer(-58, 12.5, Math.PI); window.__chibi3d.setCameraAngles(0.18, 0.2, 6.8);")
    Start-Sleep -Milliseconds 650
    Save-Shot '03_security_immigration.png'

    # 6. Practical Travel Dialogue + Save to Sổ tay + Mini-map Waypoint Pin
    $dlgRes = Eval-Js @'
(async () => {
  const beforeSpeak = window.__chibiAutoSpeakCount || 0;
  window.__chibi3d.teleportPlayer(13.5, 20.1, Math.PI);
  window.__chibi3d.interactById('npc_sg_helper_siti');
  await new Promise(r => setTimeout(r, 260));
  document.querySelector('.npc-topic-choice')?.click(); // "Excuse me, where is the train station?" -> pins MRT waypoint
  await new Promise(r => setTimeout(r, 280));
  const saveBtn = Array.from(document.querySelectorAll('.rpg-overlay button')).find(b => b.textContent.includes('Lưu vào Sổ tay'));
  const hasSaveBtn = Boolean(saveBtn);
  saveBtn?.click();
  await new Promise(r => setTimeout(r, 250));
  const afterSpeak = window.__chibiAutoSpeakCount || 0;
  const wpState = window.__chibi3d.getDebugState();
  return {
    beforeSpeak,
    afterSpeak,
    hasSaveBtn,
    hasWaypoint: wpState.hasWaypoint,
    waypointLabel: wpState.waypointLabel
  };
})()
'@
    Write-Host "NPC Travel Dialogue: $($dlgRes | ConvertTo-Json -Compress)" -ForegroundColor Green
    Save-Shot '04_npc_dialogue_waypoint.png'
    [void](Eval-Js "document.querySelector('.rpg-overlay button[aria-label]')?.click();")
    Start-Sleep -Milliseconds 250

    # 7. Khu D: MRT Pavilion & 11m Shuttle Bus 36
    [void](Eval-Js "window.__chibi3d.teleportPlayer(62.5, 16.5, 1.57); window.__chibi3d.setCameraAngles(-1.25, 0.2, 7.6);")
    Start-Sleep -Milliseconds 650
    Save-Shot '05_mrt_and_shuttle_bus.png'

    # 8. Khu E: Kaya Garden Café & Merlion Scenic Park
    [void](Eval-Js "window.__chibi3d.teleportPlayer(-2, -58, 2.35); window.__chibi3d.setCameraAngles(0.55, 0.16, 7.2);")
    Start-Sleep -Milliseconds 650
    Save-Shot '06_kaya_cafe_merlion_park.png'

    # 9. Validate saved LocalStorage schema via module import
    $saveValid = Eval-Js @'
(async () => {
  const mod = await import('./js/state/storage.js');
  const raw = JSON.parse(localStorage.getItem(mod.SAVE_STORAGE_KEY) || 'null');
  if (!raw) return { ok: false, reason: 'no save in localStorage' };
  const res = mod.validateSaveData(raw);
  return { ok: res.ok, errorVi: res.errorVi || null, customCount: raw.customPhrasebook?.length || 0, coins: raw.player?.coins || 0 };
})()
'@
    Write-Host "Save Validation: $($saveValid | ConvertTo-Json -Compress)" -ForegroundColor Green

    # 10. Responsive viewports
    function Check-Viewport([int]$W, [int]$H, [bool]$IsMobile, [string]$ShotName) {
        [void](Call-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = $W; height = $H; deviceScaleFactor = 1; mobile = $IsMobile })
        Start-Sleep -Milliseconds 480
        $res = Eval-Js @'
(() => {
  const hud = document.getElementById('top-hud');
  let overlaps = 0;
  if (hud) {
    const els = Array.from(hud.querySelectorAll('.hud-brand, .nav-item, .hud-stat-pill, .btn-icon'))
      .filter(el => el.offsetParent !== null);
    for (let i = 0; i < els.length; i++) {
      for (let j = i + 1; j < els.length; j++) {
        const a = els[i].getBoundingClientRect();
        const b = els[j].getBoundingClientRect();
        if (!(a.right <= b.left + 1 || a.left >= b.right - 1 || a.bottom <= b.top + 1 || a.top >= b.bottom - 1)) overlaps++;
      }
    }
  }
  return { w: window.innerWidth, overflowX: document.documentElement.scrollWidth > window.innerWidth, overlaps };
})()
'@
        Write-Host "Viewport ${W}x${H}: $($res | ConvertTo-Json -Compress)" -ForegroundColor Green
        if ($ShotName) { Save-Shot $ShotName }
    }
    Check-Viewport 980 760 $false ''
    Check-Viewport 800 760 $false '07_split_800.png'
    Check-Viewport 375 812 $true '08_mobile_375.png'
    Check-Viewport 360 780 $true ''

    Write-Host ""
    Write-Host "Console errors: $($script:ConsoleErrors.Count) | Page errors: $($script:PageErrors.Count) | HTTP/Net errors: $($script:HttpErrors.Count)" -ForegroundColor Cyan
    foreach ($e in $script:ConsoleErrors) { Write-Host "  [CONSOLE] $e" -ForegroundColor Red }
    foreach ($e in $script:PageErrors) { Write-Host "  [PAGE] $e" -ForegroundColor Red }
    foreach ($e in $script:HttpErrors) { Write-Host "  [NET] $e" -ForegroundColor Red }

    if ($script:ConsoleErrors.Count -gt 0 -or $script:PageErrors.Count -gt 0 -or $script:HttpErrors.Count -gt 0) { exit 1 }
    if ($aiAndPhys.roamDist -lt 0.3 -or $aiAndPhys.closeNear -ne 'npc_sec_marcus' -or $null -ne $aiAndPhys.farNear) {
        throw "NPC roaming / 2.5m proximity assertion failed!"
    }
    if (-not $dlgRes.hasWaypoint -or $dlgRes.afterSpeak -lt 2 -or -not $saveValid.ok -or -not $claraRes.isShuffled) {
        throw "Dialogue / Waypoint / Save / Shuffle assertion failed!"
    }
    if ($aiAndPhys.telexDrift -gt 0.05 -or $aiAndPhys.blurDrift -gt 0.05 -or $aiAndPhys.maxJumpHeight -lt 0.3) {
        throw "Physics / Telex / Jump assertion failed!"
    }
    Write-Host "ALL ANIME 288m OPEN-WORLD QA CHECKS PASSED!" -ForegroundColor Green
} finally {
    if ($ws) { try { $ws.Dispose() } catch {} }
    if ($browserProc -and -not $browserProc.HasExited) { try { Stop-Process -Id $browserProc.Id -Force } catch {} }
    if ($serverProc -and -not $serverProc.HasExited) { try { Stop-Process -Id $serverProc.Id -Force } catch {} }
    if (Test-Path -LiteralPath $readyFile) { Remove-Item -LiteralPath $readyFile -Force -ErrorAction SilentlyContinue }
    if (Test-Path -LiteralPath $profileDir) { Remove-Item -LiteralPath $profileDir -Recurse -Force -ErrorAction SilentlyContinue }
}
