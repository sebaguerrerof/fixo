import { describe, expect, it, vi } from "vitest";

import { getSupabaseServerClient } from "@/integrations/supabase/server-client";
import { SupabaseTechnicianRepository } from "@/repositories/supabase/supabase-technician-repository";

vi.mock("@/integrations/supabase/server-client", () => ({ getSupabaseServerClient: vi.fn() }));

describe("SupabaseTechnicianRepository.listCategories", () => {
  it("counts only published technicians, even for a viewer who can read the unpublished ones", async () => {
    const filter = vi.fn(async () => ({ data: [{ category_id: "cat-1" }], error: null }));
    const select = vi.fn(() => ({ in: filter }));
    const order = vi.fn(async () => ({ data: [{ id: "cat-1", slug: "tecnologia", name: "Tecnología", description: "", icon: "monitor-cog" }], error: null }));
    vi.mocked(getSupabaseServerClient).mockResolvedValue({ from: (table: string) => (table === "categories" ? { select: () => ({ order }) } : { select }) } as never);

    const categories = await new SupabaseTechnicianRepository().listCategories();

    expect(select).toHaveBeenCalledWith("category_id, technician_profiles!inner(status)");
    expect(filter).toHaveBeenCalledWith("technician_profiles.status", ["verified", "active"]);
    expect(categories[0]?.technicianCount).toBe(1);
  });
});
