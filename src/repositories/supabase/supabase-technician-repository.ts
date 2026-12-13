import type { Category, CategoryIcon } from "@/domain/entities/category";
import type { Technician, TechnicianMetrics } from "@/domain/entities/technician";
import type { TechnicianStatus } from "@/domain/enums/technician-status";
import { getSupabaseServerClient } from "@/integrations/supabase/server-client";
import type { TechnicianRepository, TechnicianSearchFilters } from "@/repositories/contracts/technician-repository";
import { matchesClientFilters, sortTechnicians } from "@/repositories/shared/technician-search";
import { asNumber, asRecord, asRecords, asString, asStringArray, throwIfSupabaseError } from "@/repositories/supabase/supabase-helpers";
import { brand } from "@/design-system/brand";

const publicStatuses: readonly TechnicianStatus[] = ["verified", "active"];
const categoryIcons = new Set<CategoryIcon>(["bolt", "droplets", "key-round", "snowflake", "monitor-cog", "wrench", "paint-roller", "sprout"]);

function mapMetrics(value: unknown): TechnicianMetrics {
  const metrics = asRecord(Array.isArray(value) ? value.at(0) : value);
  return {
    rating: asNumber(metrics.rating),
    reviewCount: asNumber(metrics.review_count),
    completedJobs: asNumber(metrics.completed_jobs),
    responseTimeMinutes: asNumber(metrics.response_time_minutes),
    completionRate: asNumber(metrics.completion_rate),
  };
}

function mapTechnician(value: unknown): Technician {
  const row = asRecord(value);
  const profile = asRecord(Array.isArray(row.profiles) ? row.profiles.at(0) : row.profiles);
  const categories = asRecords(row.technician_categories).map((item) => asString(item.category_id)).filter(Boolean);
  const categoryNames = asRecords(row.technician_categories).map((item) => asString(asRecord(Array.isArray(item.categories) ? item.categories.at(0) : item.categories).name)).filter(Boolean);
  const specialties = asRecords(row.technician_specialties).map((item) => asString(item.name)).filter(Boolean);

  return {
    id: asString(row.user_id),
    slug: asString(row.slug),
    displayName: asString(profile.full_name, `Técnico ${brand.name}`),
    avatarUrl: typeof profile.avatar_url === "string" ? profile.avatar_url : null,
    city: asString(row.city),
    coverageAreas: asStringArray(row.coverage_areas),
    headline: asString(row.headline),
    bio: asString(row.bio),
    status: asString(row.status, "draft") as TechnicianStatus,
    categoryIds: categories,
    categoryNames,
    specialties,
    yearsOfExperience: asNumber(row.years_of_experience),
    emergencyEnabled: Boolean(row.emergency_enabled),
    startingPriceClp: asNumber(row.starting_price_clp),
    metrics: mapMetrics(row.technician_metrics),
  };
}

const technicianSelection = "user_id, slug, city, coverage_areas, headline, bio, status, years_of_experience, emergency_enabled, starting_price_clp, profiles!inner(full_name, avatar_url), technician_categories!inner(category_id, categories(name)), technician_specialties(name), technician_metrics(rating, review_count, completed_jobs, response_time_minutes, completion_rate)";

/** Technicians whose profile photo is public (reviewed, inspected and covered by the authorization) get the public photo address. */
async function withPublicPhotos(technicians: readonly Technician[]): Promise<readonly Technician[]> {
  if (technicians.length === 0) return technicians;
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.rpc("technicians_with_public_photo");
  if (error || !Array.isArray(data)) return technicians;
  const slugs = new Set(data.filter((slug): slug is string => typeof slug === "string"));
  return technicians.map((technician) => (slugs.has(technician.slug) ? { ...technician, avatarUrl: `/api/technician-photos/${technician.slug}` } : { ...technician, avatarUrl: null }));
}

export class SupabaseTechnicianRepository implements TechnicianRepository {
  async listCategories(): Promise<readonly Category[]> {
    const supabase = await getSupabaseServerClient();
    const [{ data: categories, error: categoryError }, { data: memberships, error: membershipError }] = await Promise.all([
      supabase.from("categories").select("id, slug, name, description, icon").order("name"),
      // Filtered by status on purpose: the row policies let an admin (or the owner) read unpublished technicians.
      supabase.from("technician_categories").select("category_id, technician_profiles!inner(status)").in("technician_profiles.status", publicStatuses),
    ]);
    throwIfSupabaseError(categoryError, "No pudimos cargar las categorías");
    throwIfSupabaseError(membershipError, "No pudimos contar los técnicos por categoría");

    const counts = new Map<string, number>();
    asRecords(memberships).forEach((membership) => {
      const categoryId = asString(membership.category_id);
      counts.set(categoryId, (counts.get(categoryId) ?? 0) + 1);
    });

    return asRecords(categories).map((category) => {
      const icon = asString(category.icon) as CategoryIcon;
      return {
        id: asString(category.id),
        slug: asString(category.slug),
        name: asString(category.name),
        description: asString(category.description),
        icon: categoryIcons.has(icon) ? icon : "wrench",
        technicianCount: counts.get(asString(category.id)) ?? 0,
      };
    });
  }

  async search(filters: TechnicianSearchFilters = {}): Promise<readonly Technician[]> {
    const supabase = await getSupabaseServerClient();
    let query = supabase.from("technician_profiles").select(technicianSelection).in("status", publicStatuses);
    if (filters.categoryId) query = query.eq("technician_categories.category_id", filters.categoryId);
    const { data, error } = await query;
    throwIfSupabaseError(error, "No pudimos cargar el directorio de técnicos");

    return sortTechnicians(await withPublicPhotos(asRecords(data).map(mapTechnician).filter((technician) => matchesClientFilters(technician, filters))), filters.sort);
  }

  async findBySlug(slug: string): Promise<Technician | null> {
    const supabase = await getSupabaseServerClient();
    const { data, error } = await supabase.from("technician_profiles").select(technicianSelection).eq("slug", slug).maybeSingle();
    throwIfSupabaseError(error, "No pudimos cargar el perfil del técnico");
    return data ? (await withPublicPhotos([mapTechnician(data)]))[0] ?? null : null;
  }

  async findByUserId(userId: string): Promise<Technician | null> {
    const supabase = await getSupabaseServerClient();
    const { data, error } = await supabase.from("technician_profiles").select(technicianSelection).eq("user_id", userId).maybeSingle();
    throwIfSupabaseError(error, "No pudimos cargar tu perfil técnico");
    return data ? mapTechnician(data) : null;
  }

  async featured(limit: number): Promise<readonly Technician[]> {
    return (await this.search({ sort: "recommended" })).slice(0, limit);
  }

  async listForAdministration(): Promise<readonly Technician[]> {
    const supabase = await getSupabaseServerClient();
    const { data, error } = await supabase.from("technician_profiles").select(technicianSelection).order("submitted_at", { ascending: false });
    throwIfSupabaseError(error, "No pudimos cargar los perfiles de administración");
    return sortTechnicians(asRecords(data).map(mapTechnician), "recommended");
  }
}
