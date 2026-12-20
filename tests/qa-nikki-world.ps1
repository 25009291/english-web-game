<#
.SYNOPSIS
    Comprehensive QA + 8-screenshot suite for Chibi Passport VRM/GLB Open World.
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
    $OutDir = 'C:\Users\Cong Quyen\.gemini\antigravity\brain\bc77d558-15c9-49f5-a125-1b6446f52f33\scratch\qa_nikki_vrm'
}
New-Item -ItemType Directory -Path $OutDir -Force | Out-Null

# 0a. Zero bare 'three' imports
$jsFiles = Get-ChildItem -Path (Join-Path $RootDir 'js') -Recurse -File -Filter '*.js'
$bareHits = @()
foreach ($jf in $jsFiles) {
    $hits = Select-String -Path $jf.FullName -Pattern "from\s*['""]three['""]"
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
    param([int]$TimeoutMs = 45000)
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
    param([string]$Method, [hashtable]$Params = @{}, [int]$TimeoutMs = 45000)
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
    $serverProc = Start-Process -FilePath 'powershell.exe' -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$serveScript`" -Port 0 -RootDir `"$RootDir`" -ReadyFile `"$readyFile`" -MaxSeconds 240" -WindowStyle Hidden -PassThru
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

    # 1. Wait for ALL real .vrm & .glb models to stream in and mount!
    $init = Eval-Js @'
(async () => {
  const start = Date.now();
  while (Date.now() - start < 22000) {
    if (window.__chibi3d && document.querySelector('.explore3d-canvas-host canvas')) break;
    await new Promise(r => setTimeout(r, 100));
  }
  if (!window.__chibi3d) return null;
  await window.__chibi3d.whenAssetsReady();
  await new Promise(r => setTimeout(r, 1100));
  return window.__chibi3d.getDebugState();
})()
'@
    Write-Host "Init VRM/GLB Debug: $($init | ConvertTo-Json -Compress)" -ForegroundColor Green
    if (-not $init -or -not $init.vrmReady -or $init.glbModelCount -lt 25 -or $init.grassBladeCount -lt 12000) {
        Write-Host "Console errors so far: $($script:ConsoleErrors.Count)" -ForegroundColor Red
        foreach ($e in $script:ConsoleErrors) { Write-Host "  [CONSOLE] $e" -ForegroundColor Red }
        throw "VRM/GLB/Grass asset check failed! $($init | ConvertTo-Json -Compress)"
    }
    # Shot 1: Arrival Promenade close-up showing sculpted VRM Anime Heroine, streetlights & misty mountains
    [void](Eval-Js "window.__chibi3d.teleportPlayer(0, 74, Math.PI); window.__chibi3d.setCameraAngles(0.18, 0.14, 4.3);")
    Start-Sleep -Milliseconds 850
    Save-Shot '01_arrival_promenade_vrm.png'

    # Shot 2: Heritage Village Cottages, Bell Tower, Wishing Well & Market Stands
    [void](Eval-Js "window.__chibi3d.teleportPlayer(-52, 10, 2.55); window.__chibi3d.setCameraAngles(-0.35, 0.18, 7.6);")
    Start-Sleep -Milliseconds 850
    Save-Shot '02_heritage_village_cottages.png'

    # Shot 3: Winding River, Arched Wooden Bridge, Willows & Mirror Lake
    [void](Eval-Js "window.__chibi3d.teleportPlayer(0, -34, Math.PI); window.__chibi3d.setCameraAngles(0.28, 0.24, 7.5);")
    Start-Sleep -Milliseconds 850
    Save-Shot '03_river_bridge_and_lake.png'

    # Shot 4: Sakura Blossom & Windmill Hill + Elevation check + Glide check!
    $hillCheck = Eval-Js @'
(async () => {
  window.__chibi3d.teleportPlayer(-74, -66, 2.35);
  await new Promise(r => setTimeout(r, 350));
  const dHill = window.__chibi3d.getDebugState();
  window.__chibi3d.setCameraAngles(0.8, 0.26, 5.2);
  window.__chibi3d.triggerJump();
  window.__chibi3d.setMobileJumpHeld(true);
  await new Promise(r => setTimeout(r, 550));
  const dGlide = window.__chibi3d.getDebugState();
  return { hillY: dHill.playerY, glideY: dGlide.playerY, isGliding: dGlide.isGliding, maxJumpHeight: dGlide.maxJumpHeight };
})()
'@
    Write-Host "Windmill Hill & Glide: $($hillCheck | ConvertTo-Json -Compress)" -ForegroundColor Green
    Save-Shot '04_blossom_hill_glide.png'
    [void](Eval-Js "window.__chibi3d.setMobileJumpHeld(false);")
    Start-Sleep -Milliseconds 350

    # Shot 5: Uncle Lim's Heritage Kaya Tavern Café & animated Shiba Inu
    [void](Eval-Js "window.__chibi3d.teleportPlayer(-21, -55, 2.7); window.__chibi3d.setCameraAngles(-0.22, 0.16, 6.2);")
    Start-Sleep -Milliseconds 850
    Save-Shot '05_kaya_inn_and_shiba.png'

    # Shot 6: Shophouse Colonnade Street, Crosswalk, Traffic Light, Shuttle Bus 36 & MRT Station
    [void](Eval-Js "window.__chibi3d.teleportPlayer(62, 16, 2.4); window.__chibi3d.setCameraAngles(-1.1, 0.18, 7.6);")
    Start-Sleep -Milliseconds 850
    Save-Shot '06_cafe_street_mrt_bus.png'

    # Shot 7: Over-the-shoulder VRM Heroine talking to 3D .glb Guide Siti + Waypoint Pin + Sổ tay save
    $dlg = Eval-Js @'
(async () => {
  window.__chibi3d.teleportPlayer(13.5, 20.1, Math.PI);
  await new Promise(r => setTimeout(r, 350));
  const nearId = window.__chibi3d.getDebugState().nearestId;
  window.__chibi3d.interactById('npc_sg_helper_siti');
  await new Promise(r => setTimeout(r, 350));
  document.querySelector('.npc-topic-choice')?.click();
  await new Promise(r => setTimeout(r, 350));
  const saveBtn = Array.from(document.querySelectorAll('.rpg-overlay button')).find(b => b.textContent.includes('Lưu vào Sổ tay'));
  saveBtn?.click();
  await new Promise(r => setTimeout(r, 300));
  const s = window.__chibi3d.getDebugState();
  return { nearId, hasWaypoint: s.hasWaypoint, speakCount: s.autoSpeakCount };
})()
'@
    Write-Host "VRM Dialogue & Waypoint: $($dlg | ConvertTo-Json -Compress)" -ForegroundColor Green
    Save-Shot '07_npc_dialogue_vrm.png'
    [void](Eval-Js "document.querySelector('.rpg-overlay button[aria-label]')?.click();")
    Start-Sleep -Milliseconds 250

    # Telex + Blur + Save Validation + Mobile
    $checks = Eval-Js @'
(async () => {
  window.__chibi3d.teleportPlayer(0, 72, Math.PI);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', code: 'KeyW' }));
  await new Promise(r => setTimeout(r, 350));
  window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ư', code: 'KeyW' }));
  await new Promise(r => setTimeout(r, 150));
  const t1 = window.__chibi3d.getDebugState();
  await new Promise(r => setTimeout(r, 350));
  const t2 = window.__chibi3d.getDebugState();

  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD' }));
  await new Promise(r => setTimeout(r, 200));
  window.dispatchEvent(new Event('blur'));
  await new Promise(r => setTimeout(r, 150));
  const b1 = window.__chibi3d.getDebugState();
  await new Promise(r => setTimeout(r, 350));
  const b2 = window.__chibi3d.getDebugState();

  const mod = await import('./js/state/storage.js');
  const raw = JSON.parse(localStorage.getItem(mod.SAVE_STORAGE_KEY) || 'null');
  const sv = raw ? mod.validateSaveData(raw) : { ok: false };

  return {
    telexDrift: Number(Math.hypot(t2.playerX - t1.playerX, t2.playerZ - t1.playerZ).toFixed(3)),
    blurDrift: Number(Math.hypot(b2.playerX - b1.playerX, b2.playerZ - b1.playerZ).toFixed(3)),
    saveOk: sv.ok,
    customCount: raw?.customPhrasebook?.length || 0
  };
})()
'@
    Write-Host "Telex/Blur/Save: $($checks | ConvertTo-Json -Compress)" -ForegroundColor Green

    # Shot 8: Mobile 375x812
    [void](Call-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = 375; height = 812; deviceScaleFactor = 1; mobile = $true })
    [void](Eval-Js "window.__chibi3d.teleportPlayer(0, -34, Math.PI); window.__chibi3d.setCameraAngles(0.28, 0.24, 6.2);")
    Start-Sleep -Milliseconds 700
    $mob = Eval-Js "({ overflowX: document.documentElement.scrollWidth > window.innerWidth })"
    Write-Host "Mobile 375x812: $($mob | ConvertTo-Json -Compress)" -ForegroundColor Green
    Save-Shot '08_mobile_375.png'

    Write-Host ""
    Write-Host "Console errors: $($script:ConsoleErrors.Count) | Page errors: $($script:PageErrors.Count) | HTTP/Net errors: $($script:HttpErrors.Count)" -ForegroundColor Cyan
    foreach ($e in $script:ConsoleErrors) { Write-Host "  [CONSOLE] $e" -ForegroundColor Red }
    foreach ($e in $script:PageErrors) { Write-Host "  [PAGE] $e" -ForegroundColor Red }
    foreach ($e in $script:HttpErrors) { Write-Host "  [NET] $e" -ForegroundColor Red }

    if ($script:ConsoleErrors.Count -gt 0 -or $script:PageErrors.Count -gt 0 -or $script:HttpErrors.Count -gt 0) { exit 1 }
    if ($hillCheck.hillY -lt 1.0 -or -not $checks.saveOk -or $checks.telexDrift -gt 0.05 -or $checks.blurDrift -gt 0.05 -or -not $dlg.hasWaypoint) {
        throw "Feature assertion failed!"
    }
    Write-Host "ALL VRM/GLB NIKKI-STYLE OPEN-WORLD QA CHECKS PASSED!" -ForegroundColor Green
} finally {
    if ($ws) { try { $ws.Dispose() } catch {} }
    if ($browserProc -and -not $browserProc.HasExited) { try { Stop-Process -Id $browserProc.Id -Force } catch {} }
    if ($serverProc -and -not $serverProc.HasExited) { try { Stop-Process -Id $serverProc.Id -Force } catch {} }
    if (Test-Path -LiteralPath $readyFile) { Remove-Item -LiteralPath $readyFile -Force -ErrorAction SilentlyContinue }
    if (Test-Path -LiteralPath $profileDir) { Remove-Item -LiteralPath $profileDir -Recurse -Force -ErrorAction SilentlyContinue }
}
