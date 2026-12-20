<#
.SYNOPSIS
    End-to-end automated QA runner for Chibi Passport (Data validation + Subpath HTTP server + Headless Chrome CDP E2E & Responsive Gate).
.DESCRIPTION
    Do not import from production app. Outputs temporary browser logs and screenshots to ScratchDir.
#>
[CmdletBinding()]
param(
    [string]$RootDir = '',
    [string]$ScratchDir = 'C:\Users\Cong Quyen\.gemini\antigravity\scratch\teamwork_tmp\884fa7ee-b66b-4e67-bf6a-f182b82d03ac',
    [switch]$SkipDataValidation
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($RootDir)) {
    $RootDir = Split-Path -Parent $PSScriptRoot
}

if (-not (Test-Path -LiteralPath $ScratchDir)) {
    New-Item -ItemType Directory -Path $ScratchDir -Force | Out-Null
}

function Get-FreeTcpPort {
    $tl = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, 0)
    $tl.Start()
    $p = ([System.Net.IPEndPoint]$tl.LocalEndpoint).Port
    $tl.Stop()
    return $p
}

function Find-BrowserExe {
    $candidates = @(
        'C:\Program Files\Google\Chrome\Application\chrome.exe',
        'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe',
        'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
        'C:\Program Files\Microsoft\Edge\Application\msedge.exe'
    )
    foreach ($c in $candidates) {
        if (Test-Path -LiteralPath $c) { return $c }
    }
    throw 'Neither Chrome nor Edge executable was found.'
}

# Step 1: Data & relative-path validation
if (-not $SkipDataValidation) {
    Write-Host "`n[1/4] Running validate-data.ps1..." -ForegroundColor Cyan
    & (Join-Path $PSScriptRoot 'validate-data.ps1') -RootDir $RootDir
    if ($LASTEXITCODE -ne 0) {
        throw "validate-data.ps1 failed with exit code $LASTEXITCODE"
    }
}

$readyFile = Join-Path $ScratchDir ("server_port_" + [guid]::NewGuid().ToString('N') + ".txt")
$profileDir = Join-Path $ScratchDir ("chrome_profile_" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $profileDir -Force | Out-Null

$serverProc = $null
$browserProc = $null
$ws = $null

$script:ConsoleErrors = New-Object System.Collections.Generic.List[string]
$script:PageErrors = New-Object System.Collections.Generic.List[string]
$script:HttpErrors = New-Object System.Collections.Generic.List[string]
$script:CdpCmdId = 0
$script:PendingEvents = New-Object System.Collections.Generic.List[object]

function Record-CdpEvent {
    param($Msg)
    $method = $Msg.method
    switch ($method) {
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
            $det = $Msg.params.exceptionDetails
            $txt = if ($det.exception -and $det.exception.description) { $det.exception.description } else { $det.text }
            $script:PageErrors.Add("$txt")
        }
        'Network.responseReceived' {
            $resp = $Msg.params.response
            if ([int]$resp.status -ge 400) {
                $script:HttpErrors.Add("HTTP $($resp.status) $($resp.url)")
            }
        }
        'Network.loadingFailed' {
            if (-not $Msg.params.canceled) {
                $script:HttpErrors.Add("NET_FAIL $($Msg.params.errorText) (type=$($Msg.params.type))")
            }
        }
    }
}

function Receive-CdpMessage {
    param([int]$TimeoutMs = 30000)
    $cts = New-Object System.Threading.CancellationTokenSource($TimeoutMs)
    $mem = New-Object System.IO.MemoryStream
    $buf = New-Object byte[] 65536
    try {
        while ($true) {
            $seg = New-Object System.ArraySegment[byte](, $buf)
            $res = $ws.ReceiveAsync($seg, $cts.Token).GetAwaiter().GetResult()
            if ($res.MessageType -eq [System.Net.WebSockets.WebSocketMessageType]::Close) {
                throw 'CDP WebSocket closed unexpectedly.'
            }
            if ($res.Count -gt 0) {
                $mem.Write($buf, 0, $res.Count)
            }
            if ($res.EndOfMessage) { break }
        }
        $json = [System.Text.Encoding]::UTF8.GetString($mem.ToArray())
        return ($json | ConvertFrom-Json)
    } finally {
        $cts.Dispose()
        $mem.Dispose()
    }
}

function Invoke-Cdp {
    param(
        [string]$Method,
        [hashtable]$Params = @{},
        [int]$TimeoutMs = 60000
    )
    $script:CdpCmdId++
    $myId = $script:CdpCmdId
    $payload = @{
        id     = $myId
        method = $Method
        params = $Params
    } | ConvertTo-Json -Depth 10 -Compress

    $bytes = [System.Text.Encoding]::UTF8.GetBytes($payload)
    $seg = New-Object System.ArraySegment[byte](, $bytes)
    $cts = New-Object System.Threading.CancellationTokenSource($TimeoutMs)
    try {
        [void]($ws.SendAsync($seg, [System.Net.WebSockets.WebSocketMessageType]::Text, $true, $cts.Token).GetAwaiter().GetResult())
    } finally {
        $cts.Dispose()
    }

    while ($true) {
        $msg = Receive-CdpMessage -TimeoutMs $TimeoutMs
        if ($msg.PSObject.Properties.Name -contains 'id' -and [int]$msg.id -eq $myId) {
            if ($msg.PSObject.Properties.Name -contains 'error' -and $null -ne $msg.error) {
                throw "CDP error on $Method`: $($msg.error.message)"
            }
            return $msg.result
        } else {
            Record-CdpEvent $msg
            $script:PendingEvents.Add($msg)
        }
    }
}

function Invoke-Eval {
    param(
        [string]$Expression,
        [int]$TimeoutMs = 90000
    )
    $res = Invoke-Cdp -Method 'Runtime.evaluate' -Params @{
        expression    = $Expression
        awaitPromise  = $true
        returnByValue = $true
    } -TimeoutMs $TimeoutMs
    if ($res.PSObject.Properties.Name -contains 'exceptionDetails' -and $null -ne $res.exceptionDetails) {
        $desc = if ($res.exceptionDetails.exception -and $res.exceptionDetails.exception.description) {
            $res.exceptionDetails.exception.description
        } else {
            $res.exceptionDetails.text
        }
        throw "JS Evaluation exception: $desc"
    }
    if ($res.result -and ($res.result.PSObject.Properties.Name -contains 'value')) {
        return $res.result.value
    }
    return $null
}

function Wait-CdpEvent {
    param(
        [string]$MethodName,
        [int]$TimeoutMs = 15000
    )
    $deadline = (Get-Date).AddMilliseconds($TimeoutMs)
    foreach ($ev in $script:PendingEvents) {
        if ($ev.method -eq $MethodName) {
            [void]$script:PendingEvents.Remove($ev)
            return $ev
        }
    }
    while ((Get-Date) -lt $deadline) {
        $rem = [int][math]::Max(500, ($deadline - (Get-Date)).TotalMilliseconds)
        $msg = Receive-CdpMessage -TimeoutMs $rem
        Record-CdpEvent $msg
        if ($msg.method -eq $MethodName) {
            return $msg
        }
    }
    throw "Timeout waiting for CDP event $MethodName"
}

function Save-CdpScreenshot {
    param([string]$FileName)
    $shot = Invoke-Cdp -Method 'Page.captureScreenshot' -Params @{ format = 'png' }
    $outPath = Join-Path $ScratchDir $FileName
    [System.IO.File]::WriteAllBytes($outPath, [System.Convert]::FromBase64String($shot.data))
    return $outPath
}

try {
    # Step 2: Start subpath HTTP server
    Write-Host "`n[2/4] Starting subpath HTTP server (/english-web-game/*)..." -ForegroundColor Cyan
    $serveScript = Join-Path $PSScriptRoot 'serve-subpath.ps1'
    $serverArgs = "-NoProfile -ExecutionPolicy Bypass -File `"$serveScript`" -Port 0 -RootDir `"$RootDir`" -ReadyFile `"$readyFile`" -MaxSeconds 300"
    $serverProc = Start-Process -FilePath 'powershell.exe' -ArgumentList $serverArgs -WindowStyle Hidden -PassThru

    $waitEnd = (Get-Date).AddSeconds(10)
    while (-not (Test-Path -LiteralPath $readyFile) -and (Get-Date) -lt $waitEnd) {
        Start-Sleep -Milliseconds 100
    }
    if (-not (Test-Path -LiteralPath $readyFile)) {
        throw 'Subpath HTTP server did not become ready in time.'
    }
    $httpPort = [int](Get-Content -LiteralPath $readyFile -Raw).Trim()
    $appUrl = "http://127.0.0.1:$httpPort/english-web-game/index.html"
    Write-Host "App URL: $appUrl" -ForegroundColor Gray

    # Step 3: Launch headless browser
    Write-Host "`n[3/4] Launching headless browser via CDP..." -ForegroundColor Cyan
    $cdpPort = Get-FreeTcpPort
    $browserExe = Find-BrowserExe
    $browserArgs = "--headless=new --remote-debugging-port=$cdpPort --user-data-dir=`"$profileDir`" --no-first-run --no-default-browser-check --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --window-size=1280,800 about:blank"
    $browserProc = Start-Process -FilePath $browserExe -ArgumentList $browserArgs -PassThru

    $wsUrl = $null
    $cdpEnd = (Get-Date).AddSeconds(15)
    while ((Get-Date) -lt $cdpEnd) {
        try {
            $targets = Invoke-RestMethod -Uri "http://127.0.0.1:$cdpPort/json/list" -TimeoutSec 2
            $pageTarget = @($targets | Where-Object { $_.type -eq 'page' -and $_.webSocketDebuggerUrl }) | Select-Object -First 1
            if ($pageTarget) {
                $wsUrl = $pageTarget.webSocketDebuggerUrl
                break
            }
        } catch {}
        Start-Sleep -Milliseconds 150
    }
    if (-not $wsUrl) {
        throw 'Failed to acquire CDP webSocketDebuggerUrl.'
    }

    $ws = New-Object System.Net.WebSockets.ClientWebSocket
    $wsCts = New-Object System.Threading.CancellationTokenSource(10000)
    [void]($ws.ConnectAsync([Uri]$wsUrl, $wsCts.Token).GetAwaiter().GetResult())
    $wsCts.Dispose()

    [void](Invoke-Cdp -Method 'Runtime.enable')
    [void](Invoke-Cdp -Method 'Page.enable')
    [void](Invoke-Cdp -Method 'Network.enable')
    [void](Invoke-Cdp -Method 'Emulation.setDeviceMetricsOverride' -Params @{
        width = 1280; height = 800; deviceScaleFactor = 1; mobile = $false
    })

    # Navigate to subpath app
    $script:PendingEvents.Clear()
    [void](Invoke-Cdp -Method 'Page.navigate' -Params @{ url = $appUrl })
    [void](Wait-CdpEvent -MethodName 'Page.loadEventFired' -TimeoutMs 15000)

    # Wait for SPA mount inside #app-main
    [void](Invoke-Eval -Expression @"
(async () => {
  const start = Date.now();
  while (Date.now() - start < 8000) {
    const main = document.querySelector('#app-main');
    if (main && main.children.length > 0) return true;
    await new Promise(r => setTimeout(r, 50));
  }
  throw new Error('#app-main remained empty after load');
})()
"@)

    # Step 4a: Unit module checks
    Write-Host "`n[4/4] Running ES Module Unit Checks, UI E2E & Responsive Gate..." -ForegroundColor Cyan
    $unitRes = Invoke-Eval -Expression @"
(async () => {
  const qa = await import('./tests/qa-browser-checks.js');
  return await qa.runUnitModuleChecks();
})()
"@
    foreach ($r in $unitRes.results) {
        if ($r.ok) {
            Write-Host "  [PASS] $($r.name)" -ForegroundColor Green
        } else {
            Write-Host "  [FAIL] $($r.name): $($r.error)" -ForegroundColor Red
        }
    }
    if (-not $unitRes.ok) {
        throw "Unit module checks failed ($($unitRes.failures.Count) failures)."
    }

    # Step 4b: Fresh reload with clean localStorage + full UI E2E
    [void](Invoke-Eval -Expression "localStorage.clear(); true;")
    $script:PendingEvents.Clear()
    [void](Invoke-Cdp -Method 'Page.reload' -Params @{ ignoreCache = $true })
    [void](Wait-CdpEvent -MethodName 'Page.loadEventFired' -TimeoutMs 15000)
    [void](Invoke-Eval -Expression @"
(async () => {
  const start = Date.now();
  while (Date.now() - start < 8000) {
    if (document.querySelectorAll('.stage-node').length >= 1) return true;
    await new Promise(r => setTimeout(r, 50));
  }
  throw new Error('World Map did not render after reload');
})()
"@)

    $e2eRes = Invoke-Eval -Expression @"
(async () => {
  const qa = await import('./tests/qa-browser-checks.js');
  return await qa.runUiE2eChecks();
})()
"@ -TimeoutMs 120000
    foreach ($s in $e2eRes.stepLog) {
        Write-Host "  [E2E] $s" -ForegroundColor Green
    }

    # Step 4b2: Regression checks 1, 3, 4
    $regRes = Invoke-Eval -Expression @"
(async () => {
  const qa = await import('./tests/qa-browser-checks.js');
  return await qa.runRegressionChecks();
})()
"@ -TimeoutMs 60000
    foreach ($r in $regRes.log) {
        Write-Host "  [REGRESSION PASS] $r" -ForegroundColor Green
    }

    # Step 4c: Responsive Layout & Overflow Gate across Desktop (1280x800), Mobile (375x812), Small Mobile (360x780)
    $viewports = @(
        @{ name = 'desktop-1280x800'; width = 1280; height = 800; mobile = $false },
        @{ name = 'mobile-375x812'; width = 375; height = 812; mobile = $true },
        @{ name = 'mobile-360x780'; width = 360; height = 780; mobile = $true }
    )
    $layoutIssues = New-Object System.Collections.Generic.List[string]
    $viewsToCheck = @('map', 'phrasebook', 'wardrobe', 'settings', 'stage_cloze')

    foreach ($vp in $viewports) {
        [void](Invoke-Cdp -Method 'Emulation.setDeviceMetricsOverride' -Params @{
            width = $vp.width; height = $vp.height; deviceScaleFactor = 1; mobile = $vp.mobile
        })
        Start-Sleep -Milliseconds 150
        foreach ($v in $viewsToCheck) {
            $res = Invoke-Eval -Expression @"
(async () => {
  const qa = await import('./tests/qa-browser-checks.js');
  await qa.openViewForResponsiveCheck('$v');
  return await qa.checkResponsiveViewport('$($vp.name)/$v', { checkStageInput: '$v' === 'stage_cloze' });
})()
"@
            if ($res.ok) {
                Write-Host "  [LAYOUT PASS] $($res.label) (scrollWidth=$($res.scrollWidth), innerWidth=$($res.innerWidth))" -ForegroundColor Green
            } else {
                foreach ($iss in $res.issues) {
                    Write-Host "  [LAYOUT FAIL] $iss" -ForegroundColor Red
                    $layoutIssues.Add($iss)
                }
            }
            if (($vp.name -eq 'desktop-1280x800' -and $v -eq 'map') -or
                ($vp.name -eq 'mobile-375x812' -and $v -eq 'stage_cloze') -or
                ($vp.name -eq 'mobile-360x780' -and $v -eq 'map')) {
                $shotPath = Save-CdpScreenshot -FileName "$($vp.name)-$v.png"
                Write-Host "  [SCREENSHOT] $shotPath" -ForegroundColor Gray
            }
        }

        if ($vp.name -eq 'mobile-360x780') {
            $reg2Map = Invoke-Eval -Expression @"
(async () => {
  const qa = await import('./tests/qa-browser-checks.js');
  return await qa.prepareLongName24AndCheckMap360();
})()
"@
            if ($reg2Map.ok) {
                Write-Host "  [REGRESSION PASS] $($reg2Map.label) (scrollWidth=$($reg2Map.scrollWidth), innerWidth=$($reg2Map.innerWidth))" -ForegroundColor Green
            } else {
                foreach ($iss in $reg2Map.issues) {
                    Write-Host "  [REGRESSION FAIL] $iss" -ForegroundColor Red
                    $layoutIssues.Add($iss)
                }
            }
            $shotLong = Save-CdpScreenshot -FileName "mobile-360x780-map-longname.png"
            Write-Host "  [SCREENSHOT] $shotLong" -ForegroundColor Gray

            $reg2Fb = Invoke-Eval -Expression @"
(async () => {
  const qa = await import('./tests/qa-browser-checks.js');
  return await qa.openStage3Q1FeedbackAndCheck360();
})()
"@
            if ($reg2Fb.ok) {
                Write-Host "  [REGRESSION PASS] $($reg2Fb.label) (scrollWidth=$($reg2Fb.scrollWidth), innerWidth=$($reg2Fb.innerWidth))" -ForegroundColor Green
            } else {
                foreach ($iss in $reg2Fb.issues) {
                    Write-Host "  [REGRESSION FAIL] $iss" -ForegroundColor Red
                    $layoutIssues.Add($iss)
                }
            }
            $shotFb = Save-CdpScreenshot -FileName "mobile-360x780-stage3-feedback.png"
            Write-Host "  [SCREENSHOT] $shotFb" -ForegroundColor Gray
        }
    }

    # Final check on zero console/page/HTTP errors
    Write-Host "`n=== Runtime Error Summary ===" -ForegroundColor Cyan
    Write-Host "Console errors: $($script:ConsoleErrors.Count)"
    Write-Host "Page errors:    $($script:PageErrors.Count)"
    Write-Host "HTTP >=400/Net: $($script:HttpErrors.Count)"
    Write-Host "Layout issues:  $($layoutIssues.Count)"

    foreach ($e in $script:ConsoleErrors) { Write-Host "  [CONSOLE ERROR] $e" -ForegroundColor Red }
    foreach ($e in $script:PageErrors) { Write-Host "  [PAGE ERROR] $e" -ForegroundColor Red }
    foreach ($e in $script:HttpErrors) { Write-Host "  [HTTP ERROR] $e" -ForegroundColor Red }

    if ($script:ConsoleErrors.Count -gt 0 -or $script:PageErrors.Count -gt 0 -or $script:HttpErrors.Count -gt 0 -or $layoutIssues.Count -gt 0) {
        exit 1
    }

    Write-Host "`nALL QA ACCEPTANCE CHECKS PASSED!" -ForegroundColor Green
    exit 0
} finally {
    if ($ws) { try { $ws.Dispose() } catch {} }
    if ($browserProc -and -not $browserProc.HasExited) { try { Stop-Process -Id $browserProc.Id -Force } catch {} }
    if ($serverProc -and -not $serverProc.HasExited) { try { Stop-Process -Id $serverProc.Id -Force } catch {} }
    if (Test-Path -LiteralPath $readyFile) { try { Remove-Item -LiteralPath $readyFile -Force } catch {} }
    if (Test-Path -LiteralPath $profileDir) { try { Remove-Item -LiteralPath $profileDir -Recurse -Force } catch {} }
}
