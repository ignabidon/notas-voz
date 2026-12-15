# Investigación de nuevas funcionalidades · DictaVoz

**Fecha:** 14/12/2026  
**Alcance:** Propuestas de evolución alineadas con la arquitectura local de DictaVoz (`M1–M4` en [DECISIONES.md](DECISIONES.md), CSP estricta sin nube ni telemetría, y privacidad clínica primero).

---

## Criterios de evaluación

Toda funcionalidad nueva en DictaVoz debe cumplir cuatro condiciones innegociables:
1. **100 % local y sin servidores propios:** cero envío de notas, audios o métricas a terceros.
2. **Compatible con la bóveda cifrada:** cualquier dato clínico nuevo debe vivir dentro de los registros cifrados (`vault.records` / SQLite privado en Android).
3. **Bajo mantenimiento:** sin introducir bundlers pesados ni dependencias externas frágiles en la web.
4. **Valor concreto para la práctica clínica diaria** (psicología y salud mental en español rioplatense).

---

## Funcionalidades investigadas y priorización

### 1. Inferencia nativa de Whisper en Android (`whisper.cpp` / ONNX Runtime nativo)
- **Problema actual:** En Android System WebView, Whisper corre en WASM a 1 hilo (sin `crossOriginIsolated` garantizado sin relajar aislamiento de procesos). En el Motorola G56 5G, 38 s de audio tardan ~19,5 s tras Detener.
- **Propuesta:** Incorporar un plugin Capacitor nativo con `whisper.cpp` (ARM64 NEON + cuantización Q5_1/Q8_0) usando los mismos modelos verificados por SHA-256 en `noBackupFilesDir`.
- **Impacto estimado:** Reducción de espera tras Detener de ~19 s a **3–5 s** en CPU ARM64 multi-hilo, menor consumo de RAM en el WebView y mayor estabilidad en grabaciones de 10–15 minutos.
- **Riesgo / Privacidad:** Ningún permiso ni red nueva; requiere compilar librería JNI `.so` en GitHub Actions (NDK).
- **Prioridad:** **Alta (Mediano plazo, post-Fase 4)**.

### 2. Búsqueda de texto completo dentro de todos los cuadernos
- **Problema actual:** `#convSearch` filtra solo por **nombre de cuaderno**, no por contenido de las notas ni por fechas.
- **Propuesta:** Índice en memoria (generado al desbloquear, nunca persistido sin cifrar) que permita buscar palabras clave en todas las notas y resaltar el cuaderno y la nota coincidente.
- **Impacto estimado:** Muy alto cuando un profesional acumula decenas de cuadernos y cientos de notas.
- **Riesgo / Privacidad:** Cero cambios en almacenamiento ni cifrado (índice 100 % efímero en RAM, limpiado al bloquear la bóveda).
- **Prioridad:** **Alta (Corto plazo)**.

### 3. Plantillas clínicas personalizables por el profesional
- **Estado actual:** Ya se incorporaron 6 plantillas base en memoria (*SOAP*, *Primera entrevista*, *DAP*, *Objetivos*, *Interconsulta*, *Crisis*).
- **Propuesta:** Permitir que cada profesional cree, edite o reordene sus propias plantillas clínicas y las guarde cifradas dentro de la bóveda (viajando también en las copias `.dictanota` en un formato compatible).
- **Riesgo / Privacidad:** Requiere definir un registro cifrado nuevo bajo `vault.records` y evaluar compatibilidad con copias K1/K2 (requiere acuerdo en `DECISIONES.md`).
- **Prioridad:** **Media-Alta (Corto/Mediano plazo)**.

### 4. Marcas de tiempo navegables en el reproductor de audio
- **Problema actual:** El botón **Marcar momento** inserta marcas `[mm:ss]` en el texto, pero al escuchar el audio en el reproductor compacto hay que arrastrar la barra manualmente hasta ese segundo.
- **Propuesta:** Convertir las marcas `[mm:ss]` visibles en la burbuja (con `createElement`, nunca `innerHTML`) en botones accesibles que posicionen el reproductor de esa nota exactamente en ese segundo.
- **Impacto estimado:** Ahorra tiempo al revisar pasajes clave de sesiones largas.
- **Riesgo / Privacidad:** Nulo (solo UI sobre el reproductor bajo demanda `E3`).
- **Prioridad:** **Alta (Corto plazo)**.

### 5. Exportación a PDF local con membrete y formato clínico limpio
- **Problema actual:** Hoy se exporta a `.txt` y Word (`.doc` HTML). Muchos ámbitos institucionales o derivaciones piden PDF con encabezado limpio, fecha y paginación.
- **Propuesta:** Vista de impresión dedicada (`@media print` en `css/app.css` + `window.print()` en web / `PrintManager` nativo en Android) sin librerías externas, generando PDF en claro sobre blanco y respetando el aviso previo de anonimización (`D9`/`C4`).
- **Riesgo / Privacidad:** Bajo; exige el mismo aviso explícito de exportación sin cifrar que `.txt` y Word.
- **Prioridad:** **Media (Corto plazo)**.

### 6. Glosarios clínicos locales opcionales (paquetes por especialidad)
- **Propuesta:** Botones en *Ajustes › Diccionario* (similares al botón actual de *Formas rioplatenses*) para cargar listas curadas de términos frecuentes en psicología clínica, psicopatología, psicofarmacología o terapia cognitivo-conductual, reduciendo errores de Whisper en vocabulario técnico.
- **Riesgo / Privacidad:** Nulo; listas estáticas locales sin datos personales.
- **Prioridad:** **Media (Corto plazo)**.

### 7. Etiquetas y filtros rápidos por cuaderno o estado
- **Propuesta:** Filtros visuales de un toque en Cuadernos (*Todos*, *Con audio*, *Con original cifrado*, *Sin anonimizar*) calculados en memoria sobre los metadatos existentes.
- **Impacto estimado:** Permite detectar de un vistazo qué notas todavía requieren anonimización o revisión antes de exportar.
- **Riesgo / Privacidad:** Nulo; sin claves nuevas de almacenamiento.
- **Prioridad:** **Media-Alta (Corto plazo)**.

### 8. Recordatorio discreto de copia de seguridad cifrada
- **Problema actual:** `lastBackupAt` ya se guarda en la configuración y se muestra en Ajustes, pero el usuario puede pasar semanas sin entrar a Ajustes.
- **Propuesta:** Mostrar un aviso suave y descartable en la tarjeta superior de Ajustes o al superar N días / N notas nuevas sin copia cifrada, con acceso directo a **Crear copia**.
- **Riesgo / Privacidad:** Nulo; usa el campo `lastBackupAt` ya existente.
- **Prioridad:** **Media (Corto plazo)**.

### 9. Acceso directo / acceso rápido de Android (App Shortcut)
- **Propuesta:** Definir un `shortcut.xml` estático en Android para iniciar **DictaVoz** directamente en modo dictado desde el ícono de la pantalla de inicio (respetando la pantalla de bloqueo `#vaultLock` si la bóveda está activa).
- **Riesgo / Privacidad:** Bajo, pero toca configuración nativa Android: evaluar después de cerrar la validación física Fase 4.
- **Prioridad:** **Baja-Media (Mediano plazo)**.

---

## Resumen de hoja de ruta sugerida

| Horizonte | Candidatos recomendados |
|---|---|
| **Corto plazo (solo UI/memoria, sin tocar cifrado ni almacenamiento)** | 1) Búsqueda de texto completo en memoria · 2) Marcas `[mm:ss]` clicables en audio · 3) Filtros rápidos de estado en Cuadernos · 4) Glosarios clínicos locales · 5) Impresión/PDF limpio vía `@media print`. |
| **Mediano plazo (tras validación física Fase 4 en Motorola)** | 1) Whisper nativo ARM64 en Android (`whisper.cpp`) · 2) Plantillas personalizables dentro de la bóveda cifrada · 3) App Shortcuts de Android. |
