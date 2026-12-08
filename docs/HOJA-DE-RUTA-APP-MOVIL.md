# DictaVoz · Hoja de ruta hacia la app personal en Android

> **Estado:** Aprobada como objetivo estratégico a mediano plazo (8/12/2026, decisión **M1** en [DECISIONES.md](DECISIONES.md)).  
> **Propósito:** Dejar de depender del navegador y de la versión web (GitHub Pages) para tener **DictaVoz instalada directamente en el celular** (Motorola G56 5G) como aplicación personal, con almacenamiento estable, operación sin internet y desbloqueo nativo por huella.

---

## 1. Por qué dar este paso

Hoy DictaVoz funciona como aplicación web local modular (`index.html` + `css/app.css` + `js/*.js`, sin bundler). Esa arquitectura ya demostró que la transcripción local con Whisper, la anonimización y el cifrado funcionan en el celular, pero depender del navegador impone límites que una app instalada resuelve de raíz:

| Límite de la versión web (Brave) | Cómo lo resuelve DictaVoz en el celular |
|---|---|
| Techo bajo de `localStorage` (~5 MB) para texto | Almacenamiento nativo propio en archivos/base local de la app, sin techo de 5 MB (**resuelve el problema de T sin migraciones riesgosas en el navegador**). |
| Riesgo de limpieza automática de «datos del sitio» por el navegador | Los datos viven en el espacio privado de la app Android. |
| Dependencia de GitHub Pages, jsDelivr y Hugging Face para cargar código y modelos | Motor Whisper y modelos empaquetados o guardados localmente dentro de la app (**100 % offline** tras instalar). |
| Huella vía WebAuthn PRF (depende de Google Password Manager / soporte del navegador) | Huella nativa mediante **Android Keystore + `BiometricPrompt`**, independiente de cuentas de Google. |
| Descargas y micrófono condicionados por las pestañas del navegador | Permisos nativos de micrófono, control más estable de grabación y exportación directa a la carpeta de documentos/descargas. |

---

## 2. Estrategia técnica recomendada: Capacitor (reutilizar lo que ya funciona)

En lugar de reescribir la aplicación desde cero en otro lenguaje (Kotlin/Flutter) y perder meses replicando Whisper, la anonimización y la bóveda cifrada:

- **Núcleo reutilizado:** se empaqueta la misma interfaz modular actual (`index.html`, `css/app.css`, `js/*.js`) dentro de **Capacitor** para Android.
- **Capa nativa mínima y enfocada:**
  1. **Almacenamiento propio** (archivos cifrados / SQLite o IndexedDB respaldada por almacenamiento nativo persistente, gestionado desde la capa `vault.records`).
  2. **Biometría nativa:** `BiometricPrompt` + clave en **Android Keystore** (`setUserAuthenticationRequired(true)`), agregada como cuarta envoltura (`android`) en la cabecera de la bóveda (ver [../DISENO-CIFRADO.md](../DISENO-CIFRADO.md)).
  3. **Sistema de archivos y compartir:** guardar copias cifradas y exportaciones (`.txt`, Word) sin depender de las descargas del navegador.
  4. **Control de grabación y pantalla:** permiso nativo de micrófono y manejo seguro de energía mientras se graba o transcribe.
- **Distribución:** APK personal firmado e instalado directamente en el Motorola G56 5G (y eventualmente compartido de forma experimental con colegas cercanos). **Sin Google Play ni cuentas externas.**

---

## 3. Fases de ejecución (orden sugerido)

### Fase 0 · Cierre limpio de la base web (actual)
- Unir correcciones del paso 5 y validarlas en el Motorola ([PRUEBA-CORTA-MOTOROLA.md](PRUEBA-CORTA-MOTOROLA.md)).
- Aplicar el renombrado unificado de pruebas y CI bajo **DictaVoz** en el repositorio de código ([PLAN-RENOMBRADO-PRUEBAS.md](PLAN-RENOMBRADO-PRUEBAS.md)).
- **Decisión aplicada (M1):** no ejecutar la migración compleja **T** (`localStorage` → IndexedDB) en la web; resolver el almacenamiento directamente en la app móvil.

### Fase 1 · Independencia offline (preparación)
- Evaluar y empaquetar localmente `@huggingface/transformers@3.8.1` (resuelve `U10` y mitiga el Hallazgo 2 de [../SEGURIDAD.md](../SEGURIDAD.md)).
- Definir la estrategia de modelos Whisper:
  - *Opción A (recomendada):* APK liviano que descarga el modelo elegido (Base o Small) una única vez al almacenamiento interno privado de la app y luego opera 100 % sin internet.
  - *Opción B:* incluir un modelo base embebido dentro del APK (instalador más pesado, cero descargas iniciales).
- Confirmar que la aplicación corre completamente sin acceso a red externa tras la preparación inicial.

### Fase 2 · Esqueleto Android con Capacitor y almacenamiento propio
- Crear proyecto Capacitor Android en una rama/carpeta dedicada del repositorio (o repo hermano según se acuerde), envolviendo `index.html`, `css/` y `js/`.
- Implementar el backend de almacenamiento de la app detrás de la capa única `vault.records` (ya preparada en el PR #64) y del almacén de audios por nota.
- Como no hay datos clínicos reales que migrar desde pruebas web (**W4** y **M2**), la app puede nacer con un almacenamiento limpio y ordenado bajo el nombre **DictaVoz**, manteniendo compatibilidad de lectura con copias `.dictanota` si hiciera falta importar algo.

### Fase 3 · Biometría nativa, copias y funciones clínicas pendientes
- Integrar **Android Keystore + `BiometricPrompt`** para desbloqueo diario con huella (manteniendo contraseña y código de recuperación).
- Integrar exportación/verificación/restauración de copias cifradas usando el gestor de archivos nativo de Android.
- Implementar **AO** (anonimización con original recuperable cifrado, `D1`/`D3`/`U8`/`Q2`) ya sobre el almacenamiento amplio de la app, sin el límite de 5 MB del navegador.

### Fase 4 · Validación física en el Motorola G56 5G y pase a uso personal
- Generar APK firmado e instalarlo en el Motorola G56 5G.
- Ejecutar prueba integral con **datos inventados**:
  - Grabar 1, 10 y 30+ minutos con pantalla encendida/apagada y sin internet (modo avión).
  - Transcribir con Whisper local, reproducir audio y verificar que el autobloqueo de 15 min sigue activo (`D11`).
  - Desbloquear con huella nativa, contraseña y código de recuperación.
  - Crear copia cifrada, desinstalar/reinstalar el APK y restaurar verificando 100 % de notas y audios.
  - Anonimizar notas, revisar avisos antes de copiar/exportar y probar recuperación de original (cuando AO esté listo).
- Recién tras superar esta validación física y cerrar los hallazgos abiertos de [../SEGURIDAD.md](../SEGURIDAD.md) se habilita el uso personal real.

---

## 4. Criterios de seguridad y privacidad que se mantienen sin cambios

1. **Procesamiento 100 % local:** sin servidores propios, sin telemetría, sin cuentas de Google/Drive ni analíticas.
2. **Privacidad de datos:** jamás usar datos reales de pacientes en pruebas, capturas o diagnósticos.
3. **Transparencia:** no prometer anonimización infalible ni cifrado invulnerable; advertir siempre que lo exportado (`.txt`, Word, portapapeles) sale sin cifrar.
4. **Regla de los tres niveles:** cada hito móvil se informa por separado como *(a) código guardado · (b) pruebas técnicas · (c) probado físicamente en el Motorola G56 5G*.
