"use server";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { getSupabaseServerClient } from "@/integrations/supabase/server-client";
import { getServerAuthenticatedUser } from "@/services/auth/server-authentication-service";
import { MARKETPLACE_SETTINGS_TAG } from "@/services/marketplace/marketplace-settings";

export interface SettingResult { readonly ok: boolean; readonly message: string }

const input = z.object({ enabled: z.boolean(), reason: z.string().trim().min(10).max(1000) });

/** Superadmin only (the database checks it again and records actor and reason). */
export async function setPaymentsSandboxOpen(raw: unknown): Promise<SettingResult> {
  const user = await getServerAuthenticatedUser();
  if (!user) return { ok: false, message: "Inicia sesión antes de continuar." };
  if (user.role !== "superadmin") return { ok: false, message: "Sólo un superadministrador puede cambiar esta opción." };
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, message: "Indica un motivo de al menos 10 caracteres." };
  try {
    const client = await getSupabaseServerClient();
    const { error } = await client.rpc("marketplace_set_payments_sandbox_open", { enabled: parsed.data.enabled, change_reason: parsed.data.reason });
    if (error) return { ok: false, message: error.code === "42501" ? "Sólo un superadministrador puede cambiar esta opción." : "No pudimos guardar el cambio. Actualiza la página antes de reintentar." };
    revalidateTag(MARKETPLACE_SETTINGS_TAG);
    revalidatePath("/", "layout");
    return { ok: true, message: parsed.data.enabled ? "Pagos en modo prueba abiertos a todos los clientes." : "Pagos en modo prueba cerrados. Los trabajos ya pagados siguen su curso." };
  } catch {
    return { ok: false, message: "No pudimos guardar el cambio. Actualiza la página antes de reintentar." };
  }
}
