#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$(realpath "$0")")/.."
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}
signing=${MASHKANTA_SIGNING_DIR:?Set MASHKANTA_SIGNING_DIR to the private signing directory}
output=${1:-dist-android/Mashkanta-PRO.apk}
tools="$sdk/build-tools/35.0.0"

if [[ ! -x "$tools/apksigner" || ! -x "$tools/zipalign" ]]; then
  echo "Install Android SDK Build-Tools 35.0.0 and set ANDROID_HOME." >&2
  exit 1
fi
if [[ ! -r "$signing/release.p12" || ! -r "$signing/store-password" ]]; then
  echo "The existing release key and password file are required for an in-place update." >&2
  exit 1
fi

npm run build
npx cap sync android
(cd android && ./gradlew --max-workers 3 --no-daemon :app:assembleRelease)
mkdir -p "$(dirname "$output")"
work_dir=$(mktemp -d)
trap 'rm -rf "$work_dir"' EXIT

unsigned=android/app/build/outputs/apk/release/app-release-unsigned.apk
"$tools/zipalign" -P 16 4 "$unsigned" "$work_dir/aligned.apk"
"$tools/apksigner" sign --ks "$signing/release.p12" --ks-key-alias mashkanta-release \
  --ks-pass "file:$signing/store-password" --out "$work_dir/signed.apk" "$work_dir/aligned.apk"
"$tools/apksigner" verify --verbose --print-certs "$work_dir/signed.apk"
mv "$work_dir/signed.apk" "$output"
sha256sum "$output"
