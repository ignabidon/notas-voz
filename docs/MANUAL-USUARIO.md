# Manual de usuario · DictaVoz

> **Aviso importante (versión experimental):** mientras la validación física en el celular esté en curso, usá DictaVoz solo con **datos ficticios** (ver [SEGURIDAD.md](../SEGURIDAD.md)).

**DictaVoz** es una aplicación local para dictar notas de voz, transcribirlas en tu propio dispositivo con Whisper, organizarlas en **cuadernos**, aplicar **plantillas clínicas**, anonimizar datos personales antes de compartir y resguardar todo con **protección cifrada opcional**.

---

## 1. Las cuatro pantallas principales

La barra inferior te permite moverte en un toque entre cuatro pantallas sin interrumpir una grabación en curso:

| Pantalla | Para qué sirve |
|---|---|
| **Dictar** | Grabar con el micrófono, pausar, marcar momentos importantes, elegir en qué cuaderno guardar y subir archivos de audio (hasta 30 MB / 15 min). |
| **Cuadernos** | Leer tus notas organizadas por cuaderno, buscar, ordenar, escuchar audios adjuntos, editar, usar **plantillas clínicas**, copiar o exportar. |
| **Anonimizar** | Reemplazar nombres, relaciones familiares, teléfonos, correos y fechas por etiquetas o códigos antes de copiar o exportar. |
| **Ajustes** | Activar protección con contraseña/huella, crear o verificar copias cifradas, administrar espacio, elegir modelo de transcripción, apariencia y tamaño de texto. |

---

## 2. Dictar y subir archivos de audio

### Grabar una nota de voz
1. Entrá a **Dictar**.
2. Arriba a la derecha podés elegir si querés **Conservar audio** (`Sí` o `No`). Si está en `Sí`, la grabación queda adjunta a la nota para volver a escucharla después.
3. Tocá el botón circular **Grabar**.
4. Mientras grabás podés:
   - **Pausar / Reanudar** (también con la tecla `P` en computadora).
   - **Marcar momento** (tecla `M`): inserta una marca de tiempo en la transcripción para ubicar un pasaje clave al revisar.
   - Cambiar a otra pantalla sin cortar la grabación: aparece una barra fija inferior con el cronómetro y los controles de pausa y detención.
5. Al tocar **Detener**, Whisper termina de procesar los tramos pendientes y deja el texto listo como borrador para que lo revises y lo guardes.

### Elegir dónde se guarda
- Antes de grabar, tocá **«Se guarda en: Cuaderno nuevo»** para elegir un cuaderno existente o escribir un nombre para el cuaderno nuevo.
- Si dejás el nombre vacío, el cuaderno toma automáticamente la **fecha y hora** del guardado.

### Subir un audio ya grabado
- Tocá **Subir un audio** y elegí un archivo compatible (`.m4a`, `.mp3`, `.wav`, `.ogg`, `.opus`, `.aac`, `.amr`, `.webm`) de hasta **30 MB y 15 minutos**.
- La transcripción se hace localmente en tu dispositivo.

---

## 3. Organizar y editar en Cuadernos

### Lista de cuadernos
- En la parte superior ves el **conteo total** de cuadernos y notas.
- Podés **buscar por nombre** y **ordenar** la lista por:
  - *Más recientes* (actividad más nueva arriba),
  - *Nombre (A–Z)*, o
  - *Más notas*.
- Cada tarjeta muestra su inicial o ícono, nombre, cantidad de notas, fecha corta y (si está activada en Ajustes) la primera línea de la última nota.

### Dentro de un cuaderno
- Las notas se agrupan por **día** y cada una conserva su **sello de fecha y hora inmutable**.
- En cada nota tenés:
  - **Copiar** (o **Transcribir audio** si la grabación quedó sin texto).
  - Menú **«⋯»**: *Copiar*, *Editar*, *Anonimizar esta nota*, *Ver original* (si se guardó anonimizada con protección activa), *Mover a otro cuaderno*, *Quitar audio* y *Borrar esta nota*.
- Desde el menú **«⋯»** junto al título del cuaderno podés **Renombrar**, **Copiar todo**, **Pasar todo a otro cuaderno**, **Descargar .txt** o **Borrar cuaderno vacío**.

### Usar plantillas de notas clínicas
1. Abrí el editor tocando **Escribí una nota…**, **+ Nota en cuaderno nuevo** o **+ Nueva nota**.
2. Tocá el botón **Plantillas** en la barra superior del editor.
3. Elegí una de las seis estructuras clínicas disponibles:
   - **Evolución SOAP** (Subjetivo, Objetivo, Análisis, Plan)
   - **Primera entrevista / Admisión**
   - **Nota breve (DAP)** (Datos, Apreciación, Plan)
   - **Seguimiento de objetivos terapéuticos**
   - **Interconsulta / Derivación**
   - **Evaluación de crisis / Plan de seguridad**
4. La plantilla se inserta en el texto **sin borrar** lo que ya hayas escrito o dictado.

### Corregir palabras y diccionario personal
- Seleccioná cualquier palabra o frase en el editor y tocá **Corregir palabra** / **Corregir selección**.
- Si activás **Aprender de mis correcciones** en *Ajustes › Diccionario y correcciones*, DictaVoz recuerda correcciones de palabras en minúscula automáticamente (nunca aprende nombres con mayúscula ni números).

---

## 4. Anonimizar antes de compartir

> **Recordatorio:** la anonimización es automática y puede omitir algún dato o marcar de más. **Revisá siempre el texto final** antes de copiarlo o exportarlo. El audio original conserva la voz y no se anonimiza.

1. Desde un cuaderno abrí el menú **«⋯»** de una nota y tocá **Anonimizar esta nota** (o abrí la pestaña **Anonimizar**).
2. Tocá **Anonimizar nota** para reemplazar nombres, teléfonos, correos y fechas.
3. Si querés que una persona use siempre el mismo código en todas tus notas (por ejemplo, `Persona Inventada Uno` → `X-901`), abrí **Personas y códigos**, cargá el nombre, el vínculo opcional y el código (propio o generado).
4. En **Más opciones de anonimización** podés agregar palabras extra para ocultar (escuelas, apodos) o palabras que nunca deben ocultarse (por ejemplo, autores como `Freud` o `Winnicott`).
5. Si no te convence el resultado, tocá **Deshacer**.
6. Cuando la **protección cifrada está activa**, al guardar una nota anonimizada DictaVoz conserva el texto original cifrado para consultarlo desde **«⋯» › Ver original**.

---

## 5. Protección cifrada y copias de seguridad

### Activar la protección
1. Entrá a **Ajustes › Protección y contraseña › Activar protección**.
2. Elegí una contraseña de al menos **8 caracteres** (mejor una frase larga que recuerdes).
3. DictaVoz genera un **código de recuperación único**. **Anotalo en papel** y guardalo fuera del dispositivo: si olvidás la contraseña y perdés ese código, **nadie puede recuperar tus notas**.
4. Opcionalmente, activá el desbloqueo con **huella**.
5. Con la protección activa, la app se bloquea tras **15 minutos de inactividad** (nunca mientras grabás o transcribís). En la app Android también se bloquea **al salir**; en **Ajustes → Bloqueo automático** podés cambiarlo a 1, 5 o 15 minutos. Si estás escuchando un audio con la pantalla apagada, sigue sonando con la pantalla tapada y se bloquea al terminar. También podés tocar **Bloquear** en la barra superior en cualquier momento.

### Copias de seguridad cifradas (`.dictanota`)
1. Entrá a **Ajustes › Copias de seguridad**.
2. Elegí **Completa** (notas + audios adjuntos) o **Solo texto** (más liviana).
3. Tocá **Crear una copia** y guardá el archivo `.dictanota` fuera del dispositivo.
4. Usá **Verificar una copia** para comprobar que el archivo está íntegro y abre con tu contraseña.
5. **Restaurar una copia** permite recuperar tus datos en una instalación vacía o reemplazar los actuales (siempre creando antes un respaldo verificado y pidiendo doble confirmación).

---

## 6. Apariencia, lectura y accesibilidad

En **Ajustes › Lectura** podés ajustar:
- **Apariencia:** *Clara* (marfil y ciruela), *Nocturna* (modo oscuro de alto contraste) o *Automática* (sigue el tema del sistema). Las exportaciones a Word y TXT salen siempre en texto oscuro sobre fondo blanco.
- **Tamaño del texto:** *Compacto*, *Normal* o *Grande*.
- **Vista previa en la lista:** podés apagarla si alguien suele mirar tu pantalla para no mostrar fragmentos de notas en la lista de cuadernos.
- **Navegación por teclado y lectores de pantalla:** DictaVoz incluye enlace de salto al contenido principal, foco visible en todos los controles, botones táctiles de al menos 48 px y soporte para movimiento reducido y alto contraste del sistema.

---

## 7. Preguntas frecuentes

- **¿DictaVoz envía mis notas a internet?**  
  No. Todo el texto, los audios y la transcripción con Whisper ocurren en tu dispositivo. Solo se usa conexión si descargás un modelo de Whisper opcional (*Tiny* o *Small*).
- **¿Qué pasa si se corta la transcripción o falla Whisper?**  
  Si tenías **Conservar audio** activado, podés guardar la nota solo con el audio y volver a tocar **Transcribir audio** más tarde sin perder la grabación.
- **¿Puedo exportar mis notas a Word o texto plano?**  
  Sí: dentro de un cuaderno tocá **⋯ › Descargar .txt** para exportar todo el cuaderno, o abrí **Herramientas de la nota › Exportar este mensaje** para guardar la nota actual en **Word** o **.txt**. Recordá que esos archivos salen **sin cifrar**.
