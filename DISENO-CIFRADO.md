# Protección cifrada de DictaVoz: diseño y puente a Android

> **Última actualización documental:** 8/12/2026 (unificado bajo **DictaVoz** y sincronizado con el estado real de `main` y con [docs/HOJA-DE-RUTA-APP-MOVIL.md](docs/HOJA-DE-RUTA-APP-MOVIL.md)).  
> **Nota de compatibilidad (`M2`):** el formato criptográfico publicado v1 (claves `notasvoz.boveda.v1*`, AAD `dictanota|v1|…` y extensión `.dictanota`) se mantiene congelado en la versión web para no romper compatibilidad. Ver tabla completa en [docs/INDICE.md](docs/INDICE.md) §4.

---

## 1. Decisiones base de privacidad (16/11/2026, actualizadas el 19/11 y 8/12)

| Tema | Criterio vigente |
|---|---|
| Qué se cifra con bóveda activa | **Toda la app:** cuadernos/notas, borrador, copia para deshacer, tabla de personas, diccionario y nuevos audios por nota. |
| Cómo se desbloquea | **Huella** para el uso diario, **contraseña** de respaldo (mínimo 8 caracteres, `A10`) y **código de recuperación** único para anotar en papel (`D10`). |
| Autobloqueo | A los **15 minutos** sin uso. Nunca mientras se graba, transcribe, cifra un archivo, exporta o restaura. **Sí bloquea** aunque esté sonando un audio (`D11`). |
| Audios por nota | Con bóveda abierta se guardan **cifrados**; con bóveda apagada se guardan **sin cifrar** con aviso explícito en Ajustes (`A13`/`C1`). |
| App personal en Android | Objetivo a mediano plazo (`M1`): resolver el almacenamiento amplio y el desbloqueo biométrico nativo directamente en la app instalada en el celular. |

---

## 2. Cómo funciona la bóveda criptográfica (formato v1)

1. **Clave de datos (DEK):** clave aleatoria de 256 bits que cifra cada registro por separado con **AES-GCM 256**, IV aleatorio de 96 bits en cada escritura y AAD que ata el registro a esta instalación y a su nombre: `dictanota|v1|<id>|registro|<nombre>`.
2. **La DEK nunca se guarda en claro.** Se almacena envuelta (cifrada) en tres vías independientes:
   - **Contraseña (`pw`):** PBKDF2-SHA256 con **600.000 iteraciones** y sal de 16 bytes.
   - **Código de recuperación (`rec`):** 120 bits aleatorios en 24 caracteres (alfabeto sin I, L, O ni U) derivados con HKDF-SHA256.
   - **Huella web (`bio`, opcional):** passkey del dispositivo con la extensión **WebAuthn PRF** (32 bytes secretos derivados con HKDF-SHA256; sin servidor).
3. **Dónde se guarda en la versión web:**
   - `notasvoz.boveda.v1`: cabecera (versión, id, parámetros y envolturas).
   - `notasvoz.boveda.v1.r.<nombre>`: registros cifrados, accedidos exclusivamente a través de la capa única **`vault.records`** (`js/vault.js`).
   - Mientras la bóveda está activa, las claves en claro (`notasvoz.gamma.*` protegidas y `notasvoz.dictanota.v2`) quedan vacías. Configuración (`cfg`) y generador de códigos no contienen datos clínicos y viajan cifrados dentro de las copias.
   - **Audios por nota (IndexedDB `notasvoz-dictanota-audio`):** cada audio tiene su propia clave aleatoria (CEK), envuelta con `K_audio = HKDF-SHA256(DEK, sal = header.id, "dictanota audio v1")`. `K_audio` no se guarda: se deriva al desbloquear y la DEK en bruto se pone en cero (`dek.fill(0)`). Todo fragmento cifrado pasa por `anSealChunk`.
4. **En memoria y al bloquear:**
   - `vaultStore` expone una interfaz sincrónica sobre memoria y persiste cifrado en segundo plano (`flush`). El código que lee datos al arrancar espera a `vaultWhenReady(...)`.
   - **Bloquear** cierra cualquier `<dialog open>`, espera el `flush` y **recarga la página** (`location.reload()`) para limpiar el DOM, claves y URLs `blob:` de la memoria.

### Casos de error contemplados
- **Activación atómica:** cifra, verifica descifrando y recién entonces borra las copias en claro. Si falla por cuota, revierte sin perder datos.
- **Integridad:** contraseña/código/huella incorrectos son rechazados por AES-GCM sin tocar disco. Un registro alterado o dañado no se sobrescribe: se aparta intacto en cuarentena (`….danado.<fecha>`) y se avisa en Ajustes.
- **Cabecera corrupta o abusiva** (ej. iteraciones excesivas): la app permanece bloqueada y **jamás muestra texto en claro**.
- **Concurrencia entre pestañas:** bloqueo universal vía `navigator.locks` antes de escribir cabecera o datos; una segunda pestaña queda en solo lectura (`vault.readOnly`).
- **Quitar la protección:** exige contraseña; mientras existan audios protegidos queda impedido (`vault.disableGuard`) hasta implementar el flujo completo de `D3` en `AO`.

### Límites reales (no prometer más de esto)
- Protege los datos **en reposo** frente a acceso al almacenamiento sin credenciales. **No** protege una sesión ya desbloqueada, capturas de pantalla, portapapeles, teclado, malware ni dependencias comprometidas (ver Hallazgo 2 en [SEGURIDAD.md](SEGURIDAD.md)).
- Todo lo exportado (`.txt`, Word, portapapeles, compartir) sale **sin cifrar**.
- En navegador, el texto cifrado aún vive en `localStorage` (cupo chico ~5 MB) y depende de no borrar «datos del sitio». Por decisión **M1**, el almacenamiento amplio definitivo se resolverá directamente en la **app móvil personal**.
- **Copias cifradas y restauración (K1/K2):** desde *Ajustes › Copias de seguridad* ya se puede crear (formatos 1 y 2), verificar y restaurar copias (instalación vacía o reemplazo con respaldo previo obligatorio y doble confirmación; restauración experimental aún pendiente de prueba física en Motorola).

---

## 3. Puente hacia la app personal de DictaVoz en Android

El plan completo por fases está en [docs/HOJA-DE-RUTA-APP-MOVIL.md](docs/HOJA-DE-RUTA-APP-MOVIL.md). A nivel criptográfico, el diseño actual ya está preparado para reutilizarse sin reescribir la app:

- **Empaquetado con Capacitor:** envuelve la versión modular actual (`index.html` + `css/app.css` + `js/*.js`) en una app Android personal (APK firmado propio, sin Play Store).
- **Cuarta envoltura nativa (`android`):** en lugar de depender de WebAuthn PRF dentro de WebView, la app nativa usa **`BiometricPrompt` + Android Keystore** (`setUserAuthenticationRequired(true)`, invalidación ante huellas nuevas). Esa clave de hardware envuelve la misma DEK como una cuarta envoltura en la cabecera, sin alterar el formato de los registros cifrados.
- **Almacenamiento amplio sin `localStorage`:** la capa única `vault.records` (`js/vault.js`) permite reemplazar el backend de `localStorage` por almacenamiento nativo persistente de la app sin reescribir la lógica de negocio.
- **Migración / portabilidad:** las copias cifradas verificables (K1/K2) funcionan como puente entre cualquier instalación web y la app móvil; como hoy no existen datos clínicos reales comprometidos (`W4`, `M2`), la app móvil puede nacer con espacio de almacenamiento limpio bajo el nombre **DictaVoz**.

---

## 4. Verificación técnica vigente

- **Pruebas unitarias y de navegador:** la bóveda, la capa `vault.records`, el cifrado de audios por nota, las copias K1 y la restauración K2 están cubiertos dentro de las **207 pruebas Node** y las **22 suites de Chrome** del CI (ver [README.md](README.md) y [docs/PLAN-RENOMBRADO-PRUEBAS.md](docs/PLAN-RENOMBRADO-PRUEBAS.md)).
- **Pendiente de validación física en Motorola G56 5G:** huella real (o validación directa de huella nativa en la app Android), tiempo de desbloqueo con 600.000 iteraciones, autobloqueo con pantalla apagada y restauración K2 completa.
