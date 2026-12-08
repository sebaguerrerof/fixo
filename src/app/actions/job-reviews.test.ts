import { afterEach, describe, expect, it, vi } from "vitest";

import { hideJobReview, submitJobReview } from "./job-reviews";

const mocks = vi.hoisted(() => ({ user: vi.fn(), rpc: vi.fn(), revalidateTag: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("@/services/auth/server-authentication-service", () => ({ getServerAuthenticatedUser: mocks.user }));
vi.mock("@/integrations/supabase/server-client", () => ({ getSupabaseServerClient: async () => ({ rpc: mocks.rpc }) }));
vi.mock("next/cache", () => ({ revalidateTag: mocks.revalidateTag, revalidatePath: mocks.revalidatePath }));
afterEach(() => vi.resetAllMocks());

const jobId = "1eb6edba-f201-433e-8c7b-6020b4193333";

describe("submitJobReview", () => {
  it("is only for customers", async () => {
    mocks.user.mockResolvedValue({ id: "t", role: "technician" });
    expect((await submitJobReview({ jobId, stars: 5, comment: "" })).ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it.each([[{ jobId, stars: 0, comment: "" }], [{ jobId, stars: 6, comment: "" }], [{ jobId, stars: 5, comment: "corto" }], [{ jobId: "x", stars: 5, comment: "" }]])("validates before calling the database (%j)", async (input) => {
    mocks.user.mockResolvedValue({ id: "c", role: "customer" });
    expect((await submitJobReview(input)).ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("sends an empty comment as null and refreshes the public reviews", async () => {
    mocks.user.mockResolvedValue({ id: "c", role: "customer" });
    mocks.rpc.mockResolvedValue({ error: null });
    expect((await submitJobReview({ jobId, stars: 4, comment: "  " })).ok).toBe(true);
    expect(mocks.rpc).toHaveBeenCalledWith("job_submit_review", { target_job: jobId, stars: 4, review_comment: null });
    expect(mocks.revalidateTag).toHaveBeenCalledWith("technician-reviews");
  });
  it("explains a second rating", async () => {
    mocks.user.mockResolvedValue({ id: "c", role: "customer" });
    mocks.rpc.mockResolvedValue({ error: { code: "PT409", message: "x" } });
    expect(await submitJobReview({ jobId, stars: 4, comment: "" })).toEqual({ ok: false, message: expect.stringContaining("ya fue calificado") });
    expect(mocks.revalidateTag).not.toHaveBeenCalled();
  });
});

describe("hideJobReview", () => {
  it("is only for administration", async () => {
    mocks.user.mockResolvedValue({ id: "c", role: "customer" });
    expect((await hideJobReview({ jobId, reason: "Contenido inapropiado" })).ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("hides with a reason", async () => {
    mocks.user.mockResolvedValue({ id: "m", role: "moderator" });
    mocks.rpc.mockResolvedValue({ error: null });
    expect((await hideJobReview({ jobId, reason: "Contenido inapropiado reportado" })).ok).toBe(true);
    expect(mocks.rpc).toHaveBeenCalledWith("admin_hide_review", { target_job: jobId, reason: "Contenido inapropiado reportado" });
  });
});
