import "server-only";
import { z } from "zod";

import { customerChatMessageSchema, parseCustomerChatSummaries, toCustomerTranscript, type CustomerChatBubble, type CustomerChatSummary } from "@/domain/agent/customer-chat-transcript";
import { parseCustomerChatStats, type CustomerChatStats, type StatsPeriod } from "@/domain/agent/customer-chat-stats";
import { getSupabaseServerClient } from "@/integrations/supabase/server-client";

/** Read-only, with the signed-in superadmin's session: the database re-checks the role on every call. */
async function rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await (await getSupabaseServerClient()).rpc(name, args);
  if (error) throw new Error(error.code === "42501" ? "forbidden" : "failed");
  return data;
}

export const CHAT_PAGE_SIZE = 40;

export async function listCustomerChats(before?: string): Promise<CustomerChatSummary[]> {
  return parseCustomerChatSummaries(await rpc("admin_customer_chat_sessions", { page_size: CHAT_PAGE_SIZE, before_seen: before ?? null }));
}

export async function readCustomerChat(id: string): Promise<CustomerChatBubble[]> {
  const data = await rpc("admin_customer_chat_messages", { target: id });
  const rows = Array.isArray(data) ? data.flatMap((row) => { const p = customerChatMessageSchema.safeParse(row); return p.success ? [p.data] : []; }) : [];
  return toCustomerTranscript(rows);
}

export const beforeSchema = z.string().datetime({ offset: true }).optional();

export async function loadCustomerChatStats(days: StatsPeriod): Promise<CustomerChatStats> {
  const stats = parseCustomerChatStats(await rpc("admin_customer_chat_stats", { period_days: days }));
  if (!stats) throw new Error("failed");
  return stats;
}
