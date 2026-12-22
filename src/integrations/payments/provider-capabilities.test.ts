import { describe, expect, it } from "vitest";
import { FLOW_CAPABILITIES, MERCADOPAGO_CAPABILITIES, materialsAdvanceGate } from "./provider-capabilities";

describe("capacidades de proveedores de pago", () => {
  it("con la evidencia actual, ningún proveedor habilita el anticipo de materiales", () => {
    expect(materialsAdvanceGate(FLOW_CAPABILITIES).allowed).toBe(false);
    expect(materialsAdvanceGate(MERCADOPAGO_CAPABILITIES).allowed).toBe(false);
  });
  it("lo no confirmado cuenta como no disponible y se informa qué falta", () => {
    expect(materialsAdvanceGate(FLOW_CAPABILITIES).missing).toHaveLength(3);
  });
  it("sólo se habilita cuando las tres capacidades están confirmadas", () => {
    const ok = { ...FLOW_CAPABILITIES, earlyFundsAvailability: "supported", collectOnBehalfOfThirdParties: "supported", partialRefund: "supported" } as const;
    expect(materialsAdvanceGate(ok)).toEqual({ allowed: true, missing: [] });
    expect(materialsAdvanceGate({ ...ok, partialRefund: "unknown" }).allowed).toBe(false);
  });
});
