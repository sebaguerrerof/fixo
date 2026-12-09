import "server-only";

/** Claude Haiku is enough for drafting policies (owner decision, 2026-12-08). */
export const AGENT_BUILDER_MODEL = "claude-haiku-5-5";

export type AgentBuilderConfig = { readonly enabled: false } | { readonly enabled: true; readonly apiKey: string; readonly workspaceId: string | null; readonly model: typeof AGENT_BUILDER_MODEL };

type Env = Readonly<Record<string, string | undefined>>;

/**
 * Fails closed: the builder runs only with FIXO_AGENT_BUILDER_ENABLED exactly "true" and a server-only ANTHROPIC_API_KEY.
 * A key that is not scoped to a workspace needs ANTHROPIC_WORKSPACE_ID (an identifier, not a secret) sent as a header.
 * The key is never exposed to the browser (no NEXT_PUBLIC_ prefix) and never logged.
 */
export function loadAgentBuilderConfig(env: Env = process.env): AgentBuilderConfig {
  if (env.FIXO_AGENT_BUILDER_ENABLED !== "true") return { enabled: false };
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return { enabled: false };
  return { enabled: true, apiKey, workspaceId: env.ANTHROPIC_WORKSPACE_ID?.trim() || null, model: AGENT_BUILDER_MODEL };
}

export type CustomerAgentConfig = { readonly enabled: false } | { readonly enabled: true; readonly apiKey: string; readonly workspaceId: string | null; readonly model: typeof AGENT_BUILDER_MODEL };

/** The home page chat. Off unless FIXO_CUSTOMER_AGENT_ENABLED is exactly "true"; it shares the server-only key and the Haiku model. */
export function loadCustomerAgentConfig(env: Env = process.env): CustomerAgentConfig {
  if (env.FIXO_CUSTOMER_AGENT_ENABLED !== "true") return { enabled: false };
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return { enabled: false };
  return { enabled: true, apiKey, workspaceId: env.ANTHROPIC_WORKSPACE_ID?.trim() || null, model: AGENT_BUILDER_MODEL };
}
