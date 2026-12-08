# DictaVoz

> **Antes de editar:** leer [SEGURIDAD.md](SEGURIDAD.md), [AGENTS.md](AGENTS.md), [CONTINUAR-AQUI.md](CONTINUAR-AQUI.md) y [docs/DECISIONES.md](docs/DECISIONES.md).

**Aplicación publicada:** https://ignabidon.github.io/notas-voz/  
**Única versión activa:** [`index.html`](index.html) junto con `css/app.css` y `js/*.js` (sin bundler ni dependencias externas) en la rama `main`.

> **Aviso de seguridad (versión experimental):** hay una revisión de seguridad y correcciones abiertas en curso (ver [SEGURIDAD.md](SEGURIDAD.md)). **No usar con datos reales de pacientes** hasta resolver los hallazgos críticos y completar la validación en el celular.

> **Nombre:** la aplicación se llamaba *DictaNota* y desde el 17/11/2026 se llama **DictaVoz**. Cambió solo lo visible: el repositorio (`ignabidon/notas-voz`), la URL de Pages, las claves internas de almacenamiento y la extensión `.dictanota` de las copias **no cambian** para preservar compatibilidad.

---

## Qué hace DictaVoz

DictaVoz es una aplicación web local pensada para celular que permite dictar notas de voz, transcribirlas en el dispositivo sin enviarlas a un servidor propio, organizarlas en cuadernos, anonimizar datos personales antes de compartir y resguardar todo con cifrado opcional.

### Cuatro pantallas principales
1. **Dictar:** grabación de voz (iniciar, pausar/reanudar, marcas, cronómetro), carga de archivos de audio (hasta **30 MB** y **15 minutos**) y selector del cuaderno de destino (`Se guarda en: …`).
2. **Cuadernos:** organización de notas en formato conversacional (burbujas con fecha y hora de guardado inmutables), búsqueda por nombre, menú `⋯` por nota (Copiar, Editar, Anonimizar, Mover, Borrar), reproductor compacto bajo demanda y botón **Transcribir audio** cuando una grabación quedó sin texto.
3. **Anonimizar:** reemplaza nombres de personas, relaciones familiares, correos, fechas y números por etiquetas (`[Persona 1]`, `[Madre de P-001]`, `[número]`) con vista previa y botón Deshacer. Es automática y puede fallar: **revisar siempre el resultado**.
4. **Ajustes:** organizado en 7 subpantallas —*Protección y contraseña*, *Copias de seguridad*, *Espacio y audios guardados*, *Calidad de transcripción*, *Diccionario y correcciones*, *Diagnóstico* y *Borrar datos*— más tamaño de texto (*Compacto / Normal / Grande*) y apariencia (*Clara / Nocturna / Automática*).

### Transcripción y corrección
- **Whisper local (recomendado):** corre en un Web Worker dentro del navegador con `@huggingface/transformers@3.8.1` (modelos Tiny / Base / Small; solo descarga la librería y los modelos desde internet la primera vez). Incluye texto de arranque rioplatense y diccionario personal con voseo.
- **Dictado del navegador (solo local):** deshabilitado salvo que el navegador confirme un paquete de español instalado localmente (`processLocally = true`). Nunca activa dictado remoto automáticamente.
- **Corrección contextual y aprendizaje automático:** permite corregir palabras seleccionadas y opcionalmente recordar correcciones frecuentes en *Ajustes › Diccionario*.

### Privacidad, cifrado y copias de seguridad
- **Protección con contraseña y huella (opcional):** cifra notas, borrador, copia para deshacer, personas, diccionario y nuevos audios por nota con AES-GCM de 256 bits, desbloqueo por contraseña (PBKDF2-SHA256, 600.000 iteraciones), código de recuperación único y huella (WebAuthn PRF). Autobloqueo tras 15 minutos de inactividad (nunca mientras graba o transcribe). Detalles en [DISENO-CIFRADO.md](DISENO-CIFRADO.md).
- **Conservar audio:** activado por defecto en instalaciones nuevas; guarda el audio unido a su nota (cifrado si la bóveda está abierta, o sin cifrar si está apagada, con advertencia en Ajustes). Lo que se descarga (`.txt`, Word, audio) o se copia/comparte sale sin cifrar.
- **Copias cifradas (`.dictanota`, K1/K2):** permite **crear** copias cifradas (*Completa* o *Solo texto*), **verificar** su integridad y **restaurar** en instalación vacía o reemplazando datos existentes con respaldo previo obligatorio y doble confirmación (*experimental, restauración pendiente de prueba física en el Motorola*).

---

## Organización del repositorio

| Ruta | Para qué sirve |
|---|---|
| `index.html` | Punto de entrada HTML de la aplicación oficial (sin scripts ni estilos en línea; CSP sin `'unsafe-inline'`). |
| `css/app.css` | Hoja de estilos unificada (variables de tema claro/nocturno, diseño móvil y accesibilidad). |
| `js/` | Módulos locales sin bundler cargados en orden: `theme.js`, `router.js`, `vault.js`, `pure.js`, `app.js`, `audio.js`, `backup.js`, `init.js`. |
| `CONTINUAR-AQUI.md` | Estado vigente en una página, PRs abiertos y próximos pasos. |
| `docs/DECISIONES.md` | Registro único de decisiones del propietario. |
| `docs/INDICE.md` | Mapa de documentos y reglas de jerarquía. |
| `AGENTS.md` / `CLAUDE.md` | Reglas permanentes para editar el código y trabajar entre IA. |
| `SEGURIDAD.md` | Reglas de seguridad, política CSP, orígenes permitidos y hallazgos abiertos. |
| `DISENO-CIFRADO.md` | Especificación de la bóveda cifrada. |
| `CAMBIOS.md` | Bitácora técnica cronológica. |
| `tests/` | 5 suites unitarias en Node (206 pruebas), 22 suites de navegador en Chrome y utilidades `load-app.mjs`/`serve.mjs`. |
| `.github/workflows/verificar-delta.yml` | Flujo de CI en GitHub Actions. |

> Prototipos antiguos y respaldos históricos se conservan intactos en las ramas `archivo-antes-de-delta-2026-11-15` y `respaldo-delta-07-antes-de-delta-08`.

---

## Cómo ejecutar las pruebas

```bash
# Pruebas unitarias en Node (206 pruebas; compatible con Windows y Linux)
node --test tests/delta.test.mjs tests/entrega2.test.mjs tests/k2-reemplazo.test.mjs tests/p2-correcciones.test.mjs tests/capa-registros.test.mjs

# Pruebas de interfaz en Chrome (ejemplo; en Windows podés definir CHROME_BIN)
node tests/browser.mjs
node tests/dictar-simple-browser.mjs
```

El CI de GitHub Actions ejecuta las 5 suites de Node y las 22 suites de Chrome en cada push a `main` y en cada Pull Request. Para el estado de pruebas físicas en el Motorola G56 5G, consultar [CONTINUAR-AQUI.md](CONTINUAR-AQUI.md) y [docs/PRUEBA-CORTA-MOTOROLA.md](docs/PRUEBA-CORTA-MOTOROLA.md).
