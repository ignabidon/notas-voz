# CONTINUAR AQUÍ — DictaVoz

> **Última actualización:** 11/12/2026 (`main` en `fe4f21d`, PR #93 unido; PR #94, #95 y #96 abiertos). Foco actual: reducir y medir la espera desde Detener hasta texto completo.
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

## Qué está en `main` (hasta `fe4f21d`, PR #93)

| Bloque funcional | Hitos / PR |
|---|---|
| Interfaz **Cuaderno de margen** (claro/nocturno), 4 pestañas (**Dictar · Cuadernos · Anonimizar · Ajustes**) y 7 subpantallas de Ajustes | #36, #41, #43, #48, #53, #67, #68, #69, #75, #76, #82 |
| Almacenamiento cifrado, biblioteca única de audio por nota (con y sin bóveda), reproductor compacto y espacio | E1 #45, E2 #50, E3 #55, #59, #60, #71 |
| Copias cifradas verificables (K1, formato 1 y 2) y restauración experimental (K2 vacía y reemplazo), capa única `vault.records` y formulario visible | K1 #51, K2 #61/#65, Capa #64, #73 |
| Whisper local rioplatense, diccionario de voseo, reintento «Transcribir audio» y acceso a anonimizar por nota | #74, #77, #79, #80, #82 |
| Primer APK Capacitor con Base offline, correcciones de arranque y defensa ante cierre nativo WebView | #91, #92, #93 |
| Higiene de repo/CI (`main` protegida `U11`), Fase 1 (C1–C5, A4–A8), Fase 2 (A1–A3), P6 (retiro de audio suelto y `lamejs`), modularización + CSP sin `'unsafe-inline'`, fix paso 5, renombrado `dictavoz-*` (`M3`) y **Whisper/WASM local sin jsDelivr (`U10`)** | #83 (`dc61aef`), #84 (`11e7692`), #85 (`19d954a`), #86 (`a71cdcf`), #87 (`e15fd7f`), #88 (`70f020c`), #89 (`bdfc6bc`), #90 (`339637c`) |

---

## Trabajo en curso (11/12/2026)

- **PR [#94](https://github.com/ignabidon/notas-voz/pull/94), borrador:** almacenamiento privado Android, actualización y copias; no unido a `main`.
- **PR [#95](https://github.com/ignabidon/notas-voz/pull/95):** adelanta fragmentos durante pausas largas del dictado. CI web, APK y arranque de emulador en verde; sin medición física del tiempo final.
- **PR [#96](https://github.com/ignabidon/notas-voz/pull/96), rama `perf/preparacion-audio-transcripcion`:** elimina preparación redundante de PCM y agrega tiempos en el diagnóstico. No cambia los cortes del segmentador ni las ramas de #94/#95. Evidencia y prueba corta en [el tablero de rendimiento](docs/RENDIMIENTO-TRANSCRIPCION.md).

---

## Próximos pasos (orden aprobado en `M4`)

**Prioridad de esta tarea:** verificar las mejoras de transcripción y medir en Motorola con la misma configuración y audio inventado; separar tiempo de preparación, procesamiento y espera después de Detener. El orden de arquitectura `M4` sigue vigente:

1. **Probar físicamente el primer APK experimental en el Motorola G56 5G** (datos 100 % inventados): instalar el `.apk` generado por GitHub Actions, probar micrófono, transcripción en **modo avión** tras reiniciar el teléfono, pantalla apagada y tiempos reales.
2. **PR 3 · Fase 2B:** almacenamiento nativo propio (SQLite + archivos privados de audio, preservando el cifrado AES-GCM) detrás de `vault.records`, más prueba temprana de copias cifradas, restauración y actualización del APK sin pérdida de datos. *(Recomendado hacer revisión cruzada con ChatGPT en este PR por tocar cifrado/almacenamiento).*
3. **PR 4 · Fase 3:** biometría nativa (`BiometricPrompt` + Android Keystore), exportación directa al gestor de archivos y originales recuperables cifrados (`AO`, cerrando `Q2`).

---

## Estado de las pruebas (tres niveles, siempre separados)

- **Código guardado:** `main` en `fe4f21d` (PR #93); las mejoras de rendimiento están en ramas separadas.
- **Pruebas técnicas:** `main` y #95 tienen CI web y Android en verde. Esta rama pasa **213/213 pruebas Node** y agrega pruebas de PCM y espera a las suites existentes; resultados de Chrome/CI en el PR #96. La medición de preparación usa PCM sintético y no equivale a inferencia real en el teléfono.
- **Probado físicamente en el Motorola G56 5G:**
  - **8/12/2026 (Brave, sobre `e15fd7f`):** carga modular bajo CSP sin `'unsafe-inline'`, modo nocturno + texto Grande, grabación/transcripción local con Whisper y reproductor móvil.
  - **21/11/2026 (Brave):** cerrar/reabrir, recuperar contraseña por código, descargar y verificar copia cifrada.
  - **Pendiente de validar en el Motorola:** instalación y prueba del **primer APK experimental** (micrófono, modo avión con Whisper Base incluido, pantalla apagada y tiempos).

Bitácora técnica completa: [CAMBIOS.md](CAMBIOS.md).
