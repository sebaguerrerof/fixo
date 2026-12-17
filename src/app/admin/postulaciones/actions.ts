"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSupabaseServerClient } from "@/integrations/supabase/server-client";
import { requireServerRole } from "@/services/auth/server-authentication-service";
const reasonSchema=z.string().trim().min(3).max(1000);
function refresh(){for(const p of ["/admin/postulaciones","/admin/requisitos","/tecnico/postulacion","/tecnico/perfil","/tecnicos"])revalidatePath(p,"layout");}
export async function decideProfessionalApplication(raw:unknown){
 try{await requireServerRole(["moderator","superadmin"]);const args=z.object({target:z.uuid(),decision:z.enum(["approved","rejected","needs_information","suspended"]),expected_revision:z.number().int().positive(),reason:reasonSchema,operation_id:z.uuid()}).strict().parse(raw);
 const client=await getSupabaseServerClient();const r=await client.rpc("admin_decide_professional_application",args);if(r.error)throw r.error;refresh();return{ok:true,message:"Decisión registrada con historial."};}
 catch{return{ok:false,message:"No se aplicó la decisión. Revisa la versión, el motivo, los documentos y el estado actual de la postulación."};}
}
export async function reviewProfessionalDocument(raw:unknown){
 try{await requireServerRole(["moderator","superadmin"]);const args=z.object({document_id:z.uuid(),decision:z.enum(["approved","rejected"]),reason:reasonSchema}).strict().parse(raw);
 const client=await getSupabaseServerClient();const r=await client.rpc("admin_review_professional_document",args);if(r.error)throw r.error;refresh();return{ok:true,message:"Revisión del documento registrada."};}
 catch{return{ok:false,message:"No se confirmó la revisión. Un documento en cuarentena no puede aprobarse."};}
}
/** Aprueba los documentos que el administrador tiene a la vista y la postulación, en una sola acción. La base vuelve a validar cada paso. */
export async function approveTechnician(raw:unknown){
 try{await requireServerRole(["moderator","superadmin"]);const args=z.object({target:z.uuid(),expected_revision:z.number().int().positive(),documents:z.array(z.uuid()).max(20),operation_id:z.uuid()}).strict().parse(raw);
 const client=await getSupabaseServerClient();
 for(const id of args.documents){const r=await client.rpc("admin_review_professional_document",{document_id:id,decision:"approved",reason:"Revisado y aprobado junto con la postulación"});if(r.error)throw r.error;}
 const r=await client.rpc("admin_decide_professional_application",{target:args.target,decision:"approved",expected_revision:args.expected_revision,reason:"Identidad revisada y postulación aprobada",operation_id:args.operation_id});if(r.error)throw r.error;
 refresh();return{ok:true,message:"Técnico aprobado y publicado."};}
 catch{refresh();return{ok:false,message:"No pudimos completar la aprobación. Recarga la página para ver en qué quedó e inténtalo de nuevo."};}
}
