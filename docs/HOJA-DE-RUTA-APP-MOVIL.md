# DictaVoz · Hoja de ruta hacia la app personal en Android

> **Estado:** Aprobada como objetivo estratégico a mediano plazo (8/12/2026, decisión **M1** en [DECISIONES.md](DECISIONES.md)).  
> **Propósito:** Dejar de depender del navegador y de la versión web (GitHub Pages) para tener **DictaVoz instalada directamente en el celular** (Motorola G56 5G) como aplicación personal, con almacenamiento estable, operación sin internet y desbloqueo nativo por huella.

---

## 1. Por qué dar este paso

Hoy DictaVoz funciona como aplicación web local modular (`index.html` + `css/app.css` + `js/*.js`, sin bundler). Esa arquitectura ya demostró que la transcripción local con Whisper, la anonimización y el cifrado funcionan en el celular, pero depender del navegador impone límites que una app instalada resuelve de raíz:

| Límite de la versión web (Brave) | Cómo lo resuelve DictaVoz en el celular |
|---|---|
| Techo bajo de `localStorage` (~5 MB) para texto | Almacenamiento nativo propio en archivos/base local de la app, sin techo de 5 MB (**resuelve el problema de T sin migraciones riesgosas en el navegador**). |
| Riesgo de limpieza automática de «datos del sitio» por el navegador | Los datos viven en el espacio privado de la app Android. |
| Dependencia de GitHub Pages, jsDelivr y Hugging Face para cargar código y modelos | Motor Whisper y modelos empaquetados o guardados localmente dentro de la app (**100 % offline** tras instalar). |
| Huella vía WebAuthn PRF (depende de Google Password Manager / soporte del navegador) | Huella nativa mediante **Android Keystore + `BiometricPrompt`**, independiente de cuentas de Google. |
| Descargas y micrófono condicionados por las pestañas del navegador | Permisos nativos de micrófono, control más estable de grabación y exportación directa a la carpeta de documentos/descargas. |

---

## 2. Estrategia técnica recomendada: Capacitor (reutilizar lo que ya funciona)

En lugar de reescribir la aplicación desde cero en otro lenguaje (Kotlin/Flutter) y perder meses replicando Whisper, la anonimización y la bóveda cifrada:

- **Núcleo reutilizado:** se empaqueta la misma interfaz modular actual (`index.html`, `css/app.css`, `js/*.js`) dentro de **Capacitor** para Android.
- **Capa nativa mínima y enfocada:**
  1. **Almacenamiento propio** (archivos cifrados / SQLite o IndexedDB respaldada por almacenamiento nativo persistente, gestionado desde la capa `vault.records`).
  2. **Biometría nativa:** `BiometricPrompt` + clave en **Android Keystore** (`setUserAuthenticationRequired(true)`), agregada como cuarta envoltura (`android`) en la cabecera de la bóveda (ver [../DISENO-CIFRADO.md](../DISENO-CIFRADO.md)).
  3. **Sistema de archivos y compartir:** guardar copias cifradas y exportaciones (`.txt`, Word) sin depender de las descargas del navegador.
  4. **Control de grabación y pantalla:** permiso nativo de micrófono y manejo seguro de energía mientras se graba o transcribe.
- **Distribución:** APK personal firmado e instalado directamente en el Motorola G56 5G (y eventualmente compartido de forma experimental con colegas cercanos). **Sin Google Play ni cuentas externas.**

---

## 3. Fases de ejecución (orden sugerido)

### Fase 0 · Cierre limpio de la base web (cerrada)
- Correcciones del paso 5 unidas a `main` (#88, `70f020c`; re-prueba física pendiente en Motorola, no frena el avance de laboratorio `W3`).
- Renombrado unificado de pruebas y CI bajo **DictaVoz** unido a `main` (#89, `bdfc6bc`).
- **Decisión aplicada (`M1`):** no ejecutar la migración compleja **T** (`localStorage` → IndexedDB) en la web; resolver el almacenamiento directamente en la app móvil.

### Fase 1 · Independencia offline del motor Whisper (PR 1 · `U10` y `M4`)
- **Hecho en código y pruebas (`feat/whisper-local-offline`):** `@huggingface/transformers@3.8.1` y sus archivos ONNX WASM (`ort-wasm-simd-threaded.jsep.mjs` y `.wasm`) empaquetados localmente en `vendor/transformers/` con manifiesto `SHA256SUMS.json`, `wasmPaths` apuntando a `'self'` y retiro definitivo de `cdn.jsdelivr.net` de la CSP (cierra Hallazgo 2 de [../SEGURIDAD.md](../SEGURIDAD.md)).
- **Estrategia de modelos acordada (`M4`, Opción A híbrida):**
  - **Whisper Base incluido en el APK** (descargado por GitHub Actions en tiempo de compilación con verificación SHA-256, sin versionar modelos grandes en git) para funcionar 100 % sin internet apenas se instala.
  - **Tiny y Small descargables opcionales en 1 toque** desde Ajustes (`ModelManager.java`, `feat/modelos-offline-y-docs`), verificados por SHA-256, guardados en almacenamiento permanente de la app (`noBackupFilesDir/dictavoz-models/`, no en caché volátil) y conservados al actualizar el APK.
  - Descargas silenciosas inesperadas durante la transcripción impedidas en Android; prueba definitiva en modo avión tras reiniciar el teléfono pendiente (Fase 4).

### Fase 2 · App Android con Capacitor, APK en CI y almacenamiento propio (`M4`)
- **Fase 2A (PR 2 · `feat/android-capacitor-apk`, hecho en código y CI):** proyecto Capacitor Android (`7.4.3`) en `android/` dentro de `ignabidon/notas-voz` (`ar.dictavoz.app` estable / `ar.dictavoz.app.exp` prueba), ícono adaptativo propio, permisos mínimos (`RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, `WAKE_LOCK`, `INTERNET`), `allowBackup="false"` + exclusión total en `backup_rules.xml` y `data_extraction_rules.xml`, `usesCleartextTraffic="false"`, empaquetado sin `docs/` ni `tests/` (`scripts/prepare-android-web.mjs`), Whisper Base fijado por SHA-256 (`scripts/whisper-base-manifest.json`, carga `local_files_only: true` sin red) y workflow `.github/workflows/dictavoz-android-apk.yml` que genera el APK descargable. **Validación física parcial (9/12/2026):** Ignacio confirmó instalación, arranque y uso básico en el Motorola G56 5G. Pantalla apagada, tiempos y modo avión tras reiniciar siguen sin confirmación.
- **Fase 2B (PR 3 · almacenamiento propio amplio + copias, propuesta en rama separada):** almacenamiento nativo (SQLite + archivos privados de audio, preservando el cifrado AES-GCM y las garantías de `DISENO-CIFRADO.md`) detrás de la capa única `vault.records`, y verificar exportación/restauración de copias cifradas y actualización del APK sin pérdida de datos. Como no hay datos clínicos reales que migrar desde pruebas web (`W4` y `M2`), la app nace limpia bajo **DictaVoz**, conservando compatibilidad de lectura con copias `.dictanota`.

### Fase 3 · Biometría nativa, copias y funciones clínicas pendientes
- **Fase 3A (hecha en `main`, PR #98 `3d3748a`):** **Android Keystore + `BiometricPrompt`** (`BiometricVault.java`) para desbloqueo diario con huella (`AUTH_BIOMETRIC_STRONG`, invalidación al sumar huellas nuevas, cuarta envoltura opcional `android` en la cabecera; contraseña y código de recuperación intactos). Pendiente de prueba física en Motorola.
- **Fase 3B (hecha en `main`, PR #99 `5657720`):** exportación directa de copias `.dictanota`, `.txt` y Word con el selector nativo de Android (`ACTION_CREATE_DOCUMENT`, transmisión por bloques de 512 KiB y confirmación de bytes). Pendiente de prueba física en Motorola.
- **Fase 3C (hecha en código y CI, `feat/original-recuperable-3c`):** **AO** (original recuperable cifrado, `D1`/`D3`/`D9`/`U8`/`Q2`): original guardado solo con bóveda activa, menú «Ver original» en cuadro de solo lectura, selector de versión con conteo de notas sin anonimizar al exportar/copiar, y retiro explícito de originales al quitar la protección. Pendiente de prueba física en Motorola.

### Fase 4 · Validación física en el Motorola G56 5G y pase a uso personal
- Generar APK firmado e instalarlo en el Motorola G56 5G.
- Ejecutar prueba integral con **datos inventados**:
  - Grabar 1, 10 y 30+ minutos con pantalla encendida/apagada y sin internet (modo avión).
  - Transcribir con Whisper local, reproducir audio y verificar que el autobloqueo de 15 min sigue activo (`D11`).
  - Desbloquear con huella nativa, contraseña y código de recuperación.
  - Crear copia cifrada, desinstalar/reinstalar el APK y restaurar verificando 100 % de notas y audios.
  - Anonimizar notas, revisar avisos antes de copiar/exportar y probar recuperación de original (cuando AO esté listo).
- Recién tras superar esta validación física y cerrar los hallazgos abiertos de [../SEGURIDAD.md](../SEGURIDAD.md) se habilita el uso personal real.

---

## 4. Criterios de seguridad y privacidad que se mantienen sin cambios

1. **Procesamiento 100 % local:** sin servidores propios, sin telemetría, sin cuentas de Google/Drive ni analíticas.
2. **Privacidad de datos:** jamás usar datos reales de pacientes en pruebas, capturas o diagnósticos.
3. **Transparencia:** no prometer anonimización infalible ni cifrado invulnerable; advertir siempre que lo exportado (`.txt`, Word, portapapeles) sale sin cifrar.
4. **Regla de los tres niveles:** cada hito móvil se informa por separado como *(a) código guardado · (b) pruebas técnicas · (c) probado físicamente en el Motorola G56 5G*.
