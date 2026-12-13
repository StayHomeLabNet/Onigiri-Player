#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p "require('./app/package.json').version")
electron=44.12.2
runtime_dir=${ONIGIRI_RUNTIME_DIR:-"${TMPDIR:-/tmp}/onigiri-electron-$electron"}
out=${ONIGIRI_DIST_DIR:-"$PWD/dist"}
mkdir -p "$runtime_dir" "$out"
out=$(cd "$out" && pwd)
source_dir="$PWD/app"
work=$(mktemp -d "${TMPDIR:-/tmp}/onigiri-build.XXXXXXXX")
trap 'rm -rf "$work"' EXIT

if [[ ! -f "$runtime_dir/SHASUMS256.txt" ]]; then
  curl -fLsS --retry 2 "https://github.com/electron/electron/releases/download/v$electron/SHASUMS256.txt" -o "$runtime_dir/SHASUMS256.txt"
fi

build_target() {
  local target=$1 os=${1%-*} arch=${1##*-} archive appdir plist checksum
  local electron_name="electron-v$electron-$target.zip"
  local target_dir="$work/$target"
  mkdir -p "$target_dir"
  if [[ ! -f "$runtime_dir/$target.zip" ]]; then
    curl -fLsS --retry 2 "https://github.com/electron/electron/releases/download/v$electron/$electron_name" -o "$runtime_dir/$target.zip"
  fi
  checksum=$(awk -v name="$electron_name" '$2==name || $2=="*"name {print $1}' "$runtime_dir/SHASUMS256.txt")
  [[ -n "$checksum" ]]
  printf '%s  %s\n' "$checksum" "$runtime_dir/$target.zip" | shasum -a 256 -c -
  ditto -x -k "$runtime_dir/$target.zip" "$target_dir"
  if [[ "$os" == darwin ]]; then
    appdir="$target_dir/Onigiri Player.app"
    mv "$target_dir/Electron.app" "$appdir"
    plist="$appdir/Contents/Info.plist"
    /usr/libexec/PlistBuddy -c 'Set :CFBundleName Onigiri Player' "$plist"
    /usr/libexec/PlistBuddy -c 'Set :CFBundleDisplayName Onigiri Player' "$plist"
    /usr/libexec/PlistBuddy -c 'Set :CFBundleIdentifier app.onigiri.player' "$plist"
    /usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $version" "$plist"
    /usr/libexec/PlistBuddy -c "Set :CFBundleVersion $version" "$plist"
    /usr/libexec/PlistBuddy -c 'Set :CFBundleIconFile onigiri.icns' "$plist"
    cp "$source_dir/icon.icns" "$appdir/Contents/Resources/onigiri.icns"
    ditto "$source_dir" "$appdir/Contents/Resources/app"
    for license in LICENSE LICENSES.chromium.html; do
      if [[ -f "$target_dir/$license" ]]; then cp "$target_dir/$license" "$appdir/Contents/Resources/$license"; fi
    done
    codesign --force --deep --sign - "$appdir"
    codesign --verify --deep --strict "$appdir"
    touch "$appdir"
    if [[ ${ONIGIRI_VERIFY:-0} == 1 ]]; then
      local host_arch=$arch
      [[ "$arch" != x64 ]] || host_arch=x86_64
      ONIGIRI_SMOKE=1 ONIGIRI_SMOKE_FILE="$ONIGIRI_SMOKE_FILE" arch "-$host_arch" "$appdir/Contents/MacOS/Electron"
    fi
    archive="$out/Onigiri-Player-$version-macOS-$arch.zip"
    ditto -c -k --keepParent "$appdir" "$archive"
    unzip -tq "$archive"
    local dmg_stage="$target_dir/dmg-stage"
    mkdir -p "$dmg_stage"
    ditto "$appdir" "$dmg_stage/Onigiri Player.app"
    ln -s /Applications "$dmg_stage/Applications"
    hdiutil create -volname "Onigiri Player $version" -srcfolder "$dmg_stage" -ov -format UDZO "$out/Onigiri-Player-$version-macOS-$arch.dmg" >/dev/null
    hdiutil verify "$out/Onigiri-Player-$version-macOS-$arch.dmg" >/dev/null
  elif [[ "$os" == win32 ]]; then
    mkdir "$target_dir/Onigiri Player"
    find "$target_dir" -mindepth 1 -maxdepth 1 ! -name 'Onigiri Player' -exec mv {} "$target_dir/Onigiri Player/" \;
    appdir="$target_dir/Onigiri Player"
    mv "$appdir/electron.exe" "$appdir/Onigiri Player.exe"
    if [[ ! -d "$runtime_dir/resedit/node_modules/resedit" ]]; then
      npm --prefix "$runtime_dir/resedit" install --no-save --silent resedit@2.0.3
    fi
    node -e '
const fs = require("fs");
(async () => {
  const ResEdit = await require(process.argv[1]).load();
  const exe = ResEdit.NtExecutable.from(fs.readFileSync(process.argv[2]));
  const res = ResEdit.NtExecutableResource.from(exe);
  const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(process.argv[3]));
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
    res.entries,
    1,
    1033,
    iconFile.icons.map(item => item.data)
  );
  res.outputResource(exe);
  fs.writeFileSync(process.argv[2], Buffer.from(exe.generate()));
})().catch(e => { console.error(e); process.exit(1); });
' "$runtime_dir/resedit/node_modules/resedit/cjs.cjs" "$appdir/Onigiri Player.exe" "$source_dir/icon.ico"
    ditto "$source_dir" "$appdir/resources/app"
    node scripts/windows-file-manifest.cjs "$appdir"
    archive="$out/Onigiri-Player-$version-Windows-$arch.zip"
    ditto -c -k --keepParent "$appdir" "$archive"
    unzip -tq "$archive"
    if command -v makensis >/dev/null 2>&1; then
      local nsi="$target_dir/installer.nsi"
      local setup="$out/Onigiri-Player-$version-Windows-$arch-Setup.exe"
      node scripts/nsis-uninstall-list.cjs "$appdir" > "$target_dir/uninstall-files.nsh"
      cat > "$nsi" <<NSI
Unicode True
Name "Onigiri Player $version"
OutFile "$setup"
Icon "$source_dir/icon.ico"
UninstallIcon "$source_dir/icon.ico"
InstallDir "\$LOCALAPPDATA\\Programs\\Onigiri Player"
RequestExecutionLevel user
SetCompressor /SOLID lzma
Page directory
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

Section "Install"
  FindFirst \$0 \$1 "\$INSTDIR\\*"
  IfErrors install_files
  check_directory:
    StrCmp \$1 "" directory_empty
    StrCmp \$1 "." next_entry
    StrCmp \$1 ".." next_entry
    FindClose \$0
    Abort "Choose an empty folder. If upgrading, use a new folder and back up any personal files in the old installation before removing it."
  next_entry:
    FindNext \$0 \$1
    IfErrors directory_empty
    Goto check_directory
  directory_empty:
    FindClose \$0
  install_files:
  SetOutPath "\$INSTDIR"
  File /r "$appdir\\*.*"
  WriteUninstaller "\$INSTDIR\\Uninstall.exe"
  CreateDirectory "\$SMPROGRAMS\\Onigiri Player"
  CreateShortCut "\$SMPROGRAMS\\Onigiri Player\\Onigiri Player.lnk" "\$INSTDIR\\Onigiri Player.exe" "" "\$INSTDIR\\resources\\app\\icon.ico" 0
  CreateShortCut "\$SMPROGRAMS\\Onigiri Player\\Uninstall.lnk" "\$INSTDIR\\Uninstall.exe"
  CreateShortCut "\$DESKTOP\\Onigiri Player.lnk" "\$INSTDIR\\Onigiri Player.exe" "" "\$INSTDIR\\resources\\app\\icon.ico" 0
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OnigiriPlayer" "DisplayName" "Onigiri Player"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OnigiriPlayer" "DisplayIcon" "\$INSTDIR\\resources\\app\\icon.ico"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OnigiriPlayer" "DisplayVersion" "$version"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OnigiriPlayer" "InstallLocation" "\$INSTDIR"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OnigiriPlayer" "Publisher" "StayHomeLabNet"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OnigiriPlayer" "UninstallString" '"\$INSTDIR\\Uninstall.exe"'
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

Section "Uninstall"
  Delete "\$DESKTOP\\Onigiri Player.lnk"
  Delete "\$SMPROGRAMS\\Onigiri Player\\Onigiri Player.lnk"
  Delete "\$SMPROGRAMS\\Onigiri Player\\Uninstall.lnk"
  RMDir "\$SMPROGRAMS\\Onigiri Player"
  !include "$target_dir/uninstall-files.nsh"
  Delete "\$INSTDIR\\Uninstall.exe"
  RMDir "\$INSTDIR"
  DeleteRegKey HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\OnigiriPlayer"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
NSI
      makensis -V2 "$nsi"
    fi
  else
    mkdir "$target_dir/Onigiri Player"
    find "$target_dir" -mindepth 1 -maxdepth 1 ! -name 'Onigiri Player' -exec mv {} "$target_dir/Onigiri Player/" \;
    appdir="$target_dir/Onigiri Player"
    mv "$appdir/electron" "$appdir/onigiri-player-bin"
    mkdir "$appdir/sandbox"
    mv "$appdir/chrome-sandbox" "$appdir/sandbox/chrome-sandbox"
    chmod 0755 "$appdir/sandbox/chrome-sandbox"
    cat > "$appdir/onigiri-player" <<LAUNCHER
#!/bin/sh
set -eu
app_dir=\$(CDPATH='' cd -- "\$(dirname -- "\$0")" && pwd)
helper=/usr/lib/onigiri-player/$electron/chrome-sandbox
if [ -x "\$helper" ]; then
  export CHROME_DEVEL_SANDBOX="\$helper"
fi
exec "\$app_dir/onigiri-player-bin" "\$@"
LAUNCHER
    chmod +x "$appdir/onigiri-player" "$appdir/onigiri-player-bin"
    ditto "$source_dir" "$appdir/resources/app"
    cat > "$appdir/onigiri-player.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Onigiri Player
Exec=onigiri-player %U
Icon=onigiri-player
Terminal=false
Categories=AudioVideo;Player;
DESKTOP
    archive="$out/Onigiri-Player-$version-Linux-$arch.tar.gz"
    tar -czf "$archive" -C "$target_dir" "Onigiri Player"
    tar -tzf "$archive" >/dev/null
  fi
}
if [[ $# == 0 ]]; then
  set -- darwin-arm64 darwin-x64 win32-x64 win32-arm64 linux-x64 linux-arm64
fi
for target in "$@"; do
  case "$target" in darwin-arm64|darwin-x64|win32-x64|win32-arm64|linux-x64|linux-arm64) build_target "$target" ;; *) exit 2 ;; esac
done
