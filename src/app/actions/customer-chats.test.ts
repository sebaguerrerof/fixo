import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

const { user, list, read, stats } = vi.hoisted(() => ({ user: vi.fn(), list: vi.fn(), read: vi.fn(), stats: vi.fn() }));
vi.mock("@/services/auth/server-authentication-service", () => ({ getServerAuthenticatedUser: user }));
vi.mock("@/services/agent/customer-chat-admin", async () => {
  const { z } = await import("zod");
  return { beforeSchema: z.string().datetime({ offset: true }).optional(), listCustomerChats: list, readCustomerChat: read, loadCustomerChatStats: stats };
});

import { listAdminCustomerChats, loadAdminCustomerChat, loadAdminCustomerChatStats } from "./customer-chats";

beforeEach(() => { user.mockReset().mockResolvedValue({ role: "superadmin" }); list.mockReset().mockResolvedValue([]); read.mockReset().mockResolvedValue([]); stats.mockReset().mockResolvedValue({ conversations: 0 }); });

describe("customer chat actions", () => {
  it.each([null, { role: "moderator" }, { role: "customer" }])("refuse everyone but a superadmin (%j)", async (who) => {
    user.mockResolvedValue(who);
    expect((await listAdminCustomerChats()).ok).toBe(false);
    expect((await loadAdminCustomerChat("00000000-0000-4000-8000-000000000001")).ok).toBe(false);
    expect(list).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
  });

  it("lists, pages and reads for a superadmin, validating the input", async () => {
    expect(await listAdminCustomerChats()).toEqual({ ok: true, chats: [] });
    await listAdminCustomerChats("2026-12-09T10:00:00.000Z");
    expect(list).toHaveBeenLastCalledWith("2026-12-09T10:00:00.000Z");
    expect((await listAdminCustomerChats("ayer")).ok).toBe(false);
    expect((await loadAdminCustomerChat("no-es-uuid")).ok).toBe(false);
    expect(await loadAdminCustomerChat("00000000-0000-4000-8000-000000000001")).toEqual({ ok: true, bubbles: [] });
  });

  it("hides database errors behind a generic message", async () => {
    list.mockRejectedValue(new Error("relation private.x does not exist"));
    const result = await listAdminCustomerChats();
    expect(result).toEqual({ ok: false, message: expect.not.stringContaining("relation") });
  });
});

describe("statistics action", () => {
  it.each([null, { role: "moderator" }, { role: "customer" }])("refuses everyone but a superadmin (%j)", async (who) => {
    user.mockResolvedValue(who);
    expect((await loadAdminCustomerChatStats(7)).ok).toBe(false);
    expect(stats).not.toHaveBeenCalled();
  });

  it("accepts only the supported periods and hides internal errors", async () => {
    expect(await loadAdminCustomerChatStats(14)).toEqual({ ok: true, stats: { conversations: 0 } });
    expect(stats).toHaveBeenLastCalledWith(14);
    for (const bad of [0, 8, 31, "7", null, undefined]) expect((await loadAdminCustomerChatStats(bad)).ok).toBe(false);
    stats.mockRejectedValue(new Error("secret db detail"));
    const result = await loadAdminCustomerChatStats(7);
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain("secret");
  });
});
