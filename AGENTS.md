# AGENTS.md — Reglas permanentes para cualquier IA que trabaje en DictaVoz

> **⚠ SEGURIDAD — LEER PRIMERO: [SEGURIDAD.md](SEGURIDAD.md).** Contiene reglas obligatorias (CSP sin `'unsafe-inline'`, orígenes permitidos, prohibición de `eval`/`innerHTML` con datos, inventario de almacenamiento y hallazgos pendientes). Continuar la revisión; nunca reiniciarla desde cero.
>
> **Solo reglas permanentes.** No agregar acá carteles de estado, conteos de pruebas ni nuevas decisiones: enlazarlas.
> - Estado vigente: [CONTINUAR-AQUI.md](CONTINUAR-AQUI.md)
> - Decisiones de Ignacio: [docs/DECISIONES.md](docs/DECISIONES.md)
> - Mapa documental e identificadores heredados: [docs/INDICE.md](docs/INDICE.md)
> - Hoja de ruta a la app personal Android: [docs/HOJA-DE-RUTA-APP-MOVIL.md](docs/HOJA-DE-RUTA-APP-MOVIL.md)
> - Plan de renombrado de pruebas y CI (archivado, ya aplicado): [docs/historial/PLAN-RENOMBRADO-PRUEBAS.md](docs/historial/PLAN-RENOMBRADO-PRUEBAS.md)
> - Tablero de almacenamiento cifrado: [docs/PLAN-ALMACENAMIENTO-CIFRADO.md](docs/PLAN-ALMACENAMIENTO-CIFRADO.md)
> - Coordinación entre dos o más IA: [docs/COORDINACION-IA.md](docs/COORDINACION-IA.md)
> - Pedidos tipo: [docs/PEDIDOS.md](docs/PEDIDOS.md)

**Leer también [README.md](README.md) y [CAMBIOS.md](CAMBIOS.md) antes de editar código.**

---

## 1. Forma de trabajo y coordinación entre IA

- **Acuerdo vigente (`docs/DECISIONES.md`, W1–W4 y M1–M3):** contar el plan en español rioplatense claro y simple antes de programar; se puede unir a `main` con CI en verde (merge normal, sin squash) bajo `W2` (confirmado para Claude y Antigravity; **cualquier otra IA debe confirmarlo con Ignacio antes de aplicarlo**). Las pruebas físicas pendientes en el Motorola no frenan el avance de laboratorio (`W3`), pero **nunca se declara probado en el celular sin confirmación real de Ignacio**.
- **Migraciones riesgosas y cambios de arquitectura:** cualquier migración destructiva de datos o cambio de plataforma (como iniciar el proyecto nativo Android de `M1`) requiere acuerdo previo con Ignacio.
- **Autoría:** registrar quién implementó cada entrega **solo en documentación** (`CAMBIOS.md` y PR). **Nunca** poner nombres de IA ni créditos de agentes en la interfaz (`U9`).
- **Ramas y concurrencia:** revisar `main` y PRs abiertos antes de empezar; crear siempre una rama nueva desde `main` actualizado; nunca editar la rama de otra IA ni atribuir cambios sin evidencia.
- **Comunicar siempre tres niveles separados:** *(a) código guardado · (b) verificaciones técnicas · (c) validación real en Motorola G56 5G*.
- **Privacidad absoluta en pruebas y diagnósticos:** jamás usar datos reales de pacientes en código, tests, capturas o logs (usar «Persona Inventada Uno», código `X-901` y audios sintéticos). No prometer anonimización infalible ni cifrado invulnerable.

---

## 2. Una sola versión oficial

- **Producto:** **DictaVoz** (vocabulario vigente: **nota** = texto escrito o transcripto; **cuaderno** = conjunto de notas con nombre editable; pantallas: **Dictar · Cuadernos · Anonimizar · Ajustes**).
- **Versión web oficial:** `index.html` + `css/app.css` + `js/*.js` (`theme.js`, `router.js`, `vault.js`, `pure.js`, `app.js`, `audio.js`, `backup.js`, `init.js`) en la rama protegida **`main`** de `ignabidon/notas-voz`, sin bundler ni dependencias externas y con CSP sin `'unsafe-inline'`.
- **Diseño visual vigente (no volver atrás):** **Hilos y Fichas (`U22`, [docs/diseno/HILOS-FICHAS.md](docs/diseno/HILOS-FICHAS.md))** —*Fichas* en claro e *Hilos* en nocturno— y emblema **Monograma D + Onda**. Nunca reactivar propuestas visuales anteriores archivadas en `docs/historial/` (*Clínica editorial*, *Beta visual*, *Cuaderno de margen* previo a `U22` o variantes *Delta*).
- **No crear copias paralelas** (`index2.html`, carpetas duplicadas, etc.).
- **Ramas históricas intocables:** conservar `archivo-antes-de-delta-2026-11-15` y `respaldo-delta-07-antes-de-delta-08`. No renombrar el repositorio ni cambiar la URL de Pages sin pedido expreso.
- **Identificadores heredados congelados (`M2`):** ver tabla completa en [docs/INDICE.md](docs/INDICE.md) §4. No renombrar claves internas de almacenamiento (`notasvoz.*`, `notasvoz-dictanota-audio`), el AAD (`dictanota|v1|…`) ni la extensión `.dictanota` en la versión web sin migración autorizada. (Nota: la base vieja `notasvoz-gamma-audio` y `lamejs` ya fueron retiradas en P6.)
- **Objetivo a mediano plazo (`M1`):** la evolución hacia una app personal en Android se guía por [docs/HOJA-DE-RUTA-APP-MOVIL.md](docs/HOJA-DE-RUTA-APP-MOVIL.md), resolviendo allí el almacenamiento amplio en lugar de migrar `localStorage` en el navegador.

---

## 3. Funcionalidades e invariantes que deben preservarse

### Captura, interfaz y ergonomía
1. **Cuatro pantallas de a una:** **Dictar · Cuadernos · Anonimizar · Ajustes** (conservando los ids internos existentes). Cambiar de pantalla nunca debe detener la captura.
2. **Controles de grabación sin duplicación:** inicio, pausa, reanudación, detención, marcas y cronómetro. Barra fija de **Detener** y **Pausar/Reanudar** mientras se graba; en Dictar, solo cuando el círculo principal no está a la vista (`record-mic-visible` con `IntersectionObserver`).
3. **Aviso único de transcripción:** vive globalmente en `.studio-dock`; no duplicar Worker, temporizadores ni botones de cancelación. Sincronizar con `updProgress`, `maybeDone` y cancelación; ocultar indicadores viejos solo con `body.delta-transcribing`.
4. **Editor único (`#text`):** compositor compacto cuando está vacío y ampliado al escribir/editar/revisar. «Volver» minimiza sin descartar texto ni cambiar cuaderno. No duplicar el textarea ni guardar su estado visual en almacenamiento.
5. **Burbujas y lista (`B3` + `U20`):** cada nota muestra texto, sello de guardado inmutable (`savedAt`), botón directo **Copiar** y menú único **«⋯»** (`.conv-menu`: Editar, Anonimizar, Mover, Borrar y acciones de audio; uno solo abierto a la vez, se cierra con Escape o al tocar afuera). Las notas con audio y sin texto muestran **Transcribir audio** (`U14`). La lista muestra cantidad, fecha corta y vista previa opcional (`listPreview`).
6. **Ergonomía móvil:** `textSize` (`compacto`/`normal`/`grande`) en la configuración existente sin alterar notas ni exportaciones; `initErgonomics` usa `ResizeObserver` y eventos agrupados sin timers/polling nuevos; mínimos táctiles de 48 px.
7. **Colores y apariencia (`U5` + `U22` — «Hilos y Fichas»):** *Fichas* en modo claro e *Hilos* en modo nocturno ([docs/diseno/HILOS-FICHAS.md](docs/diseno/HILOS-FICHAS.md)), controlados **exclusivamente mediante variables CSS** de `:root` y `:root[data-theme="dark"]` en `css/app.css` (nunca colores fijos a mano en reglas). Contraste mínimo 4,5:1 en texto y 3:1 en bordes. Campo `theme` aplicado antes de pintar (`js/theme.js`). Exportaciones (Word, TXT) siempre en claro sobre blanco. No retroceder a paletas o maquetas anteriores archivadas en `docs/historial/`.

### Whisper, dictado local y correcciones
8. **Whisper local en Web Worker:** nunca restaurar inferencia síncrona en el hilo principal (rompe cancelación y temporizadores). Firefox fuerza CPU y configura WASM antes de crear sesiones; Android mantiene backend automático. Cada petición `load`/`run` tiene límite absoluto de 5 minutos (sin renovarse por progreso). Respuestas tardías se descartan con `processingEpoch`.
9. **Fragmentación y memoria de audio:** mantener transcripción por fragmentos sin cambiar `minSec`/`maxSec` ni parámetros del modelo sin evaluación previa. `retryAudio` es temporal en memoria (máx. 32 MB, solo partes con voz) y se vacía al iniciar otra grabación. `editorFeedbackState`/`refreshEditorFeedback` solo tocan placeholder y ayuda visual; jamás insertan textos de UI en `value`, borradores ni exportaciones.
10. **Dictado del navegador (en pausa):** solo local (`processLocally = true`) exigiendo `available()` y paquete español instalado. Nunca habilitar servicios remotos sin autorización expresa. Mantener `nativeSession`, plazos separados (8 s / 20 s / 8 s / 5 min) y `nativeDiag` (máx. 60 líneas, sin texto ni audio).
11. **Diccionario y reglas (`U21`):** ninguna regla se guarda sin confirmación («Recordar»); `learnAuto` solo controla las propuestas mientras se edita. **Nunca proponer** palabras con mayúscula, cifras, contexto con mayúsculas/cifras (`C3`) ni cambios producidos por la anonimización. Las palabras propias solo se cambian solas si son nombres propios que suenan exactamente igual; el resto se pregunta. Las reglas existentes no se borran sin pedido de la persona.
12. **Anonimización y advertencias:** advertir al guardar mientras se graba o transcribe y al copiar/exportar notas sin anonimizar o con restos detectables (`scanLeft`/`anonOk`). Enmascarar nombres, relaciones, correos, fechas y teléfonos (incluidos formatos con comas o dictados en palabras). Mantener «Deshacer» persistente en borrador y avisar antes de sobrescribir una nota guardada.

---

## 4. Reglas de protección cifrada, audios y copias (leer [DISENO-CIFRADO.md](DISENO-CIFRADO.md))

- **Acceso a datos protegidos:** notas, cuadernos, borrador, deshacer, personas y diccionario se leen y escriben **exclusivamente mediante `vaultStore`**, nunca por `localStorage` directo (exigido por prueba estática). Lo que lee estos datos al arrancar va dentro de `vaultWhenReady(...)`.
- **Capa única de registros (`vault.records`):** los registros cifrados (`notasvoz.boveda.v1.r.*`) se acceden **solo a través de `vault.records`** (bloque `REGISTROS-CIFRADOS` en `js/vault.js`). Ningún otro módulo ni K1/K2 arma esas claves ni usa `localStorage` directo (exigido por prueba estática). Esta capa prepara el cambio de backend hacia la app móvil.
- **Formato de bóveda inalterable sin versión nueva:** no cambiar `notasvoz.boveda.v1`, AAD ni PBKDF2 (600.000 iteraciones) sin versión nueva y migración.
- **Bloqueo y tareas largas:** no autobloquear mientras se graba, transcribe, cifra un archivo, exporta, verifica o restaura (`vaultSetHooks`, incluyendo `anBusyN` y `k2ReplaceActive`). En la web, el autobloqueo de 15 minutos **no se frena por reproducir audio (`D11`)**. En la app Android (`A15`), además bloquea al salir (selector: al salir, por defecto / 1 / 5 / 15 min) y, si hay un audio sonando, tapa la pantalla al instante y cierra la bóveda cuando el audio se detiene. Al bloquear se cierra cualquier `<dialog open>` antes de mostrar `#vaultLock` (`C5`).
- **Audios por nota (`notasvoz-dictanota-audio`):** tope de carga **30 MB / 15 min**. Con bóveda abierta, todo fragmento pasa por `anSealChunk` (exigido por prueba estática). Sin bóveda, «Conservar audio» guarda en claro con advertencia explícita (`A13`/`C1`). No se puede quitar la protección mientras haya audios protegidos (`vault.disableGuard`, hasta completar `D3` en `AO`).
- **Reproductor bajo demanda (`E3`):** no descifra hasta tocar **Reproducir**; suena un solo audio a la vez; libera `blob:` y clave al terminar, al pausar más de 60 s, al cambiar de cuaderno o pestaña, al bloquear y al salir. Sin resaltado de palabras.
- **Integridad y candado entre pestañas:** candado universal (`navigator.locks`, `vault.acquire`) **antes** de escribir cabecera o datos; si falla o falta Web Locks, la pestaña queda en solo lectura (`vault.readOnly`). Guardar espera `vault.flush()` y `vault.saved(CONV_KEY)` (`convStore.revert` si falla). Un audio se vincula solo a su nota (`convCtx`, `anLinkPending`), no se borra si lo usa otra (`convAudioInUse`), respeta `audioParts` y pasa antes por `anAudioHealth`.
- **Copia cifrada (`K1`):** los bloques `COPIA` y `COPIA-USO` en `js/backup.js` **solo leen** (exigido por prueba estática). Los formatos 1 y 2 publicados no se modifican sin número de formato nuevo y vector fijo en `tests/`.
- **Restauración y reemplazo (`K2`):** (1) orden fijo: nada se borra sin respaldo previo completo, verificado y solicitado para descarga, más doble confirmación; (2) se rechazan respaldos previos con exclusiones; (3) `k2ReplaceActive` + diario `notasvoz.k2.reemplazo.v1` son independientes de `copiaBusyN` y bloquean grabación/carga/autobloqueo; (4) audios en claro se cifran al restaurar en bóveda y nunca se escriben descifrados (`A11`); (5) deshacer borra solo los ids del lote (`notasvoz.k2.lote.v3`).

---

## 5. Verificación antes de entregar

- Inspeccionar el último commit de `main` y la función afectada antes de modificarla; limitar el cambio a lo necesario.
- Ejecutar las **5 suites en Node** y revisar las **22 suites de Chrome** en GitHub Actions (comandos en [README.md](README.md); plan de renombrado en [docs/PLAN-RENOMBRADO-PRUEBAS.md](docs/PLAN-RENOMBRADO-PRUEBAS.md)). Agregar pruebas cuando se toque lógica crítica.
- Si falla el motor de audio en el celular, consultar primero «Detalles técnicos de la última grabación» en *Ajustes › Diagnóstico*.
- Al cerrar un paso: actualizar [CAMBIOS.md](CAMBIOS.md), el tablero correspondiente y [CONTINUAR-AQUI.md](CONTINUAR-AQUI.md) en el mismo PR.
