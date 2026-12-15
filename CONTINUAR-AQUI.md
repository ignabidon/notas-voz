# CONTINUAR AQUÍ — DictaVoz
## Hilos y Fichas · U22 · en revisión sobre APK 71

La APK 71 ya incluye #109 a #112. Esta rama incorpora Fichas en claro e Hilos en nocturno, junto con los paneles de Ajustes y Anonimizar. Conserva el canal habitual y el ícono D + onda. No instalar la variante HF independiente para probar esta actualización. Falta validar en Android y en el Motorola.

Pendiente en el Motorola, con datos inventados: exportar y verificar una copia cifrada **antes**; instalar encima sin desinstalar; comprobar que las notas anteriores siguen; ícono en el inicio; comienzo de la grabación; plantillas; modo oscuro; corregir una palabra, «Recordar» y revisar la lista en Ajustes. Detalle en [CAMBIOS.md](CAMBIOS.md) y decisión `U21`.

## 14/12/2026 · Android · Inicio de captura (PR #109)

ChatGPT · APK 57, prueba física en Motorola G56 5G: Base automático, cuatro hilos, grabación de 23 s, preparación 3,6 s, espera final 8,55 s; solo tres palabras y audio guardado con comienzo inaudible según Ignacio. No prueba una mejora válida de velocidad. En Android con motor nativo automático se difiere la preparación hasta el primer fragmento de voz (o Detener); se mantiene la fragmentación en vivo y el comportamiento web/Compatibilidad. Hipótesis de interferencia al iniciar, no causa confirmada. Sin cambios de almacenamiento, cifrado, filtros, permisos ni red. Pendiente CI y validación física.

## 13/12/2026 · Android · Procesamiento nativo de Whisper

Codex · La prueba física de la versión 48 confirmó descarga, reinicio y Small sin conexión, navegación, bloqueo y conservación de notas. Con 65 s de grabación la espera fue de 119,29 s en WASM con un hilo. No se midió una regresión con el mismo modelo.

En Automática se usa ONNX Runtime Android 1.23.2 con hasta cuatro hilos por operación y sin espera activa. Mantiene el Worker, la preparación del espectrograma y los modelos cuantizados existentes. El decodificador nativo en español usa selección voraz y caché de atención. El resultado puede diferir del motor anterior. Compatibilidad permite volver a WASM. Si falla el motor nativo se reintenta localmente con el mismo audio. No se cambian CSP, COOP/COEP, guardado ni cifrado.

La prueba del emulador exige reconocer voz sintética en español sin conexión con los tres modelos nativos. Para tiempos y resultado consultar Actions. La mejora de latencia y calidad en Motorola con el nuevo motor queda pendiente de validación física.

- **14/12/2026 · Ícono Android y web (Antigravity):** se reemplazó el ícono adaptativo, monocromo (Material You), todos los PNG legacy de `mipmap-*` (que conservaban el ícono por defecto de Capacitor) y el favicon web de `index.html` por el **Monograma D + Onda** en paleta nocturna (`#282229` / `#FAF0F1` / `#F0BDDA`). Pendiente de revisión visual en el launcher del Motorola G56 5G.


**Firma permanente tras el APK 39.** Ver [SEGURIDAD.md](SEGURIDAD.md) y la entrega dictavoz-apk-experimental de main. Cada versión posterior al primer APK permanente se prueba contra la anterior con una nota ficticia. La primera referencia firmada es el APK 45. No instalar versiones anteriores encima ni desinstalar para resolver incompatibilidad. El control de certificado usa apksig sobre el DER. Validación física pendiente.

## 13/12/2026 · Motorola G56 5G · experimental

ChatGPT implementó en `ed2052d` la corrección SHA-256 de quantize_config.json de Small, el progreso y confirmación sin conexión, Cuadernos, Atrás con guardado y bloqueo, contraste y formularios. Codex revisó sobre `ca64650`, amplió los errores de red y almacenamiento, protegió la salida durante el guardado de notas y agregó pruebas de navegación y descarga nativa con reapertura en modo avión.

- Laboratorio local inicial: 236 pruebas de Node y Motorola en Chrome con puente simulado. Consultar Actions para el resultado de apariencia, compilación y emulador API 35.
- Prueba física anterior del 13/12: Base, 38 s de audio, espera 19,57 s, CPU, 1 hilo, página sin aislamiento. COOP/COEP no garantizan aislamiento en WebView. La [API de AndroidX](https://developer.android.com/reference/androidx/webkit/Profile#setCrossOriginIsolatedAllowlist(java.util.Set)) permite relajar la garantía de separación de procesos. No se habilita. Evaluar inferencia nativa por separado.
- Hasta la versión 39 la firma experimental era efímera. Los certificados de 8d052c6 y ca64650 difieren. La prueba de migración usa una clave común dentro del trabajo. No desinstalar ni borrar datos. Hace falta la clave original para actualizar en el lugar.
- Pendiente en el Motorola con datos inventados: Small en modo avión tras reiniciar, barra en ambos temas, teclado, contraseña y huella, Cuadernos, salida, recuperación, copias y exportaciones.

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
- Rendimiento de transcripción y mediciones: [docs/RENDIMIENTO-TRANSCRIPCION.md](docs/RENDIMIENTO-TRANSCRIPCION.md)

---

## Qué es DictaVoz hoy y hacia dónde va

**DictaVoz** es una aplicación local que transcribe voz a texto en el dispositivo con Whisper, organiza notas en **cuadernos** con reproductor compacto por nota, ofrece anonimización asistida y protección cifrada opcional (contraseña, código de recuperación y huella) con copias verificables y restauración experimental.

- **Base compartida (`main`):** arquitectura modular sin bundler (`index.html` + `css/app.css` + `js/*.js` + `vendor/transformers/`), CSP sin `'unsafe-inline'` ni CDNs externos de scripts, publicada en `https://ignabidon.github.io/notas-voz/`.
- **App Android en curso (`M1` + `M4`, 8/12/2026):** Capacitor Android (`android/`, `ar.dictavoz.app` / `ar.dictavoz.app.exp`), compilación automática de `.apk` en GitHub Actions, `allowBackup="false"`, Whisper **Base** incluido en el APK (SHA-256 verificado, 100 % offline) + **Tiny** y **Small** opcionales bajo demanda.

> **Uso experimental:** no usar con datos reales de pacientes hasta completar la validación física en el Motorola G56 5G (ver [SEGURIDAD.md](SEGURIDAD.md)).

---

## Qué está en `main` (hasta Fase 3C · Fase 3 completa en código y CI)

| Bloque funcional | Hitos / PR |
|---|---|
| Interfaz **Cuaderno de margen** (claro/nocturno), 4 pestañas (**Dictar · Cuadernos · Anonimizar · Ajustes**) y 7 subpantallas de Ajustes | #36, #41, #43, #48, #53, #67, #68, #69, #75, #76, #82 |
| Almacenamiento cifrado, biblioteca única de audio por nota (con y sin bóveda), reproductor compacto y espacio | E1 #45, E2 #50, E3 #55, #59, #60, #71 |
| Copias cifradas verificables (K1, formato 1 y 2) y restauración experimental (K2 vacía y reemplazo), capa única `vault.records` y formulario visible | K1 #51, K2 #61/#65, Capa #64, #73 |
| Whisper local rioplatense, diccionario de voseo, reintento «Transcribir audio» y acceso a anonimizar por nota | #74, #77, #79, #80, #82 |
| Primer APK Capacitor con Base offline, correcciones de arranque y defensa ante cierre nativo WebView | #91, #92, #93 |
| Menor espera al transcribir: preparación de PCM sin remuestreo redundante, medición «Espera desde Detener hasta finalizar» y adelanto de tramos en pausas largas solo con Whisper libre | #96 (`aae3e6c`), #97 (`247209a`, reemplaza #95) |
| Android Fase 2B: almacenamiento privado nativo (SQLite + archivos privados en `noBackupFilesDir`, migración verificada con SHA-256, copias/restauración) | #94 (`f6bb3cd`) |
| Android Fase 3A: biometría nativa (`BiometricPrompt` + Android Keystore, cuarta envoltura `android` en bóveda) | #98 (`3d3748a`) |
| Android Fase 3B: exportación directa de `.dictanota`, `.txt` y Word con selector nativo (`ACTION_CREATE_DOCUMENT`, transmisión por bloques de 512 KiB) | #99 (`5657720`) |
| Fase 3C (`AO`): original recuperable cifrado (`D1`, `D3`, `D9`, `U8`, `Q2`), menú «Ver original» y selector de versión al exportar cuadernos | #100 (`bd43103`) |
| Android modelos offline opcionales (`M4`): descarga en 1 toque de Tiny/Small verificados por SHA-256 en `noBackupFilesDir`, guía Fase 4 y `docs/COORDINACION-IA.md` | `feat/modelos-offline-y-docs` |
| Higiene de repo/CI (`main` protegida `U11`), Fase 1 (C1–C5, A4–A8), Fase 2 (A1–A3), P6 (retiro de audio suelto y `lamejs`), modularización + CSP sin `'unsafe-inline'`, fix paso 5, renombrado `dictavoz-*` (`M3`) y **Whisper/WASM local sin jsDelivr (`U10`)** | #83 (`dc61aef`), #84 (`11e7692`), #85 (`19d954a`), #86 (`a71cdcf`), #87 (`e15fd7f`), #88 (`70f020c`), #89 (`bdfc6bc`), #90 (`339637c`) |

---

## Trabajo en curso (14/12/2026)

- **PR #111 (`feat/mejoras-ui-ux-plantillas-docs`, sin fusionar con `main`):** diseño visual, modo oscuro, accesibilidad, textos, organización de Cuadernos, 6 plantillas de notas clínicas y manuales. Claude le integró `main` (`719d854`), #109 y #110; el emblema es el **Monograma D + Onda** en Android, favicon, cabecera y `assets/`. Sin prueba física en el Motorola.
- **Fase 3 completa en código y CI:** 3A (huella nativa Keystore + `BiometricPrompt`), 3B (exportación directa SAF por bloques de 512 KiB) y 3C (original recuperable cifrado `AO`, cerrando `Q2`).
- **Siguiente etapa:** **Fase 4** (validación física en el Motorola G56 5G con datos 100 % inventados).

---

## Próximos pasos (orden aprobado en `M4`)

1. **Fase 4 · Validación física integral en el Motorola G56 5G** (datos 100 % inventados): instalar el APK con Fases 2B + 3A/3B/3C, probar huella nativa, guardado directo de copias `.dictanota`/`.txt`/Word, original recuperable cifrado (`AO`), modo avión tras reiniciar con Whisper Base, pantalla apagada y espera final después de Detener.
2. **Opcional · Coordinación multi-IA:** documentar `docs/COORDINACION-IA.md` si vuelve a trabajar otra IA en paralelo.

---

## Estado de las pruebas (tres niveles, siempre separados)

- **Código guardado:** `main` con #96 (`aae3e6c`), #97 (`247209a`), Fase 2B (#94, `f6bb3cd`), Fase 3A (#98, `3d3748a`), Fase 3B (#99, `5657720`), Fase 3C (#100, `bd43103`) y `feat/modelos-offline-y-docs` al unirse este PR.
- **Pruebas técnicas:** **236/236 pruebas en Node** (6 suites `tests/dictavoz-*.test.mjs`), **24 suites de Chrome previstas**, compilación del APK y pruebas en emulador Android 15 (arranque + actualización/migración/copia en `PrivateStorageTest`).
- **Probado físicamente en el Motorola G56 5G:**
  - **12/12/2026 (APK `8d052c6`):** almacenamiento privado (Fase 2B), desbloqueo con **huella nativa (Fase 3A)** tras cerrar y reabrir, **Whisper Base 100 % offline en modo avión** (30 s con pausa → audio cifrado `96 KB` íntegro, espera tras Detener `16,31 s` en 1 hilo).
  - **9/12/2026 (APK anterior):** instalación, arranque y uso básico confirmados por Ignacio.
  - **8/12/2026 (Brave, sobre `e15fd7f`):** carga modular bajo CSP sin `'unsafe-inline'`, modo nocturno + texto Grande, grabación/transcripción local con Whisper y reproductor móvil.
  - **21/11/2026 (Brave):** cerrar/reabrir, recuperar contraseña por código, descargar y verificar copia cifrada.
  - **Pendiente de validar en el Motorola (Fase 4):** nueva velocidad multi-hilo (4 hilos `COOP/COEP`), márgenes de barra superior, botón «Ver contraseña», Fase 3B (exportación directa), Fase 3C (original recuperable `AO`) y pantalla apagada.

Bitácora técnica completa: [CAMBIOS.md](CAMBIOS.md).
