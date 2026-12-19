#!/usr/bin/env bash
set -euo pipefail
# Only use a disposable CI emulator. This script clears app data on that emulator.
[[ "${GITHUB_ACTIONS:-}" == true ]]
P=ar.dictavoz.app.exp
RUN="$P.test/androidx.test.runner.AndroidJUnitRunner"
TEST="ar.dictavoz.app.PrivateStorageTest"
FIXTURE=$(base64 -w 0 tests/copia-formato-1.dictanota)
APK=$(find dist-apk -name 'DictaVoz-prueba-*.apk' -print -quit)
[[ -f "$APK" && -f dist-storage/previous.apk && -f dist-storage/instrumentation.apk ]]
run_case() {
  local phase=$1 copy=${2:-} output
  local -a fixture_args=()
  if [[ -n "$copy" ]]; then fixture_args=(-e copy "$copy"); fi
  output=$(adb shell am instrument -w -r -e class "$TEST" -e phase "$phase" "${fixture_args[@]}" "$RUN")
  printf '%s\n' "$output"
  if ! grep -q 'OK (1 test)' <<<"$output"; then
    echo "::error title=Falló la fase $phase::$(grep -v '^INSTRUMENTATION_STATUS' <<<"$output" | head -c 2500 | sed 's/%/%25/g' | awk '{printf "%s%%0A", $0}')"
    return 1
  fi
}
adb install -r dist-storage/previous.apk
adb install -r -t dist-storage/instrumentation.apk
run_case seed "$FIXTURE"
adb shell am force-stop "$P"
adb install -r "$APK"  # Same disposable test signature for both APKs; never clears data.
run_case backup
COPY=$(adb shell run-as "$P" cat files/android-test-copy.b64 | tr -d '\r\n')
[[ -n "$COPY" ]]
adb shell pm clear "$P" | grep -q '^Success'
run_case restore "$COPY"
adb shell am force-stop "$P"
run_case verify
run_case models
adb shell am force-stop "$P"
adb shell cmd connectivity airplane-mode enable
trap 'adb shell cmd connectivity airplane-mode disable' EXIT
run_case offline
adb shell am force-stop "$P"
run_case native
# Segundo plano (bloqueo, reproducción, grabación, proxy cerrado): parte de una app sin datos.
adb shell pm clear "$P" | grep -q '^Success'
source scripts/android-case.sh
run_instrumented "segundo plano (debug)" -e class ar.dictavoz.app.BackgroundTest
