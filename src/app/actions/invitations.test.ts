import { afterEach, describe, expect, it, vi } from "vitest";

import { declineInvitation, openDirectedRequest } from "./invitations";

const mocks = vi.hoisted(() => ({ user: vi.fn(), rpc: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("@/services/auth/server-authentication-service", () => ({ getServerAuthenticatedUser: mocks.user }));
vi.mock("@/integrations/supabase/server-client", () => ({ getSupabaseServerClient: async () => ({ rpc: mocks.rpc }) }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
afterEach(() => vi.resetAllMocks());

const requestId = "1eb6edba-f201-433e-8c7b-6020b4193333";

describe("openDirectedRequest", () => {
  it("is only for customers", async () => {
    mocks.user.mockResolvedValue({ id: "t", role: "technician" });
    expect((await openDirectedRequest(requestId)).ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("rejects a malformed id", async () => {
    mocks.user.mockResolvedValue({ id: "c", role: "customer" });
    expect((await openDirectedRequest("x")).ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("opens it and refreshes the detail", async () => {
    mocks.user.mockResolvedValue({ id: "c", role: "customer" });
    mocks.rpc.mockResolvedValue({ error: null });
    expect((await openDirectedRequest(requestId)).ok).toBe(true);
    expect(mocks.rpc).toHaveBeenCalledWith("marketplace_open_request", { target_request: requestId });
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/cliente/solicitudes/${requestId}`);
  });
  it("explains when the technician still has time", async () => {
    mocks.user.mockResolvedValue({ id: "c", role: "customer" });
    mocks.rpc.mockResolvedValue({ error: { code: "PT409", message: "x" } });
    expect(await openDirectedRequest(requestId)).toEqual({ ok: false, message: expect.stringContaining("tiempo para responder") });
  });
});

describe("declineInvitation", () => {
  it("is only for technicians", async () => {
    mocks.user.mockResolvedValue({ id: "c", role: "customer" });
    expect((await declineInvitation({ requestId, reason: "Sin agenda" })).ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("requires a reason", async () => {
    mocks.user.mockResolvedValue({ id: "t", role: "technician" });
    expect((await declineInvitation({ requestId, reason: " " })).ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("declines with the reason", async () => {
    mocks.user.mockResolvedValue({ id: "t", role: "technician" });
    mocks.rpc.mockResolvedValue({ error: null });
    expect((await declineInvitation({ requestId, reason: "Sin agenda esta semana" })).ok).toBe(true);
    expect(mocks.rpc).toHaveBeenCalledWith("marketplace_decline_invitation", { target_request: requestId, reason: "Sin agenda esta semana" });
  });
  it("does not claim success when the database refuses", async () => {
    mocks.user.mockResolvedValue({ id: "t", role: "technician" });
    mocks.rpc.mockResolvedValue({ error: { code: "PT409", message: "x" } });
    expect((await declineInvitation({ requestId, reason: "Sin agenda" })).ok).toBe(false);
  });
});
