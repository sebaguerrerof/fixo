import { randomUUID } from "node:crypto";
import { getTechnicianDocumentUrl } from "@/services/technicians/technician-document-service";
import { getSupabaseServerClient } from "@/integrations/supabase/server-client";
export const dynamic="force-dynamic";
const EXTENSIONS:Record<string,string>={"application/pdf":"pdf","image/png":"png","image/jpeg":"jpg"};
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 const headers={"Cache-Control":"private, no-store, max-age=0","CDN-Cache-Control":"no-store","Vercel-CDN-Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox"};
 try{const{id}=await params;await getTechnicianDocumentUrl(id);const client=await getSupabaseServerClient();
 const row=await client.from("technician_documents").select("storage_path,detected_mime,inspection_status,current_document").eq("id",id).single();
 if(row.error||row.data.inspection_status!=="clean"||!row.data.current_document)throw new Error("Unavailable");
 const file=await client.storage.from("technician-documents").download(row.data.storage_path,{cacheNonce:randomUUID()},{cache:"no-store"});if(file.error)throw file.error;
 const mime=row.data.detected_mime as string|null,extension=mime?EXTENSIONS[mime]:undefined;
 // `?vista=1` shows the file on screen. Only an inspected PNG, JPEG or PDF is ever shown; the response keeps scripts and forms disabled and can only be framed by this site.
 // (A `sandbox` policy would stop the browser's PDF viewer, so the inline response uses script-src/frame-ancestors instead.)
 const inline=new URL(request.url).searchParams.get("vista")==="1"&&extension!==undefined;
 return new Response(file.data,{headers:{...headers,
  ...(inline?{"Content-Security-Policy":"default-src 'none'; img-src 'self'; script-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'","X-Frame-Options":"SAMEORIGIN"}:{}),
  "Content-Type":mime??"application/octet-stream","Content-Disposition":`${inline?"inline":"attachment"}; filename="documento-${id}.${extension??"jpg"}"`}});
 }catch{return new Response("Documento no disponible.",{status:404,headers});}
}
