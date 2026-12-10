import { z } from "zod";

/** A conversation of the home page assistant, as listed in the admin. Anonymous: nothing identifies the visitor. */
export interface CustomerChatVisitor { readonly id: string; readonly name: string; readonly email: string | null; readonly role: string }
export interface CustomerChatSummary { readonly id: string; readonly createdAt: string; readonly lastSeenAt: string; readonly turns: number; readonly firstMessage: string; readonly visitor: CustomerChatVisitor | null }

export interface CustomerChatBubble { readonly role: "user" | "assistant"; readonly text: string; readonly catalogLookups: number; readonly at: string }

export const customerChatSummarySchema = z.object({ id: z.string().uuid(), createdAt: z.string(), lastSeenAt: z.string(), turns: z.number().int().nonnegative(), firstMessage: z.string().nullable().transform((v) => v ?? ""), visitor: z.object({ id: z.string().uuid(), name: z.string().nullable().transform((v) => v ?? "Sin nombre"), email: z.string().nullable(), role: z.string() }).nullable().default(null) });
export const customerChatMessageSchema = z.object({ id: z.number().int(), role: z.enum(["user", "assistant"]), content: z.array(z.record(z.string(), z.unknown())).min(1), createdAt: z.string() });

export function parseCustomerChatSummaries(value: unknown): CustomerChatSummary[] {
  return Array.isArray(value) ? value.flatMap((row) => { const p = customerChatSummarySchema.safeParse(row); return p.success ? [p.data] : []; }) : [];
}

const type = (block: unknown) => (typeof block === "object" && block !== null && "type" in block ? (block as { type: unknown }).type : null);
const textOf = (block: unknown) => (type(block) === "text" && typeof (block as { text?: unknown }).text === "string" ? (block as { text: string }).text : "");

/**
 * Turns the stored API history into bubbles: the visitor's text turns, and one assistant bubble per turn that merges every
 * model call of the tool loop. Tool results are hidden; catalog lookups are counted so the admin sees when the catalog was used.
 */
export function toCustomerTranscript(messages: readonly { readonly role: "user" | "assistant"; readonly content: readonly unknown[]; readonly createdAt: string }[]): CustomerChatBubble[] {
  const bubbles: CustomerChatBubble[] = [];
  for (const message of messages) {
    if (message.role === "user") {
      if (type(message.content[0]) !== "text") continue;
      bubbles.push({ role: "user", text: message.content.map(textOf).join(""), catalogLookups: 0, at: message.createdAt });
      continue;
    }
    const text = message.content.map(textOf).filter(Boolean).join("\n\n");
    const lookups = message.content.filter((b) => type(b) === "tool_use" && (b as { name?: unknown }).name === "consultar_catalogo").length;
    const last = bubbles.at(-1);
    if (last?.role === "assistant") bubbles[bubbles.length - 1] = { ...last, text: [last.text, text].filter(Boolean).join("\n\n"), catalogLookups: last.catalogLookups + lookups };
    else bubbles.push({ role: "assistant", text, catalogLookups: lookups, at: message.createdAt });
  }
  return bubbles;
}
