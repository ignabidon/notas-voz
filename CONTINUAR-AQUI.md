# CONTINUAR AQUÍ — DictaVoz

> **Última actualización:** 8/12/2026 (`main` hasta `bdfc6bc`, PR #89 unido; **PR 1 de la migración Android (`feat/whisper-local-offline`, `U10` / `M4`)** implementado con Whisper + ONNX WASM empaquetados localmente en `vendor/transformers/` y retiro definitivo de `cdn.jsdelivr.net` de la CSP).  
> **Una sola página, un solo estado.** Quien cierra un hito **reescribe esta página** (sin apilar carteles arriba). Si algo de acá contradice al código de `main`, manda el código; si contradice a [docs/DECISIONES.md](docs/DECISIONES.md), manda ese registro.

---

## Mapa rápido de documentación

- Índice y tabla de identificadores heredados: [docs/INDICE.md](docs/INDICE.md)
- Decisiones de Ignacio: [docs/DECISIONES.md](docs/DECISIONES.md)
- Reglas permanentes y seguridad: [AGENTS.md](AGENTS.md) · [SEGURIDAD.md](SEGURIDAD.md)
- **Hoja de ruta a la app móvil personal (Android):** [docs/HOJA-DE-RUTA-APP-MOVIL.md](docs/HOJA-DE-RUTA-APP-MOVIL.md)
- **Plan de renombrado unificado de pruebas y CI:** [docs/PLAN-RENOMBRADO-PRUEBAS.md](docs/PLAN-RENOMBRADO-PRUEBAS.md)
- Tablero histórico/técnico de almacenamiento cifrado: [docs/PLAN-ALMACENAMIENTO-CIFRADO.md](docs/PLAN-ALMACENAMIENTO-CIFRADO.md)
- Guía corta para pruebas en el Motorola: [docs/PRUEBA-CORTA-MOTOROLA.md](docs/PRUEBA-CORTA-MOTOROLA.md)

---

## Qué es DictaVoz hoy y hacia dónde va

**DictaVoz** es una aplicación local que transcribe voz a texto en el dispositivo con Whisper, organiza notas en **cuadernos** con reproductor compacto por nota, ofrece anonimización asistida y protección cifrada opcional (contraseña, código de recuperación y huella) con copias verificables y restauración experimental.

- **Versión web actual (base compartida):** arquitectura modular sin bundler (`index.html` + `css/app.css` + `js/*.js` + `vendor/transformers/`), CSP sin `'unsafe-inline'` ni CDNs externos de scripts, publicada en `https://ignabidon.github.io/notas-voz/` desde `main`.
- **Objetivo aprobado (`M1` + `M4`, 8/12/2026):** convertir esta misma base en una **aplicación personal instalada en Android** dentro del mismo repositorio (`Capacitor` + `APK` compilado en GitHub Actions, `allowBackup="false"`, Whisper **Base** incluido en el APK + **Tiny** y **Small** descargables permanentes offline, almacenamiento propio SQLite/archivos detrás de `vault.records` y huella nativa).

> **Uso experimental:** no usar con datos reales de pacientes hasta completar la validación física en el Motorola G56 5G (ver [SEGURIDAD.md](SEGURIDAD.md)).

---

## Qué está en `main` (hasta `bdfc6bc`, PR #89)

| Bloque funcional | Hitos / PR |
|---|---|
| Interfaz **Cuaderno de margen** (claro/nocturno), 4 pestañas (**Dictar · Cuadernos · Anonimizar · Ajustes**) y 7 subpantallas de Ajustes | #36, #41, #43, #48, #53, #67, #68, #69, #75, #76, #82 |
| Almacenamiento cifrado, biblioteca única de audio por nota (con y sin bóveda), reproductor compacto y espacio | E1 #45, E2 #50, E3 #55, #59, #60, #71 |
| Copias cifradas verificables (K1, formato 1 y 2) y restauración experimental (K2 vacía y reemplazo), capa única `vault.records` y formulario visible | K1 #51, K2 #61/#65, Capa #64, #73 |
| Whisper local rioplatense, diccionario de voseo, reintento «Transcribir audio» y acceso a anonimizar por nota | #74, #77, #79, #80, #82 |
| Higiene de repo/CI (`main` protegida `U11`), Fase 1 (C1–C5, A4–A8), Fase 2 (anonimización A1–A3, audio móvil/Whisper/UI), P6 (retiro de audio suelto y `lamejs`), modularización `css/`+`js/` con CSP sin `'unsafe-inline'`, fix paso 5 y renombrado integral `dictavoz-*` (`M3`) | #83 (`dc61aef`), #84 (`11e7692`), #85 (`19d954a`), #86 (`a71cdcf`), #87 (`e15fd7f`), #88 (`70f020c`), #89 (`bdfc6bc`) |

---

## Trabajo en curso (8/12/2026)

- **PR 1 de migración Android (`feat/whisper-local-offline`, base `bdfc6bc` · `U10` / `M4`):** empaqueta `@huggingface/transformers@3.8.1` y sus archivos ONNX WASM en `vendor/transformers/` con manifiesto `SHA256SUMS.json`, configura `wasmPaths` local en el Worker de `js/app.js`, elimina `cdn.jsdelivr.net` de la CSP (`script-src` y `worker-src` quedan con cero orígenes externos), suma verificación SHA-256 en Node (`208` pruebas) y prueba Chrome real `tests/dictavoz-ui-whisper-local.mjs` (`23` suites), y registra la decisión `M4` (plan de 4 PRs aprobado por Ignacio con revisión cruzada de ChatGPT). Se une con CI en verde según `W2`.

---

## Próximos pasos (orden aprobado en `M4`)

1. **PR 2 · Fase 2A (próximo):** crear el proyecto Capacitor Android en `android/` dentro de `ignabidon/notas-voz` (`allowBackup="false"`, exclusión de `docs/` y `tests/`, permisos de micrófono, modelo Base empaquetado en build con verificación SHA-256 + Tiny/Small descargables opcionales) y el flujo `.github/workflows/dictavoz-android-apk.yml` para generar el primer **APK experimental** e instalarlo temprano en el Motorola G56 5G (medir micrófono, pantalla apagada, rendimiento y modo avión).
2. **PR 3 · Fase 2B:** almacenamiento nativo propio (SQLite + archivos privados de audio, manteniendo AES-GCM) detrás de `vault.records`, más prueba temprana de copias cifradas, restauración y actualización del APK sin pérdida de datos.
3. **PR 4 · Fase 3:** biometría nativa (`BiometricPrompt` + Android Keystore), exportación directa al gestor de archivos y originales recuperables cifrados (`AO`, cerrando `Q2`).

---

## Estado de las pruebas (tres niveles, siempre separados)

- **Código guardado:** `main` en `bdfc6bc` (PR #89). PR 1 (`feat/whisper-local-offline`) con Whisper/WASM local en `vendor/transformers/` y CSP sin `cdn.jsdelivr.net`.
- **Pruebas técnicas:** **208 pruebas en Node** (5 suites `tests/dictavoz-*.test.mjs`, incluyendo verificación SHA-256 de `vendor/transformers/`) y **23 suites de Chrome** (`tests/dictavoz-ui-*.mjs`, incluyendo carga/compilación WASM local sin jsDelivr) en `.github/workflows/dictavoz-ci.yml`.
- **Probado físicamente en el Motorola G56 5G (Brave):**
  - **8/12/2026 (sobre `e15fd7f`):** carga modular en GitHub Pages bajo CSP sin `'unsafe-inline'`, modo nocturno + texto Grande, grabación/transcripción local con Whisper y reproductor móvil.
  - **21/11/2026:** cerrar/reabrir, recuperar contraseña por código, descargar y verificar copia cifrada (10 cuadernos / 16 notas / 9 audios).
  - **Pendiente de validar en el Motorola:** transcripción con Whisper local desde `vendor/transformers/`, re-prueba del paso 5 web, y pruebas físicas del primer APK Android (PR 2).

Bitácora técnica completa: [CAMBIOS.md](CAMBIOS.md).
