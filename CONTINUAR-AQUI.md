# CONTINUAR AQUÍ — DictaVoz

> **Una sola página, un solo estado.** Quien cierra un hito **reescribe esta página** (sin apilar carteles arriba). Si algo de acá contradice al código de `main`, manda el código; si contradice a [docs/DECISIONES.md](docs/DECISIONES.md), manda ese registro.
> **Actualizado:** 29/12/2026 (`main` incluye hasta PR #124: motor «Al toque», Pedido A y Pedido B. Guía de revisión: [docs/REVISION-ANTIGRAVITY.md](docs/REVISION-ANTIGRAVITY.md)).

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

**DictaVoz** es una aplicación local que transcribe voz a texto en el dispositivo (motor **«Al toque»** en Android y Whisper local en web/Android), organiza notas en **cuadernos** con reproductor compacto por nota, ofrece anonimización asistida y protección cifrada opcional (contraseña, código de recuperación y huella) con copias verificables y restauración experimental.

- **Base compartida (`main`):** arquitectura modular sin bundler (`index.html` + `css/app.css` + `js/*.js` + `vendor/transformers/`), CSP sin `'unsafe-inline'` ni CDNs externos de scripts, publicada en `https://ignabidon.github.io/notas-voz/`.
- **App Android (`M1` + `M4`):** Capacitor Android (`android/`, `ar.dictavoz.app` / `ar.dictavoz.app.exp` / `ar.dictavoz.app.prueba`), compilación y firma permanente en GitHub Actions (`DictaVoz-CI-experimental-*`, primera referencia firmada APK 45), `allowBackup="false"`, R8 y solo `arm64-v8a`, motor **«Al toque»** (`tinyasr`, SHA-256 verificado) + corrector de voseo (`js/criollo.js`), Whisper **Base** incluido (SHA-256 verificado, 100 % offline) + **Tiny** y **Small** opcionales bajo demanda, e inferencia nativa con ONNX Runtime Android (`1.23.2`).

---

## Qué está en `main` hoy (29/12/2026)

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
| Audio flojo: realce de volumen (`boostQuiet`), nivelador previo (`makeLeveler`) y corte de reintento lento ante bucles nativos (`LoopException`) | #120 |
| APK más chico (~78,8 MB antes de Al toque; R8 y solo `arm64-v8a`), bloqueo al salir (`D14`), audio en segundo plano, aviso de micrófono silenciado y limpieza de seguridad | #121 |
| **Motor «Al toque»** (`tinyasr`, elegido de entrada en Android) + corrector de voseo (`js/criollo.js`), **Pedido A** («Audio natural» por defecto en Android, «Compatibilidad» escondida, cierre de hojas al tocar el fondo) y **Pedido B** (notificación `MediaStyle` con «Pausar» y «Detener» a la vista) | #124 (incluye #122 y #123) |

---

## Próximos pasos

1. **Fase 4 · Validación física integral en el Motorola G56 5G** (datos 100 % inventados, con el último APK firmado de `main`):
   - **Antes de actualizar:** exportar y verificar una copia cifrada; instalar encima **sin desinstalar** (no instalar versiones anteriores encima ni la variante HF independiente).
   - Comprobar: conservación de notas previas, ícono Monograma D + Onda en el inicio, **Al toque** en uso real (dictados largos de 10 y 30+ min, voz baja, pantalla apagada, modo avión, batería, voseo en citas con «tú», tamaño de APK ~114 MB), **Pedido A** («Audio natural» por defecto, «Compatibilidad» escondida, cierre de hojas), **Pedido B** (notificación `MediaStyle` con «Pausar» y «Detener»), Small en modo avión tras reiniciar, temas Fichas (claro) / Hilos (nocturno), plantillas clínicas, diccionario con confirmación (`U21`), huella nativa (`BiometricPrompt`), exportación directa SAF, original recuperable (`AO`), recuperación K2 y navegación Atrás.
2. **Decisiones pendientes de Ignacio:**
   - Licencia **GPL-3.0** (`tinyasr` y `js/criollo.js` en el repositorio público sin archivo `LICENSE`).
   - Firma fija (secreto en GitHub) para «DictaVoz Prueba» (evitar desinstalar entre pruebas).
   - Poda de ramas viejas absorbidas (`prueba/ajustes-y-medios`, `prueba/combinada`, `feat/seis-mejoras-moto`, `docs/mapa-de-ramas`).
3. **Mejoras visuales / documentación:** pantalla de inicio de Android (reemplazar `splash.png` por defecto de Capacitor por Monograma D + Onda en claro/nocturno), ilustraciones SVG de estados vacíos y capturas nuevas (con datos inventados) para manual y tutorial.
4. **Evaluar pase a canal estable (`ar.dictavoz.app`)** una vez cerrada la validación física en Motorola y los puntos abiertos de [SEGURIDAD.md](SEGURIDAD.md).

---

## Estado de las pruebas (tres niveles, siempre separados)

- **Código guardado:** `main` incluye todas las entregas hasta PR #124 (`9d4849e`; 0 issues abiertas, 0 PRs abiertos).
- **Pruebas técnicas:** **259/259 pruebas en Node** (**7 suites**: 6 en `npm test` —253/253— + `tests/dictavoz-android-apk.test.mjs` —6/6—), **27 suites de Chrome** en `dictavoz-ci.yml` (incluyendo accesibilidad, ajustes de audio y segundo plano), verificación en Firefox 162 sin violaciones de CSP, compilación del APK firmado y pruebas automáticas en emulador Android 15.
- **Probado físicamente en el Motorola G56 5G:**
  - **29/12/2026 («DictaVoz Prueba» 110):** **Al toque** probado por Ignacio en uso corto («mucho mejor que el otro»). Pendiente probar la combinación de `main` (Al toque + A + B) y dictados largos.
  - **14/12/2026 (APK 57):** grabación de 23 s con Base automático (ONNX 4 hilos) presentó comienzo inaudible → derivó en PR #109 (preparación diferida, **pendiente de re-validar en el teléfono**).
  - **13/12/2026 (APK 48):** confirmados descarga y uso de Small sin conexión tras reiniciar, navegación, bloqueo y conservación de notas (65 s en WASM 1 hilo: espera 119,29 s).
  - **12/12/2026 (APK `8d052c6`):** almacenamiento privado (Fase 2B), desbloqueo con **huella nativa (Fase 3A)** tras cerrar y reabrir, **Whisper Base 100 % offline en modo avión** (30 s con pausa → audio cifrado `96 KB` íntegro).
  - **8/12/2026 (Brave, sobre `e15fd7f`):** carga modular bajo CSP sin `'unsafe-inline'`, modo nocturno + texto Grande, grabación/transcripción local con Whisper y reproductor móvil.
  - **21/11/2026 (Brave):** cerrar/reabrir, recuperar contraseña por código, descargar y verificar copia cifrada.
  - **Pendiente de validar en el Motorola (Fase 4):** todo lo integrado en PRs #108–#124 (Al toque en uso largo, A, B, nivelador de voz baja, bloqueo al salir, motor ONNX nativo + captura diferida, ícono nuevo, Hilos y Fichas, plantillas, diccionario `U21`), más Fase 3B (exportación directa SAF), Fase 3C (`AO`) y recuperación K2.

Bitácora técnica completa: [CAMBIOS.md](CAMBIOS.md).
