# Hilos y Fichas en la app habitual (U22)

La integración sobre 7b219a2 toma la interfaz de 3f0a42e y conserva el paquete, firma configurada, ícono y datos de la aplicación habitual. Para comprobar la actualización de la APK 71 usar el canal habitual y una copia verificada. La variante HF separada que se describe abajo corresponde al prototipo.

# DictaVoz HF · 14/12/2026

## 14/12/2026 · HF 2 · Ajustes y Anonimizar

Codex · Los paneles reutilizan las preferencias originales y admiten Atrás. Las reglas se abren desde Privacidad o Anonimizar. Se pueden agregar varios términos separados por comas y quitar cada uno por separado. Iconos SVG locales de Lucide, licencia en css/lucide-LICENSE.txt.

Rama experimental/hilos-fichas-20261214 desde 719d854. Referencia de diseño recuperada del hilo «Diseñar propuestas para DictaVoz», guía del kit y código de las maquetas. La aplicación usa sus controles de producción y conserva el orden Grabar, destino y carga de archivos. Los emblemas y la onda son reinterpretaciones en SVG y CSS. La onda es decorativa y no mide el micrófono.

| Componente | Clara · Fichas | Nocturna · Hilos |
|---|---|---|
| Interfaz | DM Sans | Manrope |
| Acción | #315D51 | #88DFEC |
| Detener | #B52E43 | #FF968D |
| Radio | 24 px | 50 px |
| Cuadernos | Fichas pastel | Tarjetas con borde violeta e hilo en las notas |

Space Grotesk para el reloj. Fuentes variables latinas de Fontsource y licencias OFL en css/fonts. Botón adaptable de 278 × 92 en 360 × 800, con mínimo de 72 px de alto en pantallas compactas. Automática sigue al sistema. Mantener la acción en el mismo lugar al grabar. Las vistas de bloqueo, protección, almacenamiento y anonimización muestran estados reales.

## Instalación histórica de la variante de laboratorio

Descargar el artefacto DictaVoz-Hilos-Fichas de la ejecución correspondiente, extraer el APK e instalar DictaVoz HF. Paquete independiente ar.dictavoz.app.hilosfichas con firma de laboratorio única por ejecución. No comparte notas con la app habitual. Usar solo datos inventados. No desinstalar la app habitual. Para reemplazar HF por otra compilación con otra firma hay que respaldar lo que se quiera conservar antes de desinstalar solo HF.

1. Probar la primera apertura y el permiso de micrófono. Grabar una frase inventada, pausar, reanudar, marcar y detener.
2. Comprobar transcripción local, editar, guardar y reabrir el cuaderno. Probar búsqueda por título, audio y menú de la nota.
3. Anonimizar una copia con nombres ficticios y verificar deshacer.
4. Alternar Clara, Nocturna y Automática en Ajustes. Probar letra grande, teclado, barras de Android y bloqueo.
5. Reiniciar y verificar persistencia. Probar respaldo con datos ficticios antes de quitar HF.

El emulador verifica guardar y reinstalar el mismo APK. La experiencia del micrófono, la biometría y la legibilidad exterior requieren prueba física. El prototipo no se incorpora como aplicación paralela dentro del APK. Ninguna pantalla de demostración reemplaza la protección real.

## HF 2 · Primera etapa

El catálogo Android muestra Rápida, Equilibrada y Precisa. La selección anterior sigue en uso hasta confirmar otra instalada. Quitar la activa requiere confirmar la vuelta a Equilibrada y guardar el cambio. Una interrupción del catálogo permite reintentar sin alterar preferencias. Se conservan las siete subpantallas, los identificadores de controles, los tamaños de texto y el bloqueo de privacidad. La interfaz web conserva su selector.

Verificación pendiente en Motorola con datos ficticios

- Descargar Precisa mientras Equilibrada está en uso. Cancelar y volver a descargar. Probar el bloqueo manual y automático durante una descarga larga y comprobar al regresar el estado real.
- Usar Precisa tras su verificación, reiniciar, quitarla y transcribir sin conexión con Equilibrada.
- Probar Atrás en Calidad de transcripción, cambiar el micrófono y probar el texto grande.
- Antes de instalar otro HF, verificar las copias. El canal actual sigue usando firma por compilación. No hay garantía de actualización directa desde HF 63.

La reorganización completa del índice de Ajustes, los paneles de selección y la nueva experiencia de anonimización corresponden a las siguientes entregas. No copiar el HTML autónomo del prototipo dentro de la app.
