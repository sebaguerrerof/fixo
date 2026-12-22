# Pagos V2.2 — Sprint 2: motor financiero (Sandbox)

Rama apilada sobre el Sprint 1 (PR #74). Migración `20261222120000_payment_ledger_engine.sql`: aditiva, sólo Sandbox, NO aplicada en producción. No mueve dinero ni cambia el flujo de cobro actual.

## Qué agrega
- `private.payment_installments`: una cuota por orden (`single` o `extra`; `materials_advance` y `services` quedan modelados para el Sprint 3). Monto e identidad inmutables, sin borrado.
- Estados de pago separados del estado del servicio: created, pending, approved, credited, available, settled, failed, refund_pending, partially_refunded, refunded, charged_back. Transiciones validadas por trigger y espejadas en `src/domain/payments/installment-state.ts` (un test compara ambas listas).
- Un pago verificado deja la cuota en `approved`. No pasa solo a acreditado ni disponible: eso requiere evidencia del proveedor (Sprint 3).
- `private.payment_ledger_entries`: libro mayor append-only con partida doble por asiento. Cobro verificado: debe `provider_clearing` T; haber `technician_payable` Q, `platform_revenue` (comisión neta) y `vat_payable` (IVA de la comisión). La tarifa del proveedor es un gasto aparte: no reduce lo que se debe al técnico.
- Idempotencia por línea (`idempotency_key` único): un evento repetido no duplica el libro. Reversos por asiento compensatorio (`ledger_reverse_journal`), nunca editando.
- Conciliación interna `private.payment_reconcile` y `public.admin_payment_reconciliation()` (superadmin): pago sin asiento, cuota no aprobada en orden pagada, cuotas que no suman el total, asientos desbalanceados, obligación con el técnico distinta de Q.
- Las órdenes Sandbox existentes se respaldan con cuota y asiento en la migración.

## Qué NO hace (siguientes sprints)
- Sin cobros de anticipo de materiales ni segunda cuota (Sprint 3, depende del proveedor).
- Sin devoluciones, contracargos ni liquidación reales: los estados y el reverso existen, pero ningún flujo los dispara aún.
- Sin pantallas nuevas; sólo el RPC de conciliación para superadmin.

## Validación
Vitest, tsc y eslint en local. La migración y la prueba `23_payment_ledger_engine.test.sql` no se ejecutaron localmente (sin Docker): las valida la CI.
