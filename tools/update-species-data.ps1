# Regenerates js/species-data.js from data/species.json.
# Run this every time you edit data/species.json, so the two files stay in sync.
# How to run: right click this file and choose "Run with PowerShell".

$root = Split-Path -Parent $PSScriptRoot
$jsonPath = Join-Path $root 'data\species.json'
$jsPath = Join-Path $root 'js\species-data.js'

$json = Get-Content -Raw -Encoding UTF8 $jsonPath
# Check that the JSON is valid before writing anything.
$null = $json | ConvertFrom-Json

$header = @"
// GENERATED FILE. Do not edit by hand.
// Source: data/species.json. Regenerate with tools/update-species-data.ps1
window.BW_SPECIES_DATA =
"@

$content = $header + ' ' + $json.Trim() + ";`n"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($jsPath, $content, $utf8NoBom)
Write-Host "Updated $jsPath"
