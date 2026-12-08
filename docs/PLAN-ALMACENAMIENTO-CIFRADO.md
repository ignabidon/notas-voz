# DictaVoz · Tablero técnico de almacenamiento cifrado y evolución

> **Rol:** tablero de hitos técnicos del almacenamiento cifrado y su conexión con la app personal Android.  
> **Última actualización:** 8/12/2026 (tras PR #83–#87 en `main` y decisiones **M1–M3** de Ignacio).  
> **Documentos relacionados:** [DECISIONES.md](DECISIONES.md) · [INDICE.md](INDICE.md) · [HOJA-DE-RUTA-APP-MOVIL.md](HOJA-DE-RUTA-APP-MOVIL.md) · [PLAN-RENOMBRADO-PRUEBAS.md](PLAN-RENOMBRADO-PRUEBAS.md) · [PEDIDOS.md](PEDIDOS.md) · [../CONTINUAR-AQUI.md](../CONTINUAR-AQUI.md).  
> **Referencia técnica congelada:** [DISENO-ALMACENAMIENTO-CIFRADO-2026-11-16.md](DISENO-ALMACENAMIENTO-CIFRADO-2026-11-16.md). Si el diseño y el código difieren, manda el código de `main`.

---

## 1. Cambio estratégico vigente (8/12/2026 · Decisión M1)

El núcleo de almacenamiento cifrado en la web (**E1, E2, K1, E3, K2, Capa y P1–P6**) ya está completo y unido a `main` junto con la arquitectura modular sin bundler (`index.html` + `css/app.css` + `js/*.js`) y la CSP sin `'unsafe-inline'`.

A partir del 8/12/2026, Ignacio definió que:
1. El objetivo a mediano plazo es **tener DictaVoz como aplicación personal instalada en Android**, sin depender de la versión web (**M1**).
2. **El paso `T` (mudar el texto de `localStorage` a IndexedDB en el navegador) se difiere y reorienta:** el almacenamiento amplio se resolverá directamente en la **app móvil personal** detrás de la capa única `vault.records` ya construida.
3. **AO** (anonimización con original recuperable cifrado) se ejecutará sobre ese almacenamiento propio de la app móvil.

---

## 2. Tablero maestro de hitos

| Hito | Qué cubre | Depende de | Responsable | Estado al 8/12/2026 |
|---|---|---|---|---|
| **E1** | Base de audios por nota (`notasvoz-dictanota-audio`) | — | Claude | **Unido a `main`** (#45) |
| **E2** | Cifrado de audios por nota, tope 30 MB y candado | E1 | Claude / rev. ChatGPT | **Unido a `main`** (#50) |
| **K1** | Copia cifrada exportable y verificable (formato 1) | E2 | Claude | **Unido a `main`** (#51) · Verificada en Motorola (21/11) |
| **B3 / U12 / U16 / U5–U20** | Cuaderno de margen, menú `⋯`, Ajustes en 7 subpantallas, modo nocturno y Dictar simplificado | — | Claude / ChatGPT | **Unido a `main`** (#53, #67–#69, #75–#76, #82–#83) · Modo nocturno y texto grande confirmados en Motorola (8/12) |
| **E3** | Reproductor bajo demanda en burbuja y panel de espacio | E2, K1, B3 | ChatGPT / Claude | **Unido a `main`** (#55, #82) · Reproductor confirmado en Motorola (8/12) |
| **K2** | Restauración de copias (instalación vacía y reemplazo con respaldo previo) | K1 | ChatGPT / Claude | **Unido a `main`** (#61, #65, #71, #73) · **Experimental**, pendiente de prueba en Motorola |
| **Capa** | Capa única `vault.records` para desacoplar el backend de almacenamiento | K1, K2 | Claude | **Unido a `main`** (#64) |
| **P1–P5 (Arq. B)** | Borradores confirmados, nota de solo audio, biblioteca unificada con/sin bóveda (`A13`), copia formato 2 y «Conservar audio» activado de entrada (`A6`) | E1–E3 | ChatGPT / Claude | **Unido a `main`** (#59, #60, #71, #80, #82) |
| **Fase 1 y Fase 2** | Auditoría de seguridad C1–C5, A4–A8, mejoras de anonimización A1–A3, audio móvil y Whisper | `main` | Antigravity | **Unido a `main`** (#84, #85) |
| **P6** | Retiro definitivo de `notasvoz-gamma-audio` (`purgeLegacyAudioDb`), `#audioBox` y `lamejs` (`A7`/`A8`/`A14`) | Fase 2 | Antigravity | **Unido a `main`** (#86) |
| **Modularización + CSP** | `index.html` + `css/app.css` + `js/*.js` sin bundler y CSP sin `'unsafe-inline'` | P6 | Antigravity | **Unido a `main`** (#87) · **Confirmado en Motorola (8/12)** |
| **Fix paso 5** | Teléfonos con comas/palabras, aviso al copiar sin anonimizar y Deshacer persistente | #87 | Antigravity | **Unido a `main`** (#88, `70f020c`) · Falta re-probar en Motorola |
| **Higiene `M3`** | Renombrar 27 suites `tests/dictavoz-*`, flujo `dictavoz-ci.yml` y reorganizar documentación | #88 | Antigravity | **Unido a `main`** (#89, `bdfc6bc`) |
| **T (web)** | Migrar texto de `localStorage` a IndexedDB en el navegador | Capa | — | **Reorientado a app móvil (`M1`)** — no se programa en web salvo cambio de decisión |
| **App Móvil · Fase 1 (`U10`)** | Empaquetar Whisper (`@huggingface/transformers@3.8.1`) + ONNX WASM en `vendor/transformers/` con SHA-256 y retirar `cdn.jsdelivr.net` de la CSP | #89 | Antigravity | **Unido a `main`** (#90, `339637c`) |
| **App Móvil · Fase 2A (`M4`)** | Proyecto Capacitor Android (`android/`), `allowBackup="false"`, Whisper Base verificado por SHA-256 offline y workflow de APK en GitHub Actions | #90 | Antigravity | **En curso** (`feat/android-capacitor-apk`, PR 2 de `M4`) |
| **App Móvil · Fases 2B–4 (`M4`)** | PR 3: SQLite/archivos detrás de `vault.records` + copias/restauración; PR 4: huella nativa (`BiometricPrompt` + Keystore), exportación directa y prueba física integral | Fase 2A | Antigravity / rev. ChatGPT | **Plan aprobado (`M4`)** ([HOJA-DE-RUTA-APP-MOVIL.md](HOJA-DE-RUTA-APP-MOVIL.md)) |
| **AO** | Anonimización con original recuperable cifrado (`D1`, `D3`, `D9`, `U8`) | App Móvil (Fase 2) y `Q2` | Sin dueño | **Pendiente** (después de definir `Q2` y contar con almacenamiento amplio en la app) |

---

## 3. Reglas operativas para cualquier IA que tome un hito

1. Leer en orden: [../AGENTS.md](../AGENTS.md), [../SEGURIDAD.md](../SEGURIDAD.md), [INDICE.md](INDICE.md), [../CONTINUAR-AQUI.md](../CONTINUAR-AQUI.md), [DECISIONES.md](DECISIONES.md) y el plan del hito correspondiente.
2. Tomar **un solo hito por rama/PR**, siempre desde `main` actualizado (`git checkout -b ...`), sin tocar ramas ni PRs de otra IA.
3. Contar el plan en español rioplatense claro antes de programar (`W1`).
4. Nunca usar datos reales de pacientes (usar «Persona Inventada Uno», `X-901` y audios sintéticos).
5. Cerrar el PR actualizando [../CAMBIOS.md](../CAMBIOS.md), este tablero y [../CONTINUAR-AQUI.md](../CONTINUAR-AQUI.md), informando siempre en **tres niveles separados**: *código guardado · pruebas técnicas · probado en el Motorola*.

---

## 4. Resumen histórico de hitos previos (16–21/11/2026)

- **16/11/2026:** Creación del diseño y tablero (Claude); unión de Etapa N (#43), E1 (#45) y desarrollo/revisiones de E2 (#47).
- **17/11/2026:** Integración de E2 (#50), K1 (#51), B3 (#53) y cierre de E3 (#55); orden documental inicial y registro de decisiones A1–A11 / W1–W5.
- **18–21/11/2026:** Unión de Entrega 2 / Arquitectura B (#59, #60, #71), K2 (#61, #65), Capa `vault.records` (#64), mejoras UX/estética (#67–#69, #73, #75–#76) y primera confirmación de copia cifrada verificada en Motorola.
- **1–8/12/2026:** Reproductor compacto y privacidad de audio (#82), protección de `main` (`U11`, #83), Fase 1 y Fase 2 (#84, #85), P6 (#86), modularización con CSP estricta (#87, confirmada en Motorola el 8/12) y reorientación estratégica hacia la app personal Android (`M1–M3`).
