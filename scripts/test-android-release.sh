#!/usr/bin/env bash
# Prueba el APK release (R8) en un emulador desechable de CI. No usar en un teléfono: desinstala la app.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true ]]
source scripts/android-case.sh
P=ar.dictavoz.app.exp
[[ -f dist-release/entrega-arm64.apk && -f dist-release/r8-x86_64.apk && -f dist-release/r8-instrumentation.apk ]]

# 1) El APK que se entrega (solo arm64, R8) instala sobre el anterior, arranca y conserva una nota.
#    En el emulador x86_64 corre con traducción de arm64.
adb uninstall "$P" || true
adb logcat -c
if ! python3 scripts/test-update.py dist-release/r8-x86_64.apk dist-release/entrega-arm64.apk "$P"; then
  short=$(adb logcat -d -v brief AndroidRuntime:E Capacitor:E '*:F' | tail -n 30 | sed 's/%/%25/g' | awk '{printf "%s%%0A", $0}')
  echo "::error title=Falló el APK arm64::$short"
  exit 1
fi

# 2) El mismo código minificado, instrumentado: modelos, Whisper nativo y segundo plano.
adb uninstall "$P"
adb uninstall "$P.test" || true   # el paquete de pruebas del debug tiene otra firma
adb install dist-release/r8-x86_64.apk
adb install -t dist-release/r8-instrumentation.apk
run_instrumented "R8 modelos" -e class ar.dictavoz.app.PrivateStorageTest -e phase models
adb shell am force-stop "$P"
run_instrumented "R8 Whisper nativo" -e class ar.dictavoz.app.PrivateStorageTest -e phase native
adb shell pm clear "$P"
run_instrumented "R8 segundo plano" -e class ar.dictavoz.app.BackgroundTest
echo "::notice title=Release R8 en emulador::arm64 instala y conserva la nota · modelos, Whisper nativo y segundo plano OK"
