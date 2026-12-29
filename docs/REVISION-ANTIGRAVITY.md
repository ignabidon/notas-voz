# DictaVoz · Guía de revisión para Antigravity (29/12/2026)

> **Para quién:** Antigravity (u otra IA) que toma la revisión final de DictaVoz.
> **Escrita por:** Claude, a pedido de Ignacio. Es un punto de partida, no reemplaza a [AGENTS.md](../AGENTS.md), [SEGURIDAD.md](../SEGURIDAD.md) ni [DECISIONES.md](DECISIONES.md): si algo choca, mandan esos tres.
> **Regla de oro:** no usar datos reales de pacientes en ninguna prueba, captura ni log («Persona Inventada Uno», código `X-901`, audios sintéticos).

---

## 1. Estado al 29/12/2026

| Rama | Qué tiene | Estado |
|---|---|---|
| `main` | Versión oficial. Publica la página web (`https://ignabidon.github.io/notas-voz/`) y es la base del APK oficial. Último merge: PR #121 (APK más chico, segundo plano, bloqueo al salir, nivelador de voz baja). | Protegida, CI en verde |
| `feat/motor-al-toque` (PR #124) | Motor **«Al toque»** (tinyasr, commit fijo `39021c5`) + corrector de voseo (`js/criollo.js`). Elegido de entrada en Android; Whisper sigue en Ajustes › Transcripción. La web no cambia (Al toque solo existe donde viene incluido). | **Ya unido a `main` (`9d4849e`, 29/12).** Unión de `js/init.js` y `tests/dictavoz-core.test.mjs` revisada (sin conflictos ni regresiones). **Ignacio lo probó en su Motorola el 29/12: «mucho mejor que el otro»**. |
| `claude/friendly-ptolemy-ll9sea` (PR #122, Pedido A) | Ajustes de audio: «Audio natural» por defecto en Android, sin opción Compatibilidad, cierre de hojas. | **Ya en `main` vía PR #124** (29/12) |
| `claude/notificacion-medios` (PR #123, Pedido B) | Notificación de reproducción con estilo de reproductor (MediaStyle). | **Ya en `main` vía PR #124** (29/12) |
| `prueba/ajustes-y-medios`, `prueba/combinada`, `feat/seis-mejoras-moto`, `docs/mapa-de-ramas` | Ramas de prueba o ya absorbidas. | No unir. Candidatas a poda **solo con OK de Ignacio** |

**Choques resueltos (29/12):** A y B se sumaron a `feat/motor-al-toque` (PR #124, ya en `main`). Chocaban en `CAMBIOS.md`, `CONTINUAR-AQUI.md`, `js/init.js` (`saveCfg` guarda ahora `voseo`/`altoque` y `micRaw`) y `tests/dictavoz-core.test.mjs`. Revisión posterior (29/12): en web no agrega campos, en instalación vacía no guarda al abrir y en actualización Android persiste ambos cambios de forma limpia.

---

## 2. Arquitectura en 1 minuto

- **Sin bundler.** `index.html` + `css/app.css` + `js/*.js` + `vendor/transformers/` (Whisper local con SHA-256). CSP sin `'unsafe-inline'` y sin CDN (ver SEGURIDAD.md §1).
- **Archivos clave de `js/`:** `app.js` (2.800 líneas: motores, captura, editor, anonimización), `init.js` (arranque y ajustes), `pure.js` (funciones puras, testeables en Node), `vault.js` (bóveda cifrada), `backup.js` (copias K1/K2), `audio.js` (biblioteca de audio), `android-storage.js` (SQLite nativo), `criollo.js` (voseo, solo Al toque).
- **Motores de transcripción (`app.js`, `makeEngine`/`ensureModel`):** todos responden el mismo contrato `ready`/`result`/`error`. Whisper Base (incluido), Tiny y Small (descarga opcional), Whisper nativo ONNX Runtime Android y **Al toque** (Worker propio con el WASM de tinyasr). Flujo de cada parte: `cleanText → applyDict → liveAnon`.
- **Android:** Capacitor 7 en `android/`. Paquetes `ar.dictavoz.app` (estable), `.exp` (experimental) y `.prueba` («DictaVoz Prueba», se instala al lado de la oficial).
- **Modelos de Al toque:** no se versionan en git. `scripts/tinyasr-manifest.json` fija commit y SHA-256; `scripts/fetch-tinyasr.mjs` los baja y verifica; `scripts/prepare-android-web.mjs --with-tinyasr` los copia como `.gzip.bin` (Android quita «.gz» de los activos).

---

## 3. Cómo compilar y probar

```bash
npm ci
npm test                                   # 6 suites Node (rápido)
node --test tests/dictavoz-android-apk.test.mjs
node tests/dictavoz-ui-general.mjs         # una de las 27 suites de Chrome (ver .github/workflows/dictavoz-ci.yml)
```

- **CI completo:** `dictavoz-ci.yml` corre solo en cada PR y en `main` (7 suites Node + 27 suites de Chrome).
- **APK:** `dictavoz-android-apk.yml` se lanza a mano (`workflow_dispatch`, tipo `experimental`/`estable`). Compila, prueba en emulador Android 15 y sube «DictaVoz Prueba» sin .zip.
- **Suite inestable conocida:** `dictavoz-ui-audio-candado.mjs` a veces falla y pasa al relanzar; no es un error del cambio.
- **Los artefactos de Actions vencen a los 14 días.**

---

## 4. Pendientes priorizados para pulir la app

1. ~~**Unir el PR #124 a `main`**~~ — **Hecho** (`9d4849e`, 29/12). Falta probar el APK resultante de `main` con la combinación completa en el Motorola.
2. **Licencia (a decidir por Ignacio).** tinyasr y `js/criollo.js` son GPL-3.0 y el repositorio es **público y sin archivo `LICENSE`**. Para uso personal no hay problema; si la app se reparte o el repo sigue público con el motor, conviene agregar `LICENSE` GPL-3.0 (o pasar el repo a privado). No decidir por él.
3. **Firma de «DictaVoz Prueba».** El workflow la firma con una clave nueva en cada corrida (`lab.p12`), así que cada Prueba nueva obliga a desinstalar la anterior (le pasó a Ignacio con la 105 → 110). Propuesta: clave fija en un secreto de GitHub solo para `.prueba`. La oficial ya usa una clave permanente (`DICTAVOZ_P12`).
4. **Al toque en uso real** (necesita a Ignacio en el Motorola): dictados largos (10 y 30+ min), voz baja, pantalla apagada, modo avión, consumo de memoria y batería, y que el voseo no «corrija» citas textuales con «tú». Revisar que el APK pasó de ~79 MB a ~114 MB.
5. **Validación física pendiente (Fase 4)**, ver [HOJA-DE-RUTA-APP-MOVIL.md](HOJA-DE-RUTA-APP-MOVIL.md): huella nativa, copia cifrada + desinstalar + restaurar (K2), exportación SAF, original recuperable (AO), paso 5 de anonimización y el nivelador de voz baja del 18/12. Hasta cerrarla, **no se usan datos reales**.
6. ~~**Documentación:** actualizar `CONTINUAR-AQUI.md`~~ — **Hecho** (29/12, rama `antigravity/docs-post-pr124`): tabla «Qué está en `main`» y conteos actualizados (`259/259` Node en 7 suites, `27` suites de Chrome).
7. **Seguridad menor abierta** (SEGURIDAD.md): acciones de GitHub fijadas por etiqueta y no por SHA (hallazgo 6); claves en memoria mientras suena audio en segundo plano (D14); textos de micrófono denegado en Firefox.
8. **Diseño e imágenes** (ver §5).

---

## 5. Qué conviene encargarle a Gemini (diseño e imágenes)

El diseño vigente es **Hilos y Fichas (`U22`) + Monograma D + Onda** ([diseno/HILOS-FICHAS.md](diseno/HILOS-FICHAS.md)). Cualquier imagen nueva tiene que respetarlo; no volver a propuestas de `docs/historial/`.

- **Pantalla de inicio de Android (splash):** `android/app/src/main/res/drawable*/splash.png` sigue siendo la **imagen por defecto de Capacitor** (la cruz azul). Es lo más visible y lo más fácil de mejorar: Monograma D + Onda sobre fondo Fichas (claro) y una versión Hilos (nocturno), en todas las densidades `port`/`land`.
- **Ilustraciones de estados vacíos** (cuaderno sin notas, sin audios, Anonimizar sin texto): hoy son solo texto.
- **Capturas para el manual y el tutorial** (`docs/MANUAL-USUARIO.md`, `docs/TUTORIAL-RAPIDO.md`): las viejas se borraron el 15/12; hay que sacar nuevas con datos inventados.
- **Imagen para la página web y para la ficha de la app** (si algún día se reparte).

**Límites técnicos para las imágenes:** la CSP solo permite imágenes locales (`img-src 'self' data: blob:`), así que van como archivo dentro del repo (SVG o PNG), nunca enlazadas de afuera. Preferir SVG para la interfaz. Comprobar contraste WCAG AA en claro y nocturno (`tests/dictavoz-ui-apariencia.mjs`).

---

## 6. Qué no tocar sin permiso de Ignacio

- Formato de la bóveda, cifrado, AAD (`dictanota|v1|…`), claves `notasvoz.*` y extensión `.dictanota` (M2).
- El commit fijo y los SHA-256 de `scripts/tinyasr-manifest.json` y `scripts/whisper-base-manifest.json`.
- La única lectura con `fetch` permitida (la de Al toque) y la CSP.
- Las ramas de respaldo `archivo-antes-de-delta-2026-11-15` y `respaldo-delta-07-antes-de-delta-08`.
- Publicar releases (el repo es público), unir a `main` o borrar ramas.
- Nombres de IA en la interfaz (U9): la autoría va solo en `CAMBIOS.md` y en los PR.

**Siempre informar en tres niveles:** (a) código guardado · (b) pruebas técnicas · (c) probado en el Motorola G56 5G (solo si Ignacio lo confirma).
