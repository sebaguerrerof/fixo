-- Uploading or replacing a document while the application is under review no longer pulls it out of the review queue.
-- Before, any upload put the application back in draft, so an administrator could not approve it until the technician sent it again.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

create or replace function public.register_professional_document(document_id uuid,requirement uuid,object_path text,replaces uuid default null)
returns uuid language plpgsql security definer set search_path=pg_catalog as $$
declare r private.category_requirements; a private.technician_applications;
begin
 if not private.is_active_account() then raise exception 'Cuenta no habilitada' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(71301422);
 select * into a from private.technician_applications where technician_id=auth.uid() for update;
 if a.technician_id is null or exists(select 1 from public.technician_profiles where user_id=auth.uid() and status in ('suspended','temporarily_suspended','banned')) then raise exception 'Operación no autorizada' using errcode='42501'; end if;
 if exists(select 1 from public.technician_documents where id=document_id and technician_id=auth.uid() and storage_path=object_path) then return document_id; end if;
 select * into r from private.category_requirements where id=requirement and active and category_id=a.primary_category;
 if r.id is null or object_path !~ ('^'||auth.uid()::text||'/'||document_id::text||'\.(pdf|png|jpg)$')
 or not exists(select 1 from storage.objects where bucket_id='technician-documents' and name=object_path)
 then raise exception 'Documento inválido' using errcode='22023'; end if;
 if replaces is not null and not exists(select 1 from public.technician_documents where id=replaces and technician_id=auth.uid() and requirement_id=requirement and current_document) then raise exception 'Reemplazo inválido' using errcode='42501'; end if;
 update public.technician_documents set current_document=false where technician_id=auth.uid() and requirement_id=requirement and current_document;
 insert into public.technician_documents(id,technician_id,document_type,storage_path,requirement_id) values(document_id,auth.uid(),r.document_type,object_path,requirement);
 -- An application already under review stays in the review queue: the new document simply replaces the old one.
 -- Any other state (an approved application changing its evidence, a draft) goes back to draft as before.
 if a.state='submitted' then
 update private.technician_applications set revision=revision+1,updated_at=now() where technician_id=auth.uid();
 else
 update private.technician_applications set state='draft',revision=revision+1,approved_fingerprint=null,updated_at=now() where technician_id=auth.uid();
 update public.technician_profiles set status='draft',verified_at=null where user_id=auth.uid();
 end if;
 insert into private.professional_events(technician_id,actor_id,action,previous_state,next_state,reason,details)
 values(auth.uid(),auth.uid(),'document_uploaded',a.state,case when a.state='submitted' then 'submitted' else 'draft' end,'Documento recibido en cuarentena',jsonb_build_object('document_id',document_id,'replaces',replaces));
 return document_id;
end;
$$;
commit;
