# DictaVoz · Índice de documentos (qué es cada uno y cuál manda)

> **Para qué sirve:** que cada documento tenga **un solo rol** y que cualquier persona o IA que lea el proyecto reciba exactamente la misma información, sin contradicciones ni nombres mezclados.  
> **Última actualización:** 15/12/2026 (diseño vigente **Hilos y Fichas `U22`**, documentos históricos de noviembre archivados en `docs/historial/` y retiro de capturas obsoletas).

---

## 1. Jerarquía de autoridad (de mayor a menor)

1. **El código en `main`** del repositorio (`index.html`, `css/app.css`, `js/*.js` y `tests/`). Si un documento contradice al código, el documento está desactualizado.
2. **[DECISIONES.md](DECISIONES.md):** registro único de lo que Ignacio decidió. Si algo no está acá, es una pregunta abierta, no una decisión.
3. **[../AGENTS.md](../AGENTS.md)** y **[../SEGURIDAD.md](../SEGURIDAD.md):** reglas permanentes de desarrollo y seguridad. Las reglas de seguridad nunca se saltean por acuerdos de flujo de trabajo.
4. **[HOJA-DE-RUTA-APP-MOVIL.md](HOJA-DE-RUTA-APP-MOVIL.md)** y **[PLAN-ALMACENAMIENTO-CIFRADO.md](PLAN-ALMACENAMIENTO-CIFRADO.md):** dirección estratégica a mediano plazo (app personal Android) y tablero de pasos técnicos.
5. **[../CONTINUAR-AQUI.md](../CONTINUAR-AQUI.md):** estado vigente de hoy en una sola página.
6. **Diseños y especificaciones** ([diseno/HILOS-FICHAS.md](diseno/HILOS-FICHAS.md), [../DISENO-CIFRADO.md](../DISENO-CIFRADO.md), [DISENO-ALMACENAMIENTO-CIFRADO-2026-11-16.md](DISENO-ALMACENAMIENTO-CIFRADO-2026-11-16.md)): explican el *cómo* y el *porqué*; no autorizan cambios destructivos por sí solos.
7. **Histórico** ([../CAMBIOS.md](../CAMBIOS.md) y archivos superados en `docs/historial/`): trazabilidad cronológica únicamente; **nunca reactivar diseños ni propuestas archivadas allí**.

---

## 2. Mapa de documentos esenciales (16 archivos)

| Documento | Rol único | Estado | Cuándo se actualiza |
|---|---|---|---|
| [../README.md](../README.md) | Portada del proyecto: qué es DictaVoz, arquitectura modular, pruebas y objetivo móvil | **Vigente** | Al cambiar funciones principales, estructura o comandos de prueba |
| [../CONTINUAR-AQUI.md](../CONTINUAR-AQUI.md) | Estado de hoy en una página: qué hay en `main`, PRs abiertos, pruebas y próximos pasos | **Vigente** | Al cerrar cada hito (se **reescribe**, no se apilan carteles) |
| [DECISIONES.md](DECISIONES.md) | Registro único de decisiones de Ignacio (D, U, W, A, M y preguntas Q) | **Vigente** | Solo cuando Ignacio decide o actualiza un criterio |
| [INDICE.md](INDICE.md) | Mapa documental, jerarquía y tabla de identificadores heredados | **Vigente** | Cuando cambia la estructura de documentos |
| [../AGENTS.md](../AGENTS.md) | Reglas permanentes para editar el código y preservar comportamiento | **Vigente** | Solo si cambia una regla permanente |
| [../SEGURIDAD.md](../SEGURIDAD.md) | Reglas de seguridad, CSP, orígenes permitidos, hallazgos y pendientes | **Vigente** | Al cambiar algo de seguridad o confirmar pruebas |
| [HOJA-DE-RUTA-APP-MOVIL.md](HOJA-DE-RUTA-APP-MOVIL.md) | Plan a mediano plazo para llevar DictaVoz a una app Android personal independiente de la web | **Vigente** | Al avanzar cada fase móvil |
| [diseno/HILOS-FICHAS.md](diseno/HILOS-FICHAS.md) | Especificación del diseño visual vigente (**Hilos y Fichas `U22`**) | **Vigente (diseño oficial)** | Solo si Ignacio aprueba un cambio visual |
| [RENDIMIENTO-TRANSCRIPCION.md](RENDIMIENTO-TRANSCRIPCION.md) | Hallazgos, mejoras y mediciones de espera entre Detener y texto completo | **En curso** | Al medir o mejorar el flujo de transcripción |
| [historial/PLAN-RENOMBRADO-PRUEBAS.md](historial/PLAN-RENOMBRADO-PRUEBAS.md) | Mapa del renombrado de pruebas y CI bajo `dictavoz-*` (ya aplicado) | **Archivado** | Solo referencia histórica |
| [PLAN-ALMACENAMIENTO-CIFRADO.md](PLAN-ALMACENAMIENTO-CIFRADO.md) | Tablero histórico y vigente de etapas técnicas (E1–E3, K1–K2, P1–P6, T diferido a app, AO) | **Vigente** | Al cambiar el estado de un hito |
| [COORDINACION-IA.md](COORDINACION-IA.md) | Reglas prácticas para coordinar dos o más IA sobre `ignabidon/notas-voz` sin pisarse | **Vigente** | Si cambia el flujo de ramas o permisos |
| [REVISION-ANTIGRAVITY.md](REVISION-ANTIGRAVITY.md) | Guía de revisión final (29/12/2026): estado de ramas, cómo probar, pendientes priorizados, encargos de diseño para Gemini y qué no tocar | **Vigente** | Al unir Al toque o cerrar un pendiente |
| [PEDIDOS.md](PEDIDOS.md) | Plantillas de pedidos listas para copiar y pegar a cualquier IA | **Vigente** | Cuando cambia el foco de trabajo o las reglas |
| [PRUEBA-CORTA-MOTOROLA.md](PRUEBA-CORTA-MOTOROLA.md) | Guía breve de verificación física en el Motorola G56 5G (solo datos inventados) | **Vigente** | Al cambiar algo visible o confirmar un paso en el teléfono |
| [MANUAL-USUARIO.md](MANUAL-USUARIO.md) | Manual completo de uso diario de DictaVoz en español rioplatense | **Vigente** | Al cambiar flujos visibles o sumar herramientas de usuario |
| [TUTORIAL-RAPIDO.md](TUTORIAL-RAPIDO.md) | Guía práctica de primeros 5 minutos con datos ficticios | **Vigente** | Al cambiar el recorrido inicial o las plantillas |
| [INVESTIGACION-FUNCIONALIDADES.md](INVESTIGACION-FUNCIONALIDADES.md) | Investigación y priorización de próximas funcionalidades locales | **Vigente** | Al evaluar o aprobar nuevas líneas de producto |
| [../DISENO-CIFRADO.md](../DISENO-CIFRADO.md) | Especificación de la bóveda cifrada AES-GCM y arquitectura de huella para Android | **Vigente** | Solo ante una versión nueva del formato de cifrado |
| [DISENO-ALMACENAMIENTO-CIFRADO-2026-11-16.md](DISENO-ALMACENAMIENTO-CIFRADO-2026-11-16.md) | Especificación técnica original de referencia (Etapa E, copias formato 1, originales) | **Referencia congelada** | No se edita salvo para aclarar equivalencias o corregir errores |
| [../CAMBIOS.md](../CAMBIOS.md) | Bitácora técnica cronológica (solo se agregan entradas arriba) | **Vigente (histórico)** | Una entrada nueva arriba en cada entrega |

> **Otros archivos que viven solo en el repositorio de código (`ignabidon/notas-voz`):** el código de la app (`index.html`, `css/app.css`, `js/*.js`), las suites en `tests/`, el flujo `.github/workflows/`, `CLAUDE.md` y los documentos históricos archivados en `docs/historial/`.

---

## 3. Reglas de orden documental

1. **Cada dato vive en un solo lugar.** Estado → `CONTINUAR-AQUI.md`. Decisiones → `DECISIONES.md`. Reglas del código → `AGENTS.md`. Seguridad → `SEGURIDAD.md`. Si necesitás citarlo en otro lado, **enlazá, no copies**.
2. **No apilar carteles de estado.** Al cerrar un paso, se reescribe `CONTINUAR-AQUI.md` y se agrega una sola entrada arriba en `CAMBIOS.md`.
3. **Las decisiones no se borran.** Si Ignacio cambia una decisión, la vieja pasa a «Reemplazada / Reorientada por X» y se suma la nueva con fecha y fuente.
4. **Cierre estándar de cada entrega (en el mismo PR):** entrada en `CAMBIOS.md` · actualización del tablero correspondiente · reescritura de `CONTINUAR-AQUI.md` · actualización de `DECISIONES.md` solo si Ignacio tomó una nueva decisión.
5. **Vocabulario oficial de producto:** la aplicación se llama **DictaVoz**; **nota** = cada texto escrito o transcripto; **cuaderno** = conjunto de notas con nombre editable; las 4 pantallas son **Dictar · Cuadernos · Anonimizar · Ajustes**.

---

## 4. Anexo: identificadores heredados congelados (compatibilidad web)

Para evitar repetir esta aclaración en cada documento, se concentra acá todo lo que **mantiene su nombre técnico histórico en la versión web** (decisión **M2**), sin que eso cambie el nombre oficial **DictaVoz**:

| Elemento | Valor técnico congelado en la web | Por qué no se renombra en la web |
|---|---|---|
| Repositorio y URL publicada | `ignabidon/notas-voz` · `https://ignabidon.github.io/notas-voz/` | Evita romper el origen de GitHub Pages y enlaces existentes. |
| Claves de `localStorage` | `notasvoz.gamma.*`, `notasvoz.dictanota.v2`, `notasvoz.boveda.v1`, `notasvoz.boveda.v1.r.*`, `notasvoz.k2.*` | Compatibilidad con la bóveda y las suites existentes. |
| Base IndexedDB de audios | `notasvoz-dictanota-audio` | Almacenamiento vigente de audios por nota (la antigua `notasvoz-gamma-audio` ya fue retirada en P6). |
| AAD criptográfico y firma de copia | `dictanota\|v1\|…`, cabecera `DICTANOTA-COPIA\n`, extensión `.dictanota` | Garantiza que los formatos 1 y 2 ya publicados y sus vectores fijos sigan verificando sin cambios. |
| Nombres de archivos en `tests/` y CI | `tests/dictavoz-*.test.mjs`, `tests/dictavoz-ui-*.mjs`, `.github/workflows/dictavoz-ci.yml` | **Ya renombrados a `dictavoz-*`** (decisión **M3**, ver [historial/PLAN-RENOMBRADO-PRUEBAS.md](historial/PLAN-RENOMBRADO-PRUEBAS.md)). |

> En la futura **app personal Android** (ver [HOJA-DE-RUTA-APP-MOVIL.md](HOJA-DE-RUTA-APP-MOVIL.md)), el almacenamiento propio podrá nacer limpio bajo el nombre **DictaVoz**, conservando capacidad de importar copias `.dictanota` solo si hiciera falta.
