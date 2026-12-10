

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
