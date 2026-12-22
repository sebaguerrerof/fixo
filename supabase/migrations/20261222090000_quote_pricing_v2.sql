-- Pagos V2.2, Sprint 1: cotización con comisión sólo sobre mano de obra, IVA separado y tratamiento tributario configurable.
-- Aditivo y compatible con Sandbox: las políticas existentes quedan en base 'total' (comportamiento actual) hasta que un superadmin publique una nueva versión
-- con base 'services' (mano de obra + visita de diagnóstico; los materiales quedan fuera) (public.payment_policy_set_tax). No habilita cobros reales ni cambia textos legales. Las órdenes ya creadas conservan su regla congelada.
begin;
set local lock_timeout='5s'; set local statement_timeout='60s';

-- Política: base de la comisión y IVA. El porcentaje representa la comisión FINAL que paga el cliente, con IVA incluido; el IVA se separa, nunca se suma otra vez.
alter table private.payment_pricing_policies
 add column commission_base text not null default 'total' check(commission_base in('total','services')),
 add column vat_basis_points integer not null default 1900 check(vat_basis_points between 0 and 5000);

-- Adicionales: desglose opcional de mano de obra / materiales (obligatorio cuando la política vigente usa base 'services').
alter table private.job_extra_charges
 add column labor_clp bigint check(labor_clp is null or labor_clp>=0),
 add column materials_clp bigint check(materials_clp is null or materials_clp>=0),
 add constraint job_extra_split_check check((labor_clp is null and materials_clp is null) or (labor_clp is not null and materials_clp is not null and labor_clp+materials_clp=amount_clp));

-- Órdenes: se congelan la base usada, los componentes y la separación de IVA.
alter table private.payment_orders
 add column fee_base_kind text not null default 'total' check(fee_base_kind in('total','services')),
 add column fee_base_clp bigint check(fee_base_clp is null or fee_base_clp>=0),
 add column labor_clp bigint check(labor_clp is null or labor_clp>=0),
 add column materials_clp bigint check(materials_clp is null or materials_clp>=0),
 add column diagnostic_clp bigint check(diagnostic_clp is null or diagnostic_clp>=0),
 add column fee_vat_bp integer check(fee_vat_bp is null or fee_vat_bp between 0 and 5000),
 add column fee_net_clp bigint check(fee_net_clp is null or fee_net_clp>=0),
 add column fee_vat_clp bigint check(fee_vat_clp is null or fee_vat_clp>=0);

-- Órdenes Sandbox existentes: base = Q y IVA 19 % sólo informativo (no hubo cobro real).
update private.payment_orders set fee_base_clp=professional_amount_clp,fee_vat_bp=1900,
 fee_net_clp=(platform_fee_clp*10000+(10000+1900)/2)/(10000+1900),
 fee_vat_clp=platform_fee_clp-(platform_fee_clp*10000+(10000+1900)/2)/(10000+1900)
 where fee_base_clp is null;
alter table private.payment_orders alter column fee_base_clp set not null, alter column fee_vat_bp set not null,
 alter column fee_net_clp set not null, alter column fee_vat_clp set not null;

alter table private.payment_orders drop constraint payment_orders_fee_rule_check;
alter table private.payment_orders
 add constraint payment_orders_fee_rule_v2_check check(platform_fee_clp=private.payment_fee_rule_clp(fee_base_clp,fee_basis_points,fee_min_clp,fee_max_clp,fee_discount_bp,fee_share_cap_bp)
   or (fee_base_clp=0 and platform_fee_clp=0)),
 add constraint payment_orders_fee_base_check check(fee_base_clp<=professional_amount_clp and (fee_base_kind<>'services' or (labor_clp is not null and diagnostic_clp is not null and fee_base_clp=labor_clp+diagnostic_clp))),
 add constraint payment_orders_components_check check((labor_clp is null and materials_clp is null and diagnostic_clp is null)
   or (labor_clp is not null and materials_clp is not null and diagnostic_clp is not null and labor_clp+materials_clp+diagnostic_clp=professional_amount_clp)),
 add constraint payment_orders_vat_check check(fee_net_clp+fee_vat_clp=platform_fee_clp and fee_net_clp=(platform_fee_clp*10000+(10000+fee_vat_bp)/2)/(10000+fee_vat_bp));

create or replace function private.guard_extra_charge()
returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if tg_op='DELETE' then raise exception 'Adicionales no se eliminan' using errcode='PT409'; end if;
 if (new.id,new.job_id,new.proposed_by,new.operation_id,new.concept,new.amount_clp,new.created_at,new.labor_clp,new.materials_clp) is distinct from (old.id,old.job_id,old.proposed_by,old.operation_id,old.concept,old.amount_clp,old.created_at,old.labor_clp,old.materials_clp)
 then raise exception 'Condiciones del adicional inmutables' using errcode='PT409'; end if;
 if old.state<>'proposed' then raise exception 'Adicional ya resuelto' using errcode='PT409'; end if;
 return new;
end; $$;

create or replace function private.guard_payment_order()
returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if tg_op='DELETE' then raise exception 'Órdenes de pago no se eliminan' using errcode='PT409'; end if;
 if (new.id,new.job_id,new.extra_charge_id,new.origin,new.customer_id,new.environment,new.snapshot_sha256,new.professional_amount_clp,new.fee_basis_points,
  new.platform_fee_clp,new.total_clp,new.policy_version,new.consent_by,new.consent_at,new.created_at,new.fee_category_id,new.fee_min_clp,new.fee_max_clp,new.fee_share_cap_bp,new.fee_discount_bp,
  new.fee_base_kind,new.fee_base_clp,new.labor_clp,new.materials_clp,new.diagnostic_clp,new.fee_vat_bp,new.fee_net_clp,new.fee_vat_clp)
 is distinct from (old.id,old.job_id,old.extra_charge_id,old.origin,old.customer_id,old.environment,old.snapshot_sha256,old.professional_amount_clp,old.fee_basis_points,
  old.platform_fee_clp,old.total_clp,old.policy_version,old.consent_by,old.consent_at,old.created_at,old.fee_category_id,old.fee_min_clp,old.fee_max_clp,old.fee_share_cap_bp,old.fee_discount_bp,
  old.fee_base_kind,old.fee_base_clp,old.labor_clp,old.materials_clp,old.diagnostic_clp,old.fee_vat_bp,old.fee_net_clp,old.fee_vat_clp)
 then raise exception 'Términos financieros inmutables' using errcode='PT409'; end if;
 if old.status='paid' and (new.status<>'paid' or new.paid_attempt_id is distinct from old.paid_attempt_id or new.paid_at is distinct from old.paid_at)
 then raise exception 'Un pago verificado no retrocede' using errcode='PT409'; end if;
 new.updated_at:=now(); return new;
end; $$;

create or replace function public.payment_prepare(target_job uuid,target_extra uuid,expected_policy_version integer,consent boolean,idempotency_key uuid,expected_total_clp bigint default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid; j public.jobs; pol private.payment_pricing_policies; o private.payment_orders; x private.job_extra_charges; a private.payment_attempts;
 q bigint; digest text; origin_kind text; t jsonb; fee bigint; base bigint; lab bigint; mat bigint; dia bigint; vbp integer; net bigint;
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

create or replace function public.job_extra_respond(target_extra uuid,decision text,expected_policy_version integer,reason_text text default null,expected_fee_clp bigint default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid; x private.job_extra_charges; j public.jobs; pol private.payment_pricing_policies; fee bigint; o private.payment_orders; t jsonb; base bigint; lab bigint; mat bigint; dia bigint; vbp integer; net bigint;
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
  lab:=x.labor_clp; mat:=x.materials_clp; dia:=case when lab is not null then 0 end;
  if pol.commission_base='services' then
   if lab is null then raise exception 'El adicional no informa la mano de obra; el técnico debe proponerlo con desglose' using errcode='PT409'; end if;
   base:=lab+dia;
  else base:=x.amount_clp; end if;
  t:=private.payment_fee_terms(pol,private.job_category(j)); fee:=case when base=0 then 0 else private.payment_fee_from_terms(base,t) end;
  vbp:=pol.vat_basis_points; net:=(fee*10000+(10000+vbp)/2)/(10000+vbp);
  if expected_fee_clp is not null and expected_fee_clp<>fee then raise exception 'El desglose cambió; revisa el nuevo desglose' using errcode='PT409'; end if;
 end if;
 update private.job_extra_charges set state=decision,responded_by=actor,responded_at=now(),response_reason=left(reason_text,1000)where id=x.id;
 if decision='accepted' then
  insert into private.payment_orders(job_id,extra_charge_id,origin,customer_id,snapshot_sha256,professional_amount_clp,fee_basis_points,platform_fee_clp,total_clp,policy_version,consent_by,
   fee_category_id,fee_min_clp,fee_max_clp,fee_share_cap_bp,fee_discount_bp,
   fee_base_kind,fee_base_clp,labor_clp,materials_clp,diagnostic_clp,fee_vat_bp,fee_net_clp,fee_vat_clp)
  values(j.id,x.id,'extra',actor,encode(sha256(convert_to(x.id::text||':'||x.concept||':'||x.amount_clp::text,'UTF8')),'hex'),x.amount_clp,(t->>'basis_points')::integer,fee,x.amount_clp+fee,pol.version,actor,
   t->>'category_id',(t->>'min_fee_clp')::bigint,(t->>'max_fee_clp')::bigint,(t->>'share_cap_bp')::integer,(t->>'discount_bp')::integer,
   pol.commission_base,base,lab,mat,dia,vbp,net,fee-net)returning * into o;
 end if;
 update public.jobs set revision=revision+1 where id=j.id;
 perform private.job_emit(j.id,actor,case decision when 'accepted' then 'extra_charge_accepted' else 'extra_charge_rejected' end,j.status,j.status,jsonb_build_object('resource_id',x.id));
 return jsonb_build_object('id',x.id,'state',decision,'order_id',o.id);
end; $$;

create or replace function public.job_payments(target_job uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare j public.jobs; viewer uuid; is_customer boolean; is_tech boolean; admin boolean;
begin
 viewer:=private.marketplace_actor(); select * into j from public.jobs where id=target_job;
 if not found or not private.job_can_read(j) then return null; end if;
 is_customer:=viewer=j.customer_id; is_tech:=viewer=j.technician_id; admin:=private.is_admin();
 return jsonb_build_object('job_id',j.id,'payment_state',j.payment_state,'environment','sandbox','sandbox_enabled',(admin or private.payment_sandbox_account_allowed(viewer)),
 'policy',(select jsonb_build_object('version',p.version,'fee_basis_points',case when is_tech then null else p.fee_basis_points end,
   'commission_base',case when is_tech then null else p.commission_base end,'vat_basis_points',case when is_tech then null else p.vat_basis_points end,
   'fee_terms',case when is_tech then null else private.payment_fee_terms(p,private.job_category(j)) end)from private.payment_pricing_policies p order by version desc limit 1),
 'unpaid_extras',private.job_unpaid_extras(j.id),
 'orders',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'origin',o.origin,'extra_charge_id',o.extra_charge_id,'status',o.status,'review',o.review_reason is not null,
   'professional_amount_clp',o.professional_amount_clp,'policy_version',o.policy_version,
   'commission_base_clp',case when is_tech then null else o.fee_base_clp end,'commission_net_clp',case when is_tech then null else o.fee_net_clp end,'commission_vat_clp',case when is_tech then null else o.fee_vat_clp end,
   'platform_fee_clp',case when is_tech then null else o.platform_fee_clp end,'total_clp',case when is_tech then null else o.total_clp end,
   'paid_at',o.paid_at,'created_at',o.created_at,
   'latest_attempt_state',(select a.state from private.payment_attempts a where a.order_id=o.id order by a.created_at desc,a.id limit 1),
   'latest_attempt_id',case when is_customer or admin then (select a.id from private.payment_attempts a where a.order_id=o.id order by a.created_at desc,a.id limit 1) end,
   'flow_cost_clp',case when admin then o.flow_cost_clp end,'review_reason',case when admin then o.review_reason end,
   'margin_status',case when admin then case when o.flow_cost_clp is null then 'pending_reconciliation' else 'confirmed' end end,
   'platform_margin_clp',case when admin and o.flow_cost_clp is not null then o.platform_fee_clp-o.flow_cost_clp end,
   'simulated_settlement_clp',case when o.status='paid' and private.job_settlement_eligible(j.id) then o.professional_amount_clp end) order by o.created_at,o.id)
   from private.payment_orders o where o.job_id=j.id and(is_customer or is_tech or admin)),'[]'),
 'extras',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'concept',x.concept,'amount_clp',x.amount_clp,'labor_clp',x.labor_clp,'materials_clp',x.materials_clp,'state',x.state,'created_at',x.created_at)order by x.created_at,x.id)
   from private.job_extra_charges x where x.job_id=j.id),'[]'));
end; $$;

create or replace function public.payment_policy_set(expected_version integer,basis_points integer,change_reason text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid; current_policy private.payment_pricing_policies;
begin
 actor:=private.require_superadmin();
 if basis_points not between 0 and 2000 or length(trim(coalesce(change_reason,''))) not between 10 and 1000 then raise exception 'Política inválida' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(71301430);
 select * into strict current_policy from private.payment_pricing_policies order by version desc limit 1;
 if current_policy.version<>expected_version then raise exception 'La política cambió; actualiza la versión' using errcode='PT409'; end if;
 insert into private.payment_pricing_policies(version,fee_basis_points,reason,created_by,min_fee_clp,max_fee_clp,fee_share_cap_bp,launch_discount_bp,launch_until,commission_base,vat_basis_points)
 values(expected_version+1,basis_points,trim(change_reason),actor,current_policy.min_fee_clp,current_policy.max_fee_clp,current_policy.fee_share_cap_bp,current_policy.launch_discount_bp,current_policy.launch_until,current_policy.commission_base,current_policy.vat_basis_points);
 insert into private.payment_category_fees(policy_version,category_id,fee_basis_points)select expected_version+1,f.category_id,f.fee_basis_points from private.payment_category_fees f where f.policy_version=expected_version;
 return jsonb_build_object('version',expected_version+1,'fee_basis_points',basis_points);
end; $$;

create or replace function public.payment_policy_publish(expected_version integer,default_basis_points integer,category_fees jsonb,min_fee_clp integer,max_fee_clp integer,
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
 insert into private.payment_pricing_policies(version,fee_basis_points,reason,created_by,min_fee_clp,max_fee_clp,fee_share_cap_bp,launch_discount_bp,launch_until,commission_base,vat_basis_points)
 values(next_version,default_basis_points,trim(change_reason),actor,min_fee_clp,max_fee_clp,share_cap_bp,launch_discount_bp,case when launch_discount_bp>0 then launch_until end,cur.commission_base,cur.vat_basis_points);
 for item in select * from jsonb_array_elements(category_fees) loop
  if jsonb_typeof(item)<>'object' or jsonb_typeof(item->'category_id')<>'string' or jsonb_typeof(item->'basis_points')<>'number' then raise exception 'Tarifas por rubro inválidas' using errcode='22023'; end if;
  cat:=item->>'category_id'; bp:=(item->>'basis_points')::integer;
  if bp not between 0 and 2000 or cat=any(seen) or not exists(select 1 from public.categories c where c.id=cat) then raise exception 'Tarifa de rubro inválida o repetida' using errcode='22023'; end if;
  seen:=seen||cat;
  insert into private.payment_category_fees(policy_version,category_id,fee_basis_points)values(next_version,cat,bp);
 end loop;
 return jsonb_build_object('version',next_version);
end; $$;

-- Superadmin: nueva versión con otra base de comisión y/o IVA (p. ej. según indicación del contador). Copia el resto de la regla y las tarifas por rubro.
create or replace function public.payment_policy_set_tax(expected_version integer,new_commission_base text,new_vat_basis_points integer,change_reason text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid; cur private.payment_pricing_policies;
begin
 actor:=private.require_superadmin();
 if new_commission_base is null or new_commission_base not in('total','services') or new_vat_basis_points is null or new_vat_basis_points not between 0 and 5000
  or length(trim(coalesce(change_reason,''))) not between 10 and 1000 then raise exception 'Política tributaria inválida' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(71301430);
 select * into strict cur from private.payment_pricing_policies order by version desc limit 1;
 if cur.version<>expected_version then raise exception 'La política cambió; actualiza la versión' using errcode='PT409'; end if;
 insert into private.payment_pricing_policies(version,fee_basis_points,reason,created_by,min_fee_clp,max_fee_clp,fee_share_cap_bp,launch_discount_bp,launch_until,commission_base,vat_basis_points)
 values(cur.version+1,cur.fee_basis_points,trim(change_reason),actor,cur.min_fee_clp,cur.max_fee_clp,cur.fee_share_cap_bp,cur.launch_discount_bp,cur.launch_until,new_commission_base,new_vat_basis_points);
 insert into private.payment_category_fees(policy_version,category_id,fee_basis_points)select cur.version+1,f.category_id,f.fee_basis_points from private.payment_category_fees f where f.policy_version=cur.version;
 return jsonb_build_object('version',cur.version+1,'commission_base',new_commission_base,'vat_basis_points',new_vat_basis_points);
end; $$;

-- Técnico: propone un adicional con desglose (la comisión se calcula sólo sobre la mano de obra cuando la política lo exige). La función anterior sigue existiendo, sin desglose.
create or replace function public.job_extra_propose_split(target_job uuid,operation_id uuid,concept_text text,amount bigint,labor_amount bigint)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid; j public.jobs; x private.job_extra_charges; clean text;
begin
 actor:=private.marketplace_actor('technician');
 if operation_id is null or amount is null or labor_amount is null or labor_amount<0 or labor_amount>amount then raise exception 'Desglose del adicional inválido' using errcode='22023'; end if;
 j:=private.lock_job_for_payments(target_job);
 if actor<>j.technician_id or private.active_technician_id() is distinct from actor then raise exception 'Sólo el profesional asignado vigente' using errcode='42501'; end if;
 clean:=trim(coalesce(concept_text,''));
 select * into x from private.job_extra_charges e where e.proposed_by=actor and e.operation_id=job_extra_propose_split.operation_id;
 if found then
  if x.job_id<>j.id or x.concept<>clean or x.amount_clp is distinct from amount or x.labor_clp is distinct from labor_amount then raise exception 'Reintento incompatible' using errcode='PT409'; end if;
  return jsonb_build_object('id',x.id,'state',x.state);
 end if;
 if j.status not in('scheduled','ready','in_progress','completion_reported') or j.payment_state<>'paid' then raise exception 'El trabajo no admite adicionales ahora' using errcode='PT409'; end if;
 if(select count(*)from private.job_extra_charges where job_id=j.id and state='proposed')>=3 then raise exception 'Demasiadas propuestas pendientes' using errcode='PT409'; end if;
 insert into private.job_extra_charges(job_id,proposed_by,operation_id,concept,amount_clp,labor_clp,materials_clp)values(j.id,actor,operation_id,clean,amount,labor_amount,amount-labor_amount)returning * into x;
 update public.jobs set revision=revision+1 where id=j.id;
 perform private.job_emit(j.id,actor,'extra_charge_proposed',j.status,j.status,jsonb_build_object('resource_id',x.id));
 return jsonb_build_object('id',x.id,'state',x.state);
end; $$;

revoke all on function public.payment_policy_set_tax(integer,text,integer,text),public.job_extra_propose_split(uuid,uuid,text,bigint,bigint) from public,anon,authenticated,service_role;
grant execute on function public.payment_policy_set_tax(integer,text,integer,text),public.job_extra_propose_split(uuid,uuid,text,bigint,bigint) to authenticated;
revoke all on function private.guard_extra_charge(),private.guard_payment_order() from public,anon,authenticated,service_role;

commit;
