#!/bin/bash
# The real widget on a real (simulated) Home Screen: seeds the generated demo photos, marks
# them as favourites, adds the widget as a person would and keeps screenshots.
# Disposable hosted Mac only; it creates its own simulator and deletes it.
set -euo pipefail
test "${GITHUB_ACTIONS:-}" = true && test "${RUNNER_ENVIRONMENT:-}" = github-hosted || { echo 'hosted runner required'; exit 1; }
cd "$(dirname "$0")/../.."
out="$PWD/work/widget-probe"; mkdir -p "$out/Marker.app"
choice=$(xcrun simctl list -j | python3 -c '
import json,sys
d=json.load(sys.stdin); v=lambda r:tuple(int(x) for x in r["version"].split("."))
for r in sorted((r for r in d["runtimes"] if r.get("isAvailable") and "iOS" in r["name"]),key=v,reverse=True):
    for p in d["devices"].get(r["identifier"],[]):
        if p.get("isAvailable") and p["name"].startswith("iPhone") and "Duo" not in p["name"]:
            print(p["deviceTypeIdentifier"],r["identifier"],p["name"].replace(" ","_"),r["version"]); sys.exit()
sys.exit("no iPhone runtime")')
read -r type runtime name version <<< "$choice"
echo "Simulator: $name, iOS $version"
sim=$(xcrun simctl create "CocoWidget-$GITHUB_RUN_ID" "$type" "$runtime")
trap 'xcrun simctl shutdown "$sim" >/dev/null 2>&1 || true; xcrun simctl delete "$sim" >/dev/null 2>&1 || true' EXIT

# Signed ad hoc: the system does not load an unsigned extension.
xcodebuild -project mano/ios/App/App.xcodeproj -scheme ManoSmoke -configuration Release -sdk iphonesimulator \
  -destination "platform=iOS Simulator,id=$sim" -derivedDataPath "$out/DerivedData" ONLY_ACTIVE_ARCH=YES \
  CODE_SIGN_IDENTITY=- CODE_SIGNING_REQUIRED=NO CODE_SIGNING_ALLOWED=YES build-for-testing > "$out/build.log" 2>&1 \
  || { grep -E 'error:|warning: .*CocoWidget' "$out/build.log" | sort -u | head -40; tail -40 "$out/build.log"; exit 1; }
grep -E 'warning: ' "$out/build.log" | grep -E 'CocoWidget|PhotoLibrary' | sort -u | head -20 || true
app="$out/DerivedData/Build/Products/Release-iphonesimulator/App.app"
test -d "$app/PlugIns/CocoWidgetExtension.appex"

xcrun simctl boot "$sim"; xcrun simctl bootstatus "$sim" -b >/dev/null
for photo in k1-beach-dog k3-pier-friends k4-pasta k5-yard-dog-ball; do
  sips -s format jpeg "docs/apple-readiness/storefront/library/$photo.webp" --out "$out/Marker.app/$photo.jpg" >/dev/null
done

python3 - "$out/Marker.app/Info.plist" <<'PY'
import plistlib,sys
open(sys.argv[1],'wb').write(plistlib.dumps({'CFBundleIdentifier':'work.joaquin.coco.favoritemarker','CFBundleExecutable':'Marker','CFBundleName':'Marker',
  'CFBundlePackageType':'APPL','CFBundleShortVersionString':'1.0','CFBundleVersion':'1','LSRequiresIPhoneOS':True,'MinimumOSVersion':'17.0','UILaunchScreen':{},
  'CFBundleSupportedPlatforms':['iPhoneSimulator'],'UIDeviceFamily':[1],'NSPhotoLibraryUsageDescription':'Synthetic fixtures',
  'UIApplicationSceneManifest':{'UIApplicationSupportsMultipleScenes':False,'UISceneConfigurations':{'UIWindowSceneSessionRoleApplication':[
    {'UISceneConfigurationName':'Default','UISceneDelegateClassName':'MarkerSceneDelegate'}]}}}))
PY
xcrun --sdk iphonesimulator swiftc -swift-version 5 -parse-as-library -target "$(uname -m)-apple-ios17.0-simulator" \
  -sdk "$(xcrun --sdk iphonesimulator --show-sdk-path)" scripts/apple-fixtures/FavoriteMarker.swift -o "$out/Marker.app/Marker"
codesign --force --sign - "$out/Marker.app"
xcrun simctl install "$sim" "$out/Marker.app"
xcrun simctl privacy "$sim" grant photos work.joaquin.coco.favoritemarker
xcrun simctl launch --console "$sim" work.joaquin.coco.favoritemarker > "$out/marker.log" 2>&1 &
marker=$!
sleep 6
report="$(xcrun simctl get_app_container "$sim" work.joaquin.coco.favoritemarker data)/Documents/report.txt"
for _ in $(seq 150); do [ -s "$report" ] && break; sleep 1; done
cat "$out/marker.log"; grep '^PASS' "$report" || { xcrun simctl io "$sim" screenshot "$out/marker-failed.png" || true; xcrun simctl spawn "$sim" log show --last 3m --style compact --predicate 'process == "Marker"' | tail -30; exit 1; }
kill "$marker" 2>/dev/null || true

xcrun simctl install "$sim" "$app"
xcrun simctl privacy "$sim" grant photos work.joaquin.mano
# As on a phone: the app is opened once before its widget is added. The picture also shows it starts.
xcrun simctl launch "$sim" work.joaquin.mano
sleep 25
xcrun simctl io "$sim" screenshot "$out/app-first-launch.png" >/dev/null 2>&1 || true
xcrun simctl terminate "$sim" work.joaquin.mano   # fails if it had already closed by itself
status=0
TEST_RUNNER_COCO_WIDGET_PROBE=1 xcodebuild -project mano/ios/App/App.xcodeproj -scheme ManoSmoke -configuration Release \
  -destination "platform=iOS Simulator,id=$sim" -derivedDataPath "$out/DerivedData" -resultBundlePath "$out/result.xcresult" \
  -only-testing:ManoUITests/WidgetHomeTests test-without-building > "$out/test.log" 2>&1 || status=$?
grep -E 'COCOWASH_WIDGET|error:|Test Case' "$out/test.log" | head -40 || true
xcrun simctl io "$sim" screenshot "$out/final.png" >/dev/null 2>&1 || true
mkdir -p "$out/shots"; xcrun xcresulttool export attachments --path "$out/result.xcresult" --output-path "$out/shots" || true
xcrun simctl spawn "$sim" log show --last 6m --style compact --predicate 'process == "CocoWidgetExtension" OR (process == "tccd" AND composedMessage CONTAINS "work.joaquin.mano")' > "$out/widget.log" 2>&1 || true
exit "$status"
