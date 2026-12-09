import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "./config";
import { isDemoModeEnabled } from "@/config/demo-mode";

/** Narrow privileged client: ONLY for the service-role customer chat RPCs. Each RPC re-checks the service role in the database. */
export function getCustomerChatServiceClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (isDemoModeEnabled() || !key) throw new Error("Chat no disponible.");
  return createClient(getSupabasePublicConfig().url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
}
