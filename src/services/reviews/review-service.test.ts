import { afterEach, describe, expect, it, vi } from "vitest";

import { loadTechnicianReviews, mapJobReview, mapPublicReviews } from "./review-service";

afterEach(() => vi.unstubAllEnvs());

describe("review mapping", () => {
  it("drops rows with invalid stars and keeps only the first name provided", () => {
    expect(mapPublicReviews([{ stars: 5, comment: "Muy puntual y prolijo", createdAt: "2026-12-09T10:00:00Z", customerName: "Camila" }, { stars: 9 }, "x"]))
      .toEqual([{ stars: 5, comment: "Muy puntual y prolijo", createdAt: "2026-12-09T10:00:00Z", customerName: "Camila" }]);
    expect(mapPublicReviews(null)).toEqual([]);
  });
  it("maps a job review, null when absent", () => {
    expect(mapJobReview(null)).toBeNull();
    expect(mapJobReview({ stars: 4, comment: "", createdAt: "t", hidden: true })).toEqual({ stars: 4, comment: null, createdAt: "t", hidden: true });
  });
});

describe("loadTechnicianReviews", () => {
  const env = () => { vi.stubEnv("NEXT_PUBLIC_DEMO_MODE", "false"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test"); };
  it("reads without cookies, cached and tagged", async () => {
    env();
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify([{ stars: 5, comment: null, createdAt: "t", customerName: "Ana" }])));
    expect(await loadTechnicianReviews("ana-perez", fetchImpl)).toHaveLength(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [URL, RequestInit & { next: { revalidate: number; tags: string[] } }];
    expect(url.pathname).toBe("/rest/v1/rpc/technician_public_reviews");
    expect(init.next).toEqual({ revalidate: 60, tags: ["technician-reviews"] });
    expect(JSON.parse(String(init.body))).toEqual({ technician_slug: "ana-perez", page_number: 1 });
  });
  it("never breaks the page", async () => {
    env();
    expect(await loadTechnicianReviews("ana", vi.fn(async () => { throw new Error("down"); }))).toEqual([]);
    expect(await loadTechnicianReviews("ana", vi.fn(async () => new Response("no", { status: 500 })))).toEqual([]);
  });
});
