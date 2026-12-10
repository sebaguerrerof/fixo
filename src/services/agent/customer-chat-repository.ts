import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

import { getCustomerChatServiceClient } from "@/integrations/supabase/customer-chat-client";

export class CustomerChatError extends Error {
  constructor(readonly code: string | null, message: string) { super(message); this.name = "CustomerChatError"; }
}

export interface ApprovedPolicy { readonly title: string; readonly category: string; readonly body: string }
export type ChatLimitScope = "ip" | "session" | "global";

export interface CustomerChatRepository {
  startSession(): Promise<string>;
  messages(sessionId: string): Promise<readonly { readonly role: "user" | "assistant"; readonly content: Anthropic.ContentBlockParam[] }[]>;
  append(sessionId: string, role: "user" | "assistant", content: readonly unknown[], usage?: { readonly input: number; readonly output: number }): Promise<void>;
  /** Links the conversation to a signed-in account (once). The model never sees it. */
  linkVisitor(sessionId: string, visitorId: string): Promise<void>;
  approvedPolicies(): Promise<readonly ApprovedPolicy[]>;
  /** True while the caller is within the limit. A denied hit still counts. */
  withinLimit(scope: ChatLimitScope, subject: string, max: number, windowSeconds: number): Promise<boolean>;
}

const messageSchema = z.object({ role: z.enum(["user", "assistant"]), content: z.array(z.record(z.string(), z.unknown())).min(1) });
const policySchema = z.object({ title: z.string(), category: z.string(), body: z.string() });
const rateSchema = z.object({ allowed: z.boolean() });

/** Service-role RPCs only; the public route never exposes these functions to the browser. */
export class SupabaseCustomerChatRepository implements CustomerChatRepository {
  private async rpc(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
    const { data, error } = await getCustomerChatServiceClient().rpc(name, args);
    if (error) throw new CustomerChatError(error.code ?? null, error.message);
    return data;
  }

  async startSession() { return z.string().uuid().parse(await this.rpc("customer_chat_session_start")); }

  async messages(sessionId: string) {
    const data = await this.rpc("customer_chat_messages", { target: sessionId });
    if (!Array.isArray(data)) return [];
    return data.flatMap((row) => { const p = messageSchema.safeParse(row); return p.success ? [{ role: p.data.role, content: p.data.content as unknown as Anthropic.ContentBlockParam[] }] : []; });
  }

  async append(sessionId: string, role: "user" | "assistant", content: readonly unknown[], usage?: { readonly input: number; readonly output: number }) {
    await this.rpc("customer_chat_append", { target: sessionId, message_role: role, message_content: content, used_input_tokens: usage?.input ?? null, used_output_tokens: usage?.output ?? null });
  }

  async linkVisitor(sessionId: string, visitorId: string) { await this.rpc("customer_chat_link_visitor", { target: sessionId, visitor: visitorId }); }

  async approvedPolicies() {
    const data = await this.rpc("customer_chat_policies");
    return Array.isArray(data) ? data.flatMap((row) => { const p = policySchema.safeParse(row); return p.success ? [p.data] : []; }) : [];
  }

  async withinLimit(scope: ChatLimitScope, subject: string, max: number, windowSeconds: number) {
    const parsed = rateSchema.safeParse(await this.rpc("customer_chat_rate_hit", { limit_scope: scope, limit_subject: subject, max_hits: max, window_seconds: windowSeconds }));
    return parsed.success && parsed.data.allowed; // fail closed on an unreadable answer
  }
}
