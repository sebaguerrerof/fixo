import "server-only";

/** Claude Haiku is enough for drafting policies (owner decision, 2026-12-08). */
export const AGENT_BUILDER_MODEL = "claude-haiku-5-5";

export type AgentBuilderConfig = { readonly enabled: false } | { readonly enabled: true; readonly apiKey: string; readonly model: typeof AGENT_BUILDER_MODEL };

type Env = Readonly<Record<string, string | undefined>>;

/**
 * Fails closed: the builder runs only with FIXO_AGENT_BUILDER_ENABLED exactly "true" and a server-only ANTHROPIC_API_KEY.
 * The key is never exposed to the browser (no NEXT_PUBLIC_ prefix) and never logged.
 */
export function loadAgentBuilderConfig(env: Env = process.env): AgentBuilderConfig {
  if (env.FIXO_AGENT_BUILDER_ENABLED !== "true") return { enabled: false };
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return { enabled: false };
  return { enabled: true, apiKey, model: AGENT_BUILDER_MODEL };
}
