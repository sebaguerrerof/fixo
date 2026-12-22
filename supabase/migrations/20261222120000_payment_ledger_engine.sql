-- Pagos V2.2, Sprint 2: motor financiero (cuotas, libro mayor append-only, estados de pago separados, conciliación).
-- Aditivo y Sandbox-only. No mueve dinero, no cambia el flujo de cobro existente ni habilita producción: observa las órdenes
-- (payment_orders) y deja un registro contable verificable. "approved" (aprobado por el proveedor) NUNCA se interpreta como
-- acreditado ni disponible: esos estados sólo avanzan con evidencia del proveedor (Sprint 3).
begin;
set local lock_timeout='5s'; set local statement_timeout='60s';

-- ---------------------------------------------------------------------------------------------
-- Cuotas de una orden. Hoy cada orden tiene una cuota ('single' inicial o 'extra'); el anticipo de materiales y el pago previo
-- de servicios se modelan como tipos propios para el Sprint 3, sin reescribir el libro.
-- ---------------------------------------------------------------------------------------------
create table private.payment_installments(
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references private.payment_orders(id) on delete cascade,
 kind text not null check(kind in('single','extra','materials_advance','services')),
 amount_clp bigint not null check(amount_clp>0),
 due_at timestamptz,
 state text not null default 'created' check(state in('created','pending','approved','credited','available','settled','failed','refund_pending','partially_refunded','refunded','charged_back')),
 state_changed_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 unique(order_id,kind)
);
create index payment_installments_order_idx on private.payment_installments(order_id);

create function private.installment_transition_allowed(old_state text,new_state text)
returns boolean language sql immutable set search_path=pg_catalog as $$
 select old_state=new_state or (old_state,new_state) in(
  ('created','pending'),('created','failed'),('pending','approved'),('pending','failed'),('failed','pending'),
  ('approved','credited'),('approved','refund_pending'),('approved','charged_back'),
  ('credited','available'),('credited','refund_pending'),('credited','charged_back'),
  ('available','settled'),('available','refund_pending'),('available','charged_back'),
  ('settled','refund_pending'),('settled','charged_back'),
  ('refund_pending','partially_refunded'),('refund_pending','refunded'),('refund_pending','charged_back'),
  ('partially_refunded','refund_pending'),('partially_refunded','refunded'),('partially_refunded','charged_back'));
$$;

create function private.guard_installment()
returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if tg_op='DELETE' then raise exception 'Las cuotas no se eliminan' using errcode='PT409'; end if;
 if (new.id,new.order_id,new.kind,new.amount_clp,new.created_at) is distinct from (old.id,old.order_id,old.kind,old.amount_clp,old.created_at)
 then raise exception 'Identidad y monto de la cuota inmutables' using errcode='PT409'; end if;
 if not private.installment_transition_allowed(old.state,new.state) then raise exception 'Transición de estado de pago no permitida: % -> %',old.state,new.state using errcode='PT409'; end if;
 if new.state is distinct from old.state then new.state_changed_at:=now(); end if;
 return new;
end; $$;
create trigger guard_installment before update or delete on private.payment_installments for each row execute function private.guard_installment();

-- ---------------------------------------------------------------------------------------------
-- Libro mayor append-only. Partida doble por asiento (journal_id): sum(debit)=sum(credit). Los errores se corrigen con asientos
-- compensatorios (reverses_entry_id), nunca editando ni borrando.
-- ---------------------------------------------------------------------------------------------
create table private.payment_ledger_entries(
 id uuid primary key default gen_random_uuid(),
 journal_id uuid not null,
 order_id uuid not null references private.payment_orders(id),
 installment_id uuid references private.payment_installments(id),
 attempt_id uuid references private.payment_attempts(id),
 entry_type text not null check(entry_type in('customer_charge','technician_obligation','platform_commission','commission_vat','provider_fee','refund','chargeback','reversal','adjustment')),
 account text not null check(account in('provider_clearing','technician_payable','platform_revenue','vat_payable','provider_fees','customer_refunds')),
 direction text not null check(direction in('debit','credit')),
 amount_clp bigint not null check(amount_clp>0),
 currency text not null default 'CLP' check(currency='CLP'),
 environment text not null default 'sandbox' check(environment='sandbox'),
 idempotency_key text not null unique check(length(idempotency_key) between 10 and 200),
 reverses_entry_id uuid references private.payment_ledger_entries(id),
 reason text check(reason is null or length(reason)<=500),
 created_at timestamptz not null default now()
);
create index payment_ledger_order_idx on private.payment_ledger_entries(order_id,created_at,id);
create index payment_ledger_journal_idx on private.payment_ledger_entries(journal_id);
create index payment_ledger_installment_idx on private.payment_ledger_entries(installment_id);
create index payment_ledger_attempt_idx on private.payment_ledger_entries(attempt_id);
create index payment_ledger_reverses_idx on private.payment_ledger_entries(reverses_entry_id);
create unique index payment_ledger_one_reversal_idx on private.payment_ledger_entries(reverses_entry_id) where reverses_entry_id is not null;

create function private.ledger_append_only()
returns trigger language plpgsql set search_path=pg_catalog as $$
begin raise exception 'El libro mayor es inmutable; use un asiento compensatorio' using errcode='PT409'; end; $$;
create trigger payment_ledger_append_only before update or delete on private.payment_ledger_entries for each row execute function private.ledger_append_only();

alter table private.payment_installments enable row level security;
alter table private.payment_ledger_entries enable row level security;
revoke all on private.payment_installments,private.payment_ledger_entries from public,anon,authenticated,service_role;

-- Una línea idempotente: repetir el mismo evento (webhook duplicado, reintento) no duplica el libro.
create function private.ledger_line(journal uuid,o private.payment_orders,inst uuid,att uuid,kind text,acct text,dir text,amount bigint,key text)
returns void language plpgsql set search_path=pg_catalog as $$
begin
 if amount is null or amount<=0 then return; end if;
 insert into private.payment_ledger_entries(journal_id,order_id,installment_id,attempt_id,entry_type,account,direction,amount_clp,idempotency_key)
 values(journal,o.id,inst,att,kind,acct,dir,amount,key) on conflict(idempotency_key) do nothing;
end; $$;

-- Cobro verificado: el cliente pagó T. Debe provider_clearing T; haber: obligación con el técnico Q, comisión neta y IVA de la comisión.
-- La tarifa del proveedor es un gasto aparte de SoyFixo: NUNCA reduce lo que se le debe al técnico.
create function private.ledger_post_charge(o private.payment_orders)
returns uuid language plpgsql set search_path=pg_catalog as $$
declare journal uuid; inst uuid; k text:='charge:'||o.id; fee_journal uuid;
begin
 select journal_id into journal from private.payment_ledger_entries where idempotency_key=k||':provider_clearing:debit';
 if journal is null then
  journal:=gen_random_uuid();
  select id into inst from private.payment_installments where order_id=o.id order by created_at limit 1;
  perform private.ledger_line(journal,o,inst,o.paid_attempt_id,'customer_charge','provider_clearing','debit',o.total_clp,k||':provider_clearing:debit');
  perform private.ledger_line(journal,o,inst,o.paid_attempt_id,'technician_obligation','technician_payable','credit',o.professional_amount_clp,k||':technician_payable:credit');
  perform private.ledger_line(journal,o,inst,o.paid_attempt_id,'platform_commission','platform_revenue','credit',o.fee_net_clp,k||':platform_revenue:credit');
  perform private.ledger_line(journal,o,inst,o.paid_attempt_id,'commission_vat','vat_payable','credit',o.fee_vat_clp,k||':vat_payable:credit');
 end if;
 if coalesce(o.flow_cost_clp,0)>0 and not exists(select 1 from private.payment_ledger_entries where idempotency_key='fee:'||o.id||':provider_fees:debit') then
  fee_journal:=gen_random_uuid(); select id into inst from private.payment_installments where order_id=o.id order by created_at limit 1;
  perform private.ledger_line(fee_journal,o,inst,o.paid_attempt_id,'provider_fee','provider_fees','debit',o.flow_cost_clp,'fee:'||o.id||':provider_fees:debit');
  perform private.ledger_line(fee_journal,o,inst,o.paid_attempt_id,'provider_fee','provider_clearing','credit',o.flow_cost_clp,'fee:'||o.id||':provider_clearing:credit');
 end if;
 return journal;
end; $$;

-- Reverso por asiento compensatorio (invierte cada línea). Idempotente por línea original; nunca modifica el original.
create function private.ledger_reverse_journal(target_journal uuid,why text)
returns uuid language plpgsql set search_path=pg_catalog as $$
declare e private.payment_ledger_entries; j uuid:=gen_random_uuid(); n integer:=0;
begin
 if length(trim(coalesce(why,''))) not between 10 and 500 then raise exception 'Motivo del reverso obligatorio' using errcode='22023'; end if;
 for e in select * from private.payment_ledger_entries where journal_id=target_journal and reverses_entry_id is null order by created_at,id loop
  insert into private.payment_ledger_entries(journal_id,order_id,installment_id,attempt_id,entry_type,account,direction,amount_clp,idempotency_key,reverses_entry_id,reason)
  values(j,e.order_id,e.installment_id,e.attempt_id,'reversal',e.account,case e.direction when 'debit' then 'credit' else 'debit' end,e.amount_clp,'reverse:'||e.id,e.id,trim(why))
  on conflict do nothing;
  n:=n+1;
 end loop;
 if n=0 then raise exception 'Asiento inexistente' using errcode='PT409'; end if;
 return j;
end; $$;

-- ---------------------------------------------------------------------------------------------
-- Observación de las órdenes: una cuota por orden y, al verificarse el pago, estado 'approved' + asiento del cobro.
-- ---------------------------------------------------------------------------------------------
create function private.payment_order_track_insert()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 insert into private.payment_installments(order_id,kind,amount_clp) values(new.id,case new.origin when 'extra' then 'extra' else 'single' end,new.total_clp) on conflict do nothing;
 return new;
end; $$;
create trigger payment_order_track_insert after insert on private.payment_orders for each row execute function private.payment_order_track_insert();

create function private.payment_order_track_update()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare i private.payment_installments;
begin
 select * into i from private.payment_installments where order_id=new.id order by created_at limit 1;
 if not found then return new; end if;
 if new.status='paid' then
  if i.state='created' then update private.payment_installments set state='pending' where id=i.id; i.state:='pending'; end if;
  if i.state in('pending','failed') then
   if i.state='failed' then update private.payment_installments set state='pending' where id=i.id; end if;
   update private.payment_installments set state='approved' where id=i.id;
  end if;
  perform private.ledger_post_charge(new);
 elsif new.status in('failed','cancelled') and i.state in('created','pending') then
  update private.payment_installments set state='failed' where id=i.id;
 end if;
 return new;
end; $$;
create trigger payment_order_track_update after update of status on private.payment_orders for each row when (old.status is distinct from new.status) execute function private.payment_order_track_update();

-- Órdenes Sandbox existentes: cuota y, si estaban pagadas, estado approved y asiento del cobro.
insert into private.payment_installments(order_id,kind,amount_clp) select id,case origin when 'extra' then 'extra' else 'single' end,total_clp from private.payment_orders on conflict do nothing;
update private.payment_installments i set state='failed' from private.payment_orders o where o.id=i.order_id and o.status in('failed','cancelled') and i.state='created';
update private.payment_installments i set state='pending' from private.payment_orders o where o.id=i.order_id and o.status='paid' and i.state='created';
update private.payment_installments i set state='approved' from private.payment_orders o where o.id=i.order_id and o.status='paid' and i.state='pending';
select private.ledger_post_charge(o) from private.payment_orders o where o.status='paid';

-- ---------------------------------------------------------------------------------------------
-- Conciliación interna: detecta diferencias entre órdenes, cuotas y libro. Sólo lectura (superadmin).
-- ---------------------------------------------------------------------------------------------
create function private.payment_reconcile(target_order uuid default null)
returns table(order_id uuid,issue text) language sql stable set search_path=pg_catalog as $$
 select o.id,'paid_without_ledger' from private.payment_orders o
  where o.status='paid' and (target_order is null or o.id=target_order)
   and not exists(select 1 from private.payment_ledger_entries l where l.order_id=o.id and l.entry_type='customer_charge')
 union all
 select o.id,'paid_installment_not_approved' from private.payment_orders o join private.payment_installments i on i.order_id=o.id
  where o.status='paid' and i.state in('created','pending','failed') and (target_order is null or o.id=target_order)
 union all
 select o.id,'installments_do_not_sum_to_total' from private.payment_orders o
  where (target_order is null or o.id=target_order)
   and (select coalesce(sum(i.amount_clp),0) from private.payment_installments i where i.order_id=o.id)<>o.total_clp
 union all
 select l.order_id,'unbalanced_journal' from private.payment_ledger_entries l
  where (target_order is null or l.order_id=target_order)
  group by l.order_id,l.journal_id having sum(case l.direction when 'debit' then l.amount_clp else -l.amount_clp end)<>0
 union all
 select o.id,'technician_payable_differs_from_quote_amount' from private.payment_orders o
  where o.status='paid' and (target_order is null or o.id=target_order)
   and coalesce((select sum(case l.direction when 'credit' then l.amount_clp else -l.amount_clp end) from private.payment_ledger_entries l
     where l.order_id=o.id and l.account='technician_payable'),0)<>o.professional_amount_clp
   and not exists(select 1 from private.payment_ledger_entries l where l.order_id=o.id and l.entry_type='reversal');
$$;

create function public.admin_payment_reconciliation()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
begin
 perform private.require_superadmin();
 return jsonb_build_object('environment','sandbox','issues',coalesce((select jsonb_agg(jsonb_build_object('order_id',r.order_id,'issue',r.issue)) from private.payment_reconcile() r),'[]'),
  'orders',(select count(*) from private.payment_orders),'ledger_entries',(select count(*) from private.payment_ledger_entries));
end; $$;

revoke all on function private.installment_transition_allowed(text,text),private.guard_installment(),private.ledger_append_only(),
 private.ledger_line(uuid,private.payment_orders,uuid,uuid,text,text,text,bigint,text),private.ledger_post_charge(private.payment_orders),private.ledger_reverse_journal(uuid,text),
 private.payment_order_track_insert(),private.payment_order_track_update(),private.payment_reconcile(uuid),public.admin_payment_reconciliation() from public,anon,authenticated,service_role;
grant execute on function public.admin_payment_reconciliation() to authenticated;

commit;
