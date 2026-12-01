#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p "require('./app/package.json').version")
runtime_dir=${ONIGIRI_RUNTIME_DIR:-"${TMPDIR:-/tmp}/onigiri-electron-45.5.0"}
electron=45.5.0
mkdir -p "$runtime_dir" dist
out="$PWD/dist"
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
    if [[ ${ONIGIRI_VERIFY:-0} == 1 ]]; then
      local host_arch=$arch
      [[ "$arch" != x64 ]] || host_arch=x86_64
      ONIGIRI_SMOKE=1 ONIGIRI_SMOKE_FILE="$ONIGIRI_SMOKE_FILE" arch "-$host_arch" "$appdir/Contents/MacOS/Electron"
    fi
    archive="$out/Onigiri-Player-$version-macOS-$arch.zip"
    ditto -c -k --keepParent "$appdir" "$archive"
  else
    mkdir "$target_dir/Onigiri Player"
    find "$target_dir" -mindepth 1 -maxdepth 1 ! -name 'Onigiri Player' -exec mv {} "$target_dir/Onigiri Player/" \;
    appdir="$target_dir/Onigiri Player"
    mv "$appdir/electron.exe" "$appdir/Onigiri Player.exe"
    ditto "$source_dir" "$appdir/resources/app"
    archive="$out/Onigiri-Player-$version-Windows-$arch.zip"
    ditto -c -k --keepParent "$appdir" "$archive"
  fi
  unzip -tq "$archive"
}
if [[ $# == 0 ]]; then
  set -- darwin-arm64 darwin-x64 win32-x64 win32-arm64
fi
for target in "$@"; do
  case "$target" in darwin-arm64|darwin-x64|win32-x64|win32-arm64) build_target "$target" ;; *) exit 2 ;; esac
done
