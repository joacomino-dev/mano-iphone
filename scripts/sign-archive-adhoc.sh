#!/bin/bash
# Gives an unsigned archive a provisional signature, without any certificate, so that the export can replace it
# with the App Store one. Signing the archive with Xcode instead asks Apple for a new development certificate on
# every fresh CI machine, and the account has a maximum (run 52611945794).
# What it is for: Google's frameworks arrive with Google's signature, whose requirement («signed by Google») the
# export keeps, and Apple refuses the upload; and the entitlements are only read from a signature.
# Usage: sign-archive-adhoc.sh <App.app inside the archive> <team-id> <folder with the .entitlements sources>
set -euo pipefail
app=$1 team=$2 sources=$3
[[ "$team" =~ ^[A-Z0-9]{10}$ ]] || { echo 'REFUSED: team id' >&2; exit 1; }
widget="$app/PlugIns/CocoWidgetExtension.appex"
test -d "$app" && test -d "$widget"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
entitlements() { # source, bundle id → what the app's own signature declares
  sed "s/[$](AppIdentifierPrefix)/$team./g" "$1" > "$work/$2.plist"
  /usr/libexec/PlistBuddy -c "Add :application-identifier string $team.$2" \
    -c "Add :com.apple.developer.team-identifier string $team" "$work/$2.plist"
  if grep -q '\$(' "$work/$2.plist"; then echo "REFUSED: unresolved variable in $1" >&2; exit 1; fi
}
entitlements "$sources/App/App.entitlements" work.joaquin.mano
entitlements "$sources/CocoWidget/CocoWidget.entitlements" work.joaquin.mano.widget
# Inside out: each signature seals the ones it contains.
for code in "$app"/Frameworks/*.framework "$app"/Frameworks/*.dylib; do
  [ -e "$code" ] || continue
  codesign --force --sign - --timestamp=none "$code"
done
codesign --force --sign - --timestamp=none --entitlements "$work/work.joaquin.mano.widget.plist" "$widget"
codesign --force --sign - --timestamp=none --entitlements "$work/work.joaquin.mano.plist" "$app"
codesign --verify --deep --strict "$app"
echo 'Archive signed provisionally: no certificate used'
