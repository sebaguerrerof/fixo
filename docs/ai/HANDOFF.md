

## 2026-12-10 · El inicio ya no reabre el chat solo (rama fix/hero-no-auto-resume, sin publicar)

Pedido directo del propietario, fuera de docs/ai/PLAN.md: con una conversación en curso, al cargar la página debe verse siempre el inicio; el chat solo se abre al apretar el botón.

Cambio: se quitó la reapertura automática del hero. Si hay una conversación guardada en la pestaña (sessionStorage), el botón dice "Seguir la conversación" y al apretarlo vuelve el chat con sus mensajes; el enlace /#chat desde otra página sigue abriéndolo (ir a /#chat estando ya en / solo cambia el hash y no recarga). Esto corrige lo anotado en la entrada del hero con dos caminos ("el chat se reabre solo").

Validación local: Vitest, lint, tsc, build y prueba con Playwright (sin conversación, con conversación guardada y recarga, apretar el botón, volver, y /#chat).

Pendiente: autorización para push/PR/merge y deploy (sin migración).

## 2026-12-14 · Comisiones por rubro: la paga el cliente (rama feat/category-fees, sin publicar)

Pedido directo del propietario, fuera de docs/ai/PLAN.md: analizar la pestaña "Comisiones" de la hoja "Técnicos SoyFixo" y construir algo equivalente. Regla de producto: el técnico siempre sabe que la comisión la paga el cliente y recibe el 100 % del importe acordado. Alcance aprobado: políticas del agente, pantalla de tarifas por rubro, mínimo y tope, y vista de la hoja en el admin.

Decisiones aprobadas por el propietario: (1) el descuento de lanzamiento queda sujeto al mínimo (el mínimo prevalece, como en la hoja); (2) la tarifa nunca supera el 25 % del importe del técnico (cifra propuesta por mí, no está en la hoja); (3) la fecha de término del lanzamiento la fija el superadmin al habilitar pagos reales; (4) sin descuento por cliente recurrente en esta entrega.

Cambios (todo con efecto solo en órdenes nuevas; las existentes conservan su desglose):
- Migración 20261214090000_category_fee_rules.sql: la política de tarifas gana mínimo, máximo, tope sobre el importe y descuento de lanzamiento con fecha; tabla private.payment_category_fees (porcentaje por rubro, append-only); las órdenes congelan la regla usada (categoría, mínimo, máximo, tope, descuento) y el CHECK pasa a private.payment_fee_rule_clp; payment_prepare y job_extra_respond calculan con el rubro del trabajo y aceptan el total/tarifa que vio el cliente (si cambió, se rechaza y se confirma de nuevo); job_payments entrega la regla solo a cliente y admin; nuevas RPC admin_payment_fee_schedule y payment_policy_publish (superadmin, atómica, motivo obligatorio); payment_policy_set conserva las reglas.
- Migración 20261214100000_agent_fee_policies.sql: reescribe la propuesta "Comisión de SoyFixo" (aún propuesta; quita el 5 % fijo) y agrega tres propuestas (cómo se calcula, qué ve el técnico, cifras por rubro de la hoja). Quedan sin aprobar: nada llega al chat hasta que las apruebes en /admin/agente.
- Pantalla /admin/comisiones (superadmin): tabla editable por rubro con simulación (tarifa, total del cliente, tarifa en lanzamiento, neto estimado), mínimo, máximo, tope, descuento y fecha, motivo e historial. Entrada nueva en el menú.
- Mensaje único para el técnico (panel del trabajo y /registro/tecnico), sin montos ni porcentajes; el técnico sigue sin ver F ni T.
- Prompt del constructor de políticas: se retira "(hoy 5 %)".

Supuestos por confirmar (no afectan ningún cobro): costo de pasarela 3 % y IVA 19 % del cálculo de neto estimado; los tickets de ejemplo son los de la hoja. Las tarifas por rubro de la hoja NO quedan cargadas: se publican desde /admin/comisiones cuando decidas (la versión vigente sigue siendo 5 % plano hasta entonces).

Texto legal (lo redacta el abogado, no se editó): /privacidad y términos deben decir que la tarifa de servicio la paga el cliente, que depende del rubro y que se muestra desglosada antes de pagar; y en condiciones de técnicos, que el técnico no paga comisión y recibe el importe acordado completo.

Validación local: tsc, eslint, Vitest (892), pgTAP (523, incluye 35 nuevas), build y detector de diseño.

Pendiente: autorización para push/PR/merge, respaldo, dry-run y aplicar las dos migraciones en producción, y deploy; fijar la fecha de término del descuento al habilitar pagos reales.

## 2026-12-15 · Postulación exprés del técnico: la cédula es lo único obligatorio (rama feat/technician-express-onboarding, sin publicar)

Pedido directo del propietario, fuera de docs/ai/PLAN.md: que el flujo de incorporación del técnico sea simple y rápido, y que solo la cédula sea obligatoria para estar en la página.

Cambios: (1) Registro más corto: una sola contraseña con botón de mostrar, solo la comuna donde trabaja (la cobertura parte igual a esa comuna; puede sumar más después) y los rubros. (2) /tecnico/perfil: primero verificar la identidad (cédula), luego la foto (recomendada, no obligatoria), luego enviar; presentación, experiencia, disponibilidad, precio, años y portafolio pasan a "Completa tu perfil (opcional)". Si la presentación queda vacía se arma con el rubro principal y la comuna. (3) Panel /tecnico con tarjeta de "siguiente paso" según el estado. (4) El perfil público no muestra bloques vacíos. (5) Migración 20261215090000: enviar ya no exige presentación (5), experiencia (20) ni disponibilidad (3 caracteres); la huella de aprobación pasa a cubrir solo nombre, rubros y rubro principal (se reestampan las aprobaciones existentes); un técnico aprobado puede editar su perfil opcional sin perder la publicación (cambiar rubros o nombre sigue volviendo a revisión); se quitan los disparadores que invalidaban la aprobación al editar detalles o especialidades.

Decisión de producto a confirmar: el texto del perfil (presentación, experiencia, portafolio) ya no pasa por revisión previa; queda publicado apenas el técnico lo edita. La moderación posterior depende del equipo (suspender o pedir correcciones desde el admin).

Pendiente de abogado/propietario: las dos casillas legales (condiciones y privacidad al registrarse; veracidad y autorización de publicación al enviar) se mantienen separadas y con el mismo texto; no se unificaron. Rubros con exigencias legales propias (electricidad, gas, climatización) siguen sin requisito legal configurado hasta confirmar la fuente oficial. No hay correo de aviso al aprobar una postulación ni recordatorio a quien dejó la postulación a medias: requieren infraestructura de correo y quedan fuera de este cambio.

Validación local: tsc, eslint, Vitest (901), pgTAP (533, con la prueba nueva 18) y build.

Pendiente: autorización para push/PR/merge, respaldo, aplicar la migración en producción y deploy.

## 2026-12-13 · Borrado de técnicos de prueba en producción (autorizado por el dueño)

- Se borraron definitivamente 5 cuentas de técnico, 8 solicitudes, 8 trabajos y 9 órdenes de pago de prueba, más su historial. Queda un solo técnico (postulación enviada, sin documentos).
- Las protecciones de borrado de pagos, cargos y reseñas se desactivaron solo dentro de la transacción y quedaron activas.
- Respaldo previo: C:\Users\sebag\.soyfixo\respaldos\2026-12-13_2030.
- Pendiente: 2 PDF del bucket technician-documents, carpeta 8689d14a-8b07-4e14-a58d-bc0f0fc1c33f, siguen en Storage.

## 2026-12-13 · El contador por rubro muestra solo técnicos publicados (rama fix/category-counts-published-only)

- `listCategories` contaba lo que la sesión podía leer: a un administrador le sumaba técnicos sin aprobar. Ahora filtra por estado verificado o activo. Sin cambios en la base de datos.

## 2026-12-14 · Sin historial en las vistas de técnico y cliente (rama fix/hide-history-for-users)

- Pedido del dueño: se quita el historial de la postulación, del detalle de la solicitud del cliente y del detalle del trabajo (salvo para administración). Las observaciones de revisión siguen visibles. Sin cambios en la base de datos.

## 2026-12-14 · Auditoría de interfaz en verde y textos más simples para el técnico (rama fix/ui-audit-and-technician-wording)

- `ui-audit` fallaba desde el PR #55: medía los campos de un desplegable cerrado. Ahora los audita abiertos (dos autopruebas nuevas). Además, dos enlaces dentro de una frase usaban el enlace suelto.
- Pedido del dueño: el técnico ve un solo estado por archivo subido y se oculta "Mis notificaciones" del trabajo a técnico y cliente. Administración no cambia.

## 2026-12-14 · Flujo del cliente y sus métricas (tarea S18)

- Actualizado `docs/product/FLUJO_CLIENTE.md`. Solo documentación; sin commit. Hallazgos por resolver: el panel compara "Agendadas" contra "Pagadas" aunque se puede agendar antes de pagar; no hay aviso por correo de propuestas; solo el rubro principal recibe solicitudes; 0 técnicos publicados.

## 2026-12-14 · Aviso por correo de cada postulación de técnico (rama feat/application-alert-email)

- Pedido del dueño. Se envía por Resend al enviar la postulación; requiere RESEND_API_KEY y FIXO_ADMIN_ALERT_EMAIL en Vercel (producción). Sin datos personales en el correo y sin cambios en la base de datos.

## 2026-12-16 · Aprobar a un técnico en un paso (rama fix/technician-approval-flow)

- Pedido del dueño. "Verificar" y "Abrir revisión" llevaban a un cambio de estado que la base rechaza sin postulación aprobada: ahora abren la postulación, que tiene un solo botón "Aprobar y publicar" (documentos a la vista + postulación). Con la postulación en revisión, el técnico no ve "Guardar cambios" ni "Reemplazar archivo", que la devolvían a borrador. Sin cambios en la base de datos.

## 2026-12-17 · Subir un documento ya no saca la postulación de revisión (rama fix/upload-keeps-submitted-review)

- Causa de que Javier quedara en Borrador: `register_professional_document` devolvía la postulación a borrador con cualquier subida, aunque estuviera enviada. Ahora, si está enviada, sigue en revisión (sube la versión y el estado del perfil no cambia). Si estaba aprobada, vuelve a borrador y se despublica, igual que antes.
- Migración nueva `20261217090000_upload_keeps_application_in_review.sql` (solo reemplaza esa función) y prueba `supabase/tests/19_upload_keeps_review.test.sql`. NO aplicada en producción: requiere autorización.
- Javier debe reenviar su postulación (confirmar las dos declaraciones) para volver a la cola.

## 2026-12-17 · El administrador puede aprobar una postulación en borrador con consentimiento vigente (rama fix/approve-draft-with-valid-consent)

- Pedido del dueño tras el caso de Javier (Borrador por una edición posterior al envío). `admin_decide_professional_application` ahora acepta aprobar un borrador solo si `consent_at` está fijado y el técnico tiene aceptada la autorización de publicación activa; los requisitos y documentos se siguen validando. Rechazar o pedir antecedentes sigue exigiendo estado enviada.
- Migración `20261217140000_approve_draft_with_valid_consent.sql` y prueba `supabase/tests/20_approve_draft_with_consent.test.sql`. El texto legal no cambia.

## 2026-12-17 · Validador de inspección: ningún documento queda sin revisar (rama fix/inspection-watchdog)

- Caso de Francisco Rojas: carnet y foto quedaron en cuarentena porque el revisor local falló 5 veces seguidas (racha de errores entre 10:24 y 12:11) y los trabajos pasaron a `dead`; desde entonces la cola decía vacía. Se reiniciaron a mano esos dos trabajos en producción (autorizado) y ambos salieron `clean`.
- Migración `20261217170000_inspection_watchdog.sql`: `claim_professional_inspection` reencola cada trabajo `dead` cuyo documento sigue en `quarantined`/`error` pasados 30 minutos. Nunca toca documentos `clean` o `unsafe`. Prueba `supabase/tests/21_inspection_watchdog.test.sql`. NO aplicada en producción: requiere autorización.
- Los documentos no se muestran sin inspección; el antivirus sigue siendo obligatorio.
