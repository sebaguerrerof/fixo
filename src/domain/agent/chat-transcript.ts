/** A chat bubble as the admin sees it. Tool calls and tool results stay in the stored history but are not shown as text. */
export interface ChatBubble {
  readonly role: "user" | "assistant";
  readonly text: string;
  readonly proposals: number;
}

interface StoredLike { readonly role: "user" | "assistant"; readonly content: readonly unknown[] }

const blockType = (block: unknown) => (typeof block === "object" && block !== null && "type" in block ? (block as { type: unknown }).type : null);
const blockText = (block: unknown) => (blockType(block) === "text" && typeof (block as { text?: unknown }).text === "string" ? (block as { text: string }).text : "");

/**
 * Converts the stored Claude history into bubbles: the admin's text turns, and one assistant bubble per turn that merges
 * every model call of the tool loop (tool results between them are skipped).
 */
export function toChatTranscript(messages: readonly StoredLike[]): ChatBubble[] {
  const bubbles: ChatBubble[] = [];
  for (const message of messages) {
    if (message.role === "user") {
      if (blockType(message.content[0]) !== "text") continue; // tool results of the turn in progress
      bubbles.push({ role: "user", text: message.content.map(blockText).join(""), proposals: 0 });
      continue;
    }
    const text = message.content.map(blockText).filter(Boolean).join("\n\n");
    const proposals = message.content.filter((b) => blockType(b) === "tool_use" && (b as { name?: unknown }).name === "proponer_politica").length;
    const last = bubbles.at(-1);
    if (last?.role === "assistant") bubbles[bubbles.length - 1] = { role: "assistant", text: [last.text, text].filter(Boolean).join("\n\n"), proposals: last.proposals + proposals };
    else bubbles.push({ role: "assistant", text, proposals });
  }
  return bubbles;
}

/** Parses the newline-delimited JSON stream of the chat route. Incomplete trailing lines wait for the next chunk. */
export function splitEvents(buffer: string): { readonly events: unknown[]; readonly rest: string } {
  const lines = buffer.split("\n");
  const rest = lines.pop() ?? "";
  const events = lines.flatMap((line) => { if (!line.trim()) return []; try { return [JSON.parse(line) as unknown]; } catch { return []; } });
  return { events, rest };
}
