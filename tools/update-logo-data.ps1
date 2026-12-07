# Regenerates js/logo-data.js from assets/bug-witness-logo-light.svg.
# The PDF report needs the logo as data inside a JavaScript file, because the app must
# work when index.html is opened directly from disk, where local files cannot be read.
# Run this whenever the logo file changes.
# How to run: right click this file and choose "Run with PowerShell".

$root = Split-Path -Parent $PSScriptRoot
$svgPath = Join-Path $root 'assets\bug-witness-logo-light.svg'
$jsPath = Join-Path $root 'js\logo-data.js'

$svg = (Get-Content -Raw -Encoding UTF8 $svgPath).Trim()
$b64 = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($svg))

$content = "// GENERATED FILE. Do not edit by hand.`n" +
  "// Source: assets/bug-witness-logo-light.svg. Regenerate with tools/update-logo-data.ps1`n" +
  "window.BW_LOGO_LIGHT_SVG = 'data:image/svg+xml;base64," + $b64 + "';`n"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($jsPath, $content, $utf8NoBom)
Write-Host "Updated $jsPath"
