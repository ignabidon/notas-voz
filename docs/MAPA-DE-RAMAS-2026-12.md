# Mapa de ramas y pendientes · 18/12/2026

> Para no perder el hilo. Si algo de acá contradice al código de `main`, manda `main`. Pedidos para copiar a otra IA: [PEDIDO-AJUSTES-AUDIO-2026-12-18.md](PEDIDO-AJUSTES-AUDIO-2026-12-18.md).

## Ramas

| Rama | Qué tiene | Estado | Qué hacer |
|---|---|---|---|
| `main` | Versión oficial (4956a31 al 18/12) | protegida | No tocar directo |
| `feat/apk-audio-seguridad` | APK de ~78,8 MB (antes 140,9 MB), R8, solo arm64, bloqueo al salir, audio en segundo plano (servicios de micrófono y de reproducción), aviso de micrófono silenciado, FileProvider y CapacitorHttp quitados | CI verde, emulador verde. Probado en el Motorola: bloqueo al salir y reproducción en segundo plano con botones de la notificación | Unir a `main` solo con OK de Ignacio |
| `fix/volumen-bajo-y-reintento` | Nivelador de volumen antes de detectar voz, medición de lo descartado como silencio, sin reintento lento tras un bucle del motor nativo | CI verde. Probado en el Motorola con «Audio natural» (20 palabras en 20 s de dictado) | Unir a `main` primero (es chica e independiente) |
| `prueba/combinada` | Las dos anteriores juntas, solo para generar «DictaVoz Prueba» | Solo para probar | **No unir nunca.** Borrar cuando ya no haga falta |
| `feat/seis-mejoras-moto` | Trabajo de otra IA. De ahí se portaron el bloqueo al salir y el servicio de micrófono | Sin unir | No tocar. Quedan sin portar: huella en dos pasos, cierre de hojas al tocar el fondo, colores de Ajustes, menú del editor, fragmentos de audio de 3 s |
| `archivo-antes-de-delta-2026-11-15`, `respaldo-delta-07-antes-de-delta-08`, `respaldo-delta-2026-11-15-pre-revision` | Respaldos históricos | — | **No borrar** |

## Orden recomendado para unir

1. `fix/volumen-bajo-y-reintento` → `main`.
2. `feat/apk-audio-seguridad` → `main` (tras actualizarla con `main`).
3. Ajustes de micrófono y menús (Pedido A) y notificación de medios (Pedido B), cada uno en rama propia desde el `main` nuevo.
4. Borrar `prueba/combinada`.

## Hallazgos que no hay que olvidar

- **Causa del dictado malo:** el filtro «Reducción de ruido» del Motorola G56 corta la voz (diagnóstico «ruido 0.000»). Con «Audio natural» y el nivelador sale bien.
- **Antes, además,** el umbral de voz (`makeSegmenter`, tope fijo 0,015) tiraba como «silencio» los tramos de voz baja de más de 0,8 s. Ya hay un nivelador y una medición.
- **Reintento lento:** un bucle del decodificador nativo se reintentaba con el motor WASM (107 s para el mismo mal resultado). Resuelto en `fix/volumen-bajo-y-reintento`.
- **Capturas en negro:** es a propósito (pantalla protegida).
- **Firma:** «DictaVoz Prueba» se firma con una clave de laboratorio distinta en cada compilación. Para instalar una nueva hay que desinstalar solo esa app, nunca la de siempre.

## Pruebas físicas en el Motorola G56 5G

Hechas: bloqueo al volver, dictado con «Audio natural» y el motor rápido, audio en segundo plano con «Pausar» y «Detener» de la notificación, contraseña al volver.

Pendientes: grabar con la pantalla apagada y «Detener» desde la notificación; llamada durante un audio; desconectar auriculares; aviso de micrófono silenciado (Android 10+, detección aproximada); Whisper Base sin conexión y descarga de Small; exportar o compartir una nota sin bloqueo en medio; desbloqueo con huella; «Volumen automático».

## Otros pendientes

- El informe de «mejoras 1 a 10 del 12/12» nunca se encontró; hay que aportarlo si se quiere revisar.
- La notificación de reproducción muestra los botones solo al expandirla (Pedido B).
- Hojas y menús que no se cierran al tocar afuera (Pedido A3).
- Opciones del micrófono y de procesamiento confusas para el uso diario (Pedido A1 y A2).
- El peso del APK sigue incluyendo el motor WASM (5,3 MB) porque es plan B del motor nativo.
