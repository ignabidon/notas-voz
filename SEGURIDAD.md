# SEGURIDAD.md — Revisión de seguridad de DictaVoz
## 13/12/2026 · Motor Android ONNX Runtime

Puente DictaVozWhisper limitado al origen local moderno. Espectrograma y tokens son sensibles, solo en memoria, sin registros ni envíos externos. Los modelos se eligen por catálogo fijo y se verifican con SHA-256. La copia de Base para ORT vive en la caché privada y la copia del codificador opcional se borra con el modelo. La copia señala las matrices intermedias de atención como value_info en vez de output. Se exige el hash final de la copia antes de abrirla. Una revisión nueva de pesos requiere actualizar hashes y desplazamientos. No se habilita depuración en release.

## 13/12/2026 · Firma permanente tras el APK 39

Codex · main genera un APK release sin depuración con firma permanente. Se conservan ar.dictavoz.app.exp y ar.dictavoz.app por separado. Los APK de laboratorio y de PR son descartables. Las firmas temporales de 36 y 39 son incompatibles. No desinstalar ni borrar datos. Antes de migrar, exportar y verificar una copia cifrada.

- Entorno dictavoz-firma limitado a main. Solo el paso apksigner recibe los secretos en un runner sin checkout. Certificado SHA-256 4D5F5DA3D107F5237ED944BA7341057CCEA949624528B1693076613161BAC510. Respaldo PKCS#12 cifrado fuera del repositorio con contraseña protegida por DPAPI. Guardar también la contraseña en un gestor seguro antes de perder el perfil de Windows.
- Además del laboratorio de migración, audio y modelos, se requiere una prueba de instalación firmada con una nota ficticia en Android 15. Cada canal usa su último borrador de GitHub DictaVoz-CI como referencia. No publicar ni borrar esa referencia. Solo la primera entrega admite reinstalación sin versión previa. Usar iniciar_canal exclusivamente para el alta de un canal nuevo. Consultar Actions y confirmar aparte en el Motorola.


## 17/12/2026 · Android: segundo plano y superficie reducida (rama `feat/apk-audio-seguridad`)

- **Bloqueo (D14):** con audio sonando en segundo plano la pantalla está tapada pero **las claves siguen en memoria** hasta que el audio termina (máx. 15 min), se detiene o pasa 60 s en pausa. Con un selector de archivos o la hoja de compartir abiertos, el bloqueo al salir espera hasta 5 min.
- **Puentes nuevos:** `DictaVozRecording` y `DictaVozPlayback`, con el mismo control de origen `https://localhost`. No reciben ni guardan audio o texto. Servicios no exportados; las notificaciones no muestran contenido.
- **Retirado:** `FileProvider` y `file_paths.xml`; los métodos de red de `CapacitorHttp` y su ruta `/_capacitor_http_interceptor_` (que esquivaba la CSP).
- **Límite:** borrar la caché de la WebView no borra `localStorage`, IndexedDB ni garantiza borrado de la memoria o del flash.

> **Leer antes de editar código.** Este archivo es el registro vigente de la revisión de seguridad iniciada el 15/11/2026. No reiniciar la revisión desde cero: continuar los pendientes y actualizar este archivo junto con [CAMBIOS.md](CAMBIOS.md).
> - **Última actualización:** 8/12/2026 (Fase 2A móvil `M4`: proyecto Capacitor Android `ar.dictavoz.app` con `allowBackup="false"`, exclusión total en `data_extraction_rules.xml`, `usesCleartextTraffic="false"`, permisos mínimos y verificación SHA-256 de Whisper Base embebido offline).
> - **Estado de la revisión:** EN CURSO. **No usar con datos reales de pacientes** hasta completar la validación física en el Motorola G56 5G (paso 5 y controles de bóveda/copias) y definir el pase a la app personal ([docs/HOJA-DE-RUTA-APP-MOVIL.md](docs/HOJA-DE-RUTA-APP-MOVIL.md)).
> - **Alcance:** exclusivamente la propia aplicación de Ignacio (`index.html`, `css/app.css`, `js/*.js` en `main`, GitHub Pages y configuración del repositorio).
> - **Regla de datos:** todas las pruebas usan información 100 % inventada. Nunca datos reales de pacientes en pruebas, capturas ni diagnósticos.


### Android · alcance de la propuesta Fase 2B (9/12/2026)

- El depósito amplio vive en `noBackupFilesDir`: SQLite para registros y fichas, archivos privados para fragmentos. Las claves chicas de preferencias (`notasvoz.gamma.cfg.v1`, `notasvoz.gamma.generador.v1`) y diarios K2 (`notasvoz.k2.lote.v3`, `notasvoz.k2.reemplazo.v1`), sin texto clínico, permanecen en `localStorage`. No se habilitan permisos ni orígenes adicionales. La app no escribe claves de descifrado en SQLite. Conserva encabezado, AES-GCM, AAD y formato de copias. Los datos de quien no activa la bóveda siguen **sin cifrar**.
- La compilación Android deshabilita los logs de Capacitor también en debug: su log detallado puede incluir parámetros del puente. No se registran texto, audio ni contraseñas. Se exige el puente moderno, con origen local permitido y frame principal; se rechaza el puente legado.
- Se mantiene la fuente anterior hasta releer las copias de registros y verificar por SHA-256 los fragmentos. No es borrado forense: el almacenamiento flash y una copia anterior pueden retener datos. La app no reemplaza una copia de seguridad cifrada.
- **No instalar sobre una versión con otra firma ni desinstalar para solucionar un error de firma** sin antes exportar y verificar una copia cifrada. La prueba automática usa una misma firma de prueba desechable para ambos APK; eso no garantiza que coincida con la firma del APK que ya está en un teléfono. No usar datos de pacientes antes de la validación física.

### Android · biometría nativa Fase 3A (11/12/2026)

- El plugin `DictaVozBiometric` (`BiometricVault.java`) genera una clave AES-256-GCM en `AndroidKeyStore` con `setUserAuthenticationRequired(true)`, `setInvalidatedByBiometricEnrollment(true)` y `AUTH_BIOMETRIC_STRONG` (sin ventana temporal: exige huella en cada operación vía `CryptoObject`).
- La envoltura `android` en `notasvoz.boveda.v1` usa AAD `dictanota|v1|<id>|clave-android`, nunca viaja en copias `.dictanota`, y los bytes de la DEK se ponen en cero en Java tras envolver/desenvolver. El plugin exige el mismo puente moderno y origen `https://localhost` que `PrivateStore`. Si se agregan huellas nuevas en Android, la clave del Keystore se invalida y el usuario vuelve a entrar con contraseña.

### Android · exportación directa Fase 3B (11/12/2026)

- El plugin `DictaVozFileExporter` (`FileExporter.java`) usa exclusivamente `ACTION_CREATE_DOCUMENT` (Storage Access Framework): no pide permisos amplios de lectura/escritura del dispositivo, exige puente moderno y origen `https://localhost`, transmite en bloques de hasta 512 KiB, valida el total de bytes escritos y borra el archivo parcial si falla la escritura. Las exportaciones `.txt` y `.doc` siguen saliendo **sin cifrar** con aviso explícito; las copias `.dictanota` salen cifradas.

---

## 1. Reglas obligatorias para cualquier IA que edite el código

1. **Orígenes externos:** la página solo puede comunicarse con los servidores de la tabla «Orígenes permitidos (CSP)». Agregar uno nuevo exige: permiso de Ignacio, actualizar la CSP en `index.html`, actualizar la tabla de abajo y actualizar las pruebas de seguridad (fallan solas si aparece una URL no autorizada).
2. **Sin ejecución dinámica de código:** prohibido usar `eval`, `new Function`, `document.write`, `outerHTML` ni `insertAdjacentHTML`. `innerHTML` solo vacío o con texto estático; todo dato del usuario (notas, títulos, etiquetas, personas, texto transcripto) se inserta con `textContent` o `createElement`.
3. **Sin envío propio de datos:** el código no usa `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon` ni `EventSource`. La única red usada es la descarga de modelos Whisper desde Hugging Face (primera vez o al descargar modelos opcionales). *(La librería MP3 `lamejs` fue retirada en P6 y el motor Whisper + WASM ya viven localmente en `vendor/transformers/` desde `U10`.)* Compartir y descargar ocurren solo por acción del usuario. **Excepción única (28/12/2026, motor «Al toque»):** `js/app.js` hace `fetch(ALTOQUE_DIR + name)` con ruta relativa (`models/tinyasr/`) para leer los archivos del motor tinyasr que vienen dentro del paquete Android; no sale del aparato (la CSP `connect-src` lo limita a `'self'`), no envía datos y la prueba estática exige que sea la única aparición de `fetch(`. Esos archivos se fijan por commit y SHA-256 en `scripts/tinyasr-manifest.json` y se verifican al descargar (`scripts/fetch-tinyasr.mjs`) y al empaquetar (`scripts/prepare-android-web.mjs --with-tinyasr`). Licencia: tinyasr y `js/criollo.js` son GPL-3.0; repartir la app a otras personas obliga a publicar su código con esa licencia.
4. **Motor Whisper (`@huggingface/transformers@3.8.1`):** empaquetado localmente en `vendor/transformers/` (`transformers.min.js`, `ort-wasm-simd-threaded.jsep.mjs`, `ort-wasm-simd-threaded.jsep.wasm`, `LICENSE`) con manifiesto `vendor/transformers/SHA256SUMS.json` verificado automáticamente por la suite de seguridad. El Worker configura `env.backends.onnx.wasm.wasmPaths` apuntando a `'self'` antes de inicializar el pipeline. No volver a cargar código desde CDNs externos.
5. **No relajar la CSP:** prohibido reintroducir `'unsafe-inline'`, `'unsafe-eval'`, comodines `*` o `https:` genérico. `index.html` no debe contener scripts en línea, bloques `<style>` ni atributos `style="..."`.
6. **Inventario estricto de datos guardados:** no crear nuevas claves en `localStorage` ni bases en IndexedDB sin documentarlas acá y especificar si quedan cifradas o en claro.

### Inventario vigente de almacenamiento en el navegador (versión web)

| Clave / Base | Contenido | ¿Cifrado? | Regla de acceso |
|---|---|---|---|
| `notasvoz.boveda.v1` | Cabecera de bóveda (versión, id, parámetros PBKDF2 y DEK envuelta en `pw`, `rec`, `bio`) | Clave envuelta (nunca en claro) | Solo `js/vault.js` (tras candado de pestaña) |
| `notasvoz.boveda.v1.r.<nombre>` | Registros de bóveda: notas legadas, cuadernos (`notasvoz.dictanota.v2`), borrador, deshacer, personas y diccionario | **Sí (AES-GCM 256)** cuando la bóveda está activa | **Solo vía `vault.records`** (prueba estática obligatoria) |
| `notasvoz.gamma.v1`, `notasvoz.dictanota.v2`, `notasvoz.gamma.draft.v1`, `notasvoz.gamma.undo.v1`, `notasvoz.gamma.people.v1`, `notasvoz.gamma.dict.v1` | Datos de usuario **cuando la protección está apagada** (quedan vacíos mientras la bóveda está activa) | **No** (solo con protección apagada) | **Solo vía `vaultStore`** (prueba estática obligatoria) |
| `notasvoz-dictanota-audio` (IndexedDB: `meta`, `chunks`) | Audios unidos a notas (grabados y cargados, máx. 30 MB / 15 min) | **Sí** con bóveda abierta (CEK por audio envuelta con `K_audio`, fragmentos vía `anSealChunk`, nombre de archivo cifrado). **No** si la bóveda está apagada (con advertencia explícita `A13`/`C1`). En claro en `meta`: id aleatorio, estado, fecha, bytes y cantidad de partes | `js/audio.js` (bloque `AUDIONOTA`) |
| `notasvoz.gamma.cfg.v1`, `notasvoz.gamma.generator.v1` | Configuración sin contenido clínico (`theme`, `textSize`, `listPreview`, `learnAuto`, `lastBackupAt`, preferencias) y contador de códigos `P-001` | No (sin datos de pacientes; viajan cifrados en bloque `C` de las copias) | `saveCfg` / `js/app.js` |
| `dictavoz.ui.bienvenida.v1` | Marca `'1'` para ocultar la bienvenida tras primera visita | No (operativa, sin datos clínicos) | UI inicial |
| `notasvoz.k2.lote.v3`, `notasvoz.k2.reemplazo.v1` | Diarios técnicos temporales durante restauración/reemplazo K2 | No (operativa, sin contenido clínico) | `js/backup.js` |
| *(Retirada en P6)* `notasvoz-gamma-audio` | Antigua base de audio suelto sin cifrar | Eliminada al arrancar mediante `purgeLegacyAudioDb()` (`A7`/`A8`/`A14`) | No volver a crear |

---

## 2. Hallazgos y estado actual

| # | Riesgo | Gravedad | Estado al 8/12/2026 |
|---|---|---|---|
| 1 | Datos en claro si la bóveda está apagada; exportaciones (`.txt`, Word, portapapeles) siempre salen sin cifrar. | Alta si se usan datos reales | **Mitigado en parte (bóveda + audios cifrados en `main`; falta validar huella/bóveda completa en Motorola).** Con protección activa se cifran textos y audios por nota; en claro quedan advertidos explícitamente (`A13`/`C1`). Hasta completar validación física: no usar datos reales. |
| 2 | Dependencia de jsDelivr para el motor Whisper (`@huggingface/transformers@3.8.1`), sin SRI posible en `import()` dinámico. | Media | **RESUELTO EN CÓDIGO + PRUEBA TÉCNICA (`U10`, rama `feat/whisper-local-offline`).** `@huggingface/transformers@3.8.1` y sus binarios ONNX WASM quedaron empaquetados localmente en `vendor/transformers/` con verificación SHA-256 (`SHA256SUMS.json`) y `cdn.jsdelivr.net` se eliminó por completo de la CSP (`script-src` y `worker-src` ahora tienen **cero orígenes externos**). Falta confirmación física en el Motorola. |
| 3 | Política de seguridad del navegador (CSP). | Media | **RESUELTO Y CONFIRMADO EN MOTOROLA (8/12/2026, `[código + prueba técnica + Motorola]`).** CSP en `<meta>` **sin `'unsafe-inline'`** en `script-src` ni `style-src` gracias a la modularización en `css/app.css` y `js/*.js`. Limitación residual de GitHub Pages: `<meta>` no soporta `frame-ancestors` (se elimina al pasar a app móvil nativa). |
| 4 | Rama `main` sin protección en GitHub. | Baja/Media | **RESUELTO (8/12/2026, `U11`).** Protección activada: exige PR, `prueba-estatica` en verde, `enforce_admins`, sin force push ni borrado. |
| 5 | Origen compartido bajo `ignabidon.github.io`. | Baja hoy | **Vigilar mientras dure la web.** No publicar otras apps bajo el mismo subdominio. Se resuelve definitivamente al migrar a la app Android propia (`M1`). |
| 6 | GitHub Actions usa `actions/checkout@v4` y `setup-node@v4` por etiqueta y no por SHA. | Baja | Abierto, menor (permisos ya acotados a solo lectura). |
| 7 | Auditoría 8/12/2026 (Fase 1): `C1` (consentimiento al subir audio), `C2` (`#clearLocalTexts` omitía `CONV_KEY`), `C3` (contexto con mayúsculas/cifras en `autoLearn`), `C4` (`convCopy`/`#convTxt` salteaban `anonOk`), `C5` (`<dialog>` sobre `#vaultLock`). | Alta | **CORREGIDO EN CÓDIGO + PRUEBA TÉCNICA (`main`, PR #84).** Falta confirmar el flujo de aviso al copiar/anonimizar en la re-prueba del paso 5 en el Motorola. |

---

## 3. Qué está confirmado y Qué NO está confirmado

Niveles siempre separados: **[código]** en GitHub · **[prueba técnica]** pruebas automáticas o laboratorio · **[Motorola]** confirmación física de Ignacio.

### Qué está confirmado
- **[Motorola · 8/12/2026 sobre `e15fd7f`]:** apertura en GitHub Pages con carga modular (`css/app.css` + `js/*.js`) bajo **CSP sin `'unsafe-inline'`**, modo nocturno + texto Grande, grabación y transcripción local con Whisper (datos inventados), y reproductor móvil (reproducir, barra de adelanto, pausar y reanudar).
- **[Motorola · 21/11/2026]:** cerrar/reabrir, recuperar contraseña con código de recuperación, descargar y verificar una copia cifrada (10 cuadernos, 16 notas, 9 audios).
- **[prueba técnica]:** sin inyección XSS (`<img onerror>` / `<script>` mostrados como texto literal); sin `fetch`/`XHR`/`WebSocket`/`sendBeacon`; exportación Word escapa `& < >`; búsqueda de secretos/datos reales en el repositorio limpia; HTTPS y HSTS en GitHub Pages; suites estáticas de `vaultStore`, `vault.records`, `anSealChunk`, solo lectura de `K1`, CSP sin `'unsafe-inline'` ni `cdn.jsdelivr.net`, integridad SHA-256 de `vendor/transformers/` y `scripts/whisper-base-manifest.json`, privacidad Android (`allowBackup="false"`, `data_extraction_rules.xml`, `usesCleartextTraffic="false"`, permisos mínimos) y prueba Chrome de carga/compilación WASM local en verde (209 pruebas Node + 23 suites Chrome + compilación real de APK en GitHub Actions).

### Qué NO está confirmado
- **[Motorola]:** re-prueba del **paso 5** tras el fix del 8/12 (teléfonos con comas/palabras, aviso al copiar sin anonimizar y Deshacer), **huella real (WebAuthn PRF)** y tiempo de desbloqueo con 600.000 iteraciones en Brave, autobloqueo con pantalla apagada, **restauración K2** y respuesta de `navigator.storage.persist()`.
- **Firefox en Windows** y la transcripción completa en Firefox con la CSP actual (en Firefox 162 sobre Linux la página carga sin violaciones: prueba técnica del 15/12/2026).
- Comportamiento ante archivos de audio dañados o extremos de memoria en el dispositivo real, y auditoría del historial antiguo completo de commits/ramas archivadas.

---

## 4. Orígenes permitidos (CSP)

| Origen / Directiva | Para qué | Directivas |
|---|---|---|
| `'self'` | HTML, `css/app.css`, módulos `js/*.js` y motor Whisper/ONNX WASM local en `vendor/transformers/` | `script-src`, `style-src`, `img-src`, `font-src`, `connect-src`, `worker-src` |
| `https://huggingface.co`, `https://*.huggingface.co`, `https://*.hf.co` | Descarga de modelos Whisper (tiny/base/small) y sus redirecciones | `connect-src` |
| `blob:` | Worker de Whisper, AudioWorklet de captura, reproducción bajo demanda y descargas | `script-src`, `worker-src`, `connect-src`, `media-src`, `img-src` |
| `data:` | Audios e imágenes generados en memoria | `connect-src`, `media-src`, `img-src` |
| `'wasm-unsafe-eval'` | Compilación de WebAssembly para Whisper (**no** habilita `eval` de texto) | `script-src` |

Todo lo demás queda bloqueado bajo `default-src 'none'`.

---

## 5. Cómo volver atrás si la CSP rompe algo y cómo repetir las pruebas de seguridad

### Si la CSP bloquea algo en un navegador
1. Revisar la consola del navegador buscando «Content Security Policy» para ver la directiva y dirección exactas.
2. Si es un dominio legítimo nuevo, pedir permiso a Ignacio y actualizar CSP + tabla anterior + pruebas de seguridad.
3. Solo en emergencia temporal se puede retirar `<meta http-equiv="Content-Security-Policy" …>` de `index.html` registrándolo en `CAMBIOS.md` (no afecta datos guardados).

### Pruebas repetibles (con datos 100 % inventados)
- **XSS:** guardar en `localStorage['notasvoz.gamma.v1']` una nota ficticia con `<img src=x onerror="window.__xss=1">`, recargar y comprobar que `window.__xss` sigue `undefined` y el texto se muestra literal.
- **CSP:** en consola, `fetch('https://example.com/', { mode: 'no-cors' })` debe ser bloqueado por CSP.
- **Automáticas:** `node --test tests/dictavoz-core.test.mjs` y el resto de suites en [README.md](README.md).

---

## 6. Pendientes de la revisión

- [x] Confirmar CSP sin `'unsafe-inline'` y carga modular en GitHub Pages en el Motorola G56 5G (**confirmado el 8/12/2026**).
- [x] Proteger `main` en GitHub (`U11`, **hecho el 8/12/2026**).
- [x] Implementar bóveda cifrada, audios cifrados por nota (E2), copia cifrada (K1), reproductor bajo demanda (E3), restauración (K2) y correcciones críticas C1–C5 (Fase 1, PR #84).
- [x] Retirar almacenamiento histórico de audio suelto y dependencia externa `lamejs` (P6, PR #86).
- [ ] Re-probar **paso 5** en Motorola (teléfonos, aviso al copiar sin anonimizar, Deshacer).
- [ ] Probar **protección cifrada completa** en Motorola (o definir validación directa sobre huella nativa `BiometricPrompt` + Keystore en la app Android según [docs/HOJA-DE-RUTA-APP-MOVIL.md](docs/HOJA-DE-RUTA-APP-MOVIL.md)).
- [ ] Probar **restauración K2** en Motorola con datos inventados (pestaña incógnito).
- [x] Eliminar dependencia de jsDelivr empaquetando Whisper y ONNX WASM localmente (`U10`, Hallazgo 2 — hecho en código y pruebas técnicas; validar transcripción en Motorola).
- [x] Probar la CSP actual en Firefox: **[prueba técnica · 15/12/2026]** Firefox 162 (Linux, sin pantalla) carga la app con la CSP sin `'unsafe-inline'` sin ninguna violación (Worker `blob:`, WebAssembly, AudioWorklet `blob:`, motor local de `vendor/transformers/`, diálogos). Falta [Motorola/Windows] y la transcripción completa en Firefox.
- [ ] Mensajes ante micrófono denegado/ausente y archivos dañados: revisados el 15/12/2026; los archivos dañados ya muestran un mensaje claro y la pantalla queda lista para reintentar. Con el micrófono denegado Firefox muestra el texto del navegador en inglés y un archivo vacío dice «supera 30 MB» (detalle y propuesta en [CAMBIOS.md](CAMBIOS.md)). Requiere cambios en `js/init.js`.

---

## 7. Registro histórico de auditorías (noviembre–diciembre 2026)

Resumen consolidado de hitos ya cerrados o unidos a `main` (detalle commit a commit en [CAMBIOS.md](CAMBIOS.md)):

- **15/11/2026:** prueba estática y dinámica XSS, primera política CSP y límites de importación de archivos (luego ajustado a 30 MB / 15 min en E2, `D4`).
- **16/11/2026:** bóveda cifrada AES-GCM (`DISENO-CIFRADO.md`), rediseño conversacional (`notasvoz.dictanota.v2` en `VAULT_KEYS`), base de audios por nota E1/E2 (`anSealChunk`), candado de pestaña `navigator.locks` con falla cerrada, `audioParts` y `anAudioHealth`, y aprendizaje automático con filtros.
- **17/11/2026:** copia cifrada solo lectura K1 (formato 1 con cadena SHA-256), reproductor bajo demanda E3 (liberación en 60 s / cambio de vista / bloqueo; autobloqueo 15 min activo, `D11`), capa única `vault.records` (#64), borradores confirmados (#59) y restauración K2 (#61/#65).
- **18–21/11/2026:** tema claro/nocturno (`theme`), subpantallas de Ajustes (`lastBackupAt`), auditoría independiente F1/F2/M1/M2 sobre audios en claro y respaldo previo K2 formato 2 (todo unido a `main` en #71, `8ccc08ac`), y formulario visible en Copias con mensajes honestos de descarga (unido en #73, `4211a02`).
- **8/12/2026:** auditoría de código en `main`, corrección de C1–C5 y A4–A8 (PR #84), mejoras de anonimización/audio/UI (PR #85), retiro de `notasvoz-gamma-audio` y `lamejs` (P6, PR #86), modularización `css/`+`js/` con CSP sin `'unsafe-inline'` (PR #87, confirmada en Motorola), correcciones del paso 5 (PR #88, `70f020c`), unificación de pruebas/CI bajo `dictavoz-*` (PR #89, `bdfc6bc`) y empaquetado local de Whisper/WASM en `vendor/transformers/` eliminando `cdn.jsdelivr.net` de la CSP (`U10`, `feat/whisper-local-offline`).
