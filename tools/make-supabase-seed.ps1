# Writes supabase/02_seed_species.sql from data/species.json.
# The SQL loads every species into species_parameters as approved records.
# Species already in the table (same species and reference) are skipped.
# How to run: right click this file and choose "Run with PowerShell".

$root = Split-Path -Parent $PSScriptRoot
$jsonPath = Join-Path $root 'data\species.json'
$outPath = Join-Path $root 'supabase\02_seed_species.sql'

$data = Get-Content -Raw -Encoding UTF8 $jsonPath | ConvertFrom-Json
$inv = [System.Globalization.CultureInfo]::InvariantCulture

function Sql([string]$s) { "'" + $s.Replace("'", "''") + "'" }

$lines = @(
  '-- Bug Witness: load the current species into species_parameters as approved records.',
  '-- GENERATED from data/species.json by tools/make-supabase-seed.ps1. Do not edit by hand.',
  '-- Run 01_schema.sql first. Safe to run again: existing species are skipped.',
  '',
  'insert into public.species_parameters (species, family, reproduction, reference, method, stages, status)',
  'values'
)

$rows = @()
foreach ($sp in $data.species) {
  $stageJson = ($sp.stages | ForEach-Object {
    '{"stage": "' + $_.stage.Replace('"', '\"') + '", "D0": ' + ([double]$_.D0).ToString($inv) + ', "K": ' + ([double]$_.K).ToString($inv) + '}'
  }) -join ', '
  $rows += '  (' + (Sql $sp.species) + ', ' + (Sql $sp.family) + ', ' + (Sql $sp.reproduction) + ', ' +
    (Sql $sp.reference) + ', ' + (Sql $data.method) + ",`n   " + (Sql ('[' + $stageJson + ']')) + "::jsonb, 'approved')"
}
$lines += ($rows -join ",`n")
$lines += 'on conflict (species, reference) do nothing;'
$lines += ''
$lines += '-- Check: should list every species'
$lines += 'select species, family, reproduction, reference, jsonb_array_length(stages) as stages, status'
$lines += '  from public.species_parameters order by family, species;'

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($outPath, ($lines -join "`n") + "`n", $utf8NoBom)
Write-Host "Wrote $outPath"
