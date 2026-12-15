# DictaVoz · Demora de transcripción

## 14/12/2026 · Android · Inicio de captura (PR #109)

ChatGPT · APK 57, prueba física en Motorola G56 5G: Base automático, cuatro hilos, grabación de 23 s, preparación 3,6 s, espera final 8,55 s; solo tres palabras y audio guardado con comienzo inaudible según Ignacio. No prueba una mejora válida de velocidad. En Android con motor nativo automático se difiere la preparación hasta el primer fragmento de voz (o Detener); se mantiene la fragmentación en vivo y el comportamiento web/Compatibilidad. Hipótesis de interferencia al iniciar, no causa confirmada. Sin cambios de almacenamiento, cifrado, filtros, permisos ni red. Pendiente CI y validación física.

## 13/12/2026 · Android · Procesamiento nativo de Whisper

Codex · La prueba física de la versión 48 confirmó descarga, reinicio y Small sin conexión, navegación, bloqueo y conservación de notas. Con 65 s de grabación la espera fue de 119,29 s en WASM con un hilo. No se midió una regresión con el mismo modelo.

En Automática se usa ONNX Runtime Android 1.23.2 con hasta cuatro hilos por operación y sin espera activa. Mantiene el Worker, la preparación del espectrograma y los modelos cuantizados existentes. El decodificador nativo en español usa selección voraz y caché de atención. El resultado puede diferir del motor anterior. Compatibilidad permite volver a WASM. Si falla el motor nativo se reintenta localmente con el mismo audio. No se cambian CSP, COOP/COEP, guardado ni cifrado.

La prueba del emulador exige reconocer voz sintética en español sin conexión con los tres modelos nativos. Para tiempos y resultado consultar Actions. La mejora de latencia y calidad en Motorola con el nuevo motor queda pendiente de validación física.

Laboratorio de PC, codificador Small sobre entrada sintética, mediana de tres ejecuciones con cuatro hilos 1,20 s frente a 2,60 s con uno. No mide la espera después de Detener ni la velocidad del teléfono. Se verifican los originales y la copia optimizada sin modificar las descargas.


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

## Ensayo del motor nativo · 13/12/2026

La misma frase sintética en español procesada con Small en la PC, sin incluir preparación del audio ni carga de pesos, produjo los mismos tokens en tres ensayos por configuración. Medianas de inferencia Java de 5,621 s con un hilo y 3,522 s con cuatro. No extrapolar a Android. En las tres variantes se comprobó en PC que cambiar la clasificación de las salidas auxiliares del codificador produjo diferencia máxima cero en last_hidden_state para la entrada de laboratorio.

El emulador API 35 reconoció voz sintética en español desconectado con Base, Small y Tiny. En las dos primeras pasadas con la frase de conteo, Small empleó 8,96 y 9,94 segundos sobre aproximadamente diez segundos de audio. No es la espera tras Detener. Si la orientación inicial produce un bucle se repite la decodificación sin ella y se conserva el cálculo del codificador. Una excepción del motor nativo activa la ruta anterior sobre el mismo audio.
