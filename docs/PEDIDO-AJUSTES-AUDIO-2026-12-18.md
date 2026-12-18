# Pedido para otra IA · ajustes de audio, micrófono y menús (18/12/2026)

> Copiá y pegá el bloque de abajo en la IA. Está pensado para el formato de [docs/PEDIDOS.md](PEDIDOS.md). El estado de las ramas está en [docs/MAPA-DE-RAMAS-2026-12.md](MAPA-DE-RAMAS-2026-12.md).

```text
Trabajás en DictaVoz (repo github.com/ignabidon/notas-voz). Antes de hacer nada:
1) Revisá el último main, los PR abiertos y las ramas. Leé docs/MAPA-DE-RAMAS-2026-12.md: dice qué rama tiene qué y cuál depende de cuál.
2) Leé en este orden: AGENTS.md, SEGURIDAD.md, docs/INDICE.md, CONTINUAR-AQUI.md, docs/DECISIONES.md y CAMBIOS.md. El código de main manda sobre cualquier documento.
3) Reglas: rama propia desde el último main (nunca desde prueba/combinada), no tocar ramas ni PR de otra IA, no unir nada a main sin mi OK, no renombrar claves internas, no cambiar el formato de la bóveda, no borrar las ramas históricas, nunca usar datos reales de pacientes, CSP sin 'unsafe-inline', ningún nombre de IA en la interfaz. Explicame todo en español rioplatense claro y simple, y contame el plan antes de programar.

CONTEXTO VERIFICADO (probado por mí en un Motorola G56 5G, Android, con la app instalada):
- Con el micrófono en «Reducción de ruido» (valor 'std') el dictado de 30 s contando del 1 al 20 salió con 2 o 3 palabras. El diagnóstico mostraba «ruido 0.000» (silencio digital entre palabras: el filtro del teléfono corta la voz) y audio guardado con pérdidas de volumen.
- Con «Audio natural» ('raw') + el nivelador de volumen de la rama fix/volumen-bajo-y-reintento, el mismo dictado salió con las 20 palabras, 16 s de voz detectada sobre 20,7 s, y 6,3 s de proceso con el motor nativo.
- «Volumen automático» ('agc') no se probó en el teléfono.
- El aviso «casi solo números» al contar es normal, no es un error.

TU TAREA, en dos pedidos separados y en ramas separadas.

PEDIDO A (parte de main; requiere que la rama fix/volumen-bajo-y-reintento ya esté unida a main; si no lo está, frená y avisame):
A1. En Android nativo (globalThis.Capacitor?.isNativePlatform?.()), que el micrófono por defecto sea «Audio natural» ('raw'). Hoy el valor por defecto está en index.html (<select id="mic">, option 'std' con selected) y la configuración se carga en js/init.js (línea de «if (c.mic && hasOpt(...))»). Para instalaciones nuevas, por defecto 'raw'. Para quien ya tiene guardado 'std' en Android, una migración única con una marca en la configuración (que no pise una elección posterior mía). Dejá «Reducción de ruido» en la lista: en otros teléfonos o en la web puede servir. En la web no cambia nada.
A2. En Android nativo, esconder la opción «Compatibilidad» (el valor 'cpu' del <select id="accel">, que js/init.js ya renombra así en nativo) salvo que ya sea la elegida. Debe seguir funcionando como plan B automático cuando el motor nativo falla (no tocar esa lógica en js/app.js).
A3. Que tocar el fondo oscurecido de las hojas y menús desplegables de Ajustes los cierre (hoy solo cierran con la cruz o eligiendo una opción). Ya hay una implementación hecha en la rama feat/seis-mejoras-moto (commit 810de29, bloque «Hojas y diálogos comunes» en js/init.js, y su prueba tests/dictavoz-ui-seis-mejoras.mjs). Portá SOLO ese cambio (cherry-pick parcial o reescritura), sin traer el resto de ese commit, sin tocar esa rama y respetando las preguntas donde tocar afuera no debe cancelar nada importante.

PEDIDO B (solo si feat/apk-audio-seguridad ya está unida a main; si no, frená y avisame):
B1. En android/app/src/main/java/ar/dictavoz/app/PlaybackService.java la notificación de reproducción es una notificación común con addAction(...). Android esconde esos botones hasta expandirla. Pasala a estilo de reproductor de medios (Notification.MediaStyle con setShowActionsInCompactView(0, 1)) para que «Pausar/Reanudar» y «Detener» se vean sin expandir. No toques RecordingService.java salvo que veas un problema real. Mantené los tipos de servicio, el manejo de ACTION_AUDIO_BECOMING_NOISY y las pruebas de BackgroundTest.java.

AL TERMINAR cada pedido, en el mismo PR: entrada en CAMBIOS.md, CONTINUAR-AQUI.md reescrito sin apilar carteles, pruebas (node --test tests/dictavoz-*.test.mjs, las pruebas de Chrome de .github/workflows/dictavoz-ci.yml y, si tocás Android, el emulador de dictavoz-android-apk.yml). Informá siempre en tres niveles separados: (a) código guardado, (b) pruebas técnicas, (c) probado en el Motorola G56 5G (solo si yo lo confirmo; si no, escribí «no probado»). Dejá la rama sin unir y avisame qué APK probar.
```
