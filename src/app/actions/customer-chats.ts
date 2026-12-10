"use server";
import { z } from "zod";

import { statsPeriodSchema, type CustomerChatStats } from "@/domain/agent/customer-chat-stats";
import type { CustomerChatBubble, CustomerChatSummary } from "@/domain/agent/customer-chat-transcript";
import { getServerAuthenticatedUser } from "@/services/auth/server-authentication-service";
import { beforeSchema, listCustomerChats, loadCustomerChatStats, readCustomerChat } from "@/services/agent/customer-chat-admin";

type Failure = { readonly ok: false; readonly message: string };
const denied: Failure = { ok: false, message: "Solo un superadministrador puede ver las conversaciones." };
const failed: Failure = { ok: false, message: "No pudimos cargar las conversaciones. Intenta de nuevo." };

/** Superadmin only (the database checks it again). `before` pages backwards by last activity. */
export async function listAdminCustomerChats(raw?: unknown): Promise<{ readonly ok: true; readonly chats: CustomerChatSummary[] } | Failure> {
  if ((await getServerAuthenticatedUser())?.role !== "superadmin") return denied;
  const before = beforeSchema.safeParse(raw);
  if (!before.success) return failed;
  try { return { ok: true, chats: await listCustomerChats(before.data) }; } catch { return failed; }
}

export async function loadAdminCustomerChat(raw: unknown): Promise<{ readonly ok: true; readonly bubbles: CustomerChatBubble[] } | Failure> {
  if ((await getServerAuthenticatedUser())?.role !== "superadmin") return denied;
  const id = z.string().uuid().safeParse(raw);
  if (!id.success) return failed;
  try { return { ok: true, bubbles: await readCustomerChat(id.data) }; } catch { return failed; }
}

export async function loadAdminCustomerChatStats(raw: unknown): Promise<{ readonly ok: true; readonly stats: CustomerChatStats } | Failure> {
  if ((await getServerAuthenticatedUser())?.role !== "superadmin") return denied;
  const days = statsPeriodSchema.safeParse(raw);
  if (!days.success) return failed;
  try { return { ok: true, stats: await loadCustomerChatStats(days.data) }; } catch { return { ok: false, message: "No pudimos cargar las estadísticas. Intenta de nuevo." }; }
}
