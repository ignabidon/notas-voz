# DictaVoz · Pedidos para copiar y pegar (iguales para cualquier IA)

> **Un solo lugar.** Plantillas limpias y actualizadas al **8/12/2026** para trabajar con cualquier IA (Claude, ChatGPT, Antigravity u otra) sobre el mismo estado y con las mismas reglas.

---

## 1. Pedido base (el que se usa casi siempre)

Reemplazá `[PASO]` por una opción de la tabla de la sección 2.

```text
Trabajás en DictaVoz (repo github.com/ignabidon/notas-voz). Antes de hacer nada:
1) Revisá el último main y los PR abiertos.
2) Leé en este orden: AGENTS.md, SEGURIDAD.md, docs/INDICE.md, CONTINUAR-AQUI.md, docs/DECISIONES.md, docs/HOJA-DE-RUTA-APP-MOVIL.md y docs/PLAN-ALMACENAMIENTO-CIFRADO.md. El código de main manda sobre cualquier documento.
Te toca SOLO este paso: [PASO].
Si ese paso ya tiene dueño o depende de algo que todavía no está unido a main, frená y avisame. No toques la rama ni el PR de otra IA.
Contame el plan en español rioplatense claro antes de programar. Si el paso implica un cambio de plataforma (app móvil) o migración riesgosa, esperá mi confirmación explícita antes de escribir código.
Al terminar, en el mismo PR: entrada en CAMBIOS.md, actualización del tablero correspondiente, reescritura de CONTINUAR-AQUI.md (sin apilar carteles) y actualización de DECISIONES.md solo si yo decidí algo nuevo. Informame siempre en tres niveles separados: código guardado · pruebas técnicas · probado en el Motorola. Nada de datos reales de pacientes.
```

---

## 2. Qué poner en `[PASO]` (prioridades vigentes)

| Si querés… | `[PASO]` | Nivel de modelo sugerido | Notas |
|---|---|---|---|
| **Renombrar pruebas y CI bajo DictaVoz** | `Ejecutar docs/PLAN-RENOMBRADO-PRUEBAS.md (rama chore/renombrar-pruebas-dictavoz, sin cambiar lógica de la app)` | Intermedio / capaz | Respetar el check obligatorio `prueba-estatica` (`U11`) y no regenerar fixtures `.dictanota`. |
| **Preparar DictaVoz 100 % offline** | `Fase 1 de docs/HOJA-DE-RUTA-APP-MOVIL.md: evaluar y empaquetar Whisper local sin jsDelivr (U10)` | El más capaz | Paso clave para dejar de depender de internet y de GitHub Pages. |
| **Crear la app Android con Capacitor y almacenamiento propio** | `Fase 2 de docs/HOJA-DE-RUTA-APP-MOVIL.md: esqueleto Capacitor Android + backend amplio detrás de vault.records (M1)` | El más capaz | **Esperar confirmación explícita de Ignacio antes de programar.** |
| **Sumar huella nativa Android** | `Fase 3 de docs/HOJA-DE-RUTA-APP-MOVIL.md: BiometricPrompt + Android Keystore (4.ª envoltura en DISENO-CIFRADO.md)` | El más capaz | Reemplaza WebAuthn PRF dentro de la app instalada. |
| **Original recuperable al anonimizar** | `AO: anonimización con original recuperable cifrado (D1, D3, U8)` | El más capaz | Después de contar con almacenamiento amplio en la app móvil y cerrar `Q2`. |
| **Revisar un PR hecho por otra IA** | Usar la plantilla de **Revisión cruzada** (sección 3) | El más capaz | La revisión la hace una IA distinta de la que programó. |

---

## 3. Pedidos especiales

### Revisión cruzada de un PR hecho por otra IA (no cambia código)
```text
Trabajás en DictaVoz (repo github.com/ignabidon/notas-voz). Leé AGENTS.md, SEGURIDAD.md, docs/INDICE.md, CONTINUAR-AQUI.md, docs/DECISIONES.md y docs/HOJA-DE-RUTA-APP-MOVIL.md. Revisá el PR #__ (paso: __). NO cambies código ni la rama. Decime en español rioplatense simple: si cumple el diseño y mis decisiones registradas, qué riesgos ves para la privacidad o los datos guardados, qué pruebas faltan y qué no pudiste verificar. Separá hallazgos graves de menores, con archivo y línea. Marcá primero cualquier cambio no autorizado por docs/DECISIONES.md.
```

### Traspaso limpio al cerrar una sesión
```text
Antes de terminar: dejá el proyecto al día. Reescribí CONTINUAR-AQUI.md con el estado de hoy, actualizá el tablero correspondiente y agregá tu entrada arriba en CAMBIOS.md. Resumime en 3 líneas qué quedó hecho, qué quedó pendiente y cuál es el próximo paso.
```

### Actualizar una IA que venía trabajando en una charla anterior
```text
Tu información puede estar desactualizada. Releé el último main, los PR abiertos, docs/DECISIONES.md, CONTINUAR-AQUI.md y docs/HOJA-DE-RUTA-APP-MOVIL.md, y decime qué cambió antes de continuar.
```

---

## 4. Reglas generales para todos los pedidos

- **Un paso por pedido.** Si encontrás algo fuera de alcance, anotalo como pendiente; no lo cambies «de paso».
- **Una rama nueva por paso**, desde `main` actualizado. Merge normal (sin squash) con CI en verde (`W2`).
- **Si algo no está en `docs/DECISIONES.md`, se pregunta a Ignacio.**
- **Idioma y tono:** Ignacio es psicólogo, no programador — explicaciones en español rioplatense, claras y sin relleno técnico innecesario.
- **Cero datos reales de pacientes:** usar siempre «Persona Inventada Uno», código `X-901` y audios sintéticos.
