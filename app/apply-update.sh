#!/bin/sh
set -eu
pid=$1
archive=$2
target=$3
version=$4
work=$5
new="$work/extracted/Onigiri Player.app"
old="$work/previous.app"
/usr/bin/ditto -x -k "$archive" "$work/extracted"
/usr/bin/codesign --verify --deep --strict "$new"
plist="$new/Contents/Info.plist"
test "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$plist")" = app.onigiri.player
test "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$plist")" = "$version"
attempt=0
while kill -0 "$pid" 2>/dev/null; do
  attempt=$((attempt+1))
  test "$attempt" -le 240
  /bin/sleep .25
done
/bin/mv "$target" "$old"
if /bin/mv "$new" "$target" && /usr/bin/open -n "$target"; then
  cd /
  /bin/rm -rf "$work"
else
  if test -d "$target"; then /bin/mv "$target" "$work/failed.app"; fi
  /bin/mv "$old" "$target"
  /usr/bin/open -n "$target"
  exit 1
fi
