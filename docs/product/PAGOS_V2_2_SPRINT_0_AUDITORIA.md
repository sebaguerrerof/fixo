# Pagos V2.2 — Sprint 0: auditoría real del repositorio

Fecha: 2026-12-22. Base: `origin/main` (PR #73). Solo lectura: no se creó SQL, no se tocó producción, no se publicó texto legal.
Fuente: plan integrado V2.2 del propietario. Este documento NO aprueba nada legal, contable ni de proveedor.

## 1. Qué existe hoy (verificado en código y migraciones)

- Cotización (`public.quotes`, migración `20261109185924`): ya separa `labor_clp`, `materials_clp`, `diagnostic_clp`; `price_clp` es la suma. Validación en `src/domain/validation/quote-input.ts`. El desglose existe, pero el pago no lo usa.
- Pago (`20261110140000_flow_sandbox_payments.sql`): una sola `private.payment_orders` por trabajo inicial (índice único `payment_one_initial_idx`) más una por adicional aceptado (`job_extra_charges`). Campos congelados por trigger: `professional_amount_clp`, `fee_basis_points`, `platform_fee_clp`, `total_clp`, `snapshot_sha256`, `policy_version`, consentimiento. `environment` solo admite `'sandbox'` (CHECK). Estados de orden: `awaiting_payment/paid/failed/cancelled`. Un pago verificado no retrocede.
- Tablas auxiliares: `payment_attempts`, `payment_events` (append-only), `payment_inbox`, `payment_pricing_policies` (versiones inmutables), `payment_category_fees` (comisión por rubro, `20261214090000`), `marketplace_settings` (`payments_sandbox_open`).
- Cálculo: `private.payment_fee_rule_clp` (enteros, redondeo half-up) con mínimo, máximo, tope sobre Q y descuento de lanzamiento. Cliente paga T = Q + F; el técnico recibe Q.
- Puerta de ejecución: `private.job_execution_allowed` exige orden `paid` sandbox sin `review_reason` (o modo piloto autorizado por superadmin).
- Flow: `src/integrations/payments/flow-config.ts` (solo `disabled|sandbox`, host fijo `sandbox.flow.cl`), `flow-provider.ts`, `payment-provider.ts` (interfaz), firmas y verificación servidor↔Flow, callbacks, worker, rate limit. Interruptores `FIXO_PAYMENTS_CREATION_ENABLED` y `FIXO_PAYMENTS_NOTIFICATIONS_ENABLED` (solo `"true"` activa).
- Pantallas: `src/components/payments/*` (aviso de modo prueba), `hiring-status.ts`, panel técnico `technician-payments-service.ts`, métricas admin `20261209100000`.
- Legal: `src/content/legal/documents.ts` (127 líneas, `LEGAL_VERSION = "2026-12-03"`), cinco documentos. Registro de aceptación con versión/hash (`private.legal_acceptances`).

## 2. Discrepancias frente al plan V2.2 (a decidir, no a corregir en silencio)

1. Comisión sobre el total, no sobre mano de obra. Hoy `professional_amount_clp` (= Q, incluye materiales y diagnóstico) es la base de `platform_fee_clp`. V2.2 decisión 1 exige base = `labor_clp`. Es un cambio de regla financiera: requiere contador (IVA/documento por comisión) y una nueva versión de política; las órdenes Sandbox existentes conservan su regla congelada.
2. Un solo cobro por trabajo. No existen cuotas ni anticipo de materiales; V2.2 pide `payment_installments`. El índice único `payment_one_initial_idx` bloquea una segunda orden inicial: hay que decidir si se modela como cuotas dentro de una orden o como varias órdenes.
3. No hay libro mayor. `payment_events` es append-only pero es bitácora técnica, no contabilidad (sin obligaciones con el técnico, comisiones ni reversos compensatorios).
4. No hay devoluciones, contracargos, conciliación periódica ni liquidación. El estado `paid` no distingue aprobado / acreditado / disponible (V2.2 §5.3).
5. `job_execution_allowed` se basa en una sola orden pagada; no considera anticipo disponible ni documentación/certificaciones.
6. Evidencia de materiales: no existe (ni política, ni almacenamiento, ni revisión).
7. Texto legal vs. realidad: `documents.ts` (líneas 14, 101, 123) dice que no se procesan cobros ni pagos, pero `payments_sandbox_open` permite crear órdenes Sandbox a cualquier cliente activo. Es coherente solo mientras Sandbox no cobre dinero y el banner siga visible; el Aviso legal debe nombrar "fase de pruebas" (propuesta 7.4) en Sprint 5 con texto aprobado.
8. Cookies: la política dice "solo necesarias". Falta inventario real (sesión Supabase, preferencia de tema, borrador de solicitud en almacenamiento local, cookies de Flow en el checkout externo). Se entrega inventario antes de tocar el texto (V2.2 §7.5).
9. Imagen de compartir (`src/app/opengraph-image.tsx`) promete "urgencias resueltas" mientras `/urgencia` dice que no hay atención urgente (T1 del paquete legal previo).

## 3. Decisiones: cerradas vs. pendientes

Cerradas por el propietario (V2.2 §1): comisión solo sobre mano de obra; pago previo por defecto; anticipo de materiales disponible antes de comprar; política de evidencia versionada (sin umbrales aún); el técnico recibe lo cotizado; sin pago al finalizar por defecto.

Pendientes (no se asumen): proveedor (Mercado Pago Split 1:1, Flow o pago directo); tasa y tratamiento impositivo de la comisión; quién absorbe tarifas del procesador; checkout único desglosado vs dos cobros; umbrales y tipos de comprobante; titularidad de materiales sobrantes; política de cancelaciones y reembolsos; textos legales completos; régimen de liquidación.

## 4. Matriz de impacto

- Base de datos (aditivo): `quotes` (snapshot/aceptación), `payment_orders` (referencia a cuota), tablas nuevas de V2.2 §5.2, `job_execution_allowed`, `job_payments`, métricas admin, retención `20261111130000`.
- Servicios: `payment-service.ts`, `payment-worker-service.ts`, `flow-callback-service.ts`, `prepare-payment-order.ts`, `quote-service.ts`, `technician-payments-service.ts`.
- UI: `create-quote-form.tsx`, `job-workspace.tsx`, `src/app/cliente/solicitudes/[id]/page.tsx`, `src/components/payments/*`, `hiring-status.ts`.
- Legal: los 5 documentos y las casillas (§6). Pruebas: `supabase/tests/06,09,17*.sql` y tests de `src/integrations/payments` y `src/services/payments`.

## 5. ADR provisional de proveedor (no es decisión)

- Mercado Pago Split 1:1: el plan cita restricciones de medios de pago en Chile; no he podido verificar su documentación (acceso bloqueado en una sesión anterior). Pendiente confirmar medios, disponibilidad real del anticipo, devoluciones parciales y contracargos.
- Flow: su API documenta pago y reembolso, pero recaudar por cuenta de terceros requiere autorización escrita de Flow. Se mantiene Sandbox.
- Gate de producto: si ningún proveedor deja fondos efectivamente disponibles antes de comprar materiales, la modalidad de anticipo no se lanza.
- Arquitectura: `PaymentProvider` ya existe como interfaz; se extiende con capacidades declaradas (`supportsSplit`, `supportsPartialRefund`, `availabilityModel`) en vez de asumirlas.

## 6. Documentos legales: puntos a tratar en Sprint 5

Términos, Privacidad y Aviso legal afirman "no se procesan cobros"; Cookies afirma solo necesarias. No contradicen la operación mientras Sandbox no cobre dinero. Falta: aviso explícito de fase de pruebas, cláusulas V2.2 §7.1–7.3, casillas §7.6, anexo de cancelaciones §7.7. Todo se entrega como diff por sección con `[REVISIÓN ABOGADO]`; nada se publica ni se pide reaceptación sin conformidad del abogado.

## 7. Backlog propuesto (una rama y PR por ítem; migraciones y despliegues solo con permiso)

- S1 Cotización V2: servicio de precios en servidor (comisión sobre `labor_clp`), snapshot y aceptación explícita; pruebas de manipulación de montos. Depende de la decisión contable sobre la base.
- S2 Motor financiero: cuotas, ledger append-only, estados separados, conciliación; sin dinero real.
- S3 PoC proveedores: capacidades reales, sin promesa de instantaneidad.
- S4 Materiales e incidencias: evidencia, almacenamiento privado, reclamos y reembolsos.
- S5 Documentos legales: diffs completos, casillas, versión nueva, reaceptación.
- S6 Piloto real: solo con todos los gates cumplidos y autorización explícita.

## 8. Dependencias externas

Abogado: textos, matriz de cancelaciones, retracto. Contador: IVA y documento por comisión, comprobantes de materiales. Proveedor de pagos: capacidades y plazos por escrito. Propietario: decisiones del §3 y toda activación.

## 9. Autorización solicitada

Nada de producción. Para avanzar con S1 se necesita, como mínimo, la decisión del contador sobre la base de comisión (solo mano de obra) y si el esquema actual (cliente paga Q + F, técnico recibe Q) se mantiene.

## 10. Decisiones confirmadas por el propietario tras el Sprint 0 (22-12-2026)

- Base de la comisión = servicios profesionales del técnico: mano de obra + visita de diagnóstico. Materiales excluidos. En código: política `commission_base = 'services'`.
- La comisión es un monto final con IVA incluido; se almacena separada en base imponible e IVA (`vat_basis_points` configurable por versión de política). Sujeto a validación del contador y al tipo de documento electrónico antes de cobros reales.
- Esquema: el cliente paga Q + comisión; el técnico recibe el 100 % de Q; los costos de la pasarela no reducen Q.
- Implementado en el Sprint 1 (migración `20261222090000_quote_pricing_v2.sql`, aún NO aplicada en producción). La política vigente sigue en base `total` hasta que un superadmin publique una versión `services`.

### Ajuste propuesto a los textos legales (BORRADOR, no publicado; requiere revisión del abogado)

- Términos del cliente, cláusula B: "La comisión de SoyFixo se calcula exclusivamente sobre los servicios profesionales del técnico, incluidos diagnósticos, visitas técnicas y mano de obra, y no sobre el costo de los materiales. Es un monto final con IVA incluido, informado en la cotización antes de la aceptación." [REVISIÓN ABOGADO]
- Condiciones para técnicos, cláusula B: misma redacción, sustituyendo "exclusivamente sobre la mano de obra" por "sobre los servicios profesionales (mano de obra y visitas de diagnóstico)". [REVISIÓN ABOGADO / CONTADOR]
- Los documentos publicados (`src/content/legal/documents.ts`) no se modifican en este PR.
