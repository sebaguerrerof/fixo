"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSupabaseServerClient } from "@/integrations/supabase/server-client";
import { requireServerRole } from "@/services/auth/server-authentication-service";
import { sendNewApplicationAlert } from "@/services/notifications/admin-alert-email";
import { professionalDraftSchema } from "@/domain/technicians/application";
import { publicationDocuments } from "@/domain/legal/acceptance";
import { inspectContent } from "../../../../scripts/lib/inspect-document.mjs";
export type ProfessionalActionResult={ok:boolean;message:string};
function refresh(){for(const path of ["/tecnico/postulacion","/tecnico/perfil","/admin/postulaciones","/tecnicos"])revalidatePath(path);}
export async function saveProfessionalDraft(raw:unknown,revision:number,operationId:string):Promise<ProfessionalActionResult>{
 try{await requireServerRole(["technician"]);const payload=professionalDraftSchema.parse(raw);z.number().int().positive().parse(revision);z.uuid().parse(operationId);
 const client=await getSupabaseServerClient();const result=await client.rpc("save_professional_application",{payload,expected_revision:revision,operation_id:operationId});if(result.error)throw result.error;refresh();return{ok:true,message:"Cambios guardados."};}
 catch{return{ok:false,message:"No pudimos guardar. Revisa los datos y actualiza la página si cambió la versión."};}
}
/** Guarda lo escrito y envía en un solo paso: enviar nunca descarta cambios sin guardar. */
export async function submitProfessionalApplication(raw:unknown,revision:number,consent:boolean,publication:boolean,saveOperationId:string,operationId:string):Promise<ProfessionalActionResult&{saved?:boolean}>{
 let saved=false;
 try{const actor=await requireServerRole(["technician"]);const payload=professionalDraftSchema.parse(raw);z.number().int().positive().parse(revision);z.uuid().parse(saveOperationId);z.uuid().parse(operationId);if(consent!==true||publication!==true)throw new Error("Consentimiento y autorización de publicación requeridos");
 const client=await getSupabaseServerClient();
 const draft=await client.rpc("save_professional_application",{payload,expected_revision:revision,operation_id:saveOperationId});if(draft.error)throw draft.error;saved=true;
 const authorized=await client.rpc("record_legal_acceptance",{documents:publicationDocuments(),source:"application"});if(authorized.error)throw authorized.error;
 const result=await client.rpc("submit_professional_application",{expected_revision:z.number().int().positive().parse(draft.data),consent,operation_id:operationId});if(result.error)throw result.error;
 await sendNewApplicationAlert({technicianId:actor.id,technicianName:actor.name,categoryId:payload.primaryCategory,city:payload.city,operationId});refresh();return{ok:true,message:"Postulación enviada a revisión. Puedes consultar aquí su estado."};}
 catch{if(saved){refresh();return{ok:false,saved,message:"Guardamos tus datos, pero no pudimos enviar. Sube tu cédula, confirma las dos declaraciones y revisa que tengas rubro principal y comuna."};}
 return{ok:false,saved,message:"No pudimos guardar ni enviar. Revisa los datos, confirma el consentimiento y la autorización de publicación y actualiza la página si cambió la versión."};}
}
export async function uploadProfilePhoto(data:FormData):Promise<ProfessionalActionResult>{
 try{const actor=await requireServerRole(["technician"]);const file=data.get("file");
 if(!(file instanceof File)||file.size<1||file.size>5242880)throw new Error("Tamaño inválido");
 const bytes=Buffer.from(await file.arrayBuffer());const mime=await inspectContent(bytes);
 if(mime!==file.type||(mime!=="image/png"&&mime!=="image/jpeg"))throw new Error("Contenido discordante");
 const id=randomUUID(),path=actor.id+"/"+id+"."+(mime==="image/png"?"png":"jpg");
 const client=await getSupabaseServerClient();const uploaded=await client.storage.from("technician-documents").upload(path,bytes,{contentType:mime,cacheControl:"0",upsert:false});if(uploaded.error)throw uploaded.error;
 const recorded=await client.rpc("register_profile_photo",{document_id:id,object_path:path});if(recorded.error)throw new Error("Foto recibida sin confirmar metadatos.");
 refresh();return{ok:true,message:"Foto recibida. El equipo la revisará antes de que pueda mostrarse en tu perfil."};}
 catch{return{ok:false,message:"No se confirmó la carga. Usa una foto PNG o JPEG válida de hasta 4 MB."};}
}
export async function uploadProfessionalDocument(data:FormData):Promise<ProfessionalActionResult>{
 try{const actor=await requireServerRole(["technician"]);const requirement=z.uuid().parse(data.get("requirement"));const replaces=data.get("replaces")?z.uuid().parse(data.get("replaces")):null;const file=data.get("file");
 if(!(file instanceof File)||file.size<1||file.size>10485760)throw new Error("Tamaño inválido");
 const bytes=Buffer.from(await file.arrayBuffer());const mime=await inspectContent(bytes);
 if(mime!==file.type)throw new Error("Contenido discordante");const extension=mime==="application/pdf"?"pdf":mime==="image/png"?"png":"jpg";const id=randomUUID(),path=actor.id+"/"+id+"."+extension;
 const client=await getSupabaseServerClient();const uploaded=await client.storage.from("technician-documents").upload(path,bytes,{contentType:mime,cacheControl:"0",upsert:false});if(uploaded.error)throw uploaded.error;
 const recorded=await client.rpc("register_professional_document",{document_id:id,requirement,object_path:path,replaces});
 if(recorded.error)throw new Error("Archivo recibido sin confirmar metadatos. Conservado en cuarentena para reconciliación.");
 refresh();return{ok:true,message:"Documento recibido en cuarentena. La inspección automática y revisión administrativa están pendientes."};}
 catch{return{ok:false,message:"No se confirmó la carga. Usa PDF sin contenido activo, PNG o JPEG válido, hasta 10 MiB. Los archivos no confirmados permanecen en cuarentena."};}
}
