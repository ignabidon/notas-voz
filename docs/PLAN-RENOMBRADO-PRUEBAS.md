# DictaVoz · Plan de renombrado unificado de pruebas y CI

> **Estado:** **Aplicado el 8/12/2026** en la rama `chore/renombrar-pruebas-dictavoz` (base `70f020c`, PR #88).  
> **Decisión:** **M3** en [DECISIONES.md](DECISIONES.md) (8/12/2026) — unificar los nombres de pruebas y flujos de verificación bajo la marca **DictaVoz**, eliminando denominaciones heredadas de etapas viejas (`delta`, `entrega2`, `p2`, `beta`, `dictanota`, `notas-voz`) donde no afecten compatibilidad de datos.

---

## 1. Qué cambia y qué queda congelado

| Categoría | Acción | Motivo |
|---|---|---|
| **Flujo de CI** (`.github/workflows/`) | **Renombrar** a `dictavoz-ci.yml` | Quita la referencia histórica a «Delta». |
| **Suites de pruebas en Node** (`tests/*.test.mjs`) | **Renombrar** con prefijo `dictavoz-` y nombre funcional | Claridad inmediata sobre qué valida cada suite. |
| **Suites de navegador en Chrome** (`tests/*-browser.mjs`) | **Renombrar** con prefijo `dictavoz-ui-` | Orden alfabético uniforme y sin nombres de sprint (`e2`, `e3`, `beta`). |
| **Nombre del job requerido por GitHub** (`prueba-estatica`) | **Conservar o actualizar coordinadamente en GitHub Settings** | `main` está protegida (`U11`) y exige el check `prueba-estatica` en verde para poder unir PRs. |
| **Claves internas y formatos de archivo** (`notasvoz.*`, `dictanota\|v1\|…`, `.dictanota`, fixtures `copia-formato-1/2.dictanota*`) | **No tocar en la versión web** | Evita romper pruebas de regresión criptográfica y compatibilidad de archivos ya publicados (decisión **M2**). |

---

## 2. Mapa exacto de renombrado (para ejecutar en un solo PR en el repo de código)

### A. Flujo de GitHub Actions
| Archivo actual en `main` | Archivo objetivo (DictaVoz) |
|---|---|
| `.github/workflows/verificar-delta.yml` | `.github/workflows/dictavoz-ci.yml` |

> **Precaución crítica (`U11`):** mantener el identificador del job `prueba-estatica` dentro de `dictavoz-ci.yml` (o actualizar la regla de protección de `main` en GitHub inmediatamente tras el merge) para no bloquear futuros PRs.

### B. Suites unitarias en Node (5 suites · 207 pruebas)
| Archivo actual | Archivo objetivo | Qué verifica |
|---|---|---|
| `tests/delta.test.mjs` | `tests/dictavoz-core.test.mjs` | Núcleo de la app, CSP, seguridad, anonimización, Whisper, cifrado y copias K1. |
| `tests/entrega2.test.mjs` | `tests/dictavoz-borradores-audio.test.mjs` | Borradores confirmados, notas de solo audio y arquitectura B. |
| `tests/p2-correcciones.test.mjs` | `tests/dictavoz-audio-integridad.test.mjs` | Integridad SHA-256 de audios en claro, formato 2 y recuperación ante fallos. |
| `tests/k2-reemplazo.test.mjs` | `tests/dictavoz-restauracion.test.mjs` | Lógica y validaciones de restauración y reemplazo K2. |
| `tests/capa-registros.test.mjs` | `tests/dictavoz-registros.test.mjs` | Capa única `vault.records` (prohíbe accesos directos a registros cifrados). |

### C. Suites de interfaz en Chrome (22 suites)

| Nombre anterior | Nombre vigente (`dictavoz-ui-*`) |
|---|---|
| `tests/browser.mjs` | `tests/dictavoz-ui-general.mjs` |
| `tests/notas-browser.mjs` | `tests/dictavoz-ui-cuadernos.mjs` |
| `tests/editor-browser.mjs` | `tests/dictavoz-ui-editor.mjs` |
| `tests/dictar-destino-browser.mjs` | `tests/dictavoz-ui-dictar-destino.mjs` |
| `tests/dictar-simple-browser.mjs` | `tests/dictavoz-ui-dictar-simple.mjs` |
| `tests/ajustes-browser.mjs` | `tests/dictavoz-ui-ajustes.mjs` |
| `tests/apariencia-browser.mjs` | `tests/dictavoz-ui-apariencia.mjs` |
| `tests/cifrado-browser.mjs` | `tests/dictavoz-ui-cifrado.mjs` |
| `tests/audio-nota-browser.mjs` | `tests/dictavoz-ui-audio-nota.mjs` |
| `tests/audio-cifrado-browser.mjs` | `tests/dictavoz-ui-audio-cifrado.mjs` |
| `tests/e2-correcciones-browser.mjs` | `tests/dictavoz-ui-audio-candado.mjs` |
| `tests/e2-revision2-browser.mjs` | `tests/dictavoz-ui-audio-integridad.mjs` |
| `tests/e3-browser.mjs` | `tests/dictavoz-ui-reproductor.mjs` |
| `tests/beta-audio-claro-browser.mjs` | `tests/dictavoz-ui-audio-claro.mjs` |
| `tests/p2-biblioteca-browser.mjs` | `tests/dictavoz-ui-biblioteca-copia-v2.mjs` |
| `tests/p2-correcciones-browser.mjs` | `tests/dictavoz-ui-audio-claro-copias.mjs` |
| `tests/k2-browser.mjs` | `tests/dictavoz-ui-restaurar-vacia.mjs` |
| `tests/k2-candado-browser.mjs` | `tests/dictavoz-ui-restaurar-candado.mjs` |
| `tests/k2-reemplazo-browser.mjs` | `tests/dictavoz-ui-restaurar-reemplazo.mjs` |
| `tests/capa-registros-browser.mjs` | `tests/dictavoz-ui-registros.mjs` |
| `tests/reintentar-browser.mjs` | `tests/dictavoz-ui-retranscribir.mjs` |
| `tests/copia-browser.mjs` | `tests/dictavoz-ui-copias.mjs` |

### D. Utilidades y archivos fijos de prueba (se conservan)
- `tests/load-app.mjs`, `tests/serve.mjs` y `tests/generar-copia-ejemplo.mjs` → se mantienen (nombres neutros y claros).
- `tests/copia-formato-1.dictanota`, `tests/copia-formato-1.codigo.txt`, `tests/copia-formato-2.dictanota.base64` → **no se regeneran ni se borran** (son vectores criptográficos fijos de compatibilidad).

---

## 3. Lista de verificación al ejecutar este PR en el repositorio de código

1. Crear rama nueva desde `main`: `chore/renombrar-pruebas-dictavoz`.
2. Renombrar archivos usando `git mv` para conservar el historial de Git.
3. Actualizar todas las referencias internas dentro de `.github/workflows/dictavoz-ci.yml`, `tests/*.mjs` (si alguna prueba lee o menciona otro archivo de `tests/`) y los textos internos de `describe(...)` / `test(...)` que todavía digan «DictaNota» o «Delta».
4. Actualizar los comandos de ejecución en `README.md`, `AGENTS.md`, `SEGURIDAD.md` y `CONTINUAR-AQUI.md`.
5. Verificar en local que pasen las **5 suites Node (207/207)** y todas las **22 suites de Chrome** sin omitir ninguna.
6. Confirmar en el PR que el check obligatorio `prueba-estatica` corra y termine en verde antes de unir a `main`.
7. **No tocar lógica de producción** (`index.html`, `css/`, `js/`) en este mismo PR, para que el cambio sea 100 % limpio y auditable.
