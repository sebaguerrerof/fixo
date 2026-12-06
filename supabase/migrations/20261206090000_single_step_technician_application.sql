-- Single-step technician application: the main trade is known from sign up (so requirements can be shown and files uploaded at once),
-- and an optional profile photo that is public only after review, inspection and an authorization that covers photos.
begin;

-- 1. Main trade defaults to the first trade chosen at sign up.
create function private.default_primary_category()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 update private.technician_applications set primary_category=new.category_id where technician_id=new.technician_id and primary_category is null;
 return new;
end;
$$;
create trigger default_primary_category after insert on public.technician_categories for each row execute function private.default_primary_category();
update private.technician_applications a set primary_category=(select min(c.category_id) from public.technician_categories c where c.technician_id=a.technician_id)
where a.primary_category is null and exists(select 1 from public.technician_categories c where c.technician_id=a.technician_id);

-- 2. Photo as a document type, and the legal versions that cover publishing it.
alter table public.technician_documents drop constraint technician_documents_document_type_check;
alter table public.technician_documents add constraint technician_documents_document_type_check check(document_type in ('identity','certificate','license','other','profile_photo'));
alter table private.legal_documents add column includes_photo boolean not null default false;

-- Photos do not belong to a requirement and do not change the application: a new photo is simply pending until reviewed.
create function public.register_profile_photo(document_id uuid,object_path text)
returns uuid language plpgsql security definer set search_path=pg_catalog as $$
declare a private.technician_applications;
begin
 if not private.is_active_account() then raise exception 'Cuenta no habilitada' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(71301422);
 select * into a from private.technician_applications where technician_id=auth.uid() for update;
 if a.technician_id is null or exists(select 1 from public.technician_profiles where user_id=auth.uid() and status in ('suspended','temporarily_suspended','banned')) then raise exception 'Operación no autorizada' using errcode='42501'; end if;
 if exists(select 1 from public.technician_documents where id=document_id and technician_id=auth.uid() and storage_path=object_path and document_type='profile_photo') then return document_id; end if;
 if object_path !~ ('^'||auth.uid()::text||'/'||document_id::text||'\.(png|jpg)$')
 or not exists(select 1 from storage.objects where bucket_id='technician-documents' and name=object_path)
 then raise exception 'Foto inválida' using errcode='22023'; end if;
 update public.technician_documents set current_document=false where technician_id=auth.uid() and document_type='profile_photo' and current_document;
 insert into public.technician_documents(id,technician_id,document_type,storage_path) values(document_id,auth.uid(),'profile_photo',object_path);
 insert into private.professional_events(technician_id,actor_id,action,reason,details)
 values(auth.uid(),auth.uid(),'document_uploaded','Foto de perfil recibida en cuarentena',jsonb_build_object('document_id',document_id,'kind','profile_photo'));
 return document_id;
end;
$$;

-- A photo is public only if the profile is public, the photo is the current one, approved and clean, and the person
-- authorized publication under a version of the text that mentions photos.
create function private.public_photo_path(target uuid)
returns text language sql stable security definer set search_path=pg_catalog as $$
 select d.storage_path from public.technician_documents d
 where d.technician_id=target and d.document_type='profile_photo' and d.current_document and d.status='approved' and d.inspection_status='clean'
 and private.public_technician(target)
 and exists(select 1 from private.legal_acceptances x join private.legal_documents l on l.document=x.document and l.version=x.version
  where x.user_id=target and x.document='publicacion' and l.includes_photo)
 limit 1;
$$;

create function private.is_public_photo_object(object_name text)
returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select object_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg)$' and exists(select 1 from public.technician_documents d
  where d.storage_path=object_name and d.document_type='profile_photo' and private.public_photo_path(d.technician_id)=object_name);
$$;

create function public.technician_photo_path(technician_slug text)
returns text language sql stable security definer set search_path=pg_catalog as $$
 select private.public_photo_path(t.user_id) from public.technician_profiles t where t.slug=technician_slug;
$$;

create function public.technicians_with_public_photo()
returns text[] language sql stable security definer set search_path=pg_catalog as $$
 select coalesce(array_agg(t.slug),'{}') from public.technician_profiles t where private.public_photo_path(t.user_id) is not null;
$$;

create policy "Approved public photos are readable" on storage.objects for select to anon, authenticated
 using (bucket_id='technician-documents' and (select private.is_public_photo_object(name)));

revoke all on function private.default_primary_category(), private.public_photo_path(uuid), private.is_public_photo_object(text) from public, anon, authenticated, service_role;
grant execute on function private.is_public_photo_object(text) to anon, authenticated;
revoke all on function public.register_profile_photo(uuid,text), public.technician_photo_path(text), public.technicians_with_public_photo() from public, anon, authenticated;
grant execute on function public.register_profile_photo(uuid,text) to authenticated;
grant execute on function public.technician_photo_path(text), public.technicians_with_public_photo() to anon, authenticated;

commit;
