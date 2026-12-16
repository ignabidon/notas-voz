# DictaVoz · Registro único de decisiones de Ignacio

> **Qué es:** la única lista oficial de decisiones del propietario.  
> **Regla:** si algo no está acá, **no está decidido**. Ninguna IA decide por Ignacio ni toma una descripción de PR como permiso.  
> **Cómo leer la columna «Fuente»:** `chat` = lo dijo Ignacio en una conversación; `PR #n (sin unir)` = registrado en un PR anterior que conviene mantener marcado hasta confirmación expresa.  
> **Estados:** Vigente · Hecho (en `main`) · En curso · Pendiente · Reemplazada / Reorientada · **A decidir**.

## Cómo se anota una decisión nueva

Una fila con ID nuevo, fecha, la decisión de Ignacio lo más fiel posible y la fuente. Si reemplaza o reorienta a otra, se actualiza el estado de la anterior (**nunca se borra**). Los demás documentos solo citan el ID.

---

## M · App móvil personal y unificación bajo DictaVoz (8/12/2026)

| ID | Decisión | Fecha | Fuente | Estado |
|---|---|---|---|---|
| M1 | **Objetivo a mediano plazo: tener DictaVoz como aplicación personal instalada en el celular, sin depender de la versión web.** Se **prioriza resolver el almacenamiento amplio directamente en la app móvil** (en lugar de ejecutar la migración `T` de `localStorage` a IndexedDB en el navegador). Reorienta el orden de D13 y A9. | 8/12/2026 | chat | **Vigente** (ver [HOJA-DE-RUTA-APP-MOVIL.md](HOJA-DE-RUTA-APP-MOVIL.md)) |
| M2 | **Identificadores técnicos internos y extensión `.dictanota`:** aplicar la opción más sencilla (no hay datos reales comprometidos). En la versión web actual se mantienen congelados para evitar migraciones innecesarias; en la app móvil personal se puede nacer con almacenamiento propio limpio bajo **DictaVoz** (conservando lectura de `.dictanota` si hiciera falta). | 8/12/2026 | chat | **Vigente** (anexo en [INDICE.md](INDICE.md)) |
| M3 | **Unificación de marca y nombres de pruebas bajo DictaVoz:** sintetizar toda la documentación, las suites de prueba y el flujo de CI bajo el nombre **DictaVoz**, eliminando nombres viejos (*DictaNota*, *notas voz*, *Delta*) donde no afecten compatibilidad técnica. | 8/12/2026 | chat | **Hecho en `main`** (PR #89, `bdfc6bc`; 27 suites + CI + 14 docs) |
| M4 | **Arquitectura y orden para DictaVoz Android (4 PRs):** (1) proyecto Capacitor Android **dentro del mismo repositorio `ignabidon/notas-voz`** (`vendor/`, `android/`, `.github/workflows/`); (2) generación automática del **APK en GitHub Actions** con firma propia fuera del repo, separación experimental/estable y copias automáticas de Android desactivadas (`allowBackup="false"`); (3) **modelos Whisper (`Q3`, Opción A híbrida):** **Base incluido en el APK** (descargado en build con verificación SHA-256, sin versionar modelos en git) + **Tiny y Small descargables opcionales en 1 toque**, guardados de forma permanente offline y conservados al actualizar el APK; (4) orden de entregas: PR 1 Whisper local sin jsDelivr → PR 2 primer APK experimental Capacitor para prueba temprana en Motorola → PR 3 almacenamiento nativo SQLite/archivos detrás de `vault.records` + copias/restauración → PR 4 huella nativa (`BiometricPrompt` + Keystore), exportación directa y `AO`. | 8/12/2026 | chat (con revisión cruzada de ChatGPT) | **Vigente** (PR 1 en curso: `feat/whisper-local-offline`) |

---

## D · Almacenamiento cifrado (16/11/2026, fuente: diseño y tablero)

| ID | Decisión | Estado |
|---|---|---|
| D1 | Los originales de notas anonimizadas se guardan solo con la protección cifrada activa | Vigente (AO pendiente, planificado sobre app móvil) |
| D2 | Los audios por nota se guardan solo con la protección cifrada activa; sin protección, «Conservar audio» sigue como antes | **Reemplazada por A13** (en `main` desde #71) |
| D3 | Al quitar la protección: ofrecer copia, borrar los audios por nota y preguntar qué hacer con los originales | Vigente (AO pendiente; hoy no se puede quitar la protección si hay audios) |
| D4 | Tope de 30 MB para cargar un archivo de audio | Hecho (E2) |
| D5 | Copia cifrada: elegir cada vez «Completa» o «Solo texto» | Hecho (K1) |
| D6 | Restaurar solo en app vacía, o reemplazando todo con doble confirmación | Hecho (K2: #61 y #65), **experimental** |
| D7 | El audio suelto viejo no se migra; aviso con Descargar y Borrar | Hecho (E3) y luego retirado por completo en P6 (A7/A8/A14) |
| D8 | Los audios sin nota no se borran solos; lista en Ajustes | Hecho (E3) |
| D9 | Exportar «anonimizada» con notas sin anonimizar: avisar cuántas son | Pendiente (AO) |
| D10 | El código de recuperación es único; cambia solo a pedido, con contraseña | Hecho |
| D11 | La app se bloquea a los 15 minutos aunque suene un audio | Hecho (E3) |
| D11-bis | En la app Android, D11 queda reemplazada por A15 (la web no cambia) | Vigente (15/12) |
| D12 | La copia cifrada va antes del reproductor | Hecho |
| D13 | El texto se muda al depósito grande antes de los originales. Actualizada el 17/11 (en la misma base que los audios, A9) y **reorientada el 8/12 (M1): se resuelve directamente en la app móvil personal** | **Reorientada a app móvil (M1)** |

**Descartado (16/11):** entrar con una cuenta (Gmail u otra), ligar la huella a Google, copia en Google Drive y botón directo a Google Docs. **Distribución de la app Android:** personal (y eventualmente entre conocidos, como experimental, pasando el instalador APK; sin Google Play).

---

## U · Experiencia y estética

| ID | Decisión | Fecha | Fuente | Estado |
|---|---|---|---|---|
| U1 | Estética «Clínica contemporánea» (clara, azul petróleo), móvil primero, pensada para una futura app de Android | 16/11 | chat | Hecho (#36, #48); afinada luego por U20 |
| U2 | Pestañas **Dictar · Cuadernos · Anonimizar · Ajustes**; en la interfaz «hoja» pasa a «cuaderno» | 16/11 | chat | Hecho (#43) |
| U3 | «Grabar» inferior en Dictar solo cuando el círculo no se ve | 16/11 | chat | Hecho (#48) |
| U4 | Menú «⋯» en las notas y vista previa en la lista (activada por defecto, con interruptor) | 16/11 | chat | Hecho (B3 #53) |
| U5 | Modo oscuro **opcional** | 16/11 | chat | Hecho (#69, ver U18); **confirmado en Motorola (8/12/2026)** |
| U6 | Audio dentro de la burbuja, estilo WhatsApp, **sin** resaltar la palabra que suena. Los audios cargados se guardan unidos a su nota y obedecen «Conservar audio» (apagado = no se guardan) | 16/11 | chat | Hecho (E2, E3) |
| U7 | Guardar es explícito; el sello de guardado de cada nota es inmutable; título de un cuaderno nuevo = fecha y hora; captura global → cuaderno nuevo, dentro de un cuaderno → se agrega ahí | 16/11 | chat | Hecho |
| U8 | Anonimización: el original se guarda junto a la versión anonimizada y se recupera fácil (mantener apretada la burbuja); al exportar se elige cada vez | 16/11 | PR #37 (sin unir) | Pendiente (AO) |
| U9 | Autoría visible solo en Ajustes: «Psicólogo Ignacio Lasarte · creador de la aplicación». Sin nombres de IA en la interfaz | 16/11 | PR #37 (sin unir) | Hecho (verificado en Ajustes) |
| U10 | Motor Whisper dentro del repositorio/app (sacar jsDelivr de la CSP; `lamejs` ya fue retirada en P6). Estrategia de modelos definida en `M4` (Opción A híbrida) | 16/11 · cerrada 8/12 | PR #37 · chat | **Hecho en rama `feat/whisper-local-offline`** (`vendor/transformers/` + `SHA256SUMS.json`, jsDelivr retirado de la CSP) |
| U11 | Proteger `main` en GitHub | 16/11 | chat | **Hecho (8/12/2026):** exige PR, `prueba-estatica` en verde, `enforce_admins`, sin force push ni borrado |
| U12 | Elegir cuaderno y nombre desde Dictar (por defecto, uno nuevo con fecha y hora) | 17/11 | PR #49 y #52 | Hecho (#67) |
| U13 | Revisar la transcripción como borrador dentro del cuaderno y confirmar a mano; conservar borradores al volver a la app | 17/11 | PR #52 | Hecho (#59) |
| U14 | Si Whisper falla y «Conservar audio» estaba activado: mostrar el audio en el cuaderno y permitir «guardar solo audio», reintentar y escribir a mano. Si estaba desactivado: no guardar el audio | 17/11 | PR #52 | Hecho (#59 «guardar solo audio»; #80 «Transcribir audio» para reintentar) |
| U15 | Reproductor compacto en la misma burbuja, con prioridad visual para el texto | 17/11 | PR #52 | Hecho (PR #82); **reproductor confirmado en Motorola (8/12/2026)** |
| U16 | Prioridad de mejoras de uso: primero elegir cuaderno y nombre desde Dictar (U12) y el rediseño de Ajustes con maqueta aprobada | 17/11 | chat | Hecho (#67, #68) |
| U17 | Maqueta de Ajustes aprobada (lista de 7 secciones con subpantallas y tarjeta de estado) | 18/11 | chat | Hecho (#68) |
| U18 | Estética Clínica serena + modo nocturno opcional (U5) | 18/11 | chat | Hecho (#69); **afinada por U20** |
| U19 | Dictar simplificado: «Guardar en» arriba; «Conservar audio» en Ajustes; audios guardados en Ajustes › Espacio | 18/11 | pedido adjunto | Hecho (`main`, CI en #83) |
| U20 | **Revisión visual elegida: «Cuaderno de margen»** (paleta marfil/ciruela + nocturno, índice de cuadernos con vistas previas, menú inferior móvil, bienvenida en perfiles nuevos) | 22/11 | confirmada en chat (24/11) | Hecho (#75 y #76); confirmada en Motorola (8/12: modo nocturno + texto grande) |
| U21 | El diccionario **pide confirmación** antes de guardar una regla, no cambia solo palabras que puedan alterar el sentido clínico, permite revisar, editar, desactivar y eliminar, conserva las reglas existentes y distingue ortografía de contenido | 14/12 | chat | Unido (PR #112); falta prueba física |
| U22 | Ignacio confirma Hilos y Fichas para el interior de la app habitual. Conservar el ícono D + onda y las funciones de la APK 71. Sustituye la estética U20. | 14/12/2026 | chat | Integración en revisión |

---

## W · Forma de trabajo

| ID | Decisión | Fecha | Fuente | Estado |
|---|---|---|---|---|
| W1 | El plan de cada paso se le cuenta a Ignacio en lenguaje simple al empezar, **sin esperar su aprobación**, **salvo migraciones riesgosas de datos (T)** o cambios de arquitectura/alcance. K2 ya fue autorizado (A4, A5) | 17/11 | chat (sesión con Claude) | Vigente. **Otra IA debe confirmarla con Ignacio antes de aplicarla** |
| W2 | Se puede unir a `main` con el CI en verde (merge normal, sin squash), salvo migraciones que requieran permiso explícito | 17/11 | chat (Claude); **confirmada para Antigravity (8/12/2026)** | Vigente |
| W3 | Las pruebas que Ignacio no puede hacer en el celular no frenan el avance: se prueba todo en laboratorio y se deja una lista corta. Nunca se escribe «probado en el Motorola» sin su confirmación | 17/11 | chat | Vigente |
| W4 | Todo lo guardado hoy en su celular son **datos de prueba** y no hay datos clínicos comprometidos; **no autoriza borrados silenciosos** salvo lo aprobado en A8/M2. Cuando pase a uso personal real, se aplica rigor total | 17/11 · reafirmada 8/12 | chat | Vigente |
| W5 | La app se llama **DictaVoz** (complementada por M2 y M3 para unificar documentación y nombres de pruebas) | 17/11 | chat | Hecho (#57); ampliado por M2/M3 |

---

## A · Arquitectura B y almacenamiento (17–20/11)

| ID | Decisión | Fecha | Fuente | Estado |
|---|---|---|---|---|
| A1 | Adoptar la **arquitectura B**: una biblioteca única de audio sobre `notasvoz-dictanota-audio`, aprovechando E1–E3 y K1 | 17/11 | chat | Hecho (#59, #60, #71) |
| A2 | Permitir guardar audio **sin protección**, con advertencia inequívoca de que no está cifrado y cubierto por copia/restauración | 17/11 | chat | Hecho (#71, reforzado por A13 y Fase 1 C1) |
| A3 | Biblioteca unificada (P2) y **formato 2** de copia cifrada; el formato 1 y su archivo fijo no se tocan | 17/11 | chat | Hecho (#60 y #71); alcance definitivo abierto en Q1 |
| A4 | **K2 autorizado:** ensayo en instalación vacía y reemplazo de datos existentes, con respaldo verificado previo y doble confirmación (D6) | 17/11 | chat | Hecho (#61 y #65); **experimental** |
| A5 | Condición técnica de K2: revisión cruzada sin hallazgos graves, CI en verde y candado entre pestañas resuelto | 17/11 | chat | Hecho |
| A6 | **«Conservar audio» activado de entrada solo en instalaciones nuevas**, con aviso claro de privacidad | 17/11 | chat | Hecho (PR #82) |
| A7 | Retirar compatibilidad con el audio suelto viejo y estructuras de prueba históricas | 17/11 | chat | **Hecho (P6, PR #86, 8/12/2026)** |
| A8 | Borrar datos de prueba de la base vieja de audio suelto al retirar esa compatibilidad | 17/11 | chat | **Hecho (P6, PR #86, 8/12/2026: `purgeLegacyAudioDb()`)** |
| A9 | Mudar el texto al mismo depósito que los audios (con permiso explícito antes de programar y unir) | 17/11 | chat | **Reorientada a la app móvil (ver M1)** |
| A10 | **Contraseña mínima: se mantiene en 8 caracteres** | 17/11 | chat | Vigente |
| A11 | **Audios sin protección al restaurar:** se cifran automáticamente al restaurar en bóveda | 17/11 | chat | Hecho (#65) |
| A12 | Respaldo previo del reemplazo K2 cubre audios claros en formato 2 verificado, sin relajar exclusiones | 18/11 | chat | Hecho (#71) |
| A13 | **Regla funcional definitiva:** «Conservar audio» adjunta la grabación a la nota y permite reproducirla en Cuadernos con o sin protección (cifrada con bóveda abierta; sin cifrar y con aviso breve si está apagada) | 19/11 | chat | Hecho (#71); probado en Motorola (21/11 y 8/12) |
| A14 | **Los audios sueltos antiguos son borradores descartables.** No abarca audios nuevos asociados a notas | 20/11 | chat | Aplicada en K2 y P6 (#86) |
| A15 | **Bloqueo en Android:** al salir de la app por defecto (opciones: 1, 5, 15 min). Con audio sonando se tapa la pantalla y se bloquea al detenerse; las pantallas que abre la propia app (archivos, compartir, exportar, huella) no cuentan como salir | 15/12 | chat | En rama `feat/seis-mejoras-moto`; falta probar en Motorola |
| A16 | **Grabación con pantalla apagada:** servicio en primer plano de micrófono con notificación fija y botón «Detener» | 15/12 | chat | En rama `feat/seis-mejoras-moto`; falta probar en Motorola |

---

## Q · Todavía sin decidir

| ID | Pregunta | Dónde aplica |
|---|---|---|
| Q1 | ¿Mantener el formato 2 de copia tal como funciona hoy en la web o diseñar un formato limpio para **DictaVoz Móvil** (compatible en lectura con `.dictanota`)? | [HOJA-DE-RUTA-APP-MOVIL.md](HOJA-DE-RUTA-APP-MOVIL.md) |
| Q2 | **Definida (11/12/2026, Fase 3C `AO`):** «Ver original» se abre desde el menú «⋯» de la burbuja en un cuadro temporal de solo lectura con botón «Restaurar original»; al exportar o copiar un cuaderno con originales se elige entre versión anonimizada u original y, si faltan notas por anonimizar, se avisa cuántas son antes de continuar (`D9`). | [HOJA-DE-RUTA-APP-MOVIL.md](HOJA-DE-RUTA-APP-MOVIL.md); D1, D3, D9, U8 |
| Q3 | Pendiente menor: deshacer una edición guardada. *(La estrategia de modelos Whisper quedó definida el 8/12 en **M4**, Opción A híbrida: Base en APK + Tiny/Small descargables permanentes offline)* | [HOJA-DE-RUTA-APP-MOVIL.md](HOJA-DE-RUTA-APP-MOVIL.md) |
