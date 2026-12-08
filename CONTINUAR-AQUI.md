# CONTINUAR AQUÍ — DictaVoz

> **Última actualización:** 8/12/2026 (orden de GitHub completado: PR #83 unido, 7 PRs viejos cerrados, 52 ramas fusionadas borradas, `main` protegida; **Fase 1** implementada en rama `fix/fase1-privacidad-datos-boveda`).  
> **Una sola página, un solo estado.** Quien termina un paso **reescribe esta página** (no apila carteles arriba) y archiva la versión anterior en `docs/historial/`. Si algo de acá contradice al código de `main`, vale el código; si contradice a `docs/DECISIONES.md`, vale ese registro.

## Cómo está organizada la documentación

- Mapa completo y jerarquía: [docs/INDICE.md](docs/INDICE.md)
- Decisiones de Ignacio: [docs/DECISIONES.md](docs/DECISIONES.md)
- Reglas permanentes y seguridad: [AGENTS.md](AGENTS.md) · [SEGURIDAD.md](SEGURIDAD.md)
- Tablero de pasos de almacenamiento cifrado: [docs/PLAN-ALMACENAMIENTO-CIFRADO.md](docs/PLAN-ALMACENAMIENTO-CIFRADO.md)
- Pedidos para copiar y pegar: [docs/PEDIDOS.md](docs/PEDIDOS.md)

## Qué es la app hoy

**DictaVoz** (antes *DictaNota*; cambió solo lo visible) es una aplicación web de un solo archivo (`/index.html`), publicada en https://ignabidon.github.io/notas-voz/ desde `main`. Transcribe voz a texto localmente en el dispositivo con Whisper, organiza notas en **cuadernos** con reproductor compacto por nota, ofrece anonimización asistida y protección cifrada opcional (contraseña, código de recuperación y huella) con copias verificables y restauración experimental (`.dictanota`).

> **Uso experimental:** no usar con datos reales de pacientes hasta corregir los hallazgos críticos de la revisión del 8/12/2026 (ver [SEGURIDAD.md](SEGURIDAD.md)) y completar la validación física en el Motorola.

## Qué está en `main` (hasta `dc61aef`, PR #83)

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
| Orden de proceso, `.gitattributes` / tests Windows (204/204), `dictar-simple-browser.mjs` en CI (22 suites Chrome), limpieza de raíz y docs sincronizadas; `main` protegida (`U11`) | #83 (`dc61aef`) |

## PRs abiertos en GitHub (verificado el 8/12/2026)

Los 7 PRs viejos (#1, #22, #37, #49, #52, #58, #72) fueron cerrados el 8/12/2026 a pedido de Ignacio, y se borraron las 52 ramas remotas ya fusionadas (conservando `archivo-antes-de-delta-2026-11-15` y `respaldo-delta-*`).

- **PR de Fase 1** (`fix/fase1-privacidad-datos-boveda`): corrige C1–C5, A4, A5, A6 y A8 con pruebas de regresión.

## Pasos a seguir (en este orden)

1. **Unir el PR de Fase 1** una vez que `prueba-estatica` quede en verde.
2. **Fase 2 — Anonimización y audio móvil:** corregir `usedCode` (permitir paciente + familiares bajo el mismo código), bugs de espacios/corchetes y respeto a `D.V` en `anonymize()`, colisión por primer nombre en `S.person`, `barrios`/`rojas` en `NAMES_OK`, reconexión de `anDb` ante `onclose`, `loadedmetadata` en saltos entre partes del reproductor, filtros de alucinaciones parciales del prompt rioplatense, `processingEpoch` en `addMark` y detalles menores de PR #82 (`#diagFailure`, `tzOffsetMin` en `#convNamePrompt`, overflow de `.vault-lock`).
3. **Prueba corta en el Motorola G56 5G (datos inventados):** CSP y huella MP3, Whisper rioplatense (#74: dictar «querés» y «podés»), modo nocturno y letra Grande, «Transcribir audio» (#80), recorrido de PR #82, cambios de Fase 1 y prueba de restauración K2.
4. **Siguientes hitos del plan:** retirar el audio suelto antiguo y sus rutas muertas (A7, A8, A14); luego **T** (mudar texto a IndexedDB junto a los audios, A9 — **requiere permiso explícito de Ignacio**) y **AO** (originales recuperables cifrados, D1/D3/U8/Q2).

## Estado de las pruebas (tres niveles, siempre separados)

- **Código guardado:** `main` en `dc61aef` (PR #83, protegido en GitHub con `prueba-estatica` obligatoria). Fase 1 guardada en rama `fix/fase1-privacidad-datos-boveda`.
- **Pruebas técnicas:** **207 pruebas en Node** (5 suites, 3 pruebas nuevas de Fase 1; todas en verde en Windows) y **22 suites de Chrome** en `.github/workflows/verificar-delta.yml`.
- **Probado en el Motorola:** última prueba confirmada por Ignacio el 21/11 (grabar, conservar/reproducir audio, cerrar/reabrir, recuperar contraseña por código, descargar y verificar copia cifrada de 10 cuadernos / 16 notas / 9 audios) y revisión visual de «Cuaderno de margen» el 24/11. **Sin probar aún en el Motorola:** restauración K2, CSP/huella MP3 de punta a punta, Whisper rioplatense (#74), «Transcribir audio» (#80), PR #77, PR #82 y Fase 1.

## Pendientes sin prioridad o sin decidir

Ver `docs/DECISIONES.md` (tabla `Q`): formalizar política de publicación del formato 2 (`Q1`), reglas de `AO` (`Q2`), deshacer una edición guardada, mensaje de «otra pestaña» más claro y alojar Whisper + `lamejs` en el repositorio (`Q3` / `U10`).

## Historia

Snapshots anteriores en `docs/historial/` ([hasta 17/11](docs/historial/CONTINUAR-AQUI-hasta-2026-11-17.md), [hasta 1/12](docs/historial/CONTINUAR-AQUI-2026-12-01.md)). Bitácora técnica completa: [CAMBIOS.md](CAMBIOS.md).
