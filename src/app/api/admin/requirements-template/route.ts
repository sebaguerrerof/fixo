import { getServerAuthenticatedUser } from "@/services/auth/server-authentication-service";
import { loadProfessionalCategories } from "@/services/technicians/professional-application-service";
import { buildRequirementTemplate } from "@/services/technicians/requirement-spreadsheet";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff" };
  const user = await getServerAuthenticatedUser();
  if (user?.role !== "superadmin") return new Response("No disponible.", { status: 404, headers });
  const file = await buildRequirementTemplate(await loadProfessionalCategories());
  return new Response(new Uint8Array(file), {
    headers: { ...headers, "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": 'attachment; filename="soyfixo-requisitos-ejemplo.xlsx"' },
  });
}
