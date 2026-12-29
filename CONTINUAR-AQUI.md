# CONTINUAR AQUÍ — DictaVoz

> **Una sola página, un solo estado.** Quien cierra un hito **reescribe esta página** (sin apilar carteles arriba). Si algo de acá contradice al código de `main`, manda el código; si contradice a [docs/DECISIONES.md](docs/DECISIONES.md), manda ese registro.
> **Actualizado:** 18/12/2026 (`main` incluye `fix/volumen-bajo-y-reintento`, PR #120; en curso, sin unir: rama del Pedido A con micrófono por defecto en Android, «Compatibilidad» escondida y cierre de hojas al tocar el fondo).

> **Uso experimental:** **no usar con datos reales de pacientes** hasta completar la validación física en el Motorola G56 5G (ver [SEGURIDAD.md](SEGURIDAD.md)).

---

## Mapa rápido de documentación

- Índice y tabla de identificadores heredados: [docs/INDICE.md](docs/INDICE.md)
- Decisiones de Ignacio: [docs/DECISIONES.md](docs/DECISIONES.md)
- Reglas permanentes y seguridad: [AGENTS.md](AGENTS.md) · [SEGURIDAD.md](SEGURIDAD.md)
- **Hoja de ruta a la app móvil personal (Android):** [docs/HOJA-DE-RUTA-APP-MOVIL.md](docs/HOJA-DE-RUTA-APP-MOVIL.md)
- **Diseño visual vigente (no volver atrás):** [docs/diseno/HILOS-FICHAS.md](docs/diseno/HILOS-FICHAS.md) (**Hilos y Fichas `U22`** + **Monograma D + Onda**)
- Tablero histórico/técnico de almacenamiento cifrado: [docs/PLAN-ALMACENAMIENTO-CIFRADO.md](docs/PLAN-ALMACENAMIENTO-CIFRADO.md)
- Guía corta para pruebas en el Motorola: [docs/PRUEBA-CORTA-MOTOROLA.md](docs/PRUEBA-CORTA-MOTOROLA.md)
- Rendimiento de transcripción y mediciones: [docs/RENDIMIENTO-TRANSCRIPCION.md](docs/RENDIMIENTO-TRANSCRIPCION.md)
- Manual de usuario y tutorial rápido: [docs/MANUAL-USUARIO.md](docs/MANUAL-USUARIO.md) · [docs/TUTORIAL-RAPIDO.md](docs/TUTORIAL-RAPIDO.md)

---

## Qué es DictaVoz hoy y hacia dónde va

**DictaVoz** es una aplicación local que transcribe voz a texto en el dispositivo con Whisper, organiza notas en **cuadernos** con reproductor compacto por nota, ofrece anonimización asistida y protección cifrada opcional (contraseña, código de recuperación y huella) con copias verificables y restauración experimental.

- **Base compartida (`main`):** arquitectura modular sin bundler (`index.html` + `css/app.css` + `js/*.js` + `vendor/transformers/`), CSP sin `'unsafe-inline'` ni CDNs externos de scripts, publicada en `https://ignabidon.github.io/notas-voz/`.
- **App Android (`M1` + `M4`):** Capacitor Android (`android/`, `ar.dictavoz.app` / `ar.dictavoz.app.exp`), compilación y firma permanente en GitHub Actions (`DictaVoz-CI-experimental-*`, primera referencia firmada APK 45), `allowBackup="false"`, Whisper **Base** incluido en el APK (SHA-256 verificado, 100 % offline) + **Tiny** y **Small** opcionales bajo demanda, e inferencia nativa con ONNX Runtime Android (`1.23.2`).

---

## Qué está en `main` hoy (15/12/2026)

| Bloque funcional | Hitos / PR |
|---|---|
| Interfaz **Hilos y Fichas** (`U22`: Fichas en claro e Hilos en nocturno), 4 pestañas (**Dictar · Cuadernos · Anonimizar · Ajustes**), 7 subpantallas, plantillas clínicas, orden de cuadernos y accesibilidad | #111, #113 |
| Emblema **Monograma D + Onda** (ícono adaptativo Android, monocromo Material You, PNGs legacy, favicon y cabecera) | #110, #111 |
| Diccionario con confirmación (`U21`: «Recordar» / «No», lista editable, sin alterar sentido de palabras propias) | #112 |
| Almacenamiento cifrado, biblioteca única de audio por nota (con y sin bóveda), reproductor compacto y cierre de revisión independiente #63 (`copia2CheckInventory`, `finish(biblioteca)` obligatorio, `anIsPlainMeta` estricto y `anReviewOnOpen` alineado) | E1–E3, #59, #60, #71, cierre #63 |
| Copias cifradas verificables (K1, formato 1 y 2) y restauración experimental (K2 vacía y reemplazo), capa única `vault.records` | K1 #51, K2 #61/#65, Capa #64, #73 |
| Whisper local rioplatense sin jsDelivr (`U10`), menor espera PCM y reintento «Transcribir audio» | #74–#82, #90, #96, #97 |
| Android Fases 2A/2B/3A/3B/3C: almacenamiento privado SQLite/`noBackupFilesDir`, biometría `BiometricPrompt` + Keystore, exportación directa SAF (512 KiB), original recuperable cifrado (`AO`) y modelos Tiny/Small offline | #91–#94, #98–#101 |
| Android 15 + Motorola + motor nativo + hardening: fijación de `#vaultLock`, márgenes Android 15, botón «Ver contraseña», navegación Atrás, firma permanente, ONNX Runtime multihilo, inicio diferido, `FLAG_SECURE`, limpieza de buffers y concurrencia nativa | #102–#109, #115 |
| Anonimización mejorada (fechas habladas, DNI millones, correo dictado, partículas en apellidos, emparejamiento fonético, apodos rioplatenses, fixes CamelCase/falsos positivos) | #116 |
| Accesibilidad WCAG AA (0 violaciones axe-core en 49 combinaciones, menú `⋯` con teclado, WCAG 2.5.3 en «Ver contraseña»), mensajes de micrófono/audio en español y verificación CSP en Firefox 162 | #117, #118 |

---

## Rama pendiente de prueba: `feat/apk-audio-seguridad` (17/12/2026, **sin unir a `main`**)

APK de ~78,8 MB (antes 140,9 MB; R8 y solo `arm64-v8a`), bloqueo al salir, audio en segundo plano, aviso de micrófono silenciado y limpieza de seguridad (detalle en [CAMBIOS.md](CAMBIOS.md), D14 en [docs/DECISIONES.md](docs/DECISIONES.md)). Se prueba en el Motorola con **«DictaVoz Prueba»** (artefacto `probar-en-el-celular` de la compilación del APK), que se instala al lado de la app actual, **sin desinstalarla** y solo con datos inventados. **Falta la validación física de Ignacio y su OK para unir.**

## Rama pendiente de prueba: `feat/motor-al-toque` (28/12/2026, **sin unir a `main`**)

Motor **«Al toque»** (tinyasr de Telegram, el del prototipo B) y corrector de voseo dentro de la app Android, elegido de entrada; Whisper sigue disponible en Ajustes › Transcripción. APK **«DictaVoz Prueba» 110** (artefacto `DictaVoz-Prueba-110.apk`, sin .zip). En el emulador, la voz de prueba tardó 1,2 s con Al toque contra 4,1 s con Whisper Base. No incluye los Pedidos A y B (#122, #123). Licencia GPL-3.0 (ver SEGURIDAD.md). **Falta la prueba de Ignacio en el Motorola y su OK para unir.**

## Próximos pasos

1. **Fase 4 · Validación física integral en el Motorola G56 5G** (datos 100 % inventados, con el último APK firmado de `main`):
   - **Antes de actualizar:** exportar y verificar una copia cifrada; instalar encima **sin desinstalar** (no instalar versiones anteriores encima ni la variante HF independiente).
   - Comprobar: conservación de notas previas, ícono Monograma D + Onda en el inicio, comienzo de grabación con motor nativo ONNX (y opción Compatibilidad WASM), Small en modo avión tras reiniciar, temas Fichas (claro) / Hilos (nocturno), plantillas clínicas, diccionario con confirmación (`U21`: corregir una palabra, «Recordar» y revisar la lista en Ajustes), huella nativa (`BiometricPrompt`), exportación directa SAF, original recuperable (`AO`), pantalla apagada y navegación Atrás.
2. **Evaluar pase a canal estable (`ar.dictavoz.app`)** una vez cerrada la validación física en Motorola y los puntos abiertos de [SEGURIDAD.md](SEGURIDAD.md).

---

## Estado de las pruebas (tres niveles, siempre separados)

- **Código guardado:** `main` incluye todas las entregas hasta PR #118 (0 issues abiertas, 0 PRs abiertos).
- **Pruebas técnicas:** **248/248 pruebas en Node** (6 suites `tests/dictavoz-*.test.mjs`), **25 suites de Chrome** en `dictavoz-ci.yml` (incluyendo sección completa de accesibilidad), verificación en Firefox 162 sin violaciones de CSP, compilación del APK firmado y pruebas automáticas en emulador Android 15.
- **Probado físicamente en el Motorola G56 5G:**
  - **14/12/2026 (APK 57):** grabación de 23 s con Base automático (ONNX 4 hilos) presentó comienzo inaudible → derivó en PR #109 (preparación diferida, **pendiente de re-validar en el teléfono**).
  - **13/12/2026 (APK 48):** confirmados descarga y uso de Small sin conexión tras reiniciar, navegación, bloqueo y conservación de notas (65 s en WASM 1 hilo: espera 119,29 s).
  - **12/12/2026 (APK `8d052c6`):** almacenamiento privado (Fase 2B), desbloqueo con **huella nativa (Fase 3A)** tras cerrar y reabrir, **Whisper Base 100 % offline en modo avión** (30 s con pausa → audio cifrado `96 KB` íntegro).
  - **8/12/2026 (Brave, sobre `e15fd7f`):** carga modular bajo CSP sin `'unsafe-inline'`, modo nocturno + texto Grande, grabación/transcripción local con Whisper y reproductor móvil.
  - **21/11/2026 (Brave):** cerrar/reabrir, recuperar contraseña por código, descargar y verificar copia cifrada.
  - **Pendiente de validar en el Motorola (Fase 4):** todo lo integrado en PRs #108–#113 (motor ONNX nativo + captura diferida, ícono nuevo, Hilos y Fichas, plantillas, diccionario `U21`), más Fase 3B (exportación directa SAF), Fase 3C (`AO`), recuperación K2 y pantalla apagada.

Bitácora técnica completa: [CAMBIOS.md](CAMBIOS.md).
