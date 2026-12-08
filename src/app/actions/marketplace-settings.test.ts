import { afterEach, describe, expect, it, vi } from "vitest";

import { setPaymentsSandboxOpen } from "./marketplace-settings";

const mocks = vi.hoisted(() => ({ user: vi.fn(), rpc: vi.fn(), revalidateTag: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("@/services/auth/server-authentication-service", () => ({ getServerAuthenticatedUser: mocks.user }));
vi.mock("@/integrations/supabase/server-client", () => ({ getSupabaseServerClient: async () => ({ rpc: mocks.rpc }) }));
vi.mock("next/cache", () => ({ revalidateTag: mocks.revalidateTag, revalidatePath: mocks.revalidatePath }));
afterEach(() => vi.resetAllMocks());

const valid = { enabled: true, reason: "Abrir para recorrer el flujo completo" };

describe("setPaymentsSandboxOpen", () => {
  it.each([[null], [{ id: "m", role: "moderator" }], [{ id: "c", role: "customer" }]])("rejects anyone but a superadmin (%j) without calling the database", async (user) => {
    mocks.user.mockResolvedValue(user);
    expect((await setPaymentsSandboxOpen(valid)).ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("requires a reason", async () => {
    mocks.user.mockResolvedValue({ id: "s", role: "superadmin" });
    expect((await setPaymentsSandboxOpen({ enabled: true, reason: "corto" })).ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("changes the switch and clears the cached public setting", async () => {
    mocks.user.mockResolvedValue({ id: "s", role: "superadmin" });
    mocks.rpc.mockResolvedValue({ data: { paymentsSandboxOpen: true }, error: null });
    expect(await setPaymentsSandboxOpen(valid)).toEqual({ ok: true, message: expect.stringContaining("modo prueba") });
    expect(mocks.rpc).toHaveBeenCalledWith("marketplace_set_payments_sandbox_open", { enabled: true, change_reason: valid.reason });
    expect(mocks.revalidateTag).toHaveBeenCalledWith("marketplace-settings");
  });

  it("reports a database refusal without claiming success", async () => {
    mocks.user.mockResolvedValue({ id: "s", role: "superadmin" });
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "no" } });
    expect((await setPaymentsSandboxOpen(valid)).ok).toBe(false);
    expect(mocks.revalidateTag).not.toHaveBeenCalled();
  });
});
