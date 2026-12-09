#!/usr/bin/env bash
set -euo pipefail

APK=$(ls dist-apk/*.apk | head -n 1)
if [ -z "$APK" ]; then
  echo "ERROR: No se encontró ningún APK en dist-apk/"
  exit 1
fi

echo "Instalando $APK..."
adb logcat -c
adb install -r "$APK"
adb shell am start -W -n ar.dictavoz.app.exp/ar.dictavoz.app.MainActivity || true
sleep 8

PID=$(adb shell pidof ar.dictavoz.app.exp || true)
echo "PID tras 8s: [$PID]"
echo "=== LOGCAT (AndroidRuntime / Capacitor / chromium / ActivityManager) ==="
adb logcat -d -v time AndroidRuntime:E Capacitor:V chromium:V ActivityManager:W *:F | tail -n 180 || true

if [ -z "$PID" ]; then
  echo "ERROR: La app ar.dictavoz.app.exp se cerró tras iniciar."
  exit 1
fi
echo "OK: ar.dictavoz.app.exp sigue ejecutándose (PID=$PID)."
