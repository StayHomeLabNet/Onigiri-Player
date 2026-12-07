param([string]$Repository,[string]$Root,[switch]$FailStart,[switch]$Setup)
$ErrorActionPreference = 'Stop'
Import-Module Microsoft.PowerShell.Archive
$env:TEMP = $Root
$env:SystemRoot = Join-Path $Root 'system'
$env:ONIGIRI_TEST_PROGRAMS = Join-Path $Root 'programs'
$env:ONIGIRI_TEST_DESKTOP = Join-Path $Root 'desktop'
$Target = Join-Path $Root 'Onigiri Player'
$Directory = Join-Path $Root 'update'
$Archive = Join-Path $Root 'new.zip'
$Version = (Get-Content -LiteralPath (Join-Path $Repository 'app/package.json') -Raw | ConvertFrom-Json).version
$script:Registration = @{DisplayVersion='1.0.0';InstallLocation=$Target;UninstallString='old-uninstaller'}
$script:Links = @{}
$script:Launches = 0
function Get-ItemProperty { param($LiteralPath,$ErrorAction) if ($Setup) { return [pscustomobject]$script:Registration } }
function Set-ItemProperty { param($LiteralPath,$Name,$Value) $script:Registration[$Name]=$Value }
function Remove-ItemProperty { param($LiteralPath,$Name,$ErrorAction) $script:Registration.Remove($Name) }
function Remove-Item {
  param($LiteralPath,[switch]$Force,[switch]$Recurse)
  if ($LiteralPath -like 'HKCU:*') { $script:Registration.Clear(); return }
  Microsoft.PowerShell.Management\Remove-Item -LiteralPath $LiteralPath -Force:$Force -Recurse:$Recurse
}
function Get-Process { param($Id,$ErrorAction) return @() }
function Start-Process {
  param($FilePath,$WorkingDirectory)
  $script:Launches++
  if ($FailStart -and $script:Launches -eq 1) { throw 'Simulated launch failure' }
}
function New-Item {
  param($Path,$ItemType,[switch]$Force)
  if ($Path -like 'HKCU:*') { return }
  Microsoft.PowerShell.Management\New-Item -Path $Path -ItemType $ItemType -Force:$Force
}
function New-Object {
  param($ComObject,[Parameter(Position=0)]$TypeName,[object[]]$ArgumentList)
  if (!$ComObject) { return Microsoft.PowerShell.Utility\New-Object -TypeName $TypeName -ArgumentList $ArgumentList }
  $Shell = [pscustomobject]@{}
  $Shell | Add-Member ScriptMethod CreateShortcut {
    param($File)
    if ($script:Links.ContainsKey($File)) { return $script:Links[$File] }
    $Link = [pscustomobject]@{File=$File;TargetPath='';Arguments='';WorkingDirectory=''}
    $Link | Add-Member ScriptMethod Save { [IO.File]::WriteAllText($this.File,'test shortcut') }
    $script:Links[$File]=$Link
    return $Link
  }
  return $Shell
}
function TestScript($File) {
  $Source = Get-Content -LiteralPath $File -Raw
  $Tokens = $null; $Errors = $null
  [void][System.Management.Automation.Language.Parser]::ParseInput($Source,[ref]$Tokens,[ref]$Errors)
  if ($Errors.Count) { throw ($Errors | Out-String) }
  # Substitute only platform-specific shell locations, never filesystem actions.
  $Source = $Source.Replace("[Environment]::GetFolderPath('Programs')",'$env:ONIGIRI_TEST_PROGRAMS').Replace("[Environment]::GetFolderPath('Desktop')",'$env:ONIGIRI_TEST_DESKTOP')
  return [ScriptBlock]::Create($Source)
}
$Failed = $false
try {
  & (TestScript (Join-Path $Repository 'app/apply-update.ps1')) -AppPid 123456 -Archive $Archive -Target $Target -Version $Version -Directory $Directory | Out-Null
} catch {
  if (!$FailStart -or $_.Exception.Message -ne 'Simulated launch failure') { throw }
  $Failed = $true
}
if ($FailStart) {
  if (!$Failed -or !(Test-Path -LiteralPath (Join-Path $Target 'personal-model.bin'))) { throw 'Rollback did not restore personal files' }
  if ($script:Registration.DisplayVersion -ne '1.0.0') { throw 'Rollback did not restore registry version' }
} else {
  if (!(Test-Path -LiteralPath (Join-Path $Directory 'previous/personal-model.bin'))) { throw 'Update deleted personal files' }
  if (!(Test-Path -LiteralPath (Join-Path $Target 'new-library.dll'))) { throw 'Update did not install new files' }
  if ($Setup) {
    if ($script:Registration.DisplayVersion -ne $Version -or $script:Registration.UninstallString -notlike '*uninstall-windows.ps1*') { throw 'Setup registration was not updated' }
    [IO.File]::WriteAllText((Join-Path $Target 'keep-me.txt'),'personal file')
    $env:ONIGIRI_TEST_APP = Join-Path $Target 'resources/app'
    $Source = (Get-Content -LiteralPath (Join-Path $env:ONIGIRI_TEST_APP 'uninstall-windows.ps1') -Raw).Replace('$PSScriptRoot','$env:ONIGIRI_TEST_APP')
    $Source = $Source.Replace("[Environment]::GetFolderPath('Programs')",'$env:ONIGIRI_TEST_PROGRAMS').Replace("[Environment]::GetFolderPath('Desktop')",'$env:ONIGIRI_TEST_DESKTOP')
    & ([ScriptBlock]::Create($Source)) -Silent
    if (Test-Path -LiteralPath (Join-Path $Target 'new-library.dll')) { throw 'Uninstall left new shipped files behind' }
    if (!(Test-Path -LiteralPath (Join-Path $Target 'keep-me.txt'))) { throw 'Uninstall deleted a personal file' }
  }
}
'Windows update filesystem checks passed'
