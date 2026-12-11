# CONTINUAR AQUÍ — DictaVoz

> **Última actualización:** 11/12/2026 (`main` con Fase 2B #94 en `f6bb3cd`, Fase 3A #98 en `3d3748a` y Fase 3B exportación directa al unirse este PR). Ignacio confirmó arranque y uso básico del APK anterior en el Motorola G56 5G; Fases 2B, 3A y 3B quedan pendientes de validación física.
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

## Qué está en `main` (hasta Fase 3B · exportación directa Android)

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
| Android Fase 3B: exportación directa de `.dictanota`, `.txt` y Word con selector nativo (`ACTION_CREATE_DOCUMENT`, transmisión por bloques de 512 KiB) | Fase 3B (`feat/android-exportacion-3b`) |
| Higiene de repo/CI (`main` protegida `U11`), Fase 1 (C1–C5, A4–A8), Fase 2 (A1–A3), P6 (retiro de audio suelto y `lamejs`), modularización + CSP sin `'unsafe-inline'`, fix paso 5, renombrado `dictavoz-*` (`M3`) y **Whisper/WASM local sin jsDelivr (`U10`)** | #83 (`dc61aef`), #84 (`11e7692`), #85 (`19d954a`), #86 (`a71cdcf`), #87 (`e15fd7f`), #88 (`70f020c`), #89 (`bdfc6bc`), #90 (`339637c`) |

---

## Trabajo en curso (11/12/2026)

- **Fase 3B (exportación directa Android):** `FileExporter.java` (`ACTION_CREATE_DOCUMENT` + bloques de 512 KiB + confirmación real de bytes) integrado en `download(file)` y K1/K2. Sigue **Fase 3C** (original recuperable cifrado `AO`, tras acordar `Q2`).

---

## Próximos pasos (orden aprobado en `M4`)

1. **Fase 3C · Original recuperable cifrado (`AO`, cerrando `Q2`):** guardar original cifrado al anonimizar (`D1`), recuperación desde la nota (`U8`), elección al exportar (`D9`) y flujo completo al quitar la protección (`D3`).
2. **Validación física en el Motorola G56 5G** (datos 100 % inventados): instalar el APK con Fases 2B, 3A y 3B, confirmar huella nativa, guardado de copias/exportaciones, modo avión tras reiniciar, pantalla apagada y tiempos reales.

---

## Estado de las pruebas (tres niveles, siempre separados)

- **Código guardado:** `main` con #96 (`aae3e6c`), #97 (`247209a`), Fase 2B (#94, `f6bb3cd`), Fase 3A (#98, `3d3748a`) y Fase 3B al unirse este PR.
- **Pruebas técnicas:** **231/231 pruebas en Node** (6 suites `tests/dictavoz-*.test.mjs`), **23 suites de Chrome**, compilación del APK y pruebas en emulador Android 15 (arranque + actualización/migración/copia en `PrivateStorageTest`).
- **Probado físicamente en el Motorola G56 5G:**
  - **8/12/2026 (Brave, sobre `e15fd7f`):** carga modular bajo CSP sin `'unsafe-inline'`, modo nocturno + texto Grande, grabación/transcripción local con Whisper y reproductor móvil.
  - **21/11/2026 (Brave):** cerrar/reabrir, recuperar contraseña por código, descargar y verificar copia cifrada.
  - **9/12/2026 (APK experimental anterior):** instalación, arranque y uso básico confirmados por Ignacio.
  - **Pendiente de validar en el Motorola:** Fase 2B (almacenamiento privado), Fase 3A (huella nativa), Fase 3B (exportación directa), modo avión tras reiniciar con Whisper Base, pantalla apagada y espera real después de Detener con #96/#97.

Bitácora técnica completa: [CAMBIOS.md](CAMBIOS.md).
