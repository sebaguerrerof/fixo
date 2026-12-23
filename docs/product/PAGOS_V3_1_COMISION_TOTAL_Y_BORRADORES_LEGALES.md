# Pagos V3.1 — Comisión sobre el total, Split Mercado Pago y borradores legales (PR A)

Fecha: 2026-12-23. Documento de análisis y BORRADORES. No modifica `src/content/legal/documents.ts`, no publica nada, no habilita cobros reales. Los textos legales requieren revisión del abogado y del contador. Este documento reemplaza la regla del Sprint 1 que excluía materiales de la base de comisión (la decisión del propietario del 2026-12-23 la sustituye).

## 1. Decisión comercial vigente
- Base de la comisión: Q = materiales + mano de obra + visita de diagnóstico + servicios y trabajos adicionales aceptados.
- El técnico define sus precios; el cliente paga T = Q + F; el técnico recibe el 100 % de Q; los costos del procesador los soporta SoyFixo dentro de F; sin cargos ocultos.
- SoyFixo no financia anticipos con caja propia durante la marcha blanca.
- Porcentajes y tarifas definitivas: no se fijan aquí; los aprueba el propietario. Configurable por rubro y versionado (ya implementado). Reservado `materials_basis_points` para un eventual porcentaje distinto en materiales.

## 2. Impacto en lo ya construido
- Política: basta publicar una versión con `commission_base = 'total'` (`payment_policy_set_tax`). La vigente ya es `total`. Las órdenes ya creadas conservan su regla congelada; las cotizaciones aceptadas no cambian.
- La base `services` (Sprint 1) queda disponible pero sin uso comercial. Los borradores de cláusula del documento de auditoría del Sprint 0/1 (sección 10, "servicios profesionales, sin materiales") quedan SUPERADOS por la cláusula de la sección 5.
- Rentabilidad: PR #77 (costos del proveedor vacíos, margen mínimo, bloqueo sin cobro, registro del motivo).

## 3. Fórmulas y ejemplos (enteros CLP, mitad hacia arriba)
- F = regla de comisión del rubro sobre Q (con mínimo, máximo y tope vigentes). T = Q + F.
- Comisión neta = F × 10.000 / 11.900 (IVA 19 % configurable); IVA = F − neto. F ya incluye el IVA y no se vuelve a sumar.
- Margen estimado = comisión neta − costo estimado del procesador − reserva de devolución. Margen real: mismo cálculo con el costo real conciliado.
- Una diferencia de caja NO es utilidad; el tratamiento tributario está pendiente del contador.

Ejemplo del propietario (ilustrativo; los valores de costo no son tarifas oficiales):
- Q = 180.000; F = 18.000 (10 %); T = 198.000. Neto = 15.126; IVA = 2.874.
- Costo estimado del procesador (ejemplo) = 7.516. Caja que queda a SoyFixo = 18.000 − 7.516 = 10.484. Contribución estimada sobre comisión neta = 15.126 − 7.516 = 7.610.

Ejemplo con materiales y dos pagos (ilustrativo, 10 %):
- Materiales 40.000 y servicios 60.000: Q = 100.000; F = 10.000; T = 110.000.
- Pago de materiales: base 40.000, comisión 4.000. Pago de servicios: base 60.000, comisión 6.000. Suma = 10.000, igual a F. Si el reparto deja residuo, el último pago lo absorbe (probado en `splitCommissionAcrossPayments`).

Ejemplo de trabajo chico (ilustrativo): Q = 10.000; F = 1.000; neto 840; costo estimado 4 % de 11.000 = 440; margen 400. Con un costo fijo por transacción alto el margen puede ser negativo: la operación se bloquea (sin cobro) y se registra.

## 4. Distribución del Split (hipótesis a verificar, NO definitiva)
- Hipótesis: el vendedor recibe T − costo del procesador − comisión del marketplace. Para que reciba Q: comisión del marketplace = F − costo del procesador. En el ejemplo: 18.000 − 7.516 = 10.484.
- Falta verificar con documentación oficial (hoy ilegible por 403 de forma automatizada): cuándo se conoce el costo real (¿antes o después de aprobar?), qué conceptos se descuentan al vendedor, impuestos, diferencias por medio de pago y límites de `marketplace_fee`/`application_fee`.
- Regla de seguridad: si no se puede garantizar el importe íntegro del técnico, esa modalidad se bloquea y se documenta la alternativa. Nunca se reduce Q.

## 5. Cláusula propuesta (texto del propietario) [REVISIÓN ABOGADO / CONTADOR]
"La comisión de intermediación de SoyFixo se calculará sobre los conceptos que integren la cotización aceptada, incluyendo mano de obra, visitas de diagnóstico y materiales. Su importe será informado al cliente antes de contratar, junto con el precio correspondiente al técnico y el monto total a pagar."

## 6. Borradores por documento (no publicados)
### 6.1 Términos y Condiciones (cliente) [REVISIÓN ABOGADO]
- Cláusula de cotización, desglose y aceptación: usar la cláusula de la sección 5; el cliente acepta expresamente la cotización N.º [ID], el precio del técnico, la comisión de SoyFixo (IVA incluido) y el total, antes de pagar. Eliminar toda referencia a que los materiales están excluidos de la comisión.
- Anticipo de materiales: monto, destino y momento se informan antes de aceptar; los fondos se usan para comprar materiales sólo cuando estén efectivamente disponibles para el técnico según el proveedor; sin promesa de acreditación inmediata; restitución según el estado del servicio, los materiales adquiridos y la ley; ningún anticipo es irrevocable por defecto.
- Procesamiento de pagos: se identifica el procesador efectivamente habilitado (Mercado Pago sólo cuando esté operativo) y los conceptos cobrados; el pago previo no implica recepción conforme ni limita derechos del consumidor.
- Sin retroactividad: las cotizaciones aceptadas antes de la nueva versión mantienen sus condiciones.

### 6.2 Condiciones para Técnicos [REVISIÓN ABOGADO]
- Precios: el técnico define materiales, mano de obra y diagnóstico; recibe íntegramente el valor cotizado; SoyFixo cobra su comisión al cliente sobre todos los conceptos de la cotización aceptada y soporta los costos del procesador dentro de su estructura de comisiones.
- Vinculación de Mercado Pago: autorización voluntaria y revocable (OAuth); SoyFixo no recibe su clave; puede desvincular o reautorizar; efectos de la desvinculación sobre pagos pendientes.
- Mandato/autorización: lo que jurídicamente corresponda para que SoyFixo configure la comisión del marketplace en el reparto [REVISIÓN ABOGADO]. Disponibilidad de fondos según el proveedor, sin promesa de inmediatez.
- Anticipos, comprobantes y rendición; devoluciones y contracargos evaluados con hechos y sin deuda automática del técnico.

### 6.3 Política de Privacidad [REVISIÓN ABOGADO]
- Datos de pago y vinculación: identificadores de transacción, montos, estados de pago y acreditación, estado de la vinculación de Mercado Pago, identificador de cuenta y credenciales técnicas cifradas sólo en servidor, comprobantes de materiales, datos de reclamos.
- Mercado Pago como proveedor/encargado: sus datos los trata también según sus propias políticas; transferencias internacionales según corresponda. Conservación y eliminación por plazos legales/tributarios. Derechos ante privacidad@soyfixo.cl. Ley 21.719 vigente desde el 15-10-2027 (dato del propietario, por verificar).

### 6.4 Aviso Legal [REVISIÓN ABOGADO]
- Mientras Sandbox: "los pagos electrónicos están en fase de pruebas y no se realizan cobros reales".
- Sólo tras aprobación y habilitación de producción: texto operativo con los procesadores efectivamente habilitados. Nunca se cambia por sí solo.

### 6.5 Política de cancelaciones y reembolsos [REVISIÓN ABOGADO]
- Matriz del abogado (técnico no asiste, cancelación antes/después de compras verificadas, ejecución defectuosa, materiales distintos, pago duplicado, contracargo, técnico recibe anticipo y no ejecuta, servicios regulados). Sin "ventana" que extinga derechos legales ni reembolso automático prometido si el proveedor no puede ejecutarlo; el reparto proporcional de un reembolso en Split debe describirse tal como lo confirme el proveedor.

## 7. Versionado y aceptación (propuesta técnica)
- Nueva versión de cada documento en `documents.ts` con `LEGAL_VERSION` nuevo y una fila nueva en `private.legal_documents` (nunca se edita la anterior), con hash SHA-256 del texto exacto.
- Aceptación con casillas sin premarcar (cliente: cotización + comisión; técnico: condiciones y vinculación), registrada con versión, hash, usuario, fecha y cotización mediante `record_legal_acceptance`.
- Reaceptación sólo hacia adelante: afecta nuevas cotizaciones; las ya aceptadas conservan su captura. No se publica sin conformidad escrita del abogado y del contador.

## 8. Pendientes
Abogado: textos y matriz de cancelaciones. Contador: IVA de la comisión, costo del procesador, documento electrónico. Propietario: porcentajes, margen mínimo, tarifas de Mercado Pago y su documentación oficial.
