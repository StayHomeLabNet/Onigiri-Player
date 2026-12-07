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
$Registry = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\OnigiriPlayer'
$Registration = Get-ItemProperty -LiteralPath $Registry -ErrorAction SilentlyContinue
$Setup = (Test-Path -LiteralPath (Join-Path $Target 'Uninstall.exe') -PathType Leaf) -or ($Registration.InstallLocation -eq $Target)
$UninstallLinkPath = $null
$Shell = $null
$OldLink = $null
if ($Setup) {
  $UninstallLinkPath = Join-Path ([Environment]::GetFolderPath('Programs')) 'Onigiri Player\Uninstall.lnk'
  if (!(Test-Path -LiteralPath (Join-Path $New 'installed-files.json') -PathType Leaf) -or
      !(Test-Path -LiteralPath (Join-Path $New 'resources\app\uninstall-windows.ps1') -PathType Leaf)) {
    throw 'This update does not contain safe Windows uninstall information.'
  }
  $Shell = New-Object -ComObject WScript.Shell
  if (Test-Path -LiteralPath $UninstallLinkPath) {
    $Link = $Shell.CreateShortcut($UninstallLinkPath)
    $OldLink = @{TargetPath=$Link.TargetPath; Arguments=$Link.Arguments; WorkingDirectory=$Link.WorkingDirectory}
  }
}
if (Get-Process -Id $AppPid -ErrorAction SilentlyContinue) { Wait-Process -Id $AppPid -Timeout 60 }
for ($Attempt = 0; $Attempt -lt 15; $Attempt++) {
  try { Move-Item -LiteralPath $Target -Destination $Old; break }
  catch { if ($Attempt -eq 14) { throw }; Start-Sleep -Milliseconds 400 }
}
try {
  Move-Item -LiteralPath $New -Destination $Target
  if ($Setup) {
    # Replace legacy uninstallers with a manifest-based remover for this ZIP.
    $PowerShell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $UninstallScript = Join-Path $Target 'resources\app\uninstall-windows.ps1'
    $Arguments = '-NoProfile -ExecutionPolicy Bypass -File "'+$UninstallScript+'"'
    New-Item -Path $Registry -Force | Out-Null
    Set-ItemProperty -LiteralPath $Registry -Name 'DisplayVersion' -Value $Version
    Set-ItemProperty -LiteralPath $Registry -Name 'InstallLocation' -Value $Target
    Set-ItemProperty -LiteralPath $Registry -Name 'UninstallString' -Value ('"'+$PowerShell+'" '+$Arguments)
    New-Item -ItemType Directory -Path ([IO.Path]::GetDirectoryName($UninstallLinkPath)) -Force | Out-Null
    $Link = $Shell.CreateShortcut($UninstallLinkPath)
    $Link.TargetPath = $PowerShell; $Link.Arguments = $Arguments; $Link.WorkingDirectory = $env:TEMP; $Link.Save()
  }
  Start-Process -FilePath (Join-Path $Target $ExeName) -WorkingDirectory $Target
} catch {
  if (Test-Path -LiteralPath $Target) { Move-Item -LiteralPath $Target -Destination (Join-Path $Directory 'failed') }
  Move-Item -LiteralPath $Old -Destination $Target
  if ($Setup) {
    foreach ($Name in @('DisplayVersion','InstallLocation','UninstallString')) {
      if ($Registration -and $Registration.PSObject.Properties[$Name]) { Set-ItemProperty -LiteralPath $Registry -Name $Name -Value $Registration.$Name }
      else { Remove-ItemProperty -LiteralPath $Registry -Name $Name -ErrorAction SilentlyContinue }
    }
    if ($OldLink) {
      $Link = $Shell.CreateShortcut($UninstallLinkPath)
      $Link.TargetPath = $OldLink.TargetPath; $Link.Arguments = $OldLink.Arguments; $Link.WorkingDirectory = $OldLink.WorkingDirectory; $Link.Save()
    } elseif (Test-Path -LiteralPath $UninstallLinkPath) { Remove-Item -LiteralPath $UninstallLinkPath }
  }
  Start-Process -FilePath (Join-Path $Target $ExeName) -WorkingDirectory $Target
  throw
}
# Keep the complete previous installation, including user-added files.
# A new executable starting does not prove that the updated app is healthy.
Write-Output "Previous installation and additional files preserved at: $Old"
Remove-Item -LiteralPath $Extracted,$Archive -Recurse -Force
