# DictaVoz

> **Antes de editar el proyecto:** leer [SEGURIDAD.md](SEGURIDAD.md), [AGENTS.md](AGENTS.md), [CONTINUAR-AQUI.md](CONTINUAR-AQUI.md), [docs/INDICE.md](docs/INDICE.md) y [docs/DECISIONES.md](docs/DECISIONES.md).

**Versión web actual publicada:** `https://ignabidon.github.io/notas-voz/`  
**Arquitectura actual (`main`):** aplicación web local modular sin bundler (`index.html` + `css/app.css` + `js/*.js`), con CSP estricta sin `'unsafe-inline'`.  
**Objetivo a mediano plazo:** convertirse en una **aplicación personal instalada en Android**, 100 % independiente de la web, con almacenamiento propio amplio y huella nativa (ver [docs/HOJA-DE-RUTA-APP-MOVIL.md](docs/HOJA-DE-RUTA-APP-MOVIL.md)).

> **Aviso de seguridad (versión experimental):** **no usar con datos reales de pacientes** hasta completar la validación física en el celular y cerrar los hallazgos pendientes en [SEGURIDAD.md](SEGURIDAD.md).

---

## Qué hace DictaVoz

DictaVoz permite dictar notas de voz, transcribirlas localmente en el dispositivo sin enviarlas a un servidor propio, organizarlas en cuadernos, anonimizar datos personales antes de compartir y resguardar todo con cifrado opcional.

### Cuatro pantallas principales
1. **Dictar:** grabación de voz (iniciar, pausar/reanudar, marcas, cronómetro), carga de archivos de audio (hasta **30 MB** y **15 minutos**) y selector del cuaderno de destino (`Se guarda en: …`).
2. **Cuadernos:** organización de notas en formato conversacional (burbujas con sello de fecha y hora inmutable), búsqueda por nombre, menú `⋯` por nota (Copiar, Editar, Anonimizar, Mover, Borrar), reproductor compacto bajo demanda y botón **Transcribir audio** cuando una grabación quedó sin texto.
3. **Anonimizar:** reemplaza nombres de personas, relaciones familiares, correos, fechas y teléfonos por etiquetas (`[Persona 1]`, `[Madre de P-001]`, `[número]`) con vista previa, copia directa anonimizada y botón Deshacer. Es automática y puede fallar: **revisar siempre el resultado**.
4. **Ajustes:** 7 subpantallas —*Protección y contraseña*, *Copias de seguridad*, *Espacio y audios guardados*, *Calidad de transcripción*, *Diccionario y correcciones*, *Diagnóstico* y *Borrar datos*— más tamaño de texto (*Compacto / Normal / Grande*) y apariencia (*Clara / Nocturna / Automática*).

### Transcripción y corrección
- **Whisper local (recomendado):** corre en un Web Worker con `@huggingface/transformers@3.8.1` y sus binarios ONNX WASM empaquetados localmente en `vendor/transformers/` (sin jsDelivr; solo descarga modelos de voz la primera vez). Incluye texto de arranque rioplatense y diccionario personal con voseo.
- **Dictado del navegador (solo local, en pausa):** solo se habilita si el dispositivo confirma un paquete de español instalado localmente (`processLocally = true`). Nunca activa servicios remotos.
- **Corrección contextual y aprendizaje automático:** corrige palabras seleccionadas y puede recordar correcciones frecuentes en *Ajustes › Diccionario* (sin aprender nombres propios con mayúscula ni cifras).

### Privacidad, cifrado y copias de seguridad
- **Protección opcional (AES-GCM 256):** cifra notas, borrador, copia para deshacer, tabla de personas, diccionario y audios por nota. Desbloqueo con contraseña (PBKDF2-SHA256, 600.000 iteraciones), código de recuperación único y huella (WebAuthn PRF en web; previsto `BiometricPrompt` + Keystore en la app Android). Autobloqueo tras 15 minutos de inactividad (nunca mientras graba o transcribe). Detalle en [DISENO-CIFRADO.md](DISENO-CIFRADO.md).
- **Conservar audio:** activado por defecto en instalaciones nuevas; adjunta el audio a su nota (cifrado con bóveda abierta; sin cifrar y con advertencia si está apagada). Lo que se exporta (`.txt`, Word, portapapeles) sale sin cifrar.
- **Copias cifradas verificables (K1/K2):** permite crear copias (*Completa* o *Solo texto*), verificar integridad y restaurar en instalación vacía o reemplazando datos con respaldo previo obligatorio y doble confirmación *(restauración experimental, pendiente de prueba física en el Motorola)*.

---

## Organización del proyecto

### Código de la aplicación (en el repositorio `ignabidon/notas-voz`)
| Ruta | Para qué sirve |
|---|---|
| `index.html` | Entrada HTML oficial (sin scripts ni estilos en línea; CSP sin `'unsafe-inline'`). |
| `css/app.css` | Hoja de estilos unificada (variables claro/nocturno, diseño móvil y accesibilidad). |
| `js/` | Módulos locales en orden: `theme.js`, `router.js`, `vault.js`, `pure.js`, `bundled-models.js`, `app.js`, `audio.js`, `backup.js`, `init.js`. |
| `vendor/transformers/` | Motor Whisper `@huggingface/transformers@3.8.1` + ONNX WASM empaquetados localmente con manifiesto `SHA256SUMS.json` (`U10`). |
| `android/` + `scripts/` | Proyecto Capacitor Android (`ar.dictavoz.app`), privacidad sin backups automáticos y scripts de empaquetado + verificación SHA-256 de Whisper Base (`M4`). |
| `tests/` | 5 suites unitarias en Node (**210 pruebas**) y 23 suites de navegador en Chrome, más `load-app.mjs` y `serve.mjs`. |
| `.github/workflows/` | `dictavoz-ci.yml` (check obligatorio `prueba-estatica`) y `dictavoz-android-apk.yml` (compilación automática del APK). |

### Documentación esencial
Ver el mapa completo, jerarquía y tabla de identificadores técnicos heredados en [docs/INDICE.md](docs/INDICE.md).

- [CONTINUAR-AQUI.md](CONTINUAR-AQUI.md) — Estado vigente de hoy y próximos pasos.
- [docs/DECISIONES.md](docs/DECISIONES.md) — Registro único de decisiones de Ignacio.
- [docs/HOJA-DE-RUTA-APP-MOVIL.md](docs/HOJA-DE-RUTA-APP-MOVIL.md) — Plan a mediano plazo hacia la app personal Android.
- [docs/PLAN-RENOMBRADO-PRUEBAS.md](docs/PLAN-RENOMBRADO-PRUEBAS.md) — Mapa para unificar los nombres de pruebas y CI bajo `dictavoz-*`.
- [AGENTS.md](AGENTS.md) · [SEGURIDAD.md](SEGURIDAD.md) — Reglas permanentes de desarrollo y seguridad.
- [DISENO-CIFRADO.md](DISENO-CIFRADO.md) — Especificación de la bóveda cifrada.
- [docs/PLAN-ALMACENAMIENTO-CIFRADO.md](docs/PLAN-ALMACENAMIENTO-CIFRADO.md) — Tablero de hitos técnicos.
- [docs/PEDIDOS.md](docs/PEDIDOS.md) — Plantillas de pedidos para trabajar con IA.
- [docs/PRUEBA-CORTA-MOTOROLA.md](docs/PRUEBA-CORTA-MOTOROLA.md) — Guía corta de pruebas físicas en el Motorola G56 5G.
- [CAMBIOS.md](CAMBIOS.md) — Bitácora técnica cronológica.

> Los respaldos históricos del repositorio se conservan en las ramas `archivo-antes-de-delta-2026-11-15` y `respaldo-delta-07-antes-de-delta-08`.

---

## Cómo ejecutar las pruebas

```bash
# Pruebas unitarias en Node (210 pruebas; Windows y Linux)
node --test tests/dictavoz-core.test.mjs tests/dictavoz-borradores-audio.test.mjs tests/dictavoz-restauracion.test.mjs tests/dictavoz-audio-integridad.test.mjs tests/dictavoz-registros.test.mjs

# Ejemplos de pruebas de interfaz en Chrome (en Windows se puede definir CHROME_BIN)
node tests/dictavoz-ui-general.mjs
node tests/dictavoz-ui-whisper-local.mjs
```

El CI de GitHub Actions ejecuta las 5 suites de Node y las 23 suites de Chrome en cada push a `main` y en cada Pull Request. Para el estado real de pruebas físicas en el Motorola G56 5G, ver [CONTINUAR-AQUI.md](CONTINUAR-AQUI.md) y [docs/PRUEBA-CORTA-MOTOROLA.md](docs/PRUEBA-CORTA-MOTOROLA.md).
