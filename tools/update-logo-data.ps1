$root = Split-Path -Parent $PSScriptRoot
$svgPath = Join-Path $root 'assets\bug-witness-logo-light.svg'
$jsPath = Join-Path $root 'js\logo-data.js'

$svg = (Get-Content -Raw -Encoding UTF8 $svgPath).Trim()
$b64 = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($svg))

$content = "window.BW_LOGO_LIGHT_SVG = 'data:image/svg+xml;base64," + $b64 + "';`n"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($jsPath, $content, $utf8NoBom)
Write-Host "Updated $jsPath"
