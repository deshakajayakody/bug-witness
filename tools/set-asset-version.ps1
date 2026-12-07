# Adds a fresh version number to every CSS and JavaScript link in the HTML pages,
# for example js/app.js?v=202612071530, so browsers load the new files after an update
# instead of old copies they have kept (the web host lets browsers keep them for 7 days).
# Run this after changing any file in css/ or js/, before committing.
# How to run: right click this file and choose "Run with PowerShell".

$root = Split-Path -Parent $PSScriptRoot
$stamp = Get-Date -Format 'yyyyMMddHHmm'
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$pattern = '(?<attr>(?:href|src)=")(?<path>(?:css|js)/[^"?]+)(?:\?v=[^"]*)?"'

Get-ChildItem -Path $root -Filter *.html | ForEach-Object {
  $text = [System.IO.File]::ReadAllText($_.FullName)
  $new = [regex]::Replace($text, $pattern, { param($m) $m.Groups['attr'].Value + $m.Groups['path'].Value + '?v=' + $stamp + '"' })
  if ($new -ne $text) {
    [System.IO.File]::WriteAllText($_.FullName, $new, $utf8NoBom)
    Write-Host "Updated $($_.Name)"
  }
}
Write-Host "Version stamp: $stamp"
