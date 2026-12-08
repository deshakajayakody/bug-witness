$root = Split-Path -Parent $PSScriptRoot
$jsonPath = Join-Path $root 'data\species.json'
$jsPath = Join-Path $root 'js\species-data.js'

$json = Get-Content -Raw -Encoding UTF8 $jsonPath
$null = $json | ConvertFrom-Json

$header = @"
window.BW_SPECIES_DATA =
"@

$content = $header + ' ' + $json.Trim() + ";`n"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($jsPath, $content, $utf8NoBom)
Write-Host "Updated $jsPath"
