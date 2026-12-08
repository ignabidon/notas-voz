# DictaVoz · Prueba corta en el celular

> **Para:** Ignacio. Este archivo conserva su nombre fijo. Lo actualiza la IA que cierre cambios visibles.  
> **Criterio de pruebas (`W3`):** todo lo verificable en laboratorio se prueba antes; acá va **solo** lo que únicamente se confirma en el Motorola G56 5G, en pasos cortos.  
> **Usá solo datos inventados.** Nada de pacientes reales.  
> **Última actualización:** 8/12/2026 (sobre `main` `e15fd7f` + correcciones del paso 5).

---

## Qué ya quedó confirmado en el Motorola G56 5G (Brave)

- **8/12/2026:**
  - Carga modular en GitHub Pages bajo la **CSP nueva sin `'unsafe-inline'`** (paso 1).
  - **Modo nocturno + texto Grande** sin problemas ni destello claro (paso 2).
  - **Grabación y transcripción local con Whisper** con texto inventado (paso 3).
  - **Reproductor móvil:** reproducir, arrastrar la barra a la mitad, pausar y reanudar (paso 4).
- **21/11/2026:** cerrar/reabrir, recuperar contraseña con código de recuperación, descargar y verificar copia cifrada (10 cuadernos, 16 notas, 9 audios).
- **Correcciones preparadas tras tu reporte del paso 5 (listas para re-verificar al unir el PR):**
  1. Copiar sin anonimizar ahora avisa (incluye teléfonos, fechas y tabla de personas) y suma respaldo de portapapeles en Android.
  2. Teléfonos dictados con comas (`11, 5555, 1234`) o en palabras ahora se ocultan como `[número]`.
  3. **Deshacer** en Anonimizar se guarda en el borrador, funciona incluso tras guardar en la misma sesión, se oculta si no está disponible y suma **«Copiar texto anonimizado»** directo.

---

## Lo que queda por probar (corto)

Abrí `https://ignabidon.github.io/notas-voz/` en **una sola pestaña** de Brave (cerrá pestañas viejas antes). Usá solo datos inventados.

| # | Qué hacés | Qué debería pasar | Estado (8/12) |
|---|---|---|---|
| 1 | Abrir URL y recorrer las 4 pestañas. | Carga normal con la CSP sin `'unsafe-inline'`. | ✔ bien (8/12) |
| 2 | Modo nocturno + texto Grande. | Se aplica sin problemas ni destello claro. | ✔ bien (8/12) |
| 3 | Grabar y leer texto inventado con Whisper. | Transcribe y guarda la nota con audio. | ✔ bien (8/12) |
| 4 | Reproducir, arrastrar barra a la mitad, pausar y reanudar. | Salta al punto elegido y sigue sonando. | ✔ bien (8/12) |
| 5 | En una nota **sin anonimizar**, tocar **Copiar**. Luego **⋯ → Anonimizar → Anonimizar nota**, probar **Copiar texto anonimizado** y **Deshacer**. | Al copiar sin anonimizar avisa; al anonimizar oculta nombre **y** teléfono (con espacios, comas o palabras); **Deshacer** recupera el texto original. | ☐ re-probar tras fix |
| 6 | *(Opcional)* **Ajustes → Copias de seguridad → Restaurar** (en pestaña incógnito vacía con una copia inventada). | Selecciona el archivo de copia y restaura notas + audios. | ☐ sin probar |
| 7 | *(Opcional)* **Ajustes → Espacio y audios guardados → Solicitar almacenamiento persistente**. | Anotar si responde **Sí** o **No** (y confirmar que ya no aparece bloque de audio suelto viejo). | ☐ sin probar |

> Cuando avancemos con la **app personal instalada en Android** ([HOJA-DE-RUTA-APP-MOVIL.md](HOJA-DE-RUTA-APP-MOVIL.md)), esta guía pasará a cubrir la instalación del APK, grabación sin internet y huella nativa.

---

## Cómo contarlo

Una línea alcanza (captura solo si algo falló):

`5 bien · 6 omitido · 7 persistente: Sí/No`
