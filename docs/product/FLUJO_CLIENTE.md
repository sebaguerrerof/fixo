# Flujo del cliente de principio a fin y cómo se mide

Estado: actualizado el 2026-12-14 (primera versión: 2026-12-08). Fuera del alcance de `docs/ai/PLAN.md` (Sprint 06); Codex puede revisarlo.

Se contrastó con el código y las migraciones del repositorio, y con las páginas públicas de www.soyfixo.cl. No se recorrió con una sesión real ni se consultó la base de producción.

## 1. Situación actual

| Punto | Hoy |
| --- | --- |
| Técnicos publicados | **0** en todos los rubros. Ningún cliente puede recibir propuestas hasta aprobar técnicos. |
| Pagos | Flow **Sandbox** abierto, con aviso de «modo prueba». No se mueve dinero real. |
| Urgencias | No disponibles en producción. |
| Avisos | Solo dentro de la app. El cliente no recibe correo cuando llega una propuesta. |

## 2. El flujo

```mermaid
flowchart TD
  A[Descubre: inicio, rubros, perfiles o asistente] --> B[Completa la solicitud]
  B --> C[Crea cuenta y confirma su correo, o inicia sesión]
  C --> D{¿Desde un perfil?}
  D -- Sí --> E[Solo ese técnico la ve, plazo 24 h]
  D -- No --> F[La ven los técnicos elegibles]
  E -- Responde --> G[Propuestas]
  E -- Rechaza o vence --> H[El cliente la abre a otros]
  H --> F
  F --> G
  G --> I[Acepta una: se crea el trabajo]
  I --> J[Paga en modo prueba]
  I --> K[Coordinan fecha]
  J --> L[El técnico ejecuta e informa término]
  K --> L
  L --> M[El cliente confirma]
  M --> N[El cliente califica]
```

| # | Etapa | Pantalla | Avanza cuando | Dónde se puede trabar |
| --- | --- | --- | --- | --- |
| 1 | Descubre | `/`, `/servicios`, `/tecnicos`, `/tecnicos/[slug]`, asistente del inicio | entra a pedir un servicio | No hay técnicos publicados |
| 2 | Completa la solicitud | `/solicitar` (se puede llenar sin cuenta) | envía el formulario | Se le pide cuenta al enviar |
| 3 | Crea cuenta o inicia sesión | `/registro`, `/login` | correo confirmado | El borrador queda solo en ese navegador; si confirma el correo en otro equipo, lo pierde |
| 4 | Publica | `/solicitar`, `/cliente` | solicitud registrada | Hay un límite diario de solicitudes |
| 5 | Recibe propuestas | `/tecnico/oportunidades` (técnico) | al menos una propuesta enviada | Ningún técnico elegible; el cliente no se entera si no entra a la app |
| 6 | Compara y acepta | `/cliente/solicitudes/[id]` | propuesta aceptada, trabajo creado | La propuesta vence |
| 7 | Paga (modo prueba) | `/cliente/trabajos/[id]` | orden pagada | Pago rechazado o abandonado |
| 8 | Coordinan fecha | detalle del trabajo | una fecha aceptada por ambos | Nadie propone o nadie responde |
| 9 | Ejecución | detalle del trabajo (técnico) | el técnico informa término | Requiere el pago verificado |
| 10 | Confirma | detalle del trabajo (cliente) | trabajo completado | El trabajo queda «informado» hasta que el cliente confirme |
| 11 | Califica | detalle del trabajo (cliente) | calificación guardada | Es opcional |

Salidas en cualquier punto: cancelar la solicitud (antes de aceptar), pedir la cancelación del trabajo (la revisa administración) o abrir un reclamo.

### Reglas que afectan el resultado

- **Quién ve una solicitud:** técnicos activos y publicados cuyo **rubro principal** es el de la solicitud y que cubren la comuna. Los rubros secundarios no reciben solicitudes.
- **Solicitud dirigida:** el plazo es de 24 horas. Antes de eso, el cliente solo puede abrirla si el técnico la rechaza.
- **Fecha y pago:** se puede agendar antes de pagar; ejecutar no.
- **Asistente:** orienta y muestra el catálogo. No crea solicitudes, no acepta ni paga.

## 3. Cómo se mide

Panel: `/admin/metricas` (administración), por 7, 30 y 90 días y por rubro. Se cuentan **solicitudes**, no personas, y cada período sigue a las solicitudes **publicadas** en él. Las cuentas con correo `.invalid` se excluyen; otras cuentas de prueba con correo real sí se cuentan.

### Métrica principal (propuesta)

**Solicitudes completadas:** cantidad y porcentaje de las publicadas que terminan con el trabajo confirmado por el cliente.

### Embudo (ya en el panel)

| Métrica | Fórmula | Fuente |
| --- | --- | --- |
| Publicadas | solicitudes normales creadas en el período | `service_requests` |
| Dirigidas | publicadas pedidas a un técnico ÷ publicadas | `service_request_invitations` |
| Con propuesta | con ≥1 propuesta enviada ÷ publicadas | `marketplace_events` |
| Aceptadas | con trabajo creado ÷ con propuesta | `jobs` |
| Pagadas | con pago inicial verificado ÷ aceptadas | `payment_orders` |
| Agendadas | con fecha aceptada ÷ aceptadas | `job_schedule_proposals` |
| Completadas | trabajo completado ÷ pagadas | `jobs` |
| Calificadas | con calificación visible ÷ completadas | `job_reviews` |

**Corrección pendiente:** el panel compara cada paso con el de la fila de arriba. Como se puede agendar antes de pagar, «Agendadas sobre Pagadas» puede engañar o pasar de 100%. Debe compararse con Aceptadas, como dice esta tabla.

### Tiempos (ya en el panel: mediana, percentil 90 y número de casos)

| Tramo | Desde → hasta |
| --- | --- |
| Primera propuesta | publicación → primera propuesta enviada |
| Aceptación | publicación → trabajo creado |
| Pago | trabajo creado → pago verificado |
| Cierre | pago verificado → término confirmado por el cliente |

Con menos de 10 casos, mirar los casos uno a uno en vez de la mediana.

### Calidad y salud (ya en el panel)

| Métrica | Fórmula |
| --- | --- |
| Solicitudes canceladas | canceladas ÷ publicadas |
| Trabajos cancelados | cancelados ÷ aceptadas |
| Trabajos con reclamos | con ≥1 reclamo ÷ aceptadas |
| Dirigidas respondidas en plazo | cotizadas o rechazadas antes de 24 h ÷ dirigidas |
| Dirigidas rechazadas / abiertas a otros | cada una ÷ dirigidas |
| Calificación promedio | promedio de estrellas visibles |
| Clientes que vuelven | clientes con 2 o más solicitudes en 90 días (cantidad, no porcentaje) |
| Montos de prueba | técnico, comisión y total de órdenes pagadas; nunca se suman a cifras reales |

### Antes de la solicitud

| Métrica | Dónde | Límite |
| --- | --- | --- |
| Conversaciones y mensajes del asistente | panel del superadmin, `/admin/conversaciones` | se guardan 30 días |
| Rubros y comunas consultados | mismo panel | solo lo que se pregunta al asistente |
| Preguntas sin resolver | mismo panel | para crear políticas |

No se mide: visitas, vistas de perfil, ni cuántas conversaciones terminan en solicitud (las conversaciones son anónimas y no se enlazan).

### Faltan y se proponen

| Métrica | Fórmula | Para qué |
| --- | --- | --- |
| Cobertura | publicadas con ≥1 técnico elegible ÷ publicadas | saber en qué rubro y comuna faltan técnicos |
| Propuesta en 24 h | con primera propuesta antes de 24 h ÷ publicadas con más de 24 h | velocidad de respuesta |
| Sin propuesta a las 48 h | lista de solicitudes abiertas sin propuesta | actuar a mano mientras hay pocos técnicos |
| Confirmación pendiente | término informado → confirmación del cliente | detectar trabajos sin cerrar |
| Cuentas de cliente nuevas | cuentas confirmadas en el período | medir el paso del registro |

## 4. Cómo se revisa

- **Cada semana:** solicitudes sin propuesta, embudo de 7 días y preguntas sin resolver.
- **Cada mes:** embudo, tiempos y salud de 30 días, por rubro.
- **Metas:** no se fijan todavía porque no hay datos reales. Se definen tras el primer mes con técnicos publicados y solicitudes reales.
- Las solicitudes recientes aún no alcanzan a completarse: para comparar resultados finales usar 30 o 90 días.

## 5. Pendientes, en orden

1. Aprobar técnicos en los rubros y comunas donde se va a difundir.
2. Aviso al cliente por correo cuando llega una propuesta.
3. Corregir la comparación de «Agendadas» y «Completadas» en el panel.
4. Agregar cobertura, propuesta en 24 h y solicitudes sin propuesta.
5. Decidir si los rubros secundarios deben recibir solicitudes.
6. Recorrer el flujo completo con cuentas de prueba (tarea S21).

## 6. Decisiones del propietario (2026-12-08)

| Tema | Decisión |
| --- | --- |
| Pagos | Flow **Sandbox** abierto a **todos** los clientes en producción, con aviso visible de «modo prueba». |
| Pedir cotización a un técnico | Desde su perfil. Primero solo ese técnico ve la solicitud; si la rechaza o no responde en el plazo, el cliente puede abrirla al resto del rubro. |
| Medición | Embudo con eventos propios de la base y un panel en `/admin`. Sin herramientas externas ni datos personales a terceros. |
| Avisos | Dentro de la app por ahora. El correo queda para cuando exista el proveedor transaccional (Sprint 06). |

Riesgo aceptado: un cliente real puede «pagar» en Sandbox y un técnico real podría trabajar creyendo que hubo pago. Mitigación: aviso de «modo prueba» en el pago del cliente, en los pagos del técnico y en el detalle del trabajo.
