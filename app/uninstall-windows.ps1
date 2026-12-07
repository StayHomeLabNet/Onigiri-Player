param([switch]$Silent)
$ErrorActionPreference = 'Stop'
$Target = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$ManifestPath = Join-Path $Target 'installed-files.json'
$Shell = New-Object -ComObject WScript.Shell
try {
  if (!$Silent -and $Shell.Popup('Uninstall Onigiri Player? Additional files will be kept.',0,'Onigiri Player',36) -ne 6) { exit 0 }
  $Package = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'package.json') -Raw | ConvertFrom-Json
  $Manifest = Get-Content -LiteralPath $ManifestPath -Raw | ConvertFrom-Json
  if ($Package.name -ne 'onigiri-player' -or $Manifest.app -ne 'onigiri-player') { throw 'Invalid installation.' }
  # Never follow junctions or symlinks, including ancestors of the installation.
  $Parent = Get-Item -LiteralPath $Target
  while ($null -ne $Parent) {
    if ($Parent.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Linked installation paths are not supported.' }
    $Parent = $Parent.Parent
  }
  if (Get-ChildItem -LiteralPath $Target -Recurse -Force | Where-Object { $_.Attributes -band [IO.FileAttributes]::ReparsePoint }) { throw 'Remove links from the installation before uninstalling.' }
  if (Get-Process | Where-Object { $_.Path -eq (Join-Path $Target 'Onigiri Player.exe') }) { throw 'Close Onigiri Player before uninstalling.' }
  $Directories = New-Object 'System.Collections.Generic.HashSet[string]'
  $Files = @($Manifest.files | ForEach-Object {
    if ($_ -isnot [string] -or $_ -match '(^[/\\]|[:]|(^|[/\\])\.\.?([/\\]|$))') { throw 'Invalid installed file path.' }
    $File = [IO.Path]::GetFullPath((Join-Path $Target $_))
    if (!$File.StartsWith($Target+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) { throw 'Installed file is outside the application.' }
    $Directory = [IO.Path]::GetDirectoryName($File)
    while ($Directory -ne $Target) { [void]$Directories.Add($Directory); $Directory = [IO.Path]::GetDirectoryName($Directory) }
    $File
  })
  Set-Location -LiteralPath $env:TEMP
  foreach ($File in $Files) {
    if (Test-Path -LiteralPath $File -PathType Leaf) { Remove-Item -LiteralPath $File -Force }
  }
  foreach ($Directory in ($Directories | Sort-Object Length -Descending)) {
    if ((Test-Path -LiteralPath $Directory) -and !(Get-ChildItem -LiteralPath $Directory -Force)) { Remove-Item -LiteralPath $Directory }
  }
  $Registry = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\OnigiriPlayer'
  if ((Get-ItemProperty -LiteralPath $Registry -ErrorAction SilentlyContinue).InstallLocation -eq $Target) {
    foreach ($Shortcut in @((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Onigiri Player.lnk'),
      (Join-Path ([Environment]::GetFolderPath('Programs')) 'Onigiri Player\Onigiri Player.lnk'),
      (Join-Path ([Environment]::GetFolderPath('Programs')) 'Onigiri Player\Uninstall.lnk'))) {
      if (Test-Path -LiteralPath $Shortcut) {
        $Link = $Shell.CreateShortcut($Shortcut)
        if ($Link.TargetPath -eq (Join-Path $Target 'Onigiri Player.exe') -or $Link.Arguments.Contains('"'+(Join-Path $PSScriptRoot 'uninstall-windows.ps1')+'"')) { Remove-Item -LiteralPath $Shortcut }
      }
    }
    Remove-Item -LiteralPath $Registry
  }
  if (!(Get-ChildItem -LiteralPath $Target -Force)) { Remove-Item -LiteralPath $Target }
} catch {
  if (!$Silent) { [void]$Shell.Popup($_.Exception.Message,0,'Onigiri Player',16) }
  throw
}
