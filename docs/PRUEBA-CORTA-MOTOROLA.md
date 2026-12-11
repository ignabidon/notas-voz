# DictaVoz · Prueba corta en el Motorola G56 5G (Fase 4)

> **Para:** Ignacio. Este archivo conserva su nombre fijo. Lo actualiza la IA que cierre cambios visibles.  
> **Criterio (`W3`):** todo lo verificable en laboratorio ya pasó (230+ pruebas Node, 23 suites Chrome, emulador Android 15). Acá va **solo** lo que únicamente se confirma en el Motorola real, en unos 5–10 minutos.  
> **Usá solo datos 100 % inventados** («Persona Inventada Uno», código `X-901`). Nada de pacientes reales.  
> **Última actualización:** 11/12/2026 (sobre `main` con Fases 2B, 3A, 3B, 3C y modelos offline Tiny/Small).

---

## Qué ya quedó confirmado antes

- **9/12/2026 (APK experimental anterior):** instalación, arranque y uso básico confirmados.
- **8/12/2026 (Brave web):** carga modular con CSP sin `'unsafe-inline'`, modo nocturno + texto Grande, grabación/transcripción local con Whisper y reproductor móvil.
- **21/11/2026 (Brave web):** cerrar/reabrir, recuperar contraseña por código, descargar y verificar copia cifrada.

---

## Checklist corto del APK nuevo (Fase 4)

Instalá el último APK de GitHub Actions (`DictaVoz · Compilar APK Android` en `main`). No desinstales antes si querés probar la actualización sobre el APK previo.

| # | Qué hacés | Qué debería pasar |
|---|---|---|
| 1 | **Arranque y almacenamiento privado (2B):** abrir la app y crear/guardar una nota inventada. Cerrar la app por completo y volver a abrirla. | Abre sin errores; la nota sigue ahí y en *Ajustes › Espacio* dice *«Espacio privado de DictaVoz»*. |
| 2 | **Bóveda + huella nativa (3A):** en *Ajustes › Protección*, activar contraseña, anotar el código y activar **huella**. Tocar **Bloquear** y desbloquear con tu huella del Motorola. | Aparece el aviso nativo de huella de Android (sin Google Password Manager) y desbloquea directo. |
| 3 | **Modo avión tras reiniciar (Fase 1 + 2A):** activar **modo avión**, **reiniciar el teléfono**, abrir DictaVoz, grabar ~15 s con una pausa de 3 s leyendo texto inventado con **Whisper Base** y tocar **Detener**. | Transcribe sin internet. En *Ajustes › Diagnóstico › Detalles técnicos*, copiar la línea **«Espera desde Detener hasta finalizar»**. |
| 4 | **Pantalla apagada:** iniciar una grabación corta (~30 s), apagar la pantalla con el botón lateral, hablar unos segundos, encender y tocar **Detener**. | La grabación no se corta ni pierde audio. |
| 5 | **Original recuperable cifrado (3C · AO):** en Cuadernos, tocar **⋯ → Anonimizar esta nota** sobre una nota con «Persona Inventada Uno» y un teléfono; guardar. Luego tocar **⋯ → Ver original** y probar **Copiar cuaderno**. | Guarda la versión anonimizada con etiqueta *«original cifrado»*; **Ver original** abre el cuadro temporal de solo lectura; al copiar el cuaderno pregunta qué versión usar y avisa si hay notas sin anonimizar. |
| 6 | **Exportación directa (3B):** en *Ajustes › Copias de seguridad*, tocar **Crear copia cifrada** (`.dictanota`) y elegir una carpeta en el selector de Android. Luego tocar **Verificar una copia** y elegir ese archivo. | El selector nativo guarda el archivo y confirma el guardado; la verificación da **válida**. |
| 7 | *(Opcional)* **Modelo Tiny/Small offline (M4):** con Wi-Fi, en *Ajustes › Transcripción → Modelos sin internet*, descargar **Whisper Tiny** (~45 MB). Activar modo avión y transcribir con Tiny. | Descarga con progreso, verifica SHA-256 y funciona sin internet. |

---

## Cómo contarlo

Con una línea alcanza (captura solo si algo falla):

`1-6 bien · espera Detener: X,XX s · 7 omitido/bien`
