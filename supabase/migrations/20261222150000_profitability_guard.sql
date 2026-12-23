-- Pagos V2.2, Sprint 3.1 (PR B): protección de rentabilidad y base para porcentajes diferenciados. Aditivo, Sandbox, NO aplicada en producción.
-- No cambia porcentajes ni tarifas. Sin reglas de costo cargadas y con margen mínimo 0 el comportamiento actual no cambia.
begin;
set local lock_timeout='5s'; set local statement_timeout='60s';

-- Reservado: porcentaje distinto para materiales (null = mismo porcentaje que el resto). Ninguna función lo usa todavía; existe para no migrar después.
alter table private.payment_pricing_policies add column materials_basis_points integer check(materials_basis_points is null or materials_basis_points between 0 and 2000);

-- Configuración de rentabilidad (auditada con el mismo historial que el resto de la configuración).
alter table private.marketplace_settings
 add column min_margin_clp integer not null default 0 check(min_margin_clp between 0 and 1000000),
 add column refund_reserve_bp integer not null default 0 check(refund_reserve_bp between 0 and 2000);
do $$
declare c text;
begin
 select conname into strict c from pg_constraint where conrelid='private.marketplace_setting_events'::regclass and contype='c' and pg_get_constraintdef(oid) like '%payments_sandbox_open%';
 execute format('alter table private.marketplace_setting_events drop constraint %I',c);
end; $$;
alter table private.marketplace_setting_events add constraint marketplace_setting_events_setting_check check(setting in('payments_sandbox_open','min_margin_clp','refund_reserve_bp'));

-- Costos del proveedor, versionados e inmutables. Arranca VACÍO: no se inventan tarifas; las carga un superadmin con las tarifas confirmadas por escrito.
create table private.payment_provider_cost_rules(
 provider text not null check(provider in('flow','mercadopago')),
 version integer not null check(version>0),
 percent_bp integer not null check(percent_bp between 0 and 5000),
 fixed_clp integer not null default 0 check(fixed_clp between 0 and 100000),
 vat_bp integer not null default 0 check(vat_bp between 0 and 5000),
 reason text not null check(length(trim(reason)) between 10 and 1000),
 created_by uuid references public.profiles(id),
 created_at timestamptz not null default now(),
 primary key(provider,version)
);
create index payment_provider_cost_rules_author_idx on private.payment_provider_cost_rules(created_by);
create trigger payment_provider_cost_rules_append_only before update or delete on private.payment_provider_cost_rules for each row execute function private.payment_policy_append_only();

-- Cada evaluación de rentabilidad queda registrada (estimada); el costo real llega con la conciliación del proveedor.
create table private.payment_profitability_checks(
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references private.payment_orders(id),
 provider text not null,
 rule_version integer,
 evaluation_key text not null,
 status text not null check(status in('ok','insufficient')),
 reason text check(reason is null or length(reason)<=100),
 estimated_cost_clp bigint, reserve_clp bigint, margin_clp bigint,
 min_margin_clp integer not null,
 created_at timestamptz not null default now(),
 unique(order_id,evaluation_key)
);
create index payment_profitability_checks_status_idx on private.payment_profitability_checks(status,created_at desc);
create trigger payment_profitability_checks_append_only before update or delete on private.payment_profitability_checks for each row execute function private.ledger_append_only();
alter table private.payment_provider_cost_rules enable row level security;
alter table private.payment_profitability_checks enable row level security;
revoke all on private.payment_provider_cost_rules,private.payment_profitability_checks from public,anon,authenticated,service_role;

-- Margen estimado = comisión NETA (sin IVA) - costo estimado del proveedor (porcentaje + fijo, más IVA si aplica) - reserva de devolución.
-- Redondeo mitad hacia arriba, enteros CLP. Sin regla de costo: sólo bloquea si hay margen mínimo configurado (no se puede demostrar rentabilidad).
create function private.payment_profitability_check(o private.payment_orders,prov text default 'flow')
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare s private.marketplace_settings; r private.payment_provider_cost_rules; est bigint; reserve bigint; margin bigint; st text:='ok'; why text; k text;
begin
 select * into s from private.marketplace_settings where id;
 select * into r from private.payment_provider_cost_rules c where c.provider=prov order by c.version desc limit 1;
 if r.version is null then
  if s.min_margin_clp>0 then
   st:='insufficient'; why:='costs_not_configured'; k:='none:'||s.min_margin_clp||':'||s.refund_reserve_bp;
   insert into private.payment_profitability_checks(order_id,provider,evaluation_key,status,reason,min_margin_clp) values(o.id,prov,k,st,why,s.min_margin_clp) on conflict do nothing;
   return jsonb_build_object('status',st,'reason',why);
  end if;
  return jsonb_build_object('status','ok','reason','not_evaluated');
 end if;
 est:=(((o.total_clp*r.percent_bp+5000)/10000+r.fixed_clp)*(10000+r.vat_bp)+5000)/10000;
 reserve:=(o.total_clp*s.refund_reserve_bp+5000)/10000;
 margin:=o.fee_net_clp-est-reserve;
 if margin<s.min_margin_clp then st:='insufficient'; why:='margin_below_minimum'; end if;
 k:=r.version||':'||s.min_margin_clp||':'||s.refund_reserve_bp;
 insert into private.payment_profitability_checks(order_id,provider,rule_version,evaluation_key,status,reason,estimated_cost_clp,reserve_clp,margin_clp,min_margin_clp)
  values(o.id,prov,r.version,k,st,why,est,reserve,margin,s.min_margin_clp) on conflict do nothing;
 return jsonb_build_object('status',st,'reason',why,'estimated_cost_clp',est,'margin_clp',margin);
end; $$;

create or replace function public.payment_prepare(target_job uuid,target_extra uuid,expected_policy_version integer,consent boolean,idempotency_key uuid,expected_total_clp bigint default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid; j public.jobs; pol private.payment_pricing_policies; o private.payment_orders; x private.job_extra_charges; a private.payment_attempts;
 q bigint; digest text; origin_kind text; t jsonb; fee bigint; base bigint; lab bigint; mat bigint; dia bigint; vbp integer; net bigint; prof jsonb;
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
  -- Cotización V2: la base de la comisión depende de la política congelada (total | services). Base 'services' = mano de obra + visita de diagnóstico; los materiales nunca entran.
  if origin_kind='initial' then
   lab:=case when coalesce(j.snapshot->>'laborClp','')~'^[0-9]{1,8}$' then (j.snapshot->>'laborClp')::bigint end;
   mat:=case when coalesce(j.snapshot->>'materialsClp','')~'^[0-9]{1,8}$' then (j.snapshot->>'materialsClp')::bigint end;
   dia:=case when coalesce(j.snapshot->>'diagnosticClp','')~'^[0-9]{1,8}$' then (j.snapshot->>'diagnosticClp')::bigint end;
   if lab is not null and (mat is null or dia is null or lab+mat+dia<>q) then raise exception 'El desglose del contrato no coincide con el importe' using errcode='PT409'; end if;
   if lab is null then mat:=null; dia:=null; end if;
  else
   lab:=x.labor_clp; mat:=x.materials_clp; dia:=case when x.labor_clp is not null then 0 end;
  end if;
  if pol.commission_base='services' then
   if lab is null then raise exception 'No hay desglose de mano de obra para calcular la comisión' using errcode='PT409'; end if;
   base:=lab+dia;
  else base:=q; end if;
  t:=private.payment_fee_terms(pol,private.job_category(j)); fee:=case when base=0 then 0 else private.payment_fee_from_terms(base,t) end;
  vbp:=pol.vat_basis_points; net:=(fee*10000+(10000+vbp)/2)/(10000+vbp);
  if expected_total_clp is not null and expected_total_clp<>q+fee then raise exception 'El desglose cambió; actualiza la página y confirma nuevamente' using errcode='PT409'; end if;
  insert into private.payment_orders(job_id,extra_charge_id,origin,customer_id,snapshot_sha256,professional_amount_clp,fee_basis_points,platform_fee_clp,total_clp,policy_version,consent_by,
   fee_category_id,fee_min_clp,fee_max_clp,fee_share_cap_bp,fee_discount_bp,
   fee_base_kind,fee_base_clp,labor_clp,materials_clp,diagnostic_clp,fee_vat_bp,fee_net_clp,fee_vat_clp)
  values(j.id,x.id,origin_kind,actor,digest,q,(t->>'basis_points')::integer,fee,q+fee,pol.version,actor,
   t->>'category_id',(t->>'min_fee_clp')::bigint,(t->>'max_fee_clp')::bigint,(t->>'share_cap_bp')::integer,(t->>'discount_bp')::integer,
   pol.commission_base,base,lab,mat,dia,vbp,net,fee-net)returning * into o;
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
    -- Rentabilidad: si la comisión no cubre los costos financieros, no se genera el cobro. La orden queda sin intento y el motivo queda registrado
    -- (se devuelve en vez de lanzar un error para que el registro persista y el administrador lo vea). Nunca se cambia el precio aceptado.
    prof:=private.payment_profitability_check(o);
    if prof->>'status'='insufficient' then
     return jsonb_build_object('blocked',true,'reason',prof->>'reason','order_id',o.id);
    end if;
    a.id:=gen_random_uuid();
    insert into private.payment_attempts(id,order_id,idempotency_key,commerce_order)values(a.id,o.id,idempotency_key,'fixo-sbx-'||replace(a.id::text,'-',''))returning * into a;
   end if;
  end if;
 end if;
 perform private.sync_job_payment_state(j.id);
 return jsonb_build_object('order_id',o.id,'attempt_id',a.id,'commerce_order',a.commerce_order,'attempt_state',a.state,'professional_amount_clp',o.professional_amount_clp,
  'platform_fee_clp',o.platform_fee_clp,'total_clp',o.total_clp,'policy_version',o.policy_version,'amount_clp',o.total_clp,
  'commission_base_clp',o.fee_base_clp,'commission_net_clp',o.fee_net_clp,'commission_vat_clp',o.fee_vat_clp);
end; $$;

-- Superadmin: publica una nueva versión de costos del proveedor (tarifas confirmadas por escrito; sin valores por defecto).
create function public.admin_payment_cost_rule_publish(target_provider text,percent_basis_points integer,fixed_cost_clp integer,vat_basis_points integer,change_reason text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid; v integer;
begin
 actor:=private.require_superadmin();
 if target_provider not in('flow','mercadopago') or percent_basis_points is null or percent_basis_points not between 0 and 5000 or fixed_cost_clp is null or fixed_cost_clp not between 0 and 100000
  or vat_basis_points is null or vat_basis_points not between 0 and 5000 or length(trim(coalesce(change_reason,''))) not between 10 and 1000 then raise exception 'Regla de costo inválida' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(71301431);
 select coalesce(max(version),0)+1 into v from private.payment_provider_cost_rules where provider=target_provider;
 insert into private.payment_provider_cost_rules(provider,version,percent_bp,fixed_clp,vat_bp,reason,created_by) values(target_provider,v,percent_basis_points,fixed_cost_clp,vat_basis_points,trim(change_reason),actor);
 return jsonb_build_object('provider',target_provider,'version',v);
end; $$;

-- Superadmin: margen mínimo y reserva de devolución (cambios auditados).
create function public.marketplace_set_profitability(new_min_margin_clp integer,new_refund_reserve_bp integer,change_reason text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid; cur private.marketplace_settings; clean text:=trim(coalesce(change_reason,''));
begin
 actor:=private.require_superadmin();
 if new_min_margin_clp is null or new_min_margin_clp not between 0 and 1000000 or new_refund_reserve_bp is null or new_refund_reserve_bp not between 0 and 2000 or length(clean) not between 10 and 1000
 then raise exception 'Configuración de rentabilidad inválida' using errcode='22023'; end if;
 select * into cur from private.marketplace_settings where id for update;
 if cur.min_margin_clp is distinct from new_min_margin_clp then
  insert into private.marketplace_setting_events(setting,previous_value,next_value,actor_id,reason) values('min_margin_clp',to_jsonb(cur.min_margin_clp),to_jsonb(new_min_margin_clp),actor,clean);
 end if;
 if cur.refund_reserve_bp is distinct from new_refund_reserve_bp then
  insert into private.marketplace_setting_events(setting,previous_value,next_value,actor_id,reason) values('refund_reserve_bp',to_jsonb(cur.refund_reserve_bp),to_jsonb(new_refund_reserve_bp),actor,clean);
 end if;
 update private.marketplace_settings set min_margin_clp=new_min_margin_clp,refund_reserve_bp=new_refund_reserve_bp,updated_by=actor,updated_at=now() where id;
 return jsonb_build_object('min_margin_clp',new_min_margin_clp,'refund_reserve_bp',new_refund_reserve_bp);
end; $$;

-- Superadmin: reglas vigentes, configuración y operaciones bloqueadas por margen (Sandbox).
create function public.admin_payment_profitability()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
begin
 perform private.require_superadmin();
 return jsonb_build_object('environment','sandbox',
  'settings',(select jsonb_build_object('min_margin_clp',s.min_margin_clp,'refund_reserve_bp',s.refund_reserve_bp) from private.marketplace_settings s where s.id),
  'cost_rules',coalesce((select jsonb_agg(jsonb_build_object('provider',c.provider,'version',c.version,'percent_bp',c.percent_bp,'fixed_clp',c.fixed_clp,'vat_bp',c.vat_bp,'created_at',c.created_at)order by c.provider,c.version desc)
    from private.payment_provider_cost_rules c),'[]'),
  'blocked',coalesce((select jsonb_agg(jsonb_build_object('order_id',b.order_id,'job_id',o.job_id,'reason',b.reason,'estimated_cost_clp',b.estimated_cost_clp,'margin_clp',b.margin_clp,'min_margin_clp',b.min_margin_clp,'created_at',b.created_at)order by b.created_at desc)
    from (select * from private.payment_profitability_checks where status='insufficient' order by created_at desc limit 50) b join private.payment_orders o on o.id=b.order_id),'[]'));
end; $$;

revoke all on function private.payment_profitability_check(private.payment_orders,text),public.admin_payment_cost_rule_publish(text,integer,integer,integer,text),
 public.marketplace_set_profitability(integer,integer,text),public.admin_payment_profitability() from public,anon,authenticated,service_role;
grant execute on function public.admin_payment_cost_rule_publish(text,integer,integer,integer,text),public.marketplace_set_profitability(integer,integer,text),public.admin_payment_profitability() to authenticated;

commit;
