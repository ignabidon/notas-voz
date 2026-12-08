# CONTINUAR AQUÍ — DictaVoz

> **Última actualización:** 8/12/2026 (orden de proceso, CI y documentación sobre `main` en `7542b06`, PR #82).  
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

## Qué está en `main` (hasta `7542b06`, PR #82)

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

## PRs abiertos en GitHub (verificado el 8/12/2026)

| PR | Qué es | Estado | Nota |
|---|---|---|---|
| #72 | Ajustes visuales selectivos (rama `ux-selectiva-cinco-cambios-2026-11-19`) | Borrador | Anterior a #71/#75/#76/#82; con conflictos respecto de `main`. Evaluar si se cierra. |
| #58 | Auditoría y propuesta de almacenamiento definitivo (solo docs) | Borrador | Referencia histórica; decisiones relevantes ya están en `DECISIONES.md`. |
| #52 | Visión de la experiencia y guía estética (solo docs) | Borrador | Referencia; parte ya incorporada en #59/#76/#82. |
| #49, #37 | Guía del propietario, feedback Motorola y decisiones del 16/11 (solo docs) | Abierto | Decisiones ya copiadas en `DECISIONES.md`. |
| #22, #1 | Borradores viejos del 15/11 | Borrador | Obsoletos; evaluar cierre. |

## Pasos a seguir (en este orden)

1. **Corregir bugs críticos de privacidad y datos (auditoría del 8/12/2026, Fase 1):**
   - `loadAudioFile`: hoy avisa *«El archivo no se guarda»* sin bóveda pero igual lo guarda sin cifrar si «Conservar audio» está activado (ahora activo por defecto desde PR #82).
   - `#clearLocalTexts` en Ajustes › Borrar datos: hoy borra solo `notasvoz.gamma.v1` y omite `notasvoz.dictanota.v2` (deja todos los cuadernos intactos).
   - `autoLearn` (`suggest`): filtrar mayúsculas y números también en palabras de contexto (`prev`/`next`) para que no se guarden nombres de pacientes en el diccionario.
   - `convCopy` y `#convTxt`: pasar por la advertencia `anonOk()` antes de copiar/exportar.
   - `vaultShowLock`: cerrar `<dialog open>` para que no quede visible sobre la pantalla de bloqueo.
   - K2 post-reemplazo (`vaultNewCode.click()`): abrir `Ajustes → Protección` antes de pedir contraseña.
2. **Corregir bugs funcionales altos (Fase 2):** anonimización (`usedCode` que impide paciente + familiares con el mismo código, errores de espacios y corchetes en `CAP`, respeto a `D.V`, colisión por primer nombre en `S.person`), carreras en `convSave` / `anBusyN` / `addMark`, recuperación de `anDb` ante `onclose`, `loadedmetadata` al saltar entre partes en el reproductor, y filtros de alucinaciones parciales del prompt rioplatense.
3. **Prueba corta en el Motorola G56 5G (datos inventados):** CSP y huella MP3, Whisper rioplatense (#74: dictar «querés» y «podés»), modo nocturno y letra Grande, «Transcribir audio» (#80), recorrido de PR #82 y prueba de restauración K2.
4. **Orden de GitHub (requiere acción/confirmación de Ignacio):** activar protección de `main` (`U11`), decidir qué PRs viejos (#1, #22, #37, #49, #52, #58, #72) se cierran y limpiar las ~55 ramas remotas ya fusionadas (conservando `archivo-antes-de-delta-2026-11-15` y `respaldo-delta-07-antes-de-delta-08`).
5. **Siguientes hitos del plan:** retirar el audio suelto antiguo y sus rutas muertas (A7, A8, A14); luego **T** (mudar texto a IndexedDB junto a los audios, A9 — **requiere permiso explícito de Ignacio**) y **AO** (originales recuperables cifrados, D1/D3/U8/Q2).

## Estado de las pruebas (tres niveles, siempre separados)

- **Código guardado:** lo listado en «Qué está en `main`» está publicado en GitHub Pages (`7542b06`). El orden de proceso (`.gitattributes`, normalización CRLF en tests de Node, inclusión de `dictar-simple-browser.mjs` en CI, retiro de capturas sueltas en raíz y actualización documental) va en la rama `chore/ordenar-proceso-ci-docs`.
- **Pruebas técnicas:** **204 pruebas en Node** (5 suites: `delta`, `entrega2`, `k2-reemplazo`, `p2-correcciones`, `capa-registros`, ahora compatibles con Windows y Linux) y **22 suites de Chrome** en `.github/workflows/verificar-delta.yml` (incluida `dictar-simple-browser.mjs`).
- **Probado en el Motorola:** última prueba confirmada por Ignacio el 21/11 (grabar, conservar/reproducir audio, cerrar/reabrir, recuperar contraseña por código, descargar y verificar copia cifrada de 10 cuadernos / 16 notas / 9 audios) y revisión visual de «Cuaderno de margen» el 24/11. **Sin probar aún en el Motorola:** restauración K2, CSP/huella MP3 de punta a punta, Whisper rioplatense (#74), «Transcribir audio» (#80), PR #77 y PR #82.

## Pendientes sin prioridad o sin decidir

Ver `docs/DECISIONES.md` (tabla `Q`): formalizar política de publicación del formato 2 (`Q1`), reglas de `AO` (`Q2`), deshacer una edición guardada, mensaje de «otra pestaña» más claro y alojar Whisper + `lamejs` en el repositorio (`Q3` / `U10`).

## Historia

Snapshots anteriores en `docs/historial/` ([hasta 17/11](docs/historial/CONTINUAR-AQUI-hasta-2026-11-17.md), [hasta 1/12](docs/historial/CONTINUAR-AQUI-2026-12-01.md)). Bitácora técnica completa: [CAMBIOS.md](CAMBIOS.md).
