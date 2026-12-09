import type Anthropic from "@anthropic-ai/sdk";

/** The part of the SDK client the agents use; tests replace it with a fake. */
export interface StreamingModel {
  stream(params: Anthropic.MessageStreamParams): { on(event: "text", listener: (delta: string) => void): unknown; finalMessage(): Promise<Anthropic.Message> };
}

export interface ModelCallResult { readonly message: Anthropic.Message | null; readonly failure: unknown }

/**
 * Bridges the SDK's push-based text events to a pull-based generator so a chat can show the answer while it is written.
 * Yields text deltas and returns the final message, or the failure (it never throws).
 */
export async function* streamModelCall(model: StreamingModel, params: Anthropic.MessageStreamParams): AsyncGenerator<string, ModelCallResult> {
  // Holder object: values are set from SDK callbacks, which control-flow narrowing cannot see.
  const settledWith: { message: Anthropic.Message | null; failure: unknown } = { message: null, failure: null };
  try {
    const stream = model.stream(params);
    const pending: string[] = [];
    let wake: (() => void) | null = null;
    let settled = false;
    stream.on("text", (delta) => { pending.push(delta); wake?.(); });
    void stream.finalMessage().then((m) => { settledWith.message = m; }, (e: unknown) => { settledWith.failure = e ?? new Error("stream failed"); }).finally(() => { settled = true; wake?.(); });
    while (!settled || pending.length) {
      if (pending.length) { yield pending.splice(0).join(""); continue; }
      await new Promise<void>((resolve) => { wake = resolve; });
      wake = null;
    }
  } catch (error) {
    settledWith.failure = error;
  }
  return settledWith;
}
