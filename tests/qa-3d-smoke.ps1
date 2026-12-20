<#
.SYNOPSIS
    Automated 3D World QA + Screenshot capture for Chibi Passport Singapore 3D via Headless Chrome CDP.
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
    $OutDir = 'C:\Users\Cong Quyen\.gemini\antigravity\brain\bc77d558-15c9-49f5-a125-1b6446f52f33\scratch\qa3d'
}
New-Item -ItemType Directory -Path $OutDir -Force | Out-Null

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
$script:PendingEvents = New-Object System.Collections.Generic.List[object]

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
            $script:PendingEvents.Add($msg)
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

    $initCheck = Eval-Js @'
(async () => {
  const start = Date.now();
  while (Date.now() - start < 8000) {
    if (window.__chibi3d && document.querySelector('.explore3d-canvas-host canvas')) break;
    await new Promise(r => setTimeout(r, 80));
  }
  await new Promise(r => setTimeout(r, 500));
  return {
    hasEngine: Boolean(window.__chibi3d),
    hasCanvas: Boolean(document.querySelector('.explore3d-canvas-host canvas')),
    debug: window.__chibi3d ? window.__chibi3d.getDebugState() : null,
    labels: document.querySelectorAll('.world-label').length,
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth
  };
})()
'@
    Write-Host "Init Check: $($initCheck | ConvertTo-Json -Compress)" -ForegroundColor Green
    if (-not $initCheck.hasEngine -or -not $initCheck.hasCanvas) {
        Write-Host "Console errors: $($script:ConsoleErrors.Count)" -ForegroundColor Red
        foreach ($e in $script:ConsoleErrors) { Write-Host "  [CONSOLE] $e" -ForegroundColor Red }
        Write-Host "Page errors: $($script:PageErrors.Count)" -ForegroundColor Red
        foreach ($e in $script:PageErrors) { Write-Host "  [PAGE] $e" -ForegroundColor Red }
        Write-Host "HTTP errors: $($script:HttpErrors.Count)" -ForegroundColor Red
        foreach ($e in $script:HttpErrors) { Write-Host "  [HTTP] $e" -ForegroundColor Red }
        $dom = Eval-Js "({ main: document.querySelector('#app-main')?.innerText, title: document.title })"
        Write-Host "DOM: $($dom | ConvertTo-Json -Compress)" -ForegroundColor Yellow
        throw '3D Engine or Canvas did not initialize!'
    }
    Save-Shot '01-desktop-airport-light.png'

    # Test movement via WASD / teleport + arrival card pickup + Officer Tan dialogue
    $flowCheck = Eval-Js @'
(async () => {
  const startState = window.__chibi3d.getDebugState();
  // Walk slightly north using physical KeyW and simulate Vietnamese Telex IME keyup ('ư')
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', code: 'KeyW' }));
  await new Promise(r => setTimeout(r, 350));
  window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ư', code: 'KeyW' }));
  const movedState = window.__chibi3d.getDebugState();
  await new Promise(r => setTimeout(r, 350));
  const settledAfterTelex = window.__chibi3d.getDebugState();
  const telexDrift = Number(Math.abs(settledAfterTelex.playerZ - movedState.playerZ).toFixed(3));

  // Verify blur resets stuck KeyS immediately
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', code: 'KeyS' }));
  await new Promise(r => setTimeout(r, 120));
  window.dispatchEvent(new Event('blur'));
  const atBlur = window.__chibi3d.getDebugState();
  await new Promise(r => setTimeout(r, 350));
  const afterBlur = window.__chibi3d.getDebugState();
  const blurDrift = Number(Math.abs(afterBlur.playerZ - atBlur.playerZ).toFixed(3));

  // Interact with Arrival Card stand
  window.__chibi3d.interactById('prop_sg_arrival_stand');
  await new Promise(r => setTimeout(r, 250));
  const cardOverlay = document.querySelector('.rpg-overlay')?.textContent || '';
  const closeBtn = Array.from(document.querySelectorAll('.rpg-overlay button')).find(b => b.textContent.includes('Đã hiểu'));
  if (closeBtn) closeBtn.click();
  await new Promise(r => setTimeout(r, 200));

  // Teleport near Officer Tan and interact to open RPG dialogue
  window.__chibi3d.teleportPlayer(-3.2, 3.6);
  await new Promise(r => setTimeout(r, 250));
  window.__chibi3d.interactById('npc_sg_officer_tan');
  await new Promise(r => setTimeout(r, 600));
  const dlgText = document.querySelector('.rpg-overlay')?.textContent || '';
  const hasMcq = document.querySelectorAll('.rpg-overlay .option-btn').length === 4;
  return {
    startZ: startState.playerZ,
    movedZ: movedState.playerZ,
    movedDelta: Number((startState.playerZ - movedState.playerZ).toFixed(2)),
    telexDrift,
    blurDrift,
    gotArrivalCard: cardOverlay.includes('SG Arrival Card') || cardOverlay.includes('Tờ khai'),
    officerDlgOpened: dlgText.includes('Officer Tan') && hasMcq
  };
})()
'@
    Write-Host "Flow Check: $($flowCheck | ConvertTo-Json -Compress)" -ForegroundColor Green
    Save-Shot '02-desktop-officer-dialogue.png'

    # Complete Officer Tan (MCQ + Cloze) -> opens 3D gate!
    $gateCheck = Eval-Js @'
(async () => {
  // Step 1 MCQ: click "Sure, here you are." (now at index 1)
  const opt1 = document.querySelectorAll('.rpg-overlay .option-btn')[1];
  opt1.click();
  await new Promise(r => setTimeout(r, 200));
  const nextBtn = Array.from(document.querySelectorAll('.rpg-overlay button')).find(b => b.textContent.includes('Câu tiếp theo'));
  nextBtn.click();
  await new Promise(r => setTimeout(r, 200));
  // Step 2 Cloze: type "stay" and check
  const inp = document.querySelector('.rpg-overlay .cloze-input');
  inp.value = 'stay';
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  const chk = Array.from(document.querySelectorAll('.rpg-overlay button')).find(b => b.textContent.includes('Kiểm tra'));
  chk.click();
  await new Promise(r => setTimeout(r, 200));
  const finishBtn = Array.from(document.querySelectorAll('.rpg-overlay button')).find(b => b.textContent.includes('Hoàn thành'));
  finishBtn.click();
  await new Promise(r => setTimeout(r, 300));
  const save = JSON.parse(localStorage.getItem('chibi_passport_save_v1'));
  return {
    gateUnlocked: save.world3d.completedObjectives.includes('obj_sg_immigration'),
    hasStampedPassport: save.world3d.inventory.includes('item_stamped_passport'),
    coins: save.player.coins
  };
})()
'@
    Write-Host "Gate Check: $($gateCheck | ConvertTo-Json -Compress)" -ForegroundColor Green

    # Regression check: MRT Priya sentence_builder tokens must be shuffled (never pre-solved)
    $shuffleCheck = Eval-Js @'
(async () => {
  window.__chibi3d.switchToZone('sg_zone_mrt');
  await new Promise(r => setTimeout(r, 350));
  window.__chibi3d.interactById('npc_mrt_priya');
  await new Promise(r => setTimeout(r, 350));
  const poolBtns = Array.from(document.querySelectorAll('.rpg-overlay .token-pool button'));
  const shownOrder = poolBtns.map(b => b.textContent.trim());
  const target = ['How', 'do', 'I', 'get', 'to', 'Marina', 'Bay?'];
  const isShuffled = shownOrder.length === 7 && shownOrder.join(' ') !== target.join(' ');
  for (const word of target) {
    const btn = Array.from(document.querySelectorAll('.rpg-overlay .token-pool button')).find(b => b.textContent.trim() === word);
    if (btn) btn.click();
    await new Promise(r => setTimeout(r, 40));
  }
  const checkBtn = Array.from(document.querySelectorAll('.rpg-overlay button')).find(b => b.textContent.includes('Kiểm tra câu'));
  if (checkBtn) checkBtn.click();
  await new Promise(r => setTimeout(r, 150));
  const isOk = Boolean(document.querySelector('.rpg-feedback-box.ok'));
  const closeBtn = Array.from(document.querySelectorAll('.rpg-overlay button[aria-label="Đóng hội thoại"]'))[0];
  if (closeBtn) closeBtn.click();
  await new Promise(r => setTimeout(r, 150));
  return { count: shownOrder.length, shownOrder: shownOrder.join(' '), isShuffled, solvedOk: isOk };
})()
'@
    Write-Host "Shuffle Check: $($shuffleCheck | ConvertTo-Json -Compress)" -ForegroundColor Green

    # Switch to Zone 3 Hotel & Merlion + Dark mode shot
    $zoneCheck = Eval-Js @'
(async () => {
  const themeBtn = document.querySelector('#top-hud button[aria-label*="giao diện"]');
  if (themeBtn) themeBtn.click();
  await new Promise(r => setTimeout(r, 150));
  window.__chibi3d.switchToZone('sg_zone_hotel');
  await new Promise(r => setTimeout(r, 600));
  return { theme: document.documentElement.getAttribute('data-theme'), zone: window.__chibi3d.getDebugState().zoneId };
})()
'@
    Write-Host "Zone3 Dark Check: $($zoneCheck | ConvertTo-Json -Compress)" -ForegroundColor Green
    Save-Shot '03-desktop-hotel-merlion-dark.png'

    # Switch to Zone 4 Hawker Centre (Light mode)
    Eval-Js @'
(async () => {
  const themeBtn = document.querySelector('#top-hud button[aria-label*="giao diện"]');
  if (themeBtn) themeBtn.click();
  await new Promise(r => setTimeout(r, 150));
  window.__chibi3d.switchToZone('sg_zone_hawker');
  await new Promise(r => setTimeout(r, 600));
  return true;
})()
'@ | Out-Null
    Save-Shot '04-desktop-hawker-light.png'

    # Mobile 375x812 check (back to Airport)
    [void](Call-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = 375; height = 812; deviceScaleFactor = 1; mobile = $true })
    $mobCheck = Eval-Js @'
(async () => {
  window.__chibi3d.switchToZone('sg_zone_airport');
  await new Promise(r => setTimeout(r, 600));
  return {
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    overflowX: document.documentElement.scrollWidth > window.innerWidth
  };
})()
'@
    Write-Host "Mobile 375 Check: $($mobCheck | ConvertTo-Json -Compress)" -ForegroundColor Green
    Save-Shot '05-mobile-375-airport.png'

    # Mobile 360x780 Bản đồ check
    [void](Call-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = 360; height = 780; deviceScaleFactor = 1; mobile = $true })
    $mob360 = Eval-Js @'
(async () => {
  const mapBtn = Array.from(document.querySelectorAll('#mobile-nav button')).find(b => b.textContent.includes('Bản đồ'));
  if (mapBtn) mapBtn.click();
  await new Promise(r => setTimeout(r, 350));
  return {
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    overflowX: document.documentElement.scrollWidth > window.innerWidth
  };
})()
'@
    Write-Host "Mobile 360 Map Check: $($mob360 | ConvertTo-Json -Compress)" -ForegroundColor Green
    Save-Shot '06-mobile-360-map.png'

    # Split-pane 800x760 & compact desktop 980x760 overlap checks
    $overlapHelper = @'
(() => {
  const rectsOverlap = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
  const vis = (el) => {
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden') return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };
  const issues = [];
  const hudItems = Array.from(document.querySelectorAll('#top-hud .hud-brand, #top-hud .desktop-nav, #top-hud .hud-stats')).filter(vis);
  for (let i = 0; i < hudItems.length; i++) {
    for (let j = i + 1; j < hudItems.length; j++) {
      if (rectsOverlap(hudItems[i].getBoundingClientRect(), hudItems[j].getBoundingClientRect())) {
        issues.push(`top-hud overlap: ${hudItems[i].className} vs ${hudItems[j].className}`);
      }
    }
  }
  const navItems = Array.from(document.querySelectorAll('#top-hud .desktop-nav .nav-item')).filter(vis);
  for (let i = 0; i < navItems.length; i++) {
    for (let j = i + 1; j < navItems.length; j++) {
      if (rectsOverlap(navItems[i].getBoundingClientRect(), navItems[j].getBoundingClientRect())) {
        issues.push(`nav-item overlap: ${navItems[i].textContent} vs ${navItems[j].textContent}`);
      }
    }
  }
  const labels = Array.from(document.querySelectorAll('.world-label')).filter(vis);
  for (let i = 0; i < labels.length; i++) {
    for (let j = i + 1; j < labels.length; j++) {
      if (rectsOverlap(labels[i].getBoundingClientRect(), labels[j].getBoundingClientRect())) {
        issues.push(`world-label overlap: ${labels[i].textContent} vs ${labels[j].textContent}`);
      }
    }
  }
  return {
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
    mobileNavVisible: vis(document.getElementById('mobile-nav')),
    desktopNavVisible: vis(document.querySelector('#top-hud .desktop-nav')),
    visibleLabels: labels.length,
    issues
  };
})()
'@

    # Switch back to Chơi 3D for split-pane 800x760 & compact desktop 980x760 overlap checks
    Eval-Js "(() => { const b = Array.from(document.querySelectorAll('#mobile-nav button, #top-hud button')).find(x => x.textContent.includes('Chơi 3D')); if (b) b.click(); return true; })()" | Out-Null
    [void](Call-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = 800; height = 760; deviceScaleFactor = 1; mobile = $false })
    Start-Sleep -Milliseconds 600
    $split800 = Eval-Js $overlapHelper
    Write-Host "Split-pane 800 Check: $($split800 | ConvertTo-Json -Compress)" -ForegroundColor Green
    Save-Shot '07-splitpane-800-airport.png'

    [void](Call-Cdp 'Emulation.setDeviceMetricsOverride' @{ width = 980; height = 760; deviceScaleFactor = 1; mobile = $false })
    Start-Sleep -Milliseconds 400
    $desk980 = Eval-Js $overlapHelper
    Write-Host "Compact Desktop 980 Check: $($desk980 | ConvertTo-Json -Compress)" -ForegroundColor Green
    Save-Shot '08-compact-desktop-980.png'

    Write-Host "`n=== 3D QA Error Summary ===" -ForegroundColor Cyan
    Write-Host "Console errors: $($script:ConsoleErrors.Count)"
    Write-Host "Page errors:    $($script:PageErrors.Count)"
    Write-Host "HTTP >=400/Net: $($script:HttpErrors.Count)"
    Write-Host "Overlap 800:    $($split800.issues.Count)"
    Write-Host "Overlap 980:    $($desk980.issues.Count)"
    foreach ($e in $script:ConsoleErrors) { Write-Host "  [CONSOLE] $e" -ForegroundColor Red }
    foreach ($e in $script:PageErrors) { Write-Host "  [PAGE] $e" -ForegroundColor Red }
    foreach ($e in $script:HttpErrors) { Write-Host "  [HTTP] $e" -ForegroundColor Red }
    foreach ($e in $split800.issues) { Write-Host "  [OVERLAP-800] $e" -ForegroundColor Red }
    foreach ($e in $desk980.issues) { Write-Host "  [OVERLAP-980] $e" -ForegroundColor Red }

    if ($script:ConsoleErrors.Count -gt 0 -or $script:PageErrors.Count -gt 0 -or $script:HttpErrors.Count -gt 0 -or $mobCheck.overflowX -or $mob360.overflowX -or $split800.overflowX -or $desk980.overflowX -or $split800.issues.Count -gt 0 -or $desk980.issues.Count -gt 0 -or -not $gateCheck.gateUnlocked -or $flowCheck.telexDrift -gt 0 -or $flowCheck.blurDrift -gt 0 -or -not $shuffleCheck.isShuffled -or -not $shuffleCheck.solvedOk) {
        exit 1
    }
    Write-Host "ALL 3D QA SMOKE CHECKS PASSED!" -ForegroundColor Green
    exit 0
} finally {
    if ($ws) { try { $ws.Dispose() } catch {} }
    if ($browserProc -and -not $browserProc.HasExited) { try { Stop-Process -Id $browserProc.Id -Force } catch {} }
    if ($serverProc -and -not $serverProc.HasExited) { try { Stop-Process -Id $serverProc.Id -Force } catch {} }
    if (Test-Path -LiteralPath $readyFile) { try { Remove-Item -LiteralPath $readyFile -Force } catch {} }
    if (Test-Path -LiteralPath $profileDir) { try { Remove-Item -LiteralPath $profileDir -Recurse -Force } catch {} }
}
