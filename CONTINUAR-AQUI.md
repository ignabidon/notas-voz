# CONTINUAR AQUÍ — DictaVoz

> **Última actualización:** 8/12/2026 (PR #83, #84/Fase 1, #85/Fase 2 y #86/P6 unidos a `main`; **Punto 3 — limpieza de CSS muerto, modularización `css/`+`js/` y CSP sin `'unsafe-inline'`** en rama `refactor/modularizar-css-js-csp`).  
> **Una sola página, un solo estado.** Quien termina un paso **reescribe esta página** (no apila carteles arriba) y archiva la versión anterior en `docs/historial/`. Si algo de acá contradice al código de `main`, vale el código; si contradice a `docs/DECISIONES.md`, vale ese registro.

## Cómo está organizada la documentación

- Mapa completo y jerarquía: [docs/INDICE.md](docs/INDICE.md)
- Decisiones de Ignacio: [docs/DECISIONES.md](docs/DECISIONES.md)
- Reglas permanentes y seguridad: [AGENTS.md](AGENTS.md) · [SEGURIDAD.md](SEGURIDAD.md)
- Tablero de pasos de almacenamiento cifrado: [docs/PLAN-ALMACENAMIENTO-CIFRADO.md](docs/PLAN-ALMACENAMIENTO-CIFRADO.md)
- Pedidos para copiar y pegar: [docs/PEDIDOS.md](docs/PEDIDOS.md)

## Qué es la app hoy

**DictaVoz** (antes *DictaNota*; cambió solo lo visible) es una aplicación web local sin bundler (`/index.html` + `css/app.css` + `js/*.js`), publicada en https://ignabidon.github.io/notas-voz/ desde `main`. Transcribe voz a texto localmente en el dispositivo con Whisper, organiza notas en **cuadernos** con reproductor compacto por nota, ofrece anonimización asistida y protección cifrada opcional (contraseña, código de recuperación y huella) con copias verificables y restauración experimental (`.dictanota`).

> **Uso experimental:** no usar con datos reales de pacientes hasta completar la validación física en el Motorola G56 5G (ver [SEGURIDAD.md](SEGURIDAD.md)).

## Qué está en `main` (hasta `a71cdcf`, PR #86)

| Qué | Pasos / PR |
|---|---|
| Tema claro, chat, pestañas Dictar · Cuadernos · Anonimizar · Ajustes | #36, #41, #43, #48 |
| Almacenamiento cifrado: base de audios, audios cifrados por nota, copia cifrada (crear/verificar), reproductor y espacio | E1 #45, E2 #50, K1 #51, E3 #55 |
| Menú `⋯` de notas y lista con vista previa; nombre DictaVoz | B3 #53, #57 |
| Borradores confirmados y notas de solo audio; biblioteca unificada y copia formato 2 | #59, #60, #71 (`8ccc08ac`) |
| Restauración K2 (instalación vacía y reemplazo con respaldo previo, experimental) y capa única de registros (`vault.records`) | #61, #64, #65 |
| Elegir cuaderno y nombre desde Dictar (U12), Ajustes con subpantallas (U16/U17), apariencia clara/nocturna (U5/U18), Dictar simplificado (U19) | #67, #68, #69 |
| Formulario de contraseña visible en Copias y mensajes honestos de descarga | #73 (`4211a02`) |
| Texto de arranque rioplatense para Whisper (#74), «Cuaderno de margen» (#75, #76), correcciones móviles (#77), voseo (#79), «Transcribir audio» en notas sin texto (#80) | #74, #75, #76, #77, #79, #80 |
| Acceso a anonimizar por nota, búsqueda por nombre, «Conservar audio» activado de entrada (A6), reproductor compacto (U15), avisos de privacidad y diagnóstico desde Ajustes | #82 (`7542b06`) |
| Orden de proceso, `.gitattributes` / tests Windows, `dictar-simple-browser.mjs` en CI (22 suites Chrome), limpieza de raíz y docs; `main` protegida (`U11`) | #83 (`dc61aef`) |
| Fase 1: correcciones críticas de privacidad, borrado de cuadernos, aprendizaje automático, K2 visible y bóveda (C1–C5, A4, A5, A6, A8) | #84 (`11e7692`) |
| Fase 2: anonimización (A1–A3), reconexión IDB, reproductor móvil, prompt rioplatense/CPU Whisper, marcas y UI móvil; `W2` confirmada para Antigravity | #85 (`19d954a`) |
| P6 (`A7`/`A8`/`A14`): retiro del audio suelto antiguo (`notasvoz-gamma-audio`), `lamejs` y código muerto; purga automática segura con `purgeLegacyAudioDb()` | #86 (`a71cdcf`) |

## PR en curso (8/12/2026)

- **PR de Punto 3** (`refactor/modularizar-css-js-csp`): elimina CSS muerto (109 reglas / 157 selectores), extrae `css/app.css` y 8 módulos locales en `js/` sin bundler (`index.html` pasa de 8.027 a 611 líneas), endurece la CSP eliminando `'unsafe-inline'` en `script-src` y `style-src`, y adapta las 27 suites de prueba (`tests/load-app.mjs` y `tests/serve.mjs`). Se une con CI en verde según `W2`.

## Pasos a seguir (en este orden)

1. **Prueba corta en el Motorola G56 5G (datos inventados):** validar en Brave la nueva CSP sin `'unsafe-inline'` y carga modular desde GitHub Pages, Whisper rioplatense (#74 + limpieza de ecos parciales), modo nocturno y letra Grande, «Transcribir audio» (#80), correcciones de Fase 1 / Fase 2 / P6 y prueba de restauración K2.
2. **Siguientes hitos del plan:** **T** (mudar texto a IndexedDB junto a los audios, `A9` — **requiere permiso explícito de Ignacio antes de programar y antes de unir**) y **AO** (originales recuperables cifrados, `D1`/`D3`/`U8`/`Q2`).

## Estado de las pruebas (tres niveles, siempre separados)

- **Código guardado:** `main` en `a71cdcf` (PR #86, protegido en GitHub con `prueba-estatica` obligatoria). Punto 3 en rama `refactor/modularizar-css-js-csp`.
- **Pruebas técnicas:** **206 pruebas en Node** (5 suites, todas en verde en Windows, incluyendo verificación de CSP sin `'unsafe-inline'` y cero scripts/estilos en línea) y **22 suites de Chrome** en `.github/workflows/verificar-delta.yml`.
- **Probado en el Motorola:** última prueba confirmada por Ignacio el 21/11 (grabar, conservar/reproducir audio, cerrar/reabrir, recuperar contraseña por código, descargar y verificar copia cifrada de 10 cuadernos / 16 notas / 9 audios) y revisión visual de «Cuaderno de margen» el 24/11. **Sin probar aún en el Motorola:** restauración K2, CSP sin `'unsafe-inline'`, carga modular desde GitHub Pages, Whisper rioplatense (#74), «Transcribir audio» (#80), PR #77, PR #82, Fase 1, Fase 2 y P6.

## Pendientes sin prioridad o sin decidir

Ver `docs/DECISIONES.md` (tabla `Q`): formalizar política de publicación del formato 2 (`Q1`), reglas de `AO` (`Q2`), deshacer una edición guardada, mensaje de «otra pestaña» más claro y alojar Whisper en el repositorio (`Q3` / `U10`; `lamejs` ya fue retirada en P6).

## Historia

Snapshots anteriores en `docs/historial/` ([hasta 17/11](docs/historial/CONTINUAR-AQUI-hasta-2026-11-17.md), [hasta 1/12](docs/historial/CONTINUAR-AQUI-2026-12-01.md)). Bitácora técnica completa: [CAMBIOS.md](CAMBIOS.md).
