-- Directed quote requests: a customer asks one technician first (from the profile). Only that technician sees the request until the
-- customer opens it to the rest of the trade, which is allowed once the technician declines or the 24-hour window ends.
begin;

create table private.service_request_invitations(
 request_id uuid primary key references public.service_requests(id) on delete cascade,
 technician_id uuid not null references public.profiles(id) on delete cascade,
 invited_at timestamptz not null default now(),
 expires_at timestamptz not null,
 quoted_at timestamptz,
 declined_at timestamptz,
 decline_reason text check(decline_reason is null or length(trim(decline_reason)) between 3 and 500),
 opened_at timestamptz,
 check(expires_at > invited_at));
create index service_request_invitations_technician_idx on private.service_request_invitations(technician_id, invited_at desc);
alter table private.service_request_invitations enable row level security;
revoke all on private.service_request_invitations from public, anon, authenticated, service_role;

-- Same rules as before, plus exclusivity: while a directed request is not opened, only the invited technician (if not declined) sees it.
-- A technician who declined never sees that request again.
create or replace function private.marketplace_eligible(request_id uuid, technician uuid)
returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select 1 from public.service_requests r
 join public.technician_categories c on c.category_id=r.category_id and c.technician_id=technician
 join public.technician_profiles t on t.user_id=c.technician_id
 join private.technician_applications a on a.technician_id=t.user_id and a.primary_category=r.category_id
 join public.profiles owner on owner.id=r.customer_id
 where r.id=request_id and r.status in ('submitted','matching','receiving_quotes') and r.priority='standard'
 and owner.account_status='active' and t.status='active' and private.public_technician(technician)
 and private.normalized_commune(r.location_label)=any(array(select private.normalized_commune(x) from unnest(t.coverage_areas) x)))
 and not exists(select 1 from private.service_request_invitations i where i.request_id=marketplace_eligible.request_id
  and ((i.opened_at is null and i.technician_id<>technician) or (i.technician_id=technician and i.declined_at is not null)));
$$;

-- Creates the request and its invitation in one transaction, so no other technician can see it in between.
create function public.marketplace_create_directed_request(operation_id uuid, payload jsonb, technician_slug text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid; invited uuid; created jsonb; request uuid;
begin
 actor := private.marketplace_actor('customer');
 select t.user_id into invited from public.technician_profiles t where t.slug=technician_slug;
 if invited is null or not private.public_technician(invited) then raise exception 'El técnico no está disponible' using errcode='22023'; end if;
 created := public.marketplace_create_request(operation_id, payload);
 request := (created->>'id')::uuid;
 if not exists(select 1 from private.service_request_invitations where request_id=request) then
  insert into private.service_request_invitations(request_id,technician_id,expires_at) values(request,invited,now()+interval '24 hours');
  if not private.marketplace_eligible(request, invited) then
   raise exception 'El técnico no atiende ese rubro o esa comuna' using errcode='22023'; end if;
  insert into private.marketplace_events(request_id,actor_id,action,next_state) values(request,actor,'request_directed',created->>'status');
 elsif not exists(select 1 from private.service_request_invitations where request_id=request and technician_id=invited) then
  raise exception 'La operación ya se usó para otra solicitud' using errcode='PT409';
 end if;
 return created;
end; $$;

create function public.marketplace_decline_invitation(target_request uuid, reason text)
returns void language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid;
begin
 actor := private.marketplace_actor('technician');
 update private.service_request_invitations set declined_at=now(), decline_reason=nullif(trim(coalesce(reason,'')),'')
  where request_id=target_request and technician_id=actor and declined_at is null and quoted_at is null;
 if not found then raise exception 'Invitación no disponible' using errcode='PT409'; end if;
 insert into private.marketplace_events(request_id,actor_id,action) values(target_request,actor,'invitation_declined');
end; $$;

create function public.marketplace_open_request(target_request uuid)
returns void language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid;
begin
 actor := private.marketplace_actor('customer');
 update private.service_request_invitations i set opened_at=now()
  from public.service_requests r
  where i.request_id=target_request and r.id=i.request_id and r.customer_id=actor and i.opened_at is null
  and r.status in ('submitted','matching','receiving_quotes') and (i.declined_at is not null or i.expires_at<=now());
 if not found then raise exception 'Todavía no puedes abrir la solicitud a otros técnicos' using errcode='PT409'; end if;
 insert into private.marketplace_events(request_id,actor_id,action) values(target_request,actor,'request_opened');
end; $$;

-- The customer and the invited technician read the invitation of a request; nobody else.
create function public.marketplace_invitation(target_request uuid)
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select jsonb_build_object('technicianName',p.full_name,'technicianSlug',t.slug,'invitedAt',i.invited_at,'expiresAt',i.expires_at,
  'quotedAt',i.quoted_at,'declinedAt',i.declined_at,'declineReason',case when r.customer_id=(select auth.uid()) then i.decline_reason end,'openedAt',i.opened_at,
  'canOpen',(r.customer_id=(select auth.uid()) and i.opened_at is null and (i.declined_at is not null or i.expires_at<=now())
   and r.status in ('submitted','matching','receiving_quotes')))
 from private.service_request_invitations i join public.service_requests r on r.id=i.request_id
 join public.profiles p on p.id=i.technician_id left join public.technician_profiles t on t.user_id=i.technician_id
 where i.request_id=target_request and private.is_active_account() and (r.customer_id=(select auth.uid()) or i.technician_id=(select auth.uid()));
$$;

-- Pending invitations of the signed-in technician (for the panel and its counter).
create function public.marketplace_my_invitations()
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select coalesce(jsonb_agg(jsonb_build_object('requestId',i.request_id,'title',r.title,'invitedAt',i.invited_at,'expiresAt',i.expires_at) order by i.invited_at desc),'[]')
 from private.service_request_invitations i join public.service_requests r on r.id=i.request_id
 where i.technician_id=(select auth.uid()) and private.is_active_account() and i.declined_at is null and i.quoted_at is null
 and r.status in ('submitted','matching','receiving_quotes');
$$;

-- A submitted quote from the invited technician marks the invitation as answered.
create function private.mark_invitation_quoted()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if new.status='submitted' then
  update private.service_request_invitations set quoted_at=coalesce(quoted_at,now())
   where request_id=new.service_request_id and technician_id=new.technician_id;
 end if;
 return new;
end; $$;
create trigger mark_invitation_quoted after insert or update of status on public.quotes for each row execute function private.mark_invitation_quoted();

revoke all on function private.mark_invitation_quoted() from public, anon, authenticated, service_role;
revoke all on function public.marketplace_create_directed_request(uuid,jsonb,text), public.marketplace_decline_invitation(uuid,text),
 public.marketplace_open_request(uuid), public.marketplace_invitation(uuid), public.marketplace_my_invitations() from public, anon;
grant execute on function public.marketplace_create_directed_request(uuid,jsonb,text), public.marketplace_decline_invitation(uuid,text),
 public.marketplace_open_request(uuid), public.marketplace_invitation(uuid), public.marketplace_my_invitations() to authenticated;

commit;
