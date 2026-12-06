import { getSupabaseServerClient } from "@/integrations/supabase/server-client";

export const dynamic = "force-dynamic";
const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png" };
const hidden = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

/** Public photo of a technician. The database decides if it exists: profile public, photo reviewed and inspected, and an authorization that covers photos. */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    if (!/^[a-z0-9-]{1,80}$/.test(slug)) throw new Error("Invalid");
    const client = await getSupabaseServerClient();
    const found = await client.rpc("technician_photo_path", { technician_slug: slug });
    const path = typeof found.data === "string" ? found.data : "";
    const type = TYPES[path.split(".").pop() ?? ""];
    if (found.error || !type) throw new Error("Unavailable");
    const file = await client.storage.from("technician-documents").download(path);
    if (file.error) throw file.error;
    return new Response(file.data, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=300, s-maxage=300", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "Content-Disposition": "inline" } });
  } catch { return new Response("Foto no disponible.", { status: 404, headers: hidden }); }
}
