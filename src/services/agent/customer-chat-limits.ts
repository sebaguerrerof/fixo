/** Usage caps of the public chat: per network origin (when a trusted IP header exists), per conversation, and a daily circuit breaker on cost. */
export const CHAT_LIMITS = { ip: { max: 40, windowSeconds: 3600 }, session: { max: 15, windowSeconds: 600 }, global: { max: 2000, windowSeconds: 86400 } } as const;
