#!/usr/bin/env bash
# Corre las pruebas de emulador en orden. Si una falla, deja sus últimas líneas como anotación de Actions.
set -uo pipefail
[[ "${GITHUB_ACTIONS:-}" == true ]]
log=$(mktemp)
paso() {  # paso <nombre> <comando...>
  local name=$1
  shift
  echo "=== $name"
  if ! "$@" 2>&1 | tee "$log"; then
    local short
    short=$(grep -v -E '^INSTRUMENTATION_STATUS|^\s+at ' "$log" | tail -n 25 | tail -c 3000 | sed 's/%/%25/g' | awk '{printf "%s%%0A", $0}')
    echo "::error title=Falló: $name::$short"
    exit 1
  fi
  echo "::notice title=OK: $name::$name"
}
paso "almacenamiento y segundo plano (debug)" bash scripts/test-android-storage.sh
paso "arranque (debug)" bash scripts/test-android-startup.sh
adb uninstall ar.dictavoz.app.exp
paso "actualizar conservando una nota (debug)" python3 scripts/test-update.py dist-apk/DictaVoz-prueba-laboratorio.apk dist-apk/DictaVoz-prueba-laboratorio.apk ar.dictavoz.app.exp
paso "release R8 y arm64" bash scripts/test-android-release.sh
