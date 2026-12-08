# DictaVoz · Prueba corta en el celular

> **Para:** Ignacio. Este archivo no cambia de nombre. Lo mantiene la IA que haga cada paso.
> **Aviso de Ignacio (17/11/2026):** tengo **limitaciones técnicas para hacer pruebas en el Motorola**. **Si una prueba se puede evitar, se evita**: las IA deben probar todo en laboratorio y pedirme solo lo que únicamente se ve en el teléfono, con pasos cortos y de a pocos. Los pasos que siguen sin probar **no frenan** el avance.
> **Usá solo datos inventados.** Nada de pacientes reales.
> **Última actualización:** 8/12/2026 (con tu reporte real del Motorola G56 5G sobre `main` `e15fd7f` + correcciones del paso 5).

## Dónde estás (confirmado en Motorola G56 5G · Brave)

- **Confirmado el 8/12/2026:**
  - Carga modular desde GitHub Pages bajo la **CSP nueva sin `'unsafe-inline'`** (paso 1).
  - **Modo nocturno + texto Grande** sin problemas (paso 2).
  - **Grabación y transcripción local con Whisper** usando texto inventado (paso 3).
  - **Reproductor móvil:** reproducir, arrastrar la barra a la mitad, pausar y reanudar (paso 4).
- **Confirmado antes (21/11/2026):** cerrar/reabrir, recuperar contraseña por código, descargar y verificar copia cifrada (10 cuadernos, 16 notas, 9 audios).
- **Hallazgos del 8/12/2026 en el paso 5 (corregidos en código, listos para re-verificar):**
  1. Copiar sin anonimizar no avisaba → corregido (`scanLeft` suma teléfonos/fechas/tabla `people`, `anonOk` advierte también en notas sin etiquetas de anonimización, y `convCopy` agrega respaldo de portapapeles).
  2. Teléfono inventado sin anonimizar → corregido (`anonMaskNumbers` detecta teléfonos con comas como `11, 5555, 1234` y dictados en palabras).
  3. «Deshacer» en Anonimizar quedaba visible sin hacer nada → corregido (`anonBackup` se guarda en el borrador, revierte incluso si se guardó en la misma sesión, se oculta `#undo` cuando está deshabilitado y se suma **«Copiar texto anonimizado»** directo).

## Lo que queda por probar (opcional y corto)

Abrí **https://ignabidon.github.io/notas-voz/** en **una sola pestaña** de Brave (cerrá pestañas viejas antes). Usá solo datos inventados.

| # | Qué hacés | Qué debería pasar | Estado (8/12) |
|---|---|---|---|
| 1 | Abrir URL y recorrer las 4 pestañas. | Carga normal con la nueva CSP sin `'unsafe-inline'`. | ✔ bien (8/12) |
| 2 | Modo nocturno + texto Grande. | Se aplica sin problemas ni destello claro. | ✔ bien (8/12) |
| 3 | Grabar y leer texto inventado con Whisper. | Transcribe y guarda la nota con audio. | ✔ bien (8/12) |
| 4 | Reproducir, arrastrar barra a la mitad, pausar y reanudar. | Salta al punto elegido y sigue sonando. | ✔ bien (8/12) |
| 5 | En una nota **sin anonimizar**, tocar **Copiar**. Luego **⋯ → Anonimizar → Anonimizar nota**, probar **Copiar texto anonimizado** y **Deshacer**. | Al copiar sin anonimizar avisa; al anonimizar oculta nombre **y** teléfono (con espacios, comas o palabras); **Deshacer** recupera el texto original. | ☐ re-probar tras fix |
| 6 | *(Opcional)* **Ajustes → Copias de seguridad → Restaurar** (en pestaña incógnito vacía con una copia inventada). | Descarga/selecciona el `.dictanota` y restaura notas + audios. | ☐ sin probar |
| 7 | *(Opcional)* **Ajustes → Espacio y audios guardados → Solicitar almacenamiento persistente**. | Anotar si responde **Sí** o **No** (y confirmar que ya no aparece bloque de audio suelto viejo). | ☐ sin probar |

## Cómo contarlo

Una línea alcanza (con captura solo si algo falló):

`5 bien · 6 omitido · 7 persistente: Sí/No`
