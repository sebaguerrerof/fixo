# Flujo del cliente de principio a fin y cómo se mide

Estado: definición propuesta por Claude Code a pedido del propietario (2026-12-08). Fuera del alcance de `docs/ai/PLAN.md` (Sprint 06); Codex puede revisarla.

## 1. Decisiones del propietario (2026-12-08)

| Tema | Decisión |
| --- | --- |
| Pagos | Flow **Sandbox** abierto a **todos** los clientes en producción, con aviso visible de «modo prueba» (no se mueve dinero real). |
| Pedir cotización a un técnico | Desde su perfil. **Primero solo ese técnico** ve la solicitud; si la rechaza o no responde en el plazo, el cliente puede abrirla al resto del rubro con un clic. |
| Medición | Embudo con **eventos propios** de la base y un panel en `/admin`. Sin herramientas externas ni datos personales a terceros. |
| Avisos | **Dentro de la app** por ahora. El correo queda para cuando exista el proveedor transaccional (Sprint 06). |

Riesgo aceptado: un cliente real puede «pagar» en Sandbox y un técnico real podría trabajar creyendo que hubo pago. Mitigación: aviso «modo prueba» en el pago del cliente, en el panel de pagos del técnico y en el detalle del trabajo; textos explícitos de que no hubo cobro real.

## 2. El flujo

| # | Etapa | Quién | Pantalla | Estado que deja |
| --- | --- | --- | --- | --- |
| 1 | Descubre un técnico o un rubro | Visitante | `/`, `/servicios`, `/tecnicos`, `/tecnicos/[slug]` | — |
| 2 | Crea cuenta o inicia sesión | Visitante | `/registro`, `/login` | cuenta cliente |
| 3a | Pide cotización abierta al rubro | Cliente | `/solicitar` | solicitud `receiving_quotes` |
| 3b | Pide cotización a un técnico | Cliente | botón en `/tecnicos/[slug]` → `/solicitar?tecnico=…` | solicitud dirigida (solo ese técnico la ve) |
| 4 | El técnico ve la oportunidad y envía propuesta (o rechaza la dirigida) | Técnico | `/tecnico/oportunidades` | propuesta `submitted` |
| 4b | Si la dirigida se rechaza o vence, el cliente la abre a otros | Cliente | `/cliente/solicitudes/[id]` | solicitud abierta al rubro |
| 5 | Compara y acepta una propuesta | Cliente | `/cliente/solicitudes/[id]` | propuesta `accepted`, trabajo `awarded` |
| 6 | Paga con Flow (Sandbox, «modo prueba») | Cliente | `/cliente/trabajos/[id]` | orden `paid` |
| 7 | Coordinan fecha y el técnico ejecuta | Ambos | `/cliente/trabajos/[id]`, `/tecnico/trabajos/[id]` | `scheduled` → `in_progress` |
| 8 | El técnico informa término y el cliente confirma | Ambos | detalle del trabajo | `completed` |
| 9 | El cliente califica al técnico (1 a 5 y comentario) | Cliente | detalle del trabajo | calificación publicada en el perfil |
| — | Incidentes, cancelación y adicionales | Ambos | detalle del trabajo | flujos existentes del Sprint 04/05 |

## 3. Cómo se mide

Todas las métricas se calculan en la base con eventos y marcas de tiempo propias, por período (7, 30 y 90 días) y por rubro. Se cuentan **solicitudes** (no personas) salvo que se indique.

### Embudo (cada paso sobre el anterior)

| Paso | Cuenta | Fuente |
| --- | --- | --- |
| Solicitudes publicadas | solicitudes creadas en el período | `service_requests.created_at` |
| … de ellas dirigidas | con técnico invitado | nueva marca de solicitud dirigida |
| Con al menos una propuesta | ≥1 propuesta enviada | `quotes` |
| Con propuesta aceptada | trabajo creado | `jobs` |
| Pagadas | orden inicial `paid` | `private.payment_orders` |
| Agendadas | fecha aceptada | `private.job_schedule_proposals` |
| Completadas | trabajo `completed` | `jobs` |
| Calificadas | con calificación | nueva tabla de calificaciones |

### Tiempos (mediana y percentil 90)

- Publicación → primera propuesta.
- Publicación → aceptación.
- Aceptación → pago.
- Pago → término confirmado.

### Calidad y salud

- Tasa de cancelación (solicitudes canceladas + trabajos cancelados) y de incidentes.
- Respuesta a solicitudes dirigidas: % respondidas dentro del plazo, % rechazadas y % abiertas a otros.
- Calificación promedio y % de trabajos calificados.
- Clientes que vuelven: clientes con 2 o más solicitudes en 90 días.
- Montos en Sandbox (Q del técnico, F de la plataforma y T total), siempre marcados «de prueba» y nunca sumados a cifras reales.

No medido por ahora (requiere analítica web): visitas, vistas de perfil y conversión de visitante a cuenta.

## 4. Brechas y fases de implementación

| Fase | Qué | Cambia la base |
| --- | --- | --- |
| A | Abrir Flow Sandbox a todos: interruptor de plataforma auditado (superadmin), trabajos nuevos con cobro requerido sin ventana manual, avisos «modo prueba», retirar los textos «La contratación y los pagos todavía no están habilitados». Encender los interruptores de pago en Vercel. | Sí |
| B | Solicitud dirigida: invitación a un técnico, rechazo del técnico, plazo, «abrir a otros» del cliente. | Sí |
| C | Calificación al cerrar el trabajo y su efecto en las métricas públicas del técnico. | Sí |
| D | Avisos dentro de la app: contadores de oportunidades dirigidas, propuestas nuevas y acciones pendientes. | No |
| E | Panel `/admin/metricas` con el embudo, tiempos y salud de la sección 3. | Sí (función de lectura) |

Cada fase se entrega con pruebas (Vitest, pgTAP, auditoría de UI) y requiere autorización del propietario para migraciones en producción, push, merge y despliegue.
