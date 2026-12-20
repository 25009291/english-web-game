<#
.SYNOPSIS
    Static HTTP server over System.Net.Sockets.TcpListener simulating GitHub Pages subpath hosting.
.DESCRIPTION
    Maps /english-web-game/* -> <RootDir>\* and returns 404 for root-absolute paths outside /english-web-game/.
#>
[CmdletBinding()]
param(
    [int]$Port = 0,
    [string]$Subpath = '/english-web-game',
    [string]$RootDir = '',
    [string]$ReadyFile = '',
    [int]$MaxSeconds = 0
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($RootDir)) {
    $RootDir = Split-Path -Parent $PSScriptRoot
}

$RootFull = [System.IO.Path]::GetFullPath($RootDir)
if (-not $Subpath.StartsWith('/')) { $Subpath = '/' + $Subpath }
$Subpath = $Subpath.TrimEnd('/')

$MimeTypes = @{
    '.html' = 'text/html; charset=utf-8'
    '.htm'  = 'text/html; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.js'   = 'application/javascript; charset=utf-8'
    '.mjs'  = 'application/javascript; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.svg'  = 'image/svg+xml; charset=utf-8'
    '.png'  = 'image/png'
    '.jpg'  = 'image/jpeg'
    '.jpeg' = 'image/jpeg'
    '.gif'  = 'image/gif'
    '.ico'  = 'image/x-icon'
    '.woff' = 'font/woff'
    '.woff2'= 'font/woff2'
    '.txt'  = 'text/plain; charset=utf-8'
    '.glb'  = 'model/gltf-binary'
    '.vrm'  = 'model/gltf-binary'
}

function Send-HttpResponse {
    param(
        [System.IO.Stream]$Stream,
        [int]$StatusCode,
        [string]$StatusText,
        [string]$ContentType,
        [byte[]]$Body,
        [bool]$HeadOnly = $false,
        [hashtable]$ExtraHeaders = @{}
    )
    $sb = New-Object System.Text.StringBuilder
    [void]$sb.Append("HTTP/1.1 $StatusCode $StatusText`r`n")
    [void]$sb.Append("Content-Type: $ContentType`r`n")
    [void]$sb.Append("Content-Length: $($Body.Length)`r`n")
    [void]$sb.Append("Cache-Control: no-store, no-cache, must-revalidate`r`n")
    [void]$sb.Append("X-Content-Type-Options: nosniff`r`n")
    [void]$sb.Append("Connection: close`r`n")
    foreach ($k in $ExtraHeaders.Keys) {
        [void]$sb.Append("$k`: $($ExtraHeaders[$k])`r`n")
    }
    [void]$sb.Append("`r`n")
    $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($sb.ToString())
    $Stream.Write($headerBytes, 0, $headerBytes.Length)
    if (-not $HeadOnly -and $Body.Length -gt 0) {
        $Stream.Write($Body, 0, $Body.Length)
    }
    $Stream.Flush()
}

$listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $Port)
$listener.Start()
$boundPort = ([System.Net.IPEndPoint]$listener.LocalEndpoint).Port
$deadline = if ($MaxSeconds -gt 0) { (Get-Date).AddSeconds($MaxSeconds) } else { [DateTime]::MaxValue }

if (-not [string]::IsNullOrWhiteSpace($ReadyFile)) {
    Set-Content -LiteralPath $ReadyFile -Value "$boundPort" -Encoding ASCII
}

Write-Host "LISTENING_PORT=$boundPort"
Write-Host "Serving '$RootFull' at http://127.0.0.1:$boundPort$Subpath/index.html"

try {
    while ((Get-Date) -lt $deadline) {
        if (-not $listener.Pending()) {
            Start-Sleep -Milliseconds 15
            continue
        }
        $client = $listener.AcceptTcpClient()
        try {
            $client.ReceiveTimeout = 5000
            $client.SendTimeout = 5000
            $stream = $client.GetStream()

            # Read HTTP request header block
            $buf = New-Object byte[] 8192
            $mem = New-Object System.IO.MemoryStream
            $headerText = ''
            while ($mem.Length -lt 65536) {
                $read = $stream.Read($buf, 0, $buf.Length)
                if ($read -le 0) { break }
                $mem.Write($buf, 0, $read)
                $headerText = [System.Text.Encoding]::ASCII.GetString($mem.ToArray())
                if ($headerText.Contains("`r`n`r`n")) { break }
            }
            if ([string]::IsNullOrWhiteSpace($headerText)) {
                $client.Close()
                continue
            }

            $lines = $headerText -split "`r`n"
            $reqLine = $lines[0]
            $parts = $reqLine -split ' '
            if ($parts.Count -lt 2) {
                $errBody = [System.Text.Encoding]::UTF8.GetBytes('400 Bad Request')
                Send-HttpResponse -Stream $stream -StatusCode 400 -StatusText 'Bad Request' -ContentType 'text/plain; charset=utf-8' -Body $errBody
                $client.Close()
                continue
            }

            $method = $parts[0].ToUpperInvariant()
            $rawTarget = $parts[1]
            if ($method -notin @('GET', 'HEAD')) {
                $errBody = [System.Text.Encoding]::UTF8.GetBytes('405 Method Not Allowed')
                Send-HttpResponse -Stream $stream -StatusCode 405 -StatusText 'Method Not Allowed' -ContentType 'text/plain; charset=utf-8' -Body $errBody
                $client.Close()
                continue
            }

            $headOnly = ($method -eq 'HEAD')
            $pathOnly = ($rawTarget -split '\?')[0]
            $decodedPath = [System.Uri]::UnescapeDataString($pathOnly)

            if ($decodedPath -ceq $Subpath) {
                $empty = [byte[]]@()
                Send-HttpResponse -Stream $stream -StatusCode 302 -StatusText 'Found' -ContentType 'text/plain; charset=utf-8' -Body $empty -HeadOnly $headOnly -ExtraHeaders @{ Location = "$Subpath/" }
                $client.Close()
                continue
            }

            $prefix = $Subpath + '/'
            if (-not $decodedPath.StartsWith($prefix, [System.StringComparison]::Ordinal)) {
                $notFound = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found (outside subpath $prefix): $decodedPath")
                Send-HttpResponse -Stream $stream -StatusCode 404 -StatusText 'Not Found' -ContentType 'text/plain; charset=utf-8' -Body $notFound -HeadOnly $headOnly
                $client.Close()
                continue
            }

            $rel = $decodedPath.Substring($prefix.Length)
            if ([string]::IsNullOrEmpty($rel) -or $rel.EndsWith('/')) {
                $rel = $rel + 'index.html'
            }
            $relWin = $rel.Replace('/', '\')
            $candidate = [System.IO.Path]::GetFullPath((Join-Path $RootFull $relWin))

            # Prevent path traversal outside RootFull
            if (-not $candidate.StartsWith($RootFull + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase)) {
                $forbidden = [System.Text.Encoding]::UTF8.GetBytes('403 Forbidden')
                Send-HttpResponse -Stream $stream -StatusCode 403 -StatusText 'Forbidden' -ContentType 'text/plain; charset=utf-8' -Body $forbidden -HeadOnly $headOnly
                $client.Close()
                continue
            }

            if (-not (Test-Path -LiteralPath $candidate -PathType Leaf)) {
                $notFound = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found: $decodedPath")
                Send-HttpResponse -Stream $stream -StatusCode 404 -StatusText 'Not Found' -ContentType 'text/plain; charset=utf-8' -Body $notFound -HeadOnly $headOnly
                $client.Close()
                continue
            }

            $ext = [System.IO.Path]::GetExtension($candidate).ToLowerInvariant()
            $mime = if ($MimeTypes.ContainsKey($ext)) { $MimeTypes[$ext] } else { 'application/octet-stream' }
            $bytes = [System.IO.File]::ReadAllBytes($candidate)
            Send-HttpResponse -Stream $stream -StatusCode 200 -StatusText 'OK' -ContentType $mime -Body $bytes -HeadOnly $headOnly
        } catch {
            # Ignore per-connection socket resets
        } finally {
            try { $client.Close() } catch {}
        }
    }
} finally {
    try { $listener.Stop() } catch {}
}
