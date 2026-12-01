param(
  [Parameter(Mandatory=$true)][int]$AppPid,
  [Parameter(Mandatory=$true)][string]$Archive,
  [Parameter(Mandatory=$true)][string]$Target,
  [Parameter(Mandatory=$true)][string]$Version,
  [Parameter(Mandatory=$true)][string]$Directory
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $env:TEMP
$Extracted = Join-Path $Directory 'extracted'
Expand-Archive -LiteralPath $Archive -DestinationPath $Extracted
$New = Join-Path $Extracted 'Onigiri Player'
$Old = Join-Path $Directory 'previous'
$Package = Get-Content -LiteralPath (Join-Path $New 'resources/app/package.json') -Raw | ConvertFrom-Json
if ($Package.name -ne 'onigiri-player' -or $Package.version -ne $Version) { throw 'Unexpected application package.' }
$ExeName = 'Onigiri Player.exe'
if (!(Test-Path -LiteralPath (Join-Path $New $ExeName) -PathType Leaf)) { throw 'Executable not found in the update.' }
if (Get-Process -Id $AppPid -ErrorAction SilentlyContinue) { Wait-Process -Id $AppPid -Timeout 60 }
for ($Attempt = 0; $Attempt -lt 15; $Attempt++) {
  try { Move-Item -LiteralPath $Target -Destination $Old; break }
  catch { if ($Attempt -eq 14) { throw }; Start-Sleep -Milliseconds 400 }
}
try {
  Move-Item -LiteralPath $New -Destination $Target
  Start-Process -FilePath (Join-Path $Target $ExeName) -WorkingDirectory $Target
} catch {
  if (Test-Path -LiteralPath $Target) { Move-Item -LiteralPath $Target -Destination (Join-Path $Directory 'failed') }
  Move-Item -LiteralPath $Old -Destination $Target
  Start-Process -FilePath (Join-Path $Target $ExeName) -WorkingDirectory $Target
  throw
}
Remove-Item -LiteralPath $Old,$Extracted,$Archive -Recurse -Force
