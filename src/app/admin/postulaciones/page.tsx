import { applicationStateLabel } from "@/domain/technicians/application-labels";
import { z } from "zod";
import { AdminDashboardShell } from "@/components/admin/admin-dashboard-shell";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/field";
import { TextLink } from "@/components/ui/text-link";
import { requireServerRole } from "@/services/auth/server-authentication-service";
import { getSupabaseServerClient } from "@/integrations/supabase/server-client";
import { loadProfessionalApplication, loadProfessionalCategories, loadProfessionalRequirements } from "@/services/technicians/professional-application-service";
import { quickApprovalBlockers } from "@/domain/technicians/review-blockers";
// Por defecto solo las postulaciones en proceso: las aprobadas, rechazadas o suspendidas se ven eligiendo su estado.
const inProcess=["draft","submitted","needs_information"];
export default async function ProfessionalQueuePage({searchParams}:{searchParams:Promise<{state?:string;category?:string}>}){
 await requireServerRole(["moderator","superadmin"]);const filters=await searchParams,client=await getSupabaseServerClient();
 const result=await client.rpc("admin_professional_queue",{state_filter:filters.state&&filters.state!=="all"?filters.state:null,category_filter:filters.category||null});if(result.error)throw new Error("No pudimos cargar las postulaciones.");
 const all=z.array(z.object({technician_id:z.uuid(),full_name:z.string(),state:z.string(),revision:z.number(),primary_category:z.string().nullable()})).parse(result.data);const rows=filters.state?all:all.filter(r=>inProcess.includes(r.state));const categories=await loadProfessionalCategories();
 // Lo que falta de cada postulación en proceso: lo mismo que bloquea el botón "Aprobar y publicar" de su revisión.
 const missing=new Map<string,string[]>();const requirementsByCategory=new Map<string,ReturnType<typeof loadProfessionalRequirements>>();
 await Promise.all(rows.filter(r=>["draft","submitted","needs_information"].includes(r.state)).map(async r=>{
  const application=await loadProfessionalApplication(r.technician_id);if(!application)return;
  const category=application.primary_category;let requirements:Awaited<ReturnType<typeof loadProfessionalRequirements>>=[];
  if(category){if(!requirementsByCategory.has(category))requirementsByCategory.set(category,loadProfessionalRequirements(category));requirements=await requirementsByCategory.get(category)!;}
  missing.set(r.technician_id,quickApprovalBlockers(application,requirements));
 }));
 return <AdminDashboardShell activeHref="/admin/postulaciones"><h1 className="text-3xl font-bold">Postulaciones profesionales</h1><p className="mt-3 text-muted-foreground">Revisa los antecedentes y documentos antes de aprobar su publicación.</p><form className="my-6 flex flex-wrap items-end gap-3"><Field className="min-w-52" htmlFor="state" label="Estado"><Select defaultValue={filters.state??""} id="state" name="state"><option value="">En proceso (sin aprobados)</option><option value="all">Todos, incluidos aprobados</option>{["draft","submitted","needs_information","approved","rejected","suspended"].map(s=><option key={s} value={s}>{applicationStateLabel(s)}</option>)}</Select></Field><Field className="min-w-52" htmlFor="category" label="Rubro"><Select defaultValue={filters.category??""} id="category" name="category"><option value="">Todos los rubros</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field><Button type="submit" variant="outline">Filtrar postulaciones</Button></form><ul className="space-y-4">{rows.map(r=><li key={r.technician_id} className="rounded-lg border border-border bg-card p-5"><h2 className="text-xl">{r.full_name}</h2><p className="my-2 text-sm">{applicationStateLabel(r.state)} · {r.primary_category??"Rubro pendiente"} · revisión {r.revision}</p>{missing.has(r.technician_id)?(missing.get(r.technician_id)!.length?<div className="my-3 rounded-md bg-muted p-3 text-sm"><p className="font-semibold">Qué falta para aprobar:</p><ul className="mt-1 list-disc space-y-1 pl-5">{missing.get(r.technician_id)!.map(item=><li key={item}>{item}</li>)}</ul></div>:<p className="my-3 rounded-md bg-success/10 p-3 text-sm font-semibold text-success">Lista para aprobar: tiene su carnet y todo lo necesario.</p>):null}<TextLink className="underline" href={`/admin/postulaciones/${r.technician_id}`}>Abrir revisión profesional</TextLink></li>)}</ul>{!rows.length?<p className="rounded-xl bg-muted p-5">No hay postulaciones en proceso para estos filtros.</p>:null}</AdminDashboardShell>;
}
