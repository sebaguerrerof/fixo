-- Opens Flow Sandbox payments to every active customer, behind a platform switch that only a superadmin can turn on or off (audited).
-- With the switch on: any active customer may pay in Sandbox (no real money), and jobs created while it is on require that payment
-- before execution, without the per-job superadmin window. Jobs created before keep their policy. The allowlist of synthetic
-- accounts and the per-job pilot window keep working exactly as before.
begin;

create table private.marketplace_settings(
 id boolean primary key default true check(id),
 payments_sandbox_open boolean not null default false,
 updated_by uuid references public.profiles(id),
 updated_at timestamptz not null default now());
insert into private.marketplace_settings(id) values(true);

create table private.marketplace_setting_events(
 id bigint generated always as identity primary key,
 setting text not null check(setting in ('payments_sandbox_open')),
 previous_value jsonb, next_value jsonb not null,
 actor_id uuid not null references public.profiles(id),
 reason text not null check(length(trim(reason)) between 10 and 1000),
 created_at timestamptz not null default now());
create index marketplace_setting_events_actor_idx on private.marketplace_setting_events(actor_id);

create function private.marketplace_setting_events_append_only()
returns trigger language plpgsql set search_path=pg_catalog as $$
begin raise exception 'El historial de configuración no se modifica' using errcode='42501'; end; $$;
create trigger marketplace_setting_events_append_only before update or delete on private.marketplace_setting_events
 for each row execute function private.marketplace_setting_events_append_only();

alter table private.marketplace_settings enable row level security;
alter table private.marketplace_setting_events enable row level security;
revoke all on private.marketplace_settings, private.marketplace_setting_events from public, anon, authenticated, service_role;

create function private.payments_sandbox_open()
returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select coalesce((select payments_sandbox_open from private.marketplace_settings where id), false);
$$;

-- Readable by anyone: the site shows the "modo prueba" notice and the payment step only when it is on.
create function public.marketplace_public_settings()
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select jsonb_build_object('paymentsSandboxOpen', private.payments_sandbox_open());
$$;

create function public.marketplace_set_payments_sandbox_open(enabled boolean, change_reason text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid; previous boolean; clean text := trim(coalesce(change_reason,''));
begin
 actor := private.require_superadmin();
 if enabled is null or length(clean) not between 10 and 1000 then raise exception 'Cambio inválido' using errcode='22023'; end if;
 select payments_sandbox_open into previous from private.marketplace_settings where id for update;
 if previous is distinct from enabled then
  update private.marketplace_settings set payments_sandbox_open=enabled, updated_by=actor, updated_at=now() where id;
  insert into private.marketplace_setting_events(setting,previous_value,next_value,actor_id,reason)
  values('payments_sandbox_open',to_jsonb(previous),to_jsonb(enabled),actor,clean);
 end if;
 return jsonb_build_object('paymentsSandboxOpen', enabled);
end; $$;

-- Same as before (synthetic allowlist), or any active customer while Sandbox is open.
create or replace function private.payment_sandbox_account_allowed(target uuid)
returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select 1 from private.payment_sandbox_accounts a join public.profiles p on p.id=a.user_id join auth.users u on u.id=a.user_id
  where a.user_id=target and a.revoked_at is null and p.account_status='active' and lower(u.email) like '%.invalid')
 or (private.payments_sandbox_open() and exists(select 1 from public.profiles p where p.id=target and p.account_status='active' and p.role='customer'));
$$;

-- Jobs created while Sandbox is open require the payment (no manual window). Marked by approved_by being null.
create or replace function private.initialize_job_operations()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if private.payments_sandbox_open() then
  insert into private.job_execution_policies(job_id,mode,reason) values(new.id,'payment_required','Pagos Sandbox abiertos a todos los clientes');
 else
  insert into private.job_execution_policies(job_id) values(new.id);
 end if;
 perform private.job_emit(new.id,new.customer_id,'quote_accepted',null,new.status);
 perform private.job_emit(new.id,new.customer_id,'job_awarded',null,new.status);
 return new;
end; $$;

-- Execution gate: as before (superadmin window + payment, or pilot), or a job opened to Sandbox payment whose initial payment was verified.
-- Closing the switch later does not stop jobs that were already created under it.
create or replace function private.job_execution_allowed(target uuid)
returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select 1 from private.job_execution_policies e join public.profiles p on p.id=e.approved_by
 where e.job_id=target and p.role='superadmin' and p.account_status='active' and e.authorized_at<=now() and e.expires_at>now()
 and (e.mode='authorized_pilot'
  or (e.mode='payment_required' and exists(select 1 from private.payment_orders o where o.job_id=target and o.origin='initial' and o.environment='sandbox'
      and o.status='paid' and o.review_reason is null))))
 or exists(select 1 from private.job_execution_policies e where e.job_id=target and e.mode='payment_required' and e.approved_by is null
  and exists(select 1 from private.payment_orders o where o.job_id=target and o.origin='initial' and o.environment='sandbox'
      and o.status='paid' and o.review_reason is null));
$$;

revoke all on function private.payments_sandbox_open(), private.marketplace_setting_events_append_only() from public, anon, authenticated, service_role;
revoke all on function public.marketplace_public_settings(), public.marketplace_set_payments_sandbox_open(boolean,text) from public, anon, authenticated;
grant execute on function public.marketplace_public_settings() to anon, authenticated;
grant execute on function public.marketplace_set_payments_sandbox_open(boolean,text) to authenticated;

commit;
