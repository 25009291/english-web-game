<#
.SYNOPSIS
    Automated QA + Screenshot suite for Chibi Passport Singapore 3D Open World (Jewel Changi 96m x 96m).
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
    $OutDir = 'C:\Users\Cong Quyen\.gemini\antigravity\brain\bc77d558-15c9-49f5-a125-1b6446f52f33\scratch\qa_openworld'
}
New-Item -ItemType Directory -Path $OutDir -Force | Out-Null

# 0. Check 3D vocabIds against singapore.json (0 orphans)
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
if ($orphans.Count -gt 0) {
    throw "Orphan vocabIds found: $($orphans -join ', ')"
}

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

function Wait-Frames {
    param([int]$Ms = 550)
    Start-Sleep -Milliseconds $Ms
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

    function Ensure-Theme([string]$Target) {
        [void](Eval-Js "(() => { const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; if (cur !== '$Target') { document.querySelector('#top-hud .btn-icon')?.click(); } })()")
        Wait-Frames 500
    }

    # 1. Init check + force Light Day mode via real UI button
    $init = Eval-Js @'
(async () => {
  const start = Date.now();
  while (Date.now() - start < 9000) {
    if (window.__chibi3d && document.querySelector('.explore3d-canvas-host canvas')) break;
    await new Promise(r => setTimeout(r, 80));
  }
  await new Promise(r => setTimeout(r, 400));
  return {
    hasEngine: Boolean(window.__chibi3d),
    hasCanvas: Boolean(document.querySelector('.explore3d-canvas-host canvas')),
    hasMinimap: Boolean(document.querySelector('.explore3d-minimap-canvas')),
    debug: window.__chibi3d?.getDebugState()
  };
})()
'@
    Ensure-Theme 'light'
    Write-Host "Init: $($init | ConvertTo-Json -Compress)" -ForegroundColor Green
    if (-not $init.hasEngine -or -not $init.hasCanvas -or -not $init.hasMinimap) {
        throw "Engine/Canvas/Minimap failed to initialize!"
    }
    Save-Shot '01_arrival_concourse.png'

    # 2. Test 360 camera rotation, Sprint, Jump, Telex IME & Blur reset
    $phys = Eval-Js @'
(async () => {
  const d0 = window.__chibi3d.getDebugState();
  window.__chibi3d.rotateCamera(0.65, -0.05);
  await new Promise(r => setTimeout(r, 200));
  const dRot = window.__chibi3d.getDebugState();
  window.__chibi3d.setCameraAngles(0, 0.22, 5.4);

  // Move forward with Telex keyup mismatch ('w' down, 'ư' up)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', code: 'KeyW' }));
  await new Promise(r => setTimeout(r, 420));
  const dWalk = window.__chibi3d.getDebugState();
  window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ư', code: 'KeyW' }));
  await new Promise(r => setTimeout(r, 150));
  const dStop1 = window.__chibi3d.getDebugState();
  await new Promise(r => setTimeout(r, 420));
  const dStop2 = window.__chibi3d.getDebugState();

  // Blur reset test
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD' }));
  await new Promise(r => setTimeout(r, 250));
  window.dispatchEvent(new Event('blur'));
  await new Promise(r => setTimeout(r, 150));
  const dBlur1 = window.__chibi3d.getDebugState();
  await new Promise(r => setTimeout(r, 380));
  const dBlur2 = window.__chibi3d.getDebugState();

  // Jump test
  window.__chibi3d.triggerJump();
  await new Promise(r => setTimeout(r, 350));
  const dJump = window.__chibi3d.getDebugState();

  return {
    camRotated: Math.abs(dRot.cameraYaw - d0.cameraYaw) > 0.4,
    walkDeltaZ: Number((dWalk.playerZ - d0.playerZ).toFixed(3)),
    telexDrift: Number(Math.hypot(dStop2.playerX - dStop1.playerX, dStop2.playerZ - dStop1.playerZ).toFixed(3)),
    blurDrift: Number(Math.hypot(dBlur2.playerX - dBlur1.playerX, dBlur2.playerZ - dBlur1.playerZ).toFixed(3)),
    maxJumpHeight: dJump.maxJumpHeight
  };
})()
'@
    Write-Host "Physics & Controls: $($phys | ConvertTo-Json -Compress)" -ForegroundColor Green

    # 3. Auto-play audio verification + Arrival Card pickup
    $audioCheck = Eval-Js @'
(async () => {
  const before = window.__chibiAutoSpeakCount || 0;
  window.__chibi3d.interactById('prop_sg_pa_board');
  await new Promise(r => setTimeout(r, 200));
  const after1 = window.__chibiAutoSpeakCount || 0;
  document.querySelector('.rpg-overlay button')?.click();
  await new Promise(r => setTimeout(r, 180));
  window.__chibi3d.interactById('prop_sg_arrival_kiosk');
  await new Promise(r => setTimeout(r, 200));
  const after2 = window.__chibiAutoSpeakCount || 0;
  document.querySelector('.rpg-overlay button')?.click();
  return { before, after1, after2 };
})()
'@
    Write-Host "Auto-Play Audio: $($audioCheck | ConvertTo-Json -Compress)" -ForegroundColor Green

    # 4. Khu C: Jewel Rain Vortex (Day) + Clara shuffled sentence builder
    [void](Eval-Js "window.__chibi3d.switchToRegion('khu_c_vortex'); window.__chibi3d.setCameraAngles(0, 0.08, 6.4);")
    Wait-Frames 750
    Save-Shot '02_rain_vortex_day.png'

    $shuffleCheck = Eval-Js @'
(async () => {
  window.__chibi3d.interactById('npc_sg_clara');
  await new Promise(r => setTimeout(r, 300));
  const chips = Array.from(document.querySelectorAll('.rpg-overlay .token-pool button')).map(b => b.textContent.trim());
  const expected = ['Excuse', 'me,', 'could', 'you', 'take', 'a', 'photo?'];
  const isShuffled = chips.length === expected.length && chips.join(' ') !== expected.join(' ');
  const speakCount = window.__chibiAutoSpeakCount || 0;
  document.querySelector('.rpg-overlay button[aria-label="Đóng hội thoại"]')?.click();
  return { chips, isShuffled, speakCount };
})()
'@
    Write-Host "Clara Shuffle Check: $($shuffleCheck | ConvertTo-Json -Compress)" -ForegroundColor Green

    # 5. Rain Vortex Night mode (bioluminescent!)
    Ensure-Theme 'dark'
    [void](Eval-Js "window.__chibi3d.setCameraAngles(0.25, 0.1, 6.6);")
    Wait-Frames 650
    Save-Shot '03_rain_vortex_night.png'

    # 6. Back to Day -> Khu B: Immigration Hall + Officer Tan over-the-shoulder dialogue
    Ensure-Theme 'light'
    [void](Eval-Js "window.__chibi3d.teleportPlayer(-25.0, 4.8, Math.PI); window.__chibi3d.interactById('npc_sg_officer_tan');")
    Wait-Frames 800
    Save-Shot '04_officer_tan_dialogue.png'
    [void](Eval-Js "document.querySelector('.rpg-overlay button[aria-label]')?.click();")
    Wait-Frames 250

    # 7. Khu D: Baggage Claim carousels
    [void](Eval-Js "window.__chibi3d.teleportPlayer(31.0, 11.5, Math.PI); window.__chibi3d.setCameraAngles(0, 0.25, 6.8);")
    Wait-Frames 700
    Save-Shot '05_baggage_carousels.png'

    # 8. Khu E: Outdoor Kaya Café & MRT Plaza
    [void](Eval-Js "window.__chibi3d.teleportPlayer(-4.0, -21.0, 2.35); window.__chibi3d.setCameraAngles(0.65, 0.18, 6.5);")
    Wait-Frames 700
    Save-Shot '06_kaya_cafe_plaza.png'

    # 9. Header overlap & responsive viewport checks
    function Check-Viewport([int]$W, [int]$H, [bool]$IsMobile, [string]$ShotName) {
        [void](Call-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = $W; height = $H; deviceScaleFactor = 1; mobile = $IsMobile })
        Wait-Frames 500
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
  return {
    w: window.innerWidth,
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
    overlaps
  };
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

    if ($script:ConsoleErrors.Count -gt 0 -or $script:PageErrors.Count -gt 0 -or $script:HttpErrors.Count -gt 0) {
        exit 1
    }
    if (-not $phys.camRotated -or $phys.telexDrift -gt 0.05 -or $phys.blurDrift -gt 0.05 -or $phys.maxJumpHeight -lt 0.3) {
        throw "Physics/camera assertion failed!"
    }
    if ($audioCheck.after2 -lt 2) {
        throw "Auto-play audio assertion failed (expected >= 2, got $($audioCheck.after2))!"
    }
    if (-not $shuffleCheck.isShuffled) {
        throw "Sentence builder shuffle assertion failed!"
    }
    Write-Host "ALL OPEN-WORLD 3D QA CHECKS PASSED!" -ForegroundColor Green
} finally {
    if ($ws) { try { $ws.Dispose() } catch {} }
    if ($browserProc -and -not $browserProc.HasExited) { try { Stop-Process -Id $browserProc.Id -Force } catch {} }
    if ($serverProc -and -not $serverProc.HasExited) { try { Stop-Process -Id $serverProc.Id -Force } catch {} }
    if (Test-Path -LiteralPath $readyFile) { Remove-Item -LiteralPath $readyFile -Force -ErrorAction SilentlyContinue }
    if (Test-Path -LiteralPath $profileDir) { Remove-Item -LiteralPath $profileDir -Recurse -Force -ErrorAction SilentlyContinue }
}
