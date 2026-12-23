# Pagos V2.2 — Sprint 3: evaluación de proveedores (PoC documental)

Fecha: 2026-12-22. No se crearon cuentas, no se enviaron datos de SoyFixo a ningún proveedor y no se hicieron cobros. Flow Sandbox sigue funcional y sin cambios. Nada aquí promete instantaneidad.

## 1. Flow (fuente: developers.flow.cl/api, web.flow.cl/es-cl/tarifas y /es-cl/reembolsos; leído hoy)
- Reparto entre varios beneficiarios: no documentado. `payment/create` tiene `merchantId` ("sólo si usted es comercio integrador") y existe un grupo `merchant` (comercios asociados) cuyo contenido no se pudo leer.
- Cobro por cuenta de terceros: no documentado públicamente. Requiere autorización escrita de Flow (pendiente, Owner).
- Reembolsos: `refund/create` recibe un `amount`; la documentación no dice si admite reembolso parcial. El cliente tiene 10 días corridos para aceptarlo; a tarjeta puede tardar hasta 10 días hábiles; se necesitan fondos disponibles. Costo por reembolso publicado: $202 + IVA.
- Liquidación: abono al 3.er día hábil (2,89 % + IVA) o al día hábil siguiente (3,19 % + IVA) en débito/crédito/prepago; otros medios con tasas y fijos propios. No se documenta liquidación anticipada. La sección `settlement` de la API no se pudo leer completa.
- Contracargos: no documentado en lo leído.
- Consecuencia: con Flow el dinero llega a la cuenta de SoyFixo a los 1–3 días hábiles; un anticipo "disponible para el técnico antes de comprar" sólo sería posible con liquidación manual y fondos propios de SoyFixo. Requiere evaluación de liquidez y jurídica (V2.2 §6), no se asume.

## 2. Mercado Pago Split 1:1 (fuente oficial NO legible)
Las tres páginas oficiales devuelven HTTP 403 a lectura automatizada (también en una sesión anterior). Lo siguiente sale sólo de resultados de búsqueda sobre esas páginas, por lo que es evidencia secundaria y debe verificarse abriéndolas en un navegador:
- Chile figura entre los países con Split 1:1; es un modelo de PSP para vendedores de marketplaces.
- En Chile la solución "sólo permite pagos con dinero en cuenta" entre cuentas de Mercado Pago (sin transferencias externas, y no se confirma si acepta tarjetas).
- La comisión de Mercado Pago se descuenta de lo que recibe el vendedor y la comisión del marketplace se descuenta del saldo restante (`marketplace_fee` / `application_fee`).
- En un reembolso, el monto se descuenta proporcionalmente de la cuenta del vendedor y de la del marketplace.
- No encontrado: plazos de liberación de fondos en Chile, tarifas de Chile, liberación anticipada, contracargos, onboarding/KYC del vendedor.
- Consecuencia: la restricción "sólo dinero en cuenta" limitaría mucho a los clientes que pueden pagar, y un cargo de comisión al técnico (se descuenta del vendedor) choca con la promesa "el técnico recibe el 100 % de Q" salvo que el cálculo se ajuste. Pendiente de confirmar con Mercado Pago por escrito.

## 3. Matriz de capacidades y gate (en código)
`src/integrations/payments/provider-capabilities.ts`: capacidades tri-estado (`supported/unsupported/unknown`); lo no confirmado cuenta como no disponible. `materialsAdvanceGate` sólo permite el anticipo de materiales si el proveedor confirma disponibilidad anticipada, cobro por terceros y reembolso parcial. Con la evidencia actual el resultado es NO para Flow y Mercado Pago (test incluido).

## 4. Qué se necesita para cerrar el Sprint 3 (responsables)
- Propietario: abrir las tres páginas de Mercado Pago en un navegador y compartir el texto, o pedir por escrito a Mercado Pago: medios de pago en Split Chile, plazos de liberación, liberación anticipada, comisiones, reembolso parcial, contracargos, onboarding/KYC.
- Propietario: solicitar a Flow por escrito: cobro por cuenta de terceros, reparto/comercios asociados, reembolso parcial, plazos y liquidación anticipada, contracargos.
- Contador/abogado: tratamiento si SoyFixo financia el anticipo con caja propia.
- Hasta tener esas respuestas: no hay PoC con dinero real; la modalidad de anticipo de materiales NO se lanza (gate de producto V2.2 §6). Alternativas a evaluar con abogado: pago directo trazable o proveedor alternativo.
