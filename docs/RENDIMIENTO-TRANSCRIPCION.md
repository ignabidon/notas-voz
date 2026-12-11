# DictaVoz · Demora de transcripción

Estado al 11/12/2026. Objetivo pedido por Ignacio: reducir el tiempo entre **Detener** y la transcripción terminada. Base revisada: `main` en `fe4f21d` (PR #93). Entregas: PR [#96](https://github.com/ignabidon/notas-voz/pull/96) (unido, `aae3e6c`) y PR [#97](https://github.com/ignabidon/notas-voz/pull/97) (reemplaza a #95).

## Hallazgos y trabajo concreto

| Etapa | Hallazgo | Acción / estado |
|---|---|---|
| Entrega de fragmentos | En `main`, un tramo corto con pausa larga puede quedarse esperando hasta Detener. | PR [#95](https://github.com/ignabidon/notas-voz/pull/95) adelantaba tramos en vivo de al menos 8 s tras 2 s de pausa. PR [#97](https://github.com/ignabidon/notas-voz/pull/97) lo reemplaza: adelanta **solo si Whisper está libre** (sin cola ni procesamiento), para no sumar ventanas de 30 s a una cola atrasada. |
| Preparación de PCM | `toMono16k` volvía a renderizar audio ya decodificado a 16 kHz. En otras frecuencias concatenaba un buffer completo antes de copiarlo al canal del conversor. | Rama `perf/preparacion-audio-transcripcion`: salida directa a 16 kHz y copia de bloques al canal para 44,1/48 kHz. A 48 kHz evita una asignación de 5,31 MiB por fragmento de 29 s. |
| Medición | El cronómetro de interfaz se reinicia al finalizar; el diagnóstico tenía tiempos de inferencia por fragmento, pero no la espera total después de Detener. | La misma rama agrega tiempo de preparación, espera previa a preparación y tiempo total hasta vaciar la cola. Solo duraciones en memoria, sin texto/audio ni nuevas claves de almacenamiento. Cancelar o iniciar otra sesión limpia la medición. |
| Inferencia de Whisper | El costo de ejecutar el modelo permanece. Más fragmentos pueden aumentar el trabajo total porque Whisper procesa ventanas de 30 s. | Evaluar #97 en el Motorola con el mismo audio; el adelanto en la entrega no equivale a una reducción garantizada del tiempo final. Caso límite: detener pocos segundos después de un adelanto deja dos tramos seguidos. |

Se conservan el modelo, sus parámetros, `minSec`/`maxSec`, Worker, reintentos, cancelación y audios guardados. Esta rama complementa #95 sin modificar su rama ni incorporar el almacenamiento nativo de #94.

## Evidencia de laboratorio

Chrome/Chromium de escritorio, ondas sintéticas, sin descargar modelos ni ejecutar inferencia real:

- Comparación con el conversor anterior: 29 s a 16, 44,1 y 48 kHz producen **464.000 muestras**, con diferencia máxima **cero** en las tres frecuencias.
- Medianas de 7 repeticiones en la primera corrida: 16 kHz **4,0 → 0,5 ms**; 44,1 kHz **8,7 → 9,6 ms**; 48 kHz **9,4 → 8,3 ms**. Son milisegundos de preparación y varían entre corridas. No se demuestra una mejora de velocidad a 44,1/48 kHz; sí se elimina un buffer completo.
- Simulación separada de #95: 9 s de voz y silencio hasta Detener a los 15 s. A 48 kHz entrega el mismo audio con voz a los **11,09 s**, frente a **15,02 s** en `main` (unos 3,9 s antes). Verificado también a 16 y 44,1 kHz; la política para archivos importados permanece igual. No mide cuándo termina Whisper.
- Pruebas de preparación y cronómetro integradas en `tests/dictavoz-core.test.mjs` y `tests/dictavoz-ui-whisper-local.mjs`; esta última compara PCM real y verifica el flujo hasta el editor con Whisper simulado. Ya corre en CI, sin suite nueva.

## Próxima medición en Motorola

Usar únicamente voz y contenido inventados, el mismo modelo Base y la misma configuración. Comparar la versión base y las mejoras con tres grabaciones: corta (5–10 s), 30 s continuos y 60 s con pausas de más de 2 s. Repetir tres veces con el modelo ya cargado; registrar por separado la primera grabación después de abrir la app.

En **Ajustes → Diagnóstico → Detalles técnicos de la última grabación**, copiar: frecuencia de captura, preparación de audio, tiempos de procesamiento por fragmento y **«Espera desde Detener hasta finalizar»**. Comparar la mediana de espera y revisar que no falten palabras. Una grabación cancelada no cuenta como transcripción completa.

**Validación física de estas mejoras: pendiente.** La optimización de PCM es pequeña; no se promete que resuelva por sí sola una demora de varios segundos.
