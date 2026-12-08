# CLAUDE.md — DictaVoz

> **⚠ SEGURIDAD — leé primero [SEGURIDAD.md](SEGURIDAD.md)** (revisión de seguridad en curso: reglas obligatorias, CSP sin `'unsafe-inline'`, hallazgos abiertos y pendientes).
> **▶ Estado vigente:** [CONTINUAR-AQUI.md](CONTINUAR-AQUI.md) · **Decisiones:** [docs/DECISIONES.md](docs/DECISIONES.md) · **Índice:** [docs/INDICE.md](docs/INDICE.md) · **App móvil:** [docs/HOJA-DE-RUTA-APP-MOVIL.md](docs/HOJA-DE-RUTA-APP-MOVIL.md) · **Tablero:** [docs/PLAN-ALMACENAMIENTO-CIFRADO.md](docs/PLAN-ALMACENAMIENTO-CIFRADO.md) · **Pedidos:** [docs/PEDIDOS.md](docs/PEDIDOS.md).

**Antes de programar, leé [AGENTS.md](AGENTS.md), [SEGURIDAD.md](SEGURIDAD.md), [README.md](README.md) y [CAMBIOS.md](CAMBIOS.md). `AGENTS.md` es la fuente única de reglas permanentes compartidas para cualquier IA.**

- Producto: **DictaVoz**. Rama protegida principal: `main`. Aplicación web oficial modular: `index.html` + `css/app.css` + `js/*.js` (sin bundler, CSP sin `'unsafe-inline'`).
- Objetivo a mediano plazo (`M1`): convertir DictaVoz en una app personal instalada en Android resolviendo allí el almacenamiento amplio (ver [docs/HOJA-DE-RUTA-APP-MOVIL.md](docs/HOJA-DE-RUTA-APP-MOVIL.md)).
- Identificadores heredados congelados en la web (`M2`): ver tabla en [docs/INDICE.md](docs/INDICE.md) §4. No renombrar claves internas ni borrar las ramas históricas `archivo-antes-de-delta-2026-11-15` y `respaldo-delta-07-antes-de-delta-08`.
- Partir siempre del último `main` y abrir una rama propia por cambio; no tocar ramas/PRs de otra IA.
- Ejecutar las 5 suites Node (`node --test tests/dictavoz-*.test.mjs`), verificar las 22 suites Chrome en `.github/workflows/dictavoz-ci.yml` y documentar en `CAMBIOS.md`.
- Informar siempre en tres niveles separados: *(a) código guardado · (b) pruebas técnicas · (c) probado físicamente en el Motorola G56 5G*.
- Jamás usar datos reales de pacientes. Explicar siempre en español rioplatense claro y simple.
