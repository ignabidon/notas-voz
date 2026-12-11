# DictaVoz · Coordinación cuando trabajan dos o más IA

> **Para qué sirve:** evitar que dos IA (por ejemplo Antigravity y ChatGPT/Codex) se pisen el código, dupliquen trabajo o rompan `main`.  
> **Última actualización:** 11/12/2026. Complementa [../AGENTS.md](../AGENTS.md) §1 y [DECISIONES.md](DECISIONES.md) (`W1`–`W4`).

---

## 1. Reglas de oro

1. **GitHub (`ignabidon/notas-voz`, rama `main`) es la única fuente de verdad.** Ninguna copia local suelta (como carpetas de documentos en el escritorio) reemplaza a `main`.
2. **Una rama y un PR por tarea, con prefijo de autor.** Por ejemplo `antigravity/…` o `codex/…` (o `feat/…`, `fix/…` indicando la IA en el cuerpo del PR y en `CAMBIOS.md`, nunca en la interfaz `U9`).
3. **Reservar antes de programar:** al empezar una tarea, abrir enseguida un **PR en borrador (draft)** indicando qué paso abarca y qué archivos principales va a tocar. Antes de crear una rama nueva, revisar siempre los PRs abiertos para no chocar.
4. **No editar la rama de otra IA** salvo instrucción expresa de Ignacio (si hay que ajustar un PR ajeno, comentar en el PR o abrir una rama nueva propia desde esa base y explicarlo).
5. **Repartir por zonas, no por archivos sueltos:** especialmente `js/app.js` (el archivo más grande). Conviene que a la vez solo una IA toque una misma zona funcional (por ejemplo, una en audio/Whisper y otra en Android o documentación).
6. **Archivos compartidos al final:** `CAMBIOS.md` y `CONTINUAR-AQUI.md` se actualizan justo antes de cerrar el PR, después de traer el `main` más reciente, para reducir conflictos.
7. **Unión a `main` (regla `W2`):** merge normal (sin squash) y siempre con CI completo en verde (Node + 23 suites Chrome + APK + emulador). **Una unión a la vez.** Solo las IA autorizadas por Ignacio en `DECISIONES.md` (`W2`) pueden unir directamente; el resto deja el PR listo para revisión.

---

## 2. Texto corto para pegarle a otra IA al sumarse

```text
Antes de tocar código en ignabidon/notas-voz:
1. Leé AGENTS.md, SEGURIDAD.md, CONTINUAR-AQUI.md y docs/COORDINACION-IA.md desde main actualizado.
2. Revisá los PRs abiertos en GitHub para no pisar ramas ni zonas en curso.
3. Creá una rama nueva desde main y abrí un PR en borrador al empezar indicando tu tarea y archivos.
4. No edites ramas de otra IA. Actualizá CAMBIOS.md y CONTINUAR-AQUI.md recién al final tras traer main.
5. Informá siempre en tres niveles: (a) código guardado · (b) pruebas técnicas · (c) validación física en Motorola G56 5G.
```
