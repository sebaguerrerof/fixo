import type { TechnicianStatus } from "@/domain/enums/technician-status";

/** Rubros marcados más lo declarado como "Otro", sin repetir. */
export function declaredTrades(technician: { readonly categoryNames?: readonly string[]; readonly specialties: readonly string[] }): string[] {
  return [...new Set([...(technician.categoryNames ?? []), ...technician.specialties])];
}

export interface TechnicianMetrics {
  readonly rating: number;
  readonly reviewCount: number;
  readonly completedJobs: number;
  readonly responseTimeMinutes: number;
  readonly completionRate: number;
}

export interface Technician {
  readonly id: string;
  readonly slug: string;
  readonly displayName: string;
  readonly avatarUrl: string | null;
  readonly city: string;
  readonly coverageAreas: readonly string[];
  readonly headline: string;
  readonly bio: string;
  readonly status: TechnicianStatus;
  readonly categoryIds: readonly string[];
  /** Nombres de los rubros marcados; las fuentes que no los traen lo omiten. */
  readonly categoryNames?: readonly string[];
  /** Texto libre que el técnico declara como "Otro" trabajo; solo informativo. */
  readonly specialties: readonly string[];
  readonly yearsOfExperience: number;
  readonly emergencyEnabled: boolean;
  readonly startingPriceClp: number;
  readonly metrics: TechnicianMetrics;
}
