-- Legal documents with the exact published version, append-only evidence of acceptance and authorizations,
-- publication authorization before an application is sent, and the retention helpers promised by the privacy policy.
begin;

create table private.legal_documents(
 document text not null check(document in ('terminos','privacidad','condiciones-tecnicos','publicacion','cookies','aviso-legal')),
 version text not null check(version ~ '^\d{4}-\d{2}-\d{2}$'), sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
 active boolean not null default true, effective_at timestamptz not null default now(), primary key(document,version));
create unique index legal_documents_current_idx on private.legal_documents(document) where active;

create table private.legal_acceptances(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
 document text not null, version text not null, sha256 text not null,
 action text not null check(action in ('accepted','authorized')), source text not null check(source in ('signup','invitation','application')),
 created_at timestamptz not null default now(), unique(user_id,document,version),
 foreign key(document,version) references private.legal_documents(document,version));

alter table private.legal_documents enable row level security;
alter table private.legal_acceptances enable row level security;
revoke all on private.legal_documents, private.legal_acceptances from public, anon, authenticated, service_role;

-- 'publicacion' is the specific authorization to publish the fields listed in the privacy policy, so it carries that text's hash.
insert into private.legal_documents(document,version,sha256) values
 ('terminos','2026-12-03','8912ed61ccccb5faf1a5fcd2d3219049ae1a26ceb005041bef03ea2d250ffce8'),
 ('privacidad','2026-12-03','0772c972d55401d3e0dda8c35907ddc7ea390c83ddcecf0aa32b495135687342'),
 ('condiciones-tecnicos','2026-12-03','ac358be6f6ad2f155c25a1bfffaabcf5e12dffa92a47d3c8c9e306543114cd40'),
 ('cookies','2026-12-03','2f05c411b0d1e136e05c557068069ae1252e985765d492878963604bb96391ca'),
 ('aviso-legal','2026-12-03','448adccab6d99f43c183bbd0c1e3a27b3330cdcbb4fea4d8ad077a3d1709f1a6'),
 ('publicacion','2026-12-03','0772c972d55401d3e0dda8c35907ddc7ea390c83ddcecf0aa32b495135687342');

-- Stores evidence only for versions that are current right now; anything else is ignored.
create function private.store_legal_acceptances(target uuid,documents jsonb,origin text)
returns integer language plpgsql security definer set search_path=pg_catalog as $$
declare stored integer;
begin
 insert into private.legal_acceptances(user_id,document,version,sha256,action,source)
 select target,d.document,d.version,d.sha256,case when d.document in ('privacidad','publicacion') then 'authorized' else 'accepted' end,origin
 from jsonb_each_text(documents) shown join private.legal_documents d on d.document=shown.key and d.version=shown.value and d.active
 on conflict(user_id,document,version) do nothing;
 get diagnostics stored = row_count;
 update private.account_details a set terms_version=x.version, consent_at=coalesce(a.consent_at,x.created_at)
 from private.legal_acceptances x where a.user_id=target and x.user_id=target and x.document='terminos'
 and x.version=(documents->>'terminos');
 return stored;
end;
$$;

-- Runs after handle_new_user (triggers fire in name order). The legacy fixed version is replaced by what was actually shown, or nothing.
create function private.record_signup_acceptances()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if new.raw_user_meta_data->>'terms_accepted'='true' then
  update private.account_details set terms_version=null where user_id=new.id;
  if jsonb_typeof(new.raw_user_meta_data->'legal_documents')='object' then
   perform private.store_legal_acceptances(new.id,(new.raw_user_meta_data->'legal_documents') - 'publicacion','signup');
  end if;
 end if;
 return new;
end;
$$;
create trigger zz_record_signup_acceptances after insert on auth.users for each row execute function private.record_signup_acceptances();

create function public.record_legal_acceptance(documents jsonb,source text)
returns integer language plpgsql security definer set search_path=pg_catalog as $$
begin
 if auth.uid() is null or not private.is_active_account() then raise exception 'Cuenta no habilitada' using errcode='42501'; end if;
 if source is null or source not in ('invitation','application') or documents is null or jsonb_typeof(documents)<>'object' or documents='{}'::jsonb
  or exists(select 1 from jsonb_each_text(documents) shown where not exists(select 1 from private.legal_documents d
   where d.document=shown.key and d.version=shown.value and d.active))
 then raise exception 'La versión del documento no está vigente' using errcode='22023'; end if;
 return private.store_legal_acceptances(auth.uid(),documents,source);
end;
$$;

create function public.my_legal_acceptances()
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select coalesce(jsonb_agg(jsonb_build_object('document',document,'version',version,'action',action,'createdAt',created_at) order by created_at),'[]')
 from private.legal_acceptances where user_id=(select auth.uid());
$$;

-- Retention. Documents of applications rejected, or left unfinished, with no activity for 90 days. Approved and submitted ones are never candidates.
create function private.expired_application_documents()
returns table(document_id uuid,storage_path text) language sql stable security definer set search_path=pg_catalog as $$
 select d.id,d.storage_path from public.technician_documents d
 join private.technician_applications a on a.technician_id=d.technician_id
 where a.state in ('draft','needs_information','rejected')
 and greatest(a.updated_at,d.created_at) < now() - interval '90 days';
$$;

create function public.retention_candidates()
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select jsonb_build_object(
  'documents',(select coalesce(jsonb_agg(jsonb_build_object('id',document_id,'path',storage_path)),'[]') from private.expired_application_documents()),
  'inactiveAccounts',(select coalesce(jsonb_agg(u.id),'[]') from auth.users u join public.profiles p on p.id=u.id
    where coalesce((select max(s.updated_at) from auth.sessions s where s.user_id=u.id),u.last_sign_in_at,p.created_at) < now() - interval '24 months'));
$$;

-- Removes the record after its file was deleted from storage. Rechecks eligibility so a late change is never purged.
create function public.retention_purge_document(target uuid)
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
begin
 delete from public.technician_documents d where d.id=target and exists(select 1 from private.expired_application_documents() e where e.document_id=target);
 return found;
end;
$$;

revoke all on function private.store_legal_acceptances(uuid,jsonb,text), private.record_signup_acceptances(), private.expired_application_documents() from public, anon, authenticated, service_role;
revoke all on function public.record_legal_acceptance(jsonb,text), public.my_legal_acceptances() from public, anon;
grant execute on function public.record_legal_acceptance(jsonb,text), public.my_legal_acceptances() to authenticated;
revoke all on function public.retention_candidates(), public.retention_purge_document(uuid) from public, anon, authenticated;
grant execute on function public.retention_candidates(), public.retention_purge_document(uuid) to service_role;

-- Same as before, plus the current publication authorization.
create or replace function public.submit_professional_application(expected_revision integer,consent boolean,operation_id uuid)
returns integer language plpgsql security definer set search_path=pg_catalog as $$
declare a private.technician_applications; rules uuid[];
begin
 if not private.is_active_account() then raise exception 'Cuenta no habilitada' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(71301422);
 if exists(select 1 from private.professional_events e where e.operation_id=submit_professional_application.operation_id and actor_id=auth.uid() and action='application_submitted') then
 return (select revision from private.technician_applications where technician_id=auth.uid()); end if;
 select * into a from private.technician_applications where technician_id=auth.uid() for update;
 if a.technician_id is null or a.revision is distinct from expected_revision then raise exception 'Versión desactualizada' using errcode='PT409'; end if;
 if a.state not in ('draft','needs_information','rejected') or consent is distinct from true or a.primary_category is null
 or not exists(select 1 from public.technician_profiles where user_id=auth.uid() and char_length(trim(headline))>=5 and char_length(trim(bio))>=20 and cardinality(coverage_areas)>0)
 or char_length(trim(a.availability))<3 then raise exception 'Postulación incompleta' using errcode='22023'; end if;
 rules:=array(select id from private.category_requirements where category_id=a.primary_category and active order by id);
 if cardinality(rules)=0 then raise exception 'El rubro aún no tiene criterios de revisión configurados' using errcode='22023'; end if;
 -- Every mandatory criterion needs a current document that was neither rejected nor found unsafe. Inspection may still be pending.
 if exists(select 1 from private.category_requirements r where r.id=any(rules) and r.required
  and not exists(select 1 from public.technician_documents d where d.technician_id=auth.uid() and d.requirement_id=r.id
   and d.current_document and d.status<>'rejected' and d.inspection_status<>'unsafe')) then
 raise exception 'Faltan documentos obligatorios' using errcode='22023'; end if;
 if not exists(select 1 from private.legal_acceptances x join private.legal_documents d on d.document=x.document and d.version=x.version
  where x.user_id=auth.uid() and d.document='publicacion' and d.active) then
 raise exception 'Falta la autorización de publicación' using errcode='22023'; end if;
 update private.technician_applications set state='submitted',revision=revision+1,requirement_snapshot=rules,consent_at=now(),submitted_at=now(),approved_fingerprint=null,updated_at=now() where technician_id=auth.uid();
 update public.technician_profiles set status='pending_verification',submitted_at=now() where user_id=auth.uid();
 insert into private.professional_events(technician_id,actor_id,action,previous_state,next_state,reason,operation_id)
 values(auth.uid(),auth.uid(),'application_submitted',a.state,'submitted','Consentimiento y envío a revisión',operation_id);
 return a.revision+1;
end;
$$;
-- Same as before, without the fixed legacy version: record_legal_acceptance stores the version actually shown.
create or replace function public.accept_my_invitation(first_name text,last_name text,phone_number text,terms_accepted boolean)
returns void language plpgsql security definer set search_path=pg_catalog as $$
declare inv private.user_invitations; actor public.profiles;
begin
  perform pg_advisory_xact_lock(71301421);
  if not private.live_session() then raise exception 'Sesión no válida' using errcode='42501'; end if;
  select * into inv from private.user_invitations where user_id=auth.uid() for update;
  if not found or inv.state<>'pending' or inv.expires_at<=now() or not exists(select 1 from auth.users where id=auth.uid() and lower(email)=inv.email and email_confirmed_at is not null and invited_at is not null) then raise exception 'Invitación no disponible' using errcode='42501'; end if;
  select * into actor from public.profiles where id=inv.actor_id;
  if actor.account_status<>'active' or actor.role not in ('moderator','superadmin') or (inv.role in ('moderator','superadmin') and actor.role<>'superadmin') then raise exception 'Invitación no autorizada' using errcode='42501'; end if;
  if char_length(trim(first_name)||' '||trim(last_name))>120 or not terms_accepted or terms_accepted is null or char_length(trim(coalesce(first_name,''))) not between 1 and 60 or char_length(trim(coalesce(last_name,''))) not between 1 and 60 or not private.valid_phone(phone_number) then raise exception 'Datos inválidos' using errcode='22023'; end if;
  if inv.role='technician' then perform private.ensure_technician(auth.uid()); end if;
  update public.profiles set role=inv.role,full_name=trim(first_name)||' '||trim(last_name) where id=auth.uid() and account_status='active';
  if not found then raise exception 'Cuenta no habilitada' using errcode='42501'; end if;
  update private.account_details set first_name=trim(accept_my_invitation.first_name),last_name=trim(accept_my_invitation.last_name),phone=phone_number,terms_version=null,consent_at=now() where user_id=auth.uid();
  update private.user_invitations set state='accepted',accepted_at=now() where id=inv.id;
  insert into private.account_events(actor_id,target_id,action,reason,next_value) values(auth.uid(),auth.uid(),'invitation_accepted','Identidad confirmada y perfil completado',jsonb_build_object('role',inv.role,'invitation_id',inv.id));
end;
$$;
commit;
