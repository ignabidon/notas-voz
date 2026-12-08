# CONTINUAR AQUÍ — DictaVoz

> **Última actualización:** 8/12/2026 (PR #83–#87 unidos a `main` hasta `e15fd7f`; confirmación parcial en Motorola G56 5G + correcciones del paso 5 en rama `fix/anonimizar-copiar-deshacer-motorola`).  
> **Una sola página, un solo estado.** Quien termina un paso **reescribe esta página** (no apila carteles arriba) y archiva la versión anterior en `docs/historial/`. Si algo de acá contradice al código de `main`, vale el código; si contradice a `docs/DECISIONES.md`, vale ese registro.

## Cómo está organizada la documentación

- Mapa completo y jerarquía: [docs/INDICE.md](docs/INDICE.md)
- Decisiones de Ignacio: [docs/DECISIONES.md](docs/DECISIONES.md)
- Reglas permanentes y seguridad: [AGENTS.md](AGENTS.md) · [SEGURIDAD.md](SEGURIDAD.md)
- Tablero de pasos de almacenamiento cifrado: [docs/PLAN-ALMACENAMIENTO-CIFRADO.md](docs/PLAN-ALMACENAMIENTO-CIFRADO.md)
- Guía corta para pruebas en el Motorola: [docs/PRUEBA-CORTA-MOTOROLA.md](docs/PRUEBA-CORTA-MOTOROLA.md)

## Qué es la app hoy

**DictaVoz** (antes *DictaNota*; cambió solo lo visible) es una aplicación web local sin bundler (`/index.html` + `css/app.css` + `js/*.js`, CSP sin `'unsafe-inline'`), publicada en https://ignabidon.github.io/notas-voz/ desde `main`. Transcribe voz a texto localmente en el dispositivo con Whisper, organiza notas en **cuadernos** con reproductor compacto por nota, ofrece anonimización asistida y protección cifrada opcional (contraseña, código de recuperación y huella) con copias verificables y restauración experimental (`.dictanota`).

> **Uso experimental:** no usar con datos reales de pacientes hasta completar la validación física en el Motorola G56 5G (ver [SEGURIDAD.md](SEGURIDAD.md)).

## Qué está en `main` (hasta `e15fd7f`, PR #87)

| Qué | Pasos / PR |
|---|---|
| Tema claro, chat, pestañas Dictar · Cuadernos · Anonimizar · Ajustes | #36, #41, #43, #48 |
| Almacenamiento cifrado: base de audios, audios cifrados por nota, copia cifrada (crear/verificar), reproductor y espacio | E1 #45, E2 #50, K1 #51, E3 #55 |
| Menú `⋯` de notas y lista con vista previa; nombre DictaVoz | B3 #53, #57 |
| Borradores confirmados y notas de solo audio; biblioteca unificada y copia formato 2 | #59, #60, #71 (`8ccc08ac`) |
| Restauración K2 (instalación vacía y reemplazo con respaldo previo, experimental) y capa única de registros (`vault.records`) | #61, #64, #65 |
| Elegir cuaderno y nombre desde Dictar (U12), Ajustes con subpantallas (U16/U17), apariencia clara/nocturna (U5/U18), Dictar simplificado (U19) | #67, #68, #69 |
| Formulario de contraseña visible en Copias y mensajes honestos de descarga | #73 (`4211a02`) |
| Texto de arranque rioplatense para Whisper (#74), «Cuaderno de margen» (#75, #76), correcciones móviles (#77), voseo (#79), «Transcribir audio» en notas sin texto (#80) | #74, #75, #76, #77, #79, #80 |
| Acceso a anonimizar por nota, búsqueda por nombre, «Conservar audio» activado de entrada (A6), reproductor compacto (U15), avisos de privacidad y diagnóstico desde Ajustes | #82 (`7542b06`) |
| Orden de proceso, `.gitattributes` / tests Windows, `dictar-simple-browser.mjs` en CI, limpieza de raíz y docs; `main` protegida (`U11`) | #83 (`dc61aef`) |
| Fase 1 (C1–C5, A4–A6, A8), Fase 2 (anonimización A1–A3, audio móvil/Whisper/reproductor/UI; `W2` confirmada), P6 (retiro de audio suelto y `lamejs`) y Punto 3 (CSS limpio, modularización `css/`+`js/` y CSP sin `'unsafe-inline'`) | #84 (`11e7692`), #85 (`19d954a`), #86 (`a71cdcf`), #87 (`e15fd7f`) |

## PR en curso (8/12/2026)

- **PR correcciones prueba Motorola (paso 5)** (`fix/anonimizar-copiar-deshacer-motorola`): corrige los tres problemas reportados por Ignacio en su Motorola G56 5G: (1) teléfonos con comas (`11, 5555, 1234`) y dictados en palabras (`once, cinco cinco…`) ahora se anonimizan como `[número]`; (2) `scanLeft`/`anonOk` detectan teléfonos, fechas, personas de la tabla y notas sin anonimizar antes de copiar/exportar, con respaldo de portapapeles en Android; (3) «Deshacer» en Anonimizar persiste en el borrador, revierte incluso si se guardó en la misma sesión, avisa antes de sobrescribir una nota guardada, oculta `#undo` cuando no hay nada para deshacer y suma «Copiar texto anonimizado». Se une con CI en verde según `W2`.

## Pasos a seguir (en este orden)

1. **Re-probar el paso 5 en el Motorola G56 5G** (datos inventados): copiar sin anonimizar (aviso), anonimizar nombre + teléfono, «Copiar texto anonimizado» y «Deshacer». Opcional: restauración K2 en pestaña incógnito y almacenamiento persistente.
2. **Siguientes hitos del plan:** **T** (mudar texto a IndexedDB junto a los audios, `A9` — **requiere permiso explícito de Ignacio antes de programar y antes de unir**) y **AO** (originales recuperables cifrados, `D1`/`D3`/`U8`/`Q2`).

## Estado de las pruebas (tres niveles, siempre separados)

- **Código guardado:** `main` en `e15fd7f` (PR #87, protegido en GitHub con `prueba-estatica` obligatoria). Correcciones del paso 5 en rama `fix/anonimizar-copiar-deshacer-motorola`.
- **Pruebas técnicas:** **207 pruebas en Node** (5 suites, todas en verde en Windows) y **22 suites de Chrome** en `.github/workflows/verificar-delta.yml`.
- **Probado en el Motorola G56 5G (Brave):**
  - **8/12/2026 (sobre `e15fd7f`):** confirmados carga modular en GitHub Pages bajo CSP sin `'unsafe-inline'`, modo nocturno + texto Grande, grabación/transcripción local con Whisper y reproductor (reproducir, adelantar barra, pausar y reanudar).
  - **21/11/2026:** cerrar/reabrir, recuperar contraseña por código, descargar y verificar copia cifrada (10 cuadernos / 16 notas / 9 audios).
  - **Sin probar / re-probar aún en el Motorola:** paso 5 tras el fix de hoy, restauración K2 y respuesta de almacenamiento persistente.

## Historia

Snapshots anteriores en `docs/historial/` ([hasta 17/11](docs/historial/CONTINUAR-AQUI-hasta-2026-11-17.md), [hasta 1/12](docs/historial/CONTINUAR-AQUI-2026-12-01.md)). Bitácora técnica completa: [CAMBIOS.md](CAMBIOS.md).
