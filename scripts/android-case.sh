# Se incluye desde las pruebas de emulador. Ejecuta una prueba instrumentada y deja el fallo como
# anotación de Actions (visible sin descargar los registros).
run_instrumented() {  # run_instrumented <nombre> <argumentos de am instrument...>
  local name=$1 output
  shift
  output=$(adb shell am instrument -w -r "$@" ar.dictavoz.app.exp.test/androidx.test.runner.AndroidJUnitRunner)
  printf '%s\n' "$output"
  if ! grep -q 'OK (1 test)' <<<"$output"; then
    local short
    short=$(grep -v '^INSTRUMENTATION_STATUS' <<<"$output" | head -c 3000 | sed 's/%/%25/g' | awk '{printf "%s%%0A", $0}')
    echo "::error title=Falló $name::$short"
    return 1
  fi
}
