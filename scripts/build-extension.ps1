param(
  [string]$OutputDirectory = (Join-Path (Split-Path -Parent $PSScriptRoot) 'dist')
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$source = Join-Path $projectRoot 'chrome-extension'
$stage = Join-Path $OutputDirectory 'gemhud-chrome-extension'
$manifest = Get-Content -LiteralPath (Join-Path $source 'manifest.json') -Raw | ConvertFrom-Json
$zip = Join-Path $OutputDirectory "gemhud-chrome-extension-$($manifest.version).zip"

Push-Location $projectRoot
try {
  npm test
  if ($LASTEXITCODE) { throw "extension tests failed: $LASTEXITCODE" }
} finally {
  Pop-Location
}

if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
if (Test-Path -LiteralPath $zip) { Remove-Item -LiteralPath $zip -Force }
New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
Copy-Item -LiteralPath $source -Destination $stage -Recurse
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip -CompressionLevel Optimal

[pscustomobject]@{
  Version = $manifest.version
  LoadUnpacked = $stage
  StoreZip = $zip
} | Format-List
