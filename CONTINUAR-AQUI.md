# CONTINUAR AQUÍ — DictaVoz

> **Última actualización:** 8/12/2026 (`main` hasta `70f020c` — PR #88 unido; documentación reorganizada bajo **DictaVoz**, objetivo de **app móvil personal** formalizado en `M1`, y renombrado de 27 suites + CI en rama `chore/renombrar-pruebas-dictavoz`).  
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

- **Versión web actual (base funcional):** arquitectura modular sin bundler (`index.html` + `css/app.css` + `js/*.js`, CSP sin `'unsafe-inline'`), publicada en `https://ignabidon.github.io/notas-voz/` desde `main`.
- **Objetivo a mediano plazo (`M1`, 8/12/2026):** convertir esta base en una **aplicación personal instalada en Android** (Capacitor + APK propio, sin depender de la web ni de internet) y **resolver el almacenamiento amplio directamente en la app móvil** (en lugar de ejecutar la migración `T` en el navegador).

> **Uso experimental:** no usar con datos reales de pacientes hasta completar la validación física en el Motorola G56 5G (ver [SEGURIDAD.md](SEGURIDAD.md)).

---

## Qué está en `main` (hasta `70f020c`, PR #88)

| Bloque funcional | Hitos / PR |
|---|---|
| Interfaz **Cuaderno de margen** (claro/nocturno), 4 pestañas (**Dictar · Cuadernos · Anonimizar · Ajustes**) y 7 subpantallas de Ajustes | #36, #41, #43, #48, #53, #67, #68, #69, #75, #76, #82 |
| Almacenamiento cifrado, biblioteca única de audio por nota (con y sin bóveda), reproductor compacto y espacio | E1 #45, E2 #50, E3 #55, #59, #60, #71 |
| Copias cifradas verificables (K1, formato 1 y 2) y restauración experimental (K2 vacía y reemplazo), capa única `vault.records` y formulario visible | K1 #51, K2 #61/#65, Capa #64, #73 |
| Whisper local rioplatense, diccionario de voseo, reintento «Transcribir audio» y acceso a anonimizar por nota | #74, #77, #79, #80, #82 |
| Higiene de repo/CI (`main` protegida `U11`), Fase 1 (C1–C5, A4–A8), Fase 2 (anonimización A1–A3, audio móvil/Whisper/UI), P6 (retiro de audio suelto y `lamejs`), modularización `css/`+`js/` con CSP sin `'unsafe-inline'`, y correcciones del paso 5 (teléfonos con comas/palabras, aviso al copiar y Deshacer persistente) | #83 (`dc61aef`), #84 (`11e7692`), #85 (`19d954a`), #86 (`a71cdcf`), #87 (`e15fd7f`), #88 (`70f020c`) |

---

## Trabajo en curso (8/12/2026)

- **PR de higiene y documentación (`chore/renombrar-pruebas-dictavoz`, base `70f020c`):** renombra con `git mv` las 5 suites Node (`tests/dictavoz-*.test.mjs`), las 22 suites Chrome (`tests/dictavoz-ui-*.mjs`) y el flujo `.github/workflows/dictavoz-ci.yml` conservando el check obligatorio `prueba-estatica` (`U11`), y sincroniza toda la documentación reorganizada bajo **DictaVoz** junto con [docs/HOJA-DE-RUTA-APP-MOVIL.md](docs/HOJA-DE-RUTA-APP-MOVIL.md) y [docs/PLAN-RENOMBRADO-PRUEBAS.md](docs/PLAN-RENOMBRADO-PRUEBAS.md). Se une con CI en verde según `W2`.

---

## Próximos pasos (en este orden)

1. **Re-probar el paso 5 en el Motorola G56 5G** (datos inventados, ver [docs/PRUEBA-CORTA-MOTOROLA.md](docs/PRUEBA-CORTA-MOTOROLA.md)), ya publicado desde `main` (`70f020c`).
2. **Iniciar la Fase 1 y Fase 2 de la app móvil personal** ([docs/HOJA-DE-RUTA-APP-MOVIL.md](docs/HOJA-DE-RUTA-APP-MOVIL.md)): independencia offline de Whisper (`U10`), proyecto Capacitor Android, almacenamiento propio amplio (resuelve `M1` sin migrar `localStorage` en web) y huella nativa (`BiometricPrompt` + Keystore).
3. **Implementar AO (originales recuperables cifrados)** ya sobre el almacenamiento propio de la app móvil (definir `Q2` antes).

---

## Estado de las pruebas (tres niveles, siempre separados)

- **Código guardado:** `main` en `70f020c` (PR #88, rama protegida con `prueba-estatica` obligatoria). Renombrado `dictavoz-*` y docs reorganizados en rama `chore/renombrar-pruebas-dictavoz`.
- **Pruebas técnicas:** **207 pruebas en Node** (5 suites `tests/dictavoz-*.test.mjs`) y **22 suites de Chrome** (`tests/dictavoz-ui-*.mjs`) en `.github/workflows/dictavoz-ci.yml`.
- **Probado físicamente en el Motorola G56 5G (Brave):**
  - **8/12/2026 (sobre `e15fd7f`):** carga modular en GitHub Pages bajo CSP sin `'unsafe-inline'`, modo nocturno + texto Grande, grabación/transcripción local con Whisper y reproductor móvil (reproducir, adelantar barra, pausar y reanudar).
  - **21/11/2026:** cerrar/reabrir, recuperar contraseña por código, descargar y verificar copia cifrada (10 cuadernos / 16 notas / 9 audios).
  - **Pendiente de validar en el Motorola:** re-prueba del paso 5 tras el fix, restauración K2 (opcional) y respuesta de almacenamiento persistente (opcional).

Bitácora técnica completa: [CAMBIOS.md](CAMBIOS.md).
