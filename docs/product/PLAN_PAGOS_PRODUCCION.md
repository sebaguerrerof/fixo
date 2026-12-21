# Plan de pagos reales: Flow en producción y liquidación al técnico

> Estado: **plan para decisión del propietario**. No se ha cambiado código ni base de datos. Fecha: 2026-12-20.
> Objetivo: poder promocionar la plataforma a clientes con cobro real, cuidando que el técnico reciba su parte y Fixo la suya.
> Alcance: camino con **Flow en producción + liquidación al técnico por transferencia bancaria** (opción 1). La opción Mercado Pago (split 1:1) queda como etapa posterior, ver sección 8.

## 1. Cómo está hoy (verificado en el código)

| Tema | Estado |
| --- | --- |
| Entorno de Flow | Solo **Sandbox**: `FIXO_FLOW_MODE` admite `disabled` o `sandbox`, con hosts fijos de Sandbox. La tabla de órdenes (`payment_orders`) obliga `environment='sandbox'`. |
| Montos | La orden congela el monto del técnico (`professional_amount_clp`), la comisión de Fixo (`platform_fee_clp`, por rubro, con reglas versionadas) y el total que paga el cliente (`total_clp = técnico + comisión`). El técnico recibe siempre su monto completo. |
| Verificación del pago | El cobro lo confirma el servidor consultando a Flow (no se confía en el retorno del navegador). Un pago verificado no retrocede. |
| Después de pagar | Hoy un pago verificado solo queda `paid`: **no hay reembolso ni liberación al técnico**. Tampoco existe dato bancario del técnico. |
| Trabajo | Estados `awarded` → `scheduled` → `in_progress` → `completion_reported` → `completed` (el cliente confirma el término, con fecha `customer_confirmed_at`). No se puede ejecutar sin pago verificado. |
| Aviso al cliente | Banner de «modo prueba» en el pago, en los pagos del técnico y en el detalle del trabajo. |
| Interruptores | `FIXO_PAYMENTS_CREATION_ENABLED` y `FIXO_PAYMENTS_NOTIFICATIONS_ENABLED`, apagados por defecto. |

## 2. Decisiones del propietario (puertas del plan)

Cada una tiene una **propuesta**, no una decisión tomada. Las tributarias y legales las debe validar tu contador y tu abogado.

| # | Decisión | Propuesta |
| --- | --- | --- |
| D1 | Cuenta Flow de producción: ¿ya contratada y aprobada? ¿A nombre de quién? | Confirmar con Flow que el giro y el modelo de intermediación (cobrar y luego pagar a terceros) están permitidos. |
| D2 | Cuándo se libera la plata al técnico | Al confirmar el cliente el término del trabajo, más un plazo de espera corto (por ejemplo 48 h) para reclamos. |
| D3 | Si el cliente no confirma | Confirmación automática tras N días sin reclamo (definir N). |
| D4 | Frecuencia de transferencias | Una vez por semana, un día fijo, para todos los técnicos con saldo liberado. |
| D5 | Cancelación antes de iniciar | Reembolso total al cliente. |
| D6 | Cancelación o problema después de iniciar | Reembolso parcial o retención, a definir caso a caso por el administrador con un motivo. |
| D7 | Qué hace Fixo con la comisión del pago retenido | Documento tributario por la comisión (boleta o factura) y tratamiento del IVA: lo define el contador. |
| D8 | Datos bancarios del técnico | Banco, tipo y número de cuenta, titular y RUT. Datos sensibles: requieren texto de privacidad nuevo (abogado). |

## 3. Piezas de trabajo, en orden

### P1. Datos bancarios del técnico
- Tabla privada (sin acceso público) con banco, tipo, número, titular y RUT, y un historial de cambios.
- Pantalla del técnico para ingresarla y corregirla; un cambio de cuenta avisa al técnico y queda auditado.
- Validación del RUT del titular contra el RUT del técnico.
- **Depende de:** D8 y texto de privacidad del abogado.

### P2. Libro de liquidaciones (cuánto se le debe a cada técnico)
- Una fila por orden pagada con el monto del técnico, estado y fechas: `en espera` (trabajo sin terminar), `liberable` (cliente confirmó y pasó el plazo), `retenido` (incidente o disputa), `pagado` (con fecha, referencia de la transferencia y quién la registró).
- La liberación se calcula en la base de datos a partir del estado del trabajo; no la decide la pantalla.
- Cubre también los cobros extra (`origin='extra'`).
- **Depende de:** D2, D3.

### P3. Panel de administración «Pagos a técnicos»
- Lista de técnicos con saldo liberado, con total por técnico y detalle de trabajos.
- Datos bancarios visibles solo para el administrador y registrados al verlos.
- Exportación de la lista (CSV) para armar la nómina de transferencias en el banco, y botón «Marcar como pagado» con la referencia de la transferencia (idempotente, auditado).
- El técnico ve en su panel sus pagos: pendiente, liberado y pagado.
- **Depende de:** P1, P2, D4.

### P4. Flow en producción
- Nuevo modo `production` en la configuración, con hosts fijos de producción y credenciales propias, sin mezclar con Sandbox.
- Migración: la tabla de órdenes acepta `environment='production'`; las órdenes y pruebas de Sandbox quedan separadas y fuera de las métricas reales.
- Quitar el aviso de «modo prueba» solo cuando el modo sea producción.
- Cuentas de prueba sintéticas siguen usando Sandbox; los clientes reales, producción.
- Activación gradual con los interruptores existentes, un tope de monto por orden al inicio y piloto con pocos clientes.
- **Depende de:** D1 y credenciales de producción (las ingresas tú; yo no las manejo).

### P5. Reembolsos y cancelaciones
- Solicitud de reembolso con motivo y monto (no mayor a lo cobrado menos reembolsos previos), autorización del administrador, y estado final solo cuando Flow lo confirma.
- Si la liquidación ya se pagó, el reembolso queda como deuda del técnico con Fixo, visible en el panel (por eso se paga después de la confirmación, no antes).
- **Depende de:** D5, D6 y la API de reembolsos de Flow (por confirmar).

### P6. Conciliación y alertas
- Comparación diaria entre las liquidaciones de Flow y las órdenes pagadas; las diferencias de monto o referencia van a una cola de revisión del administrador.
- Alerta por correo al propietario ante pago verificado sin orden, orden pagada sin trabajo, o saldo liberado sin pagar hace más de la frecuencia acordada.

### P7. Legal y tributario (no es código)
- Términos de pago para clientes y técnicos: quién cobra, comisión, plazo de liberación, reembolsos.
- Texto de privacidad para datos bancarios.
- Documento tributario de la comisión y tratamiento del monto que se paga al técnico.
- Comprobante de pago al cliente.

### P8. Medición
- Panel con cobrado real, comisión, pendiente de liquidar y pagado, separado de cualquier monto de prueba.

## 4. Orden y dependencias

1. D1, D8 y las consultas a tu contador y tu abogado (en paralelo con todo lo demás).
2. P2 y P1, luego P3.
3. P4 en un entorno de prueba con Flow Sandbox primero, después producción con tope de monto y piloto.
4. P5 y P6 antes de abrir a todos los clientes.
5. P7 cerrado antes de la promoción pública.

Cada pieza sigue el flujo de siempre: rama, pruebas, PR, y migraciones y deploys solo con tu autorización.

## 5. Qué necesito de ti

- Estado de la cuenta Flow de producción (D1).
- Respuestas a D2 a D6 (o el visto bueno a las propuestas).
- Contacto con tu contador para D7 y con tu abogado para P7.
- Cuando llegue P4: ingresar tú las credenciales de producción en Vercel. No las manejo yo.

## 6. Riesgos

- **Retener plata de terceros.** Mientras Fixo cobra y luego paga al técnico, hay implicancias regulatorias y tributarias que debe revisar un profesional antes de cobrar en real.
- **Proceso manual.** Funciona para decenas de técnicos; a mayor volumen se vuelve lento y propenso a error, y ahí conviene el split.
- **Reembolsos tras el pago al técnico.** Se mitiga pagando después de la confirmación.
- **Datos bancarios.** Son los datos más sensibles que tendría la plataforma; acceso mínimo, registro de cada lectura y texto de privacidad previo.

## 7. Lo que no está verificado

- Que Flow permita este modelo de intermediación y cuáles son sus plazos de depósito y comisiones vigentes: hay que preguntarlo a su soporte.
- Que la API de Flow permita reembolsos por API como se necesita (P5).
- Los términos de Mercado Pago para el split en Chile: sus páginas bloquean la lectura automática y solo vi resúmenes.

## 8. Etapa posterior: split con Mercado Pago

Mercado Pago Chile ofrece un modelo de marketplace «1:1»: cada técnico vincula su cuenta y, en cada pago, su parte va a su cuenta y la comisión a la de Fixo. Eliminaría la liquidación manual y la retención de fondos. Antes hay que confirmar requisitos de aprobación, plazos, comisiones, soporte de CLP y qué pasa con un reembolso si el técnico ya retiró el dinero. El libro de liquidaciones (P2) y el proveedor de pagos aislado detrás de una interfaz se reutilizan en ese cambio.
