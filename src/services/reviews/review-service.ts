import { isDemoModeEnabled } from "@/config/demo-mode";
import { getSupabasePublicConfig } from "@/integrations/supabase/config";
import { getSupabaseServerClient } from "@/integrations/supabase/server-client";

export const TECHNICIAN_REVIEWS_TAG = "technician-reviews";

export interface JobReview { readonly stars: number; readonly comment: string | null; readonly createdAt: string; readonly hidden: boolean }
export interface PublicReview { readonly stars: number; readonly comment: string | null; readonly createdAt: string; readonly customerName: string }

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null);
const stars = (value: unknown) => (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5 ? value : null);
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);

export function mapJobReview(value: unknown): JobReview | null {
  const row = record(value); const s = row ? stars(row.stars) : null;
  if (!row || s === null) return null;
  return { stars: s, comment: text(row.comment), createdAt: String(row.createdAt ?? ""), hidden: row.hidden === true };
}

export function mapPublicReviews(value: unknown): readonly PublicReview[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const row = record(item); const s = row ? stars(row.stars) : null;
    return row && s !== null ? [{ stars: s, comment: text(row.comment), createdAt: String(row.createdAt ?? ""), customerName: text(row.customerName) ?? "Cliente" }] : [];
  });
}

/** Review of a job, for its customer, technician or an administrator. */
export async function loadJobReview(jobId: string): Promise<JobReview | null> {
  const client = await getSupabaseServerClient();
  const { data, error } = await client.rpc("job_review", { target_job: jobId });
  if (error) throw new Error("No pudimos cargar la calificación");
  return mapJobReview(data);
}

type Fetch = (input: URL, init: RequestInit & { next?: { revalidate: number; tags: string[] } }) => Promise<Response>;

/** Visible reviews of a public technician, read without cookies (cached 60 s) so public pages stay cacheable. Empty on any error. */
export async function loadTechnicianReviews(slug: string, fetchImpl: Fetch = fetch): Promise<readonly PublicReview[]> {
  if (isDemoModeEnabled()) return [];
  try {
    const { url, publishableKey } = getSupabasePublicConfig();
    const response = await fetchImpl(new URL("/rest/v1/rpc/technician_public_reviews", url), {
      method: "POST",
      headers: { apikey: publishableKey, Authorization: `Bearer ${publishableKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ technician_slug: slug, page_number: 1 }),
      next: { revalidate: 60, tags: [TECHNICIAN_REVIEWS_TAG] },
    });
    return response.ok ? mapPublicReviews(await response.json()) : [];
  } catch {
    return [];
  }
}
