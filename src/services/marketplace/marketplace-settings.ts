import { isDemoModeEnabled } from "@/config/demo-mode";
import { getSupabasePublicConfig } from "@/integrations/supabase/config";

export const MARKETPLACE_SETTINGS_TAG = "marketplace-settings";

export interface MarketplaceSettings {
  /** Flow Sandbox payments are open to every customer ("modo prueba": no real money). */
  readonly paymentsSandboxOpen: boolean;
}

export const CLOSED_SETTINGS: MarketplaceSettings = { paymentsSandboxOpen: false };

type Fetch = (input: URL, init: RequestInit & { next?: { revalidate: number; tags: string[] } }) => Promise<Response>;

/**
 * Public settings, read without cookies and cached for 60 seconds (the admin switch clears the cache), so static pages stay static.
 * Fails closed: any error behaves as before the switch existed. It must never break a page.
 */
export async function loadMarketplaceSettings(fetchImpl: Fetch = fetch): Promise<MarketplaceSettings> {
  if (isDemoModeEnabled()) return CLOSED_SETTINGS;
  try {
    const { url, publishableKey } = getSupabasePublicConfig();
    const response = await fetchImpl(new URL("/rest/v1/rpc/marketplace_public_settings", url), {
      method: "POST",
      headers: { apikey: publishableKey, Authorization: `Bearer ${publishableKey}`, "Content-Type": "application/json" },
      body: "{}",
      next: { revalidate: 60, tags: [MARKETPLACE_SETTINGS_TAG] },
    });
    if (!response.ok) return CLOSED_SETTINGS;
    const data: unknown = await response.json();
    return { paymentsSandboxOpen: typeof data === "object" && data !== null && (data as Record<string, unknown>).paymentsSandboxOpen === true };
  } catch {
    return CLOSED_SETTINGS;
  }
}
