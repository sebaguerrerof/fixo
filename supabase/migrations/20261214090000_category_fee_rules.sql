-- Service fee by rubro. The customer pays the fee on top of the technician's amount (T = Q + F); the technician always receives Q.
-- A policy version now carries: a default percentage (any rubro without its own), per-rubro percentages, a minimum and a maximum fee per job,
-- a ceiling as a share of Q (so a small job never pays an absurd fee), and an optional launch discount that expires on a date.
-- Versions stay immutable; every order freezes the exact rule it was computed with. Nothing changes until a superadmin publishes a new version.
begin;
set local lock_timeout='5s'; set local statement_timeout='60s';

-- ---------------------------------------------------------------------------------------------
-- Policy columns (defaults reproduce the old behaviour: no minimum, no maximum, no ceiling, no discount).
-- ---------------------------------------------------------------------------------------------
alter table private.payment_pricing_policies
 add column min_fee_clp integer not null default 0 check(min_fee_clp between 0 and 1000000),
 add column max_fee_clp integer check(max_fee_clp is null or max_fee_clp between 1 and 10000000),
 add column fee_share_cap_bp integer not null default 10000 check(fee_share_cap_bp between 100 and 10000),
 add column launch_discount_bp integer not null default 0 check(launch_discount_bp between 0 and 10000),
 add column launch_until timestamptz,
 add constraint payment_policy_min_max_check check(max_fee_clp is null or max_fee_clp>=min_fee_clp),
 add constraint payment_policy_launch_check check(launch_discount_bp=0 or launch_until is not null);

create table private.payment_category_fees(
 policy_version integer not null references private.payment_pricing_policies(version),
 category_id text not null references public.categories(id),
 fee_basis_points integer not null check(fee_basis_points between 0 and 2000),
 primary key(policy_version,category_id)
);
create index payment_category_fees_category_idx on private.payment_category_fees(category_id);
alter table private.payment_category_fees enable row level security;
revoke all on private.payment_category_fees from public,anon,authenticated,service_role;
create trigger payment_category_fees_append_only before update or delete on private.payment_category_fees for each row execute function private.payment_policy_append_only();

-- ---------------------------------------------------------------------------------------------
-- Fee arithmetic (integer CLP, round half up, no floating point).
-- fee = min( share ceiling of Q , max fee , max( minimum fee , percentage discounted by the launch discount ) )
-- ---------------------------------------------------------------------------------------------
create function private.payment_fee_rule_clp(amount bigint,basis_points integer,min_fee bigint,max_fee bigint,discount_bp integer,share_cap_bp integer)
returns bigint language sql immutable set search_path=pg_catalog as $$
 select least((amount*share_cap_bp+5000)/10000,
        least(coalesce(max_fee,9223372036854775807),
              greatest(min_fee,(((amount*basis_points+5000)/10000)*(10000-discount_bp)+5000)/10000)));
$$;

create function private.job_category(j public.jobs)
returns text language sql stable security definer set search_path=pg_catalog as $$
 select r.category_id from public.service_requests r where r.id=j.service_request_id;
$$;

-- The rule that applies to one rubro under one policy version, evaluated now (the launch discount only counts before launch_until).
create function private.payment_fee_terms(pol private.payment_pricing_policies,category text)
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select jsonb_build_object('category_id',category,
  'basis_points',coalesce((select f.fee_basis_points from private.payment_category_fees f where f.policy_version=pol.version and f.category_id=category),pol.fee_basis_points),
  'min_fee_clp',pol.min_fee_clp,'max_fee_clp',pol.max_fee_clp,'share_cap_bp',pol.fee_share_cap_bp,
  'discount_bp',case when pol.launch_until is not null and now()<pol.launch_until then pol.launch_discount_bp else 0 end,
  'launch_until',pol.launch_until);
$$;
create function private.payment_fee_from_terms(amount bigint,terms jsonb)
returns bigint language sql immutable set search_path=pg_catalog as $$
 select private.payment_fee_rule_clp(amount,(terms->>'basis_points')::integer,(terms->>'min_fee_clp')::bigint,(terms->>'max_fee_clp')::bigint,(terms->>'discount_bp')::integer,(terms->>'share_cap_bp')::integer);
$$;
revoke all on function private.payment_fee_rule_clp(bigint,integer,bigint,bigint,integer,integer),private.job_category(public.jobs),
 private.payment_fee_terms(private.payment_pricing_policies,text),private.payment_fee_from_terms(bigint,jsonb) from public,anon,authenticated,service_role;

-- ---------------------------------------------------------------------------------------------
-- Orders freeze the exact rule used. Existing rows keep the neutral defaults, so the new check holds for them.
-- ---------------------------------------------------------------------------------------------
alter table private.payment_orders
 add column fee_category_id text references public.categories(id),
 add column fee_min_clp bigint not null default 0 check(fee_min_clp>=0),
 add column fee_max_clp bigint check(fee_max_clp is null or fee_max_clp>=fee_min_clp),
 add column fee_share_cap_bp integer not null default 10000 check(fee_share_cap_bp between 100 and 10000),
 add column fee_discount_bp integer not null default 0 check(fee_discount_bp between 0 and 10000);
create index payment_orders_fee_category_idx on private.payment_orders(fee_category_id);

do $$
declare c text;
begin
 select conname into strict c from pg_constraint where conrelid='private.payment_orders'::regclass and contype='c' and pg_get_constraintdef(oid) like '%payment_fee_clp%';
 execute format('alter table private.payment_orders drop constraint %I',c);
end; $$;
alter table private.payment_orders add constraint payment_orders_fee_rule_check
 check(platform_fee_clp=private.payment_fee_rule_clp(professional_amount_clp,fee_basis_points,fee_min_clp,fee_max_clp,fee_discount_bp,fee_share_cap_bp)) not valid;
alter table private.payment_orders validate constraint payment_orders_fee_rule_check;

create or replace function private.guard_payment_order()
returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if tg_op='DELETE' then raise exception 'Órdenes de pago no se eliminan' using errcode='PT409'; end if;
 if (new.id,new.job_id,new.extra_charge_id,new.origin,new.customer_id,new.environment,new.snapshot_sha256,new.professional_amount_clp,new.fee_basis_points,
  new.platform_fee_clp,new.total_clp,new.policy_version,new.consent_by,new.consent_at,new.created_at,new.fee_category_id,new.fee_min_clp,new.fee_max_clp,new.fee_share_cap_bp,new.fee_discount_bp)
 is distinct from (old.id,old.job_id,old.extra_charge_id,old.origin,old.customer_id,old.environment,old.snapshot_sha256,old.professional_amount_clp,old.fee_basis_points,
  old.platform_fee_clp,old.total_clp,old.policy_version,old.consent_by,old.consent_at,old.created_at,old.fee_category_id,old.fee_min_clp,old.fee_max_clp,old.fee_share_cap_bp,old.fee_discount_bp)
 then raise exception 'Términos financieros inmutables' using errcode='PT409'; end if;
 if old.status='paid' and (new.status<>'paid' or new.paid_attempt_id is distinct from old.paid_attempt_id or new.paid_at is distinct from old.paid_at)
 then raise exception 'Un pago verificado no retrocede' using errcode='PT409'; end if;
 new.updated_at:=now(); return new;
end; $$;

-- ---------------------------------------------------------------------------------------------
-- Customer payment: same flow as before; the fee now comes from the rubro's rule. The optional expected total is what the customer saw:
-- if the rule changed in between (e.g. the launch discount just ended) the payment is refused and the customer confirms again.
-- ---------------------------------------------------------------------------------------------
drop function public.payment_prepare(uuid,uuid,integer,boolean,uuid);
create function public.payment_prepare(target_job uuid,target_extra uuid,expected_policy_version integer,consent boolean,idempotency_key uuid,expected_total_clp bigint default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid; j public.jobs; pol private.payment_pricing_policies; o private.payment_orders; x private.job_extra_charges; a private.payment_attempts;
 q bigint; digest text; origin_kind text; t jsonb; fee bigint;
begin
 actor:=private.marketplace_actor('customer');
 if consent is not true or idempotency_key is null or expected_policy_version is null then raise exception 'Consentimiento financiero y versión de política requeridos' using errcode='22023'; end if;
 j:=private.lock_job_for_payments(target_job);
 if actor<>j.customer_id then raise exception 'Pago exclusivo del cliente' using errcode='42501'; end if;
 if not private.payment_sandbox_account_allowed(actor) then raise exception 'Pagos Sandbox no habilitados para esta cuenta' using errcode='42501'; end if;
 if j.status in('cancelled','completed','disputed') or exists(select 1 from private.job_cancellations c where c.job_id=j.id and c.state='pending')
  or exists(select 1 from private.job_incidents i where i.job_id=j.id and i.state<>'resolved') then raise exception 'El trabajo no admite pagos ahora' using errcode='PT409'; end if;
 if target_extra is null then
  origin_kind:='initial'; select * into o from private.payment_orders where job_id=j.id and origin='initial' and environment='sandbox' for update;
 else
  origin_kind:='extra'; select * into x from private.job_extra_charges where id=target_extra and job_id=j.id;
  if not found or x.state<>'accepted' then raise exception 'Adicional no aceptado' using errcode='PT409'; end if;
  select * into o from private.payment_orders where extra_charge_id=x.id for update;
 end if;
 if not found then
  select * into strict pol from private.payment_pricing_policies order by version desc limit 1;
  if pol.version is distinct from expected_policy_version then raise exception 'La política cambió; revisa el nuevo desglose' using errcode='PT409'; end if;
  if origin_kind='initial' then
   if (j.snapshot->>'currency') is distinct from 'CLP' or coalesce(j.snapshot->>'priceClp','') !~ '^[0-9]{4,8}$' then raise exception 'Contrato sin importe válido' using errcode='PT409'; end if;
   q:=(j.snapshot->>'priceClp')::bigint; digest:=encode(sha256(convert_to(j.snapshot::text,'UTF8')),'hex');
  else q:=x.amount_clp; digest:=encode(sha256(convert_to(x.id::text||':'||x.concept||':'||x.amount_clp::text,'UTF8')),'hex'); end if;
  t:=private.payment_fee_terms(pol,private.job_category(j)); fee:=private.payment_fee_from_terms(q,t);
  if expected_total_clp is not null and expected_total_clp<>q+fee then raise exception 'El desglose cambió; actualiza la página y confirma nuevamente' using errcode='PT409'; end if;
  insert into private.payment_orders(job_id,extra_charge_id,origin,customer_id,snapshot_sha256,professional_amount_clp,fee_basis_points,platform_fee_clp,total_clp,policy_version,consent_by,
   fee_category_id,fee_min_clp,fee_max_clp,fee_share_cap_bp,fee_discount_bp)
  values(j.id,x.id,origin_kind,actor,digest,q,(t->>'basis_points')::integer,fee,q+fee,pol.version,actor,
   t->>'category_id',(t->>'min_fee_clp')::bigint,(t->>'max_fee_clp')::bigint,(t->>'share_cap_bp')::integer,(t->>'discount_bp')::integer)returning * into o;
 end if;
 if o.status='paid' then raise exception 'La obligación ya está pagada' using errcode='PT409'; end if;
 if o.status<>'awaiting_payment' then raise exception 'La obligación no admite pago' using errcode='PT409'; end if;
 -- The consent covers the exact Q/F/T the customer saw. An order frozen under another policy version (e.g. created from another tab after a
 -- fee change) must never be paid or reopened under this consent: the customer refreshes the breakdown and consents again.
 if o.policy_version is distinct from expected_policy_version then raise exception 'El desglose cambió; actualiza la página y confirma nuevamente' using errcode='PT409'; end if;
 if expected_total_clp is not null and o.total_clp<>expected_total_clp then raise exception 'El desglose cambió; actualiza la página y confirma nuevamente' using errcode='PT409'; end if;
 select * into a from private.payment_attempts where order_id=o.id and payment_attempts.idempotency_key=payment_prepare.idempotency_key;
 if not found then
  if o.review_reason is not null then raise exception 'La obligación está en revisión; no se crean nuevos intentos' using errcode='PT409'; end if;
  -- Lost response / new tab / new key: reuse the not-yet-sent attempt of this obligation; never create a second charge.
  select * into a from private.payment_attempts p where p.order_id=o.id and p.state='prepared' for update;
  if not found then
   -- Same customer reopening (closed tab, other device): reuse the live checkout of the single payable attempt; never create another charge.
   select * into a from private.payment_attempts p where p.order_id=o.id and p.state='pending';
   if not found then
    if exists(select 1 from private.payment_attempts p where p.order_id=o.id and p.state in('creating','reconciliation_required','quarantined'))then
     raise exception 'Ya existe un intento en curso; verifica su estado antes de reintentar' using errcode='PT409'; end if;
    a.id:=gen_random_uuid();
    insert into private.payment_attempts(id,order_id,idempotency_key,commerce_order)values(a.id,o.id,idempotency_key,'fixo-sbx-'||replace(a.id::text,'-',''))returning * into a;
   end if;
  end if;
 end if;
 perform private.sync_job_payment_state(j.id);
 return jsonb_build_object('order_id',o.id,'attempt_id',a.id,'commerce_order',a.commerce_order,'attempt_state',a.state,'professional_amount_clp',o.professional_amount_clp,
  'platform_fee_clp',o.platform_fee_clp,'total_clp',o.total_clp,'policy_version',o.policy_version,'amount_clp',o.total_clp);
end; $$;

drop function public.job_extra_respond(uuid,text,integer,text);
create function public.job_extra_respond(target_extra uuid,decision text,expected_policy_version integer,reason_text text default null,expected_fee_clp bigint default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid; x private.job_extra_charges; j public.jobs; pol private.payment_pricing_policies; fee bigint; o private.payment_orders; t jsonb;
begin
 actor:=private.marketplace_actor('customer');
 select * into x from private.job_extra_charges where id=target_extra;
 if not found then raise exception 'Adicional no disponible' using errcode='42501'; end if;
 j:=private.lock_job_for_payments(x.job_id);
 select * into x from private.job_extra_charges where id=target_extra for update;
 if actor<>j.customer_id then raise exception 'Respuesta exclusiva del cliente' using errcode='42501'; end if;
 if decision not in('accepted','rejected') or (decision='accepted' and expected_policy_version is null) then raise exception 'Decisión o versión de política inválida' using errcode='22023'; end if;
 if x.state<>'proposed' then raise exception 'Adicional ya resuelto' using errcode='PT409'; end if;
 if j.status not in('scheduled','ready','in_progress','completion_reported') then raise exception 'El trabajo ya no admite adicionales' using errcode='PT409'; end if;
 if decision='accepted' then
  select * into strict pol from private.payment_pricing_policies order by version desc limit 1;
  if pol.version is distinct from expected_policy_version then raise exception 'La política cambió; revisa el nuevo desglose' using errcode='PT409'; end if;
  t:=private.payment_fee_terms(pol,private.job_category(j)); fee:=private.payment_fee_from_terms(x.amount_clp,t);
  if expected_fee_clp is not null and expected_fee_clp<>fee then raise exception 'El desglose cambió; revisa el nuevo desglose' using errcode='PT409'; end if;
 end if;
 update private.job_extra_charges set state=decision,responded_by=actor,responded_at=now(),response_reason=left(reason_text,1000)where id=x.id;
 if decision='accepted' then
  insert into private.payment_orders(job_id,extra_charge_id,origin,customer_id,snapshot_sha256,professional_amount_clp,fee_basis_points,platform_fee_clp,total_clp,policy_version,consent_by,
   fee_category_id,fee_min_clp,fee_max_clp,fee_share_cap_bp,fee_discount_bp)
  values(j.id,x.id,'extra',actor,encode(sha256(convert_to(x.id::text||':'||x.concept||':'||x.amount_clp::text,'UTF8')),'hex'),x.amount_clp,(t->>'basis_points')::integer,fee,x.amount_clp+fee,pol.version,actor,
   t->>'category_id',(t->>'min_fee_clp')::bigint,(t->>'max_fee_clp')::bigint,(t->>'share_cap_bp')::integer,(t->>'discount_bp')::integer)returning * into o;
 end if;
 update public.jobs set revision=revision+1 where id=j.id;
 perform private.job_emit(j.id,actor,case decision when 'accepted' then 'extra_charge_accepted' else 'extra_charge_rejected' end,j.status,j.status,jsonb_build_object('resource_id',x.id));
 return jsonb_build_object('id',x.id,'state',decision,'order_id',o.id);
end; $$;

-- ---------------------------------------------------------------------------------------------
-- Read models. The technician never receives the percentages or the customer's total: only the customer and the admin get the rule.
-- ---------------------------------------------------------------------------------------------
create or replace function public.job_payments(target_job uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare j public.jobs; viewer uuid; is_customer boolean; is_tech boolean; admin boolean;
begin
 viewer:=private.marketplace_actor(); select * into j from public.jobs where id=target_job;
 if not found or not private.job_can_read(j) then return null; end if;
 is_customer:=viewer=j.customer_id; is_tech:=viewer=j.technician_id; admin:=private.is_admin();
 return jsonb_build_object('job_id',j.id,'payment_state',j.payment_state,'environment','sandbox','sandbox_enabled',(admin or private.payment_sandbox_account_allowed(viewer)),
 'policy',(select jsonb_build_object('version',p.version,'fee_basis_points',case when is_tech then null else p.fee_basis_points end,
   'fee_terms',case when is_tech then null else private.payment_fee_terms(p,private.job_category(j)) end)from private.payment_pricing_policies p order by version desc limit 1),
 'unpaid_extras',private.job_unpaid_extras(j.id),
 'orders',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'origin',o.origin,'extra_charge_id',o.extra_charge_id,'status',o.status,'review',o.review_reason is not null,
   'professional_amount_clp',o.professional_amount_clp,'policy_version',o.policy_version,
   'platform_fee_clp',case when is_tech then null else o.platform_fee_clp end,'total_clp',case when is_tech then null else o.total_clp end,
   'paid_at',o.paid_at,'created_at',o.created_at,
   'latest_attempt_state',(select a.state from private.payment_attempts a where a.order_id=o.id order by a.created_at desc,a.id limit 1),
   'latest_attempt_id',case when is_customer or admin then (select a.id from private.payment_attempts a where a.order_id=o.id order by a.created_at desc,a.id limit 1) end,
   'flow_cost_clp',case when admin then o.flow_cost_clp end,'review_reason',case when admin then o.review_reason end,
   'margin_status',case when admin then case when o.flow_cost_clp is null then 'pending_reconciliation' else 'confirmed' end end,
   'platform_margin_clp',case when admin and o.flow_cost_clp is not null then o.platform_fee_clp-o.flow_cost_clp end,
   'simulated_settlement_clp',case when o.status='paid' and private.job_settlement_eligible(j.id) then o.professional_amount_clp end) order by o.created_at,o.id)
   from private.payment_orders o where o.job_id=j.id and(is_customer or is_tech or admin)),'[]'),
 'extras',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'concept',x.concept,'amount_clp',x.amount_clp,'state',x.state,'created_at',x.created_at)order by x.created_at,x.id)
   from private.job_extra_charges x where x.job_id=j.id),'[]'));
end; $$;

-- ---------------------------------------------------------------------------------------------
-- Superadmin: the whole schedule in one view, and one atomic publication that creates the next version with a mandatory reason.
-- ---------------------------------------------------------------------------------------------
create function public.admin_payment_fee_schedule()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare p private.payment_pricing_policies;
begin
 perform private.require_superadmin();
 select * into strict p from private.payment_pricing_policies order by version desc limit 1;
 return jsonb_build_object(
  'current',jsonb_build_object('version',p.version,'fee_basis_points',p.fee_basis_points,'min_fee_clp',p.min_fee_clp,'max_fee_clp',p.max_fee_clp,
    'share_cap_bp',p.fee_share_cap_bp,'launch_discount_bp',p.launch_discount_bp,'launch_until',p.launch_until,'reason',p.reason,'created_at',p.created_at,
    'launch_active',(p.launch_until is not null and now()<p.launch_until)),
  'category_fees',coalesce((select jsonb_agg(jsonb_build_object('category_id',f.category_id,'fee_basis_points',f.fee_basis_points)order by f.category_id)
    from private.payment_category_fees f where f.policy_version=p.version),'[]'),
  'categories',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name)order by c.name)from public.categories c),'[]'),
  'history',coalesce((select jsonb_agg(jsonb_build_object('version',h.version,'fee_basis_points',h.fee_basis_points,'min_fee_clp',h.min_fee_clp,'max_fee_clp',h.max_fee_clp,
    'launch_discount_bp',h.launch_discount_bp,'launch_until',h.launch_until,'reason',h.reason,'created_at',h.created_at,
    'category_fees',(select count(*) from private.payment_category_fees f where f.policy_version=h.version))order by h.version desc)
    from (select * from private.payment_pricing_policies order by version desc limit 20) h),'[]'));
end; $$;

create function public.payment_policy_publish(expected_version integer,default_basis_points integer,category_fees jsonb,min_fee_clp integer,max_fee_clp integer,
 share_cap_bp integer,launch_discount_bp integer,launch_until timestamptz,change_reason text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid; cur private.payment_pricing_policies; next_version integer; item jsonb; seen text[]:='{}'; cat text; bp integer;
begin
 actor:=private.require_superadmin();
 if default_basis_points is null or default_basis_points not between 0 and 2000 then raise exception 'Porcentaje por defecto inválido' using errcode='22023'; end if;
 if min_fee_clp is null or min_fee_clp not between 0 and 1000000 or (max_fee_clp is not null and (max_fee_clp not between 1 and 10000000 or max_fee_clp<min_fee_clp)) then raise exception 'Mínimo o tope inválido' using errcode='22023'; end if;
 if share_cap_bp is null or share_cap_bp not between 100 and 10000 then raise exception 'Límite sobre el importe inválido' using errcode='22023'; end if;
 if launch_discount_bp is null or launch_discount_bp not between 0 and 10000 or (launch_discount_bp>0 and (launch_until is null or launch_until<=now())) then raise exception 'Descuento de lanzamiento inválido' using errcode='22023'; end if;
 if length(trim(coalesce(change_reason,''))) not between 10 and 1000 then raise exception 'Motivo obligatorio' using errcode='22023'; end if;
 if category_fees is null or jsonb_typeof(category_fees)<>'array' or jsonb_array_length(category_fees)>50 then raise exception 'Tarifas por rubro inválidas' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(71301430);
 select * into strict cur from private.payment_pricing_policies order by version desc limit 1;
 if cur.version<>expected_version then raise exception 'La política cambió; actualiza la versión' using errcode='PT409'; end if;
 next_version:=cur.version+1;
 insert into private.payment_pricing_policies(version,fee_basis_points,reason,created_by,min_fee_clp,max_fee_clp,fee_share_cap_bp,launch_discount_bp,launch_until)
 values(next_version,default_basis_points,trim(change_reason),actor,min_fee_clp,max_fee_clp,share_cap_bp,launch_discount_bp,case when launch_discount_bp>0 then launch_until end);
 for item in select * from jsonb_array_elements(category_fees) loop
  if jsonb_typeof(item)<>'object' or jsonb_typeof(item->'category_id')<>'string' or jsonb_typeof(item->'basis_points')<>'number' then raise exception 'Tarifas por rubro inválidas' using errcode='22023'; end if;
  cat:=item->>'category_id'; bp:=(item->>'basis_points')::integer;
  if bp not between 0 and 2000 or cat=any(seen) or not exists(select 1 from public.categories c where c.id=cat) then raise exception 'Tarifa de rubro inválida o repetida' using errcode='22023'; end if;
  seen:=seen||cat;
  insert into private.payment_category_fees(policy_version,category_id,fee_basis_points)values(next_version,cat,bp);
 end loop;
 return jsonb_build_object('version',next_version);
end; $$;

-- The old single-percentage change keeps working but carries the rest of the rule forward instead of resetting it.
create or replace function public.payment_policy_set(expected_version integer,basis_points integer,change_reason text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid; current_policy private.payment_pricing_policies;
begin
 actor:=private.require_superadmin();
 if basis_points not between 0 and 2000 or length(trim(coalesce(change_reason,''))) not between 10 and 1000 then raise exception 'Política inválida' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(71301430);
 select * into strict current_policy from private.payment_pricing_policies order by version desc limit 1;
 if current_policy.version<>expected_version then raise exception 'La política cambió; actualiza la versión' using errcode='PT409'; end if;
 insert into private.payment_pricing_policies(version,fee_basis_points,reason,created_by,min_fee_clp,max_fee_clp,fee_share_cap_bp,launch_discount_bp,launch_until)
 values(expected_version+1,basis_points,trim(change_reason),actor,current_policy.min_fee_clp,current_policy.max_fee_clp,current_policy.fee_share_cap_bp,current_policy.launch_discount_bp,current_policy.launch_until);
 insert into private.payment_category_fees(policy_version,category_id,fee_basis_points)select expected_version+1,f.category_id,f.fee_basis_points from private.payment_category_fees f where f.policy_version=expected_version;
 return jsonb_build_object('version',expected_version+1,'fee_basis_points',basis_points);
end; $$;

revoke all on function public.payment_prepare(uuid,uuid,integer,boolean,uuid,bigint),public.job_extra_respond(uuid,text,integer,text,bigint),
 public.admin_payment_fee_schedule(),public.payment_policy_publish(integer,integer,jsonb,integer,integer,integer,integer,timestamptz,text) from public,anon,authenticated,service_role;
grant execute on function public.payment_prepare(uuid,uuid,integer,boolean,uuid,bigint),public.job_extra_respond(uuid,text,integer,text,bigint),
 public.admin_payment_fee_schedule(),public.payment_policy_publish(integer,integer,jsonb,integer,integer,integer,integer,timestamptz,text) to authenticated;

commit;
