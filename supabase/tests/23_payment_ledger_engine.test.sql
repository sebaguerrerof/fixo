begin;
create extension if not exists pgtap with schema extensions;
set search_path = extensions, public, pg_temp;
select plan(23);

-- fixtures (rolled back)
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)values
 ('98000000-0000-4000-8000-000000000001','s23-customer@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Customer","phone":"+56912345678","terms_accepted":true}'),
 ('98000000-0000-4000-8000-000000000002','s23-tech@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Technician","phone":"+56912345678","terms_accepted":true,"account_type":"technician"}'),
 ('98000000-0000-4000-8000-000000000005','s23-superadmin@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Superadmin","phone":"+56912345678","terms_accepted":true}');
update public.profiles set role='superadmin' where id='98000000-0000-4000-8000-000000000005';
insert into auth.sessions(id,user_id,created_at,updated_at)select id,id,now(),now() from auth.users where id::text like '98000000-0000-4000-8000-00000000000%';
create function pg_temp.as_user(n integer) returns text language sql as $$
 select set_config('request.jwt.claims',format('{"sub":"98000000-0000-4000-8000-00000000000%s","session_id":"98000000-0000-4000-8000-00000000000%s","role":"authenticated"}',n,n),true)
$$;
select pg_temp.as_user(1);
create temporary table s23_requests(id uuid);
insert into s23_requests select (public.marketplace_create_request('98000000-0000-4000-8000-000000000010','{"categoryId":"gasfiteria","title":"Trabajo sintético pgTAP S23","description":"Solicitud sintética para verificar el libro mayor de pagos","locationLabel":"Ñuñoa","address":"Dirección sintética privada"}'::jsonb)->>'id')::uuid;
insert into public.quotes(id,service_request_id,technician_id,labor_clp,description,estimated_duration,available_date,expires_at,status)
 select '98000000-0000-4000-8000-000000000011',id,'98000000-0000-4000-8000-000000000002',100000,'Trabajo sintético para regresión SQL','2 horas',now()+interval '2 days',now()+interval '3 days','accepted' from s23_requests;
insert into public.jobs(id,service_request_id,quote_id,customer_id,technician_id,snapshot)
 select '98000000-0000-4000-8000-000000000012',id,'98000000-0000-4000-8000-000000000011','98000000-0000-4000-8000-000000000001','98000000-0000-4000-8000-000000000002',
  '{"priceClp":100000,"currency":"CLP"}'::jsonb from s23_requests;
select pg_temp.as_user(5);
set local role authenticated;
select lives_ok($$select public.payment_sandbox_account_set('98000000-0000-4000-8000-000000000001',true,'Cuenta sintética de la prueba pgTAP S23')$$,'fixture: customer authorized for Sandbox');
reset role;
select pg_temp.as_user(1);
set local role authenticated;
select public.payment_prepare('98000000-0000-4000-8000-000000000012',null,1,true,'98000000-0000-4000-8000-0000000000a1',105000) as prep \gset
reset role;

-- 1. the order gets one installment, not yet approved
select is((select state||':'||amount_clp from private.payment_installments where order_id=(:'prep'::jsonb->>'order_id')::uuid),'created:105000','a new order has one installment in state created');
select is((select count(*)::int from private.payment_ledger_entries),0,'nothing is posted before the payment is verified');

-- 2. verified payment: installment approved (NOT credited/available) and the charge is posted
update private.payment_orders set status='paid',paid_attempt_id=(:'prep'::jsonb->>'attempt_id')::uuid,paid_at=now(),flow_cost_clp=300 where id=(:'prep'::jsonb->>'order_id')::uuid;
select is((select state from private.payment_installments where order_id=(:'prep'::jsonb->>'order_id')::uuid),'approved','a verified payment is only "approved", never credited or available by itself');
select is((select count(*)::int from private.payment_ledger_entries where entry_type<>'provider_fee'),4,'the charge posts four lines');
select is((select sum(amount_clp)::int from private.payment_ledger_entries where account='technician_payable' and direction='credit'),100000,'the technician is owed 100% of Q');
select is((select sum(amount_clp)::int from private.payment_ledger_entries where account in('platform_revenue','vat_payable') and direction='credit'),5000,'commission net + VAT equals the final commission');
select is((select sum(amount_clp)::int from private.payment_ledger_entries where account='vat_payable'),798,'VAT is posted separately');
select is((select sum(case direction when 'debit' then amount_clp else -amount_clp end)::int from private.payment_ledger_entries),0,'the whole ledger balances (debits = credits)');
select is((select amount_clp::int from private.payment_ledger_entries where account='provider_fees'),300,'the provider fee is posted as a SoyFixo expense, not deducted from the technician');
select is((select count(*)::int from (select private.ledger_post_charge(o) from private.payment_orders o where o.id=(:'prep'::jsonb->>'order_id')::uuid) s),1,'posting again is accepted');
select is((select count(*)::int from private.payment_ledger_entries),6,'posting the same charge twice does not duplicate the ledger (idempotent)');

-- 3. ledger is append-only; reversals are compensating entries
select throws_ok($$update private.payment_ledger_entries set amount_clp=1$$,'PT409',null,'ledger entries cannot be edited');
select throws_ok($$delete from private.payment_ledger_entries$$,'PT409',null,'ledger entries cannot be deleted');
select lives_ok($$select private.ledger_reverse_journal((select journal_id from private.payment_ledger_entries where account='technician_payable' limit 1),'Reverso de prueba pgTAP S23')$$,'a journal is reversed with compensating entries');
select is((select sum(case direction when 'credit' then amount_clp else -amount_clp end)::int from private.payment_ledger_entries where account='technician_payable'),0,'after the reversal the technician payable nets to zero and the originals remain');

-- 4. valid state transitions only
select throws_ok($$update private.payment_installments set state='available'$$,'PT409',null,'approved cannot jump to available');
select lives_ok($$update private.payment_installments set state='credited'$$,'approved moves to credited with provider evidence');
select throws_ok($$update private.payment_installments set state='created'$$,'PT409',null,'a state cannot go back to created');

-- 5. reconciliation
select is((select count(*)::int from private.payment_reconcile()),0,'a consistent ledger has no reconciliation issues');
insert into private.payment_ledger_entries(journal_id,order_id,entry_type,account,direction,amount_clp,idempotency_key)
 values(gen_random_uuid(),(:'prep'::jsonb->>'order_id')::uuid,'adjustment','provider_clearing','debit',10,'stray:s23:unbalanced');
select is((select count(*)::int from private.payment_reconcile() where issue='unbalanced_journal'),1,'an unbalanced journal is detected');
select pg_temp.as_user(1);
set local role authenticated;
select throws_ok($$select public.admin_payment_reconciliation()$$,'42501',null,'a customer cannot read the reconciliation');
reset role;
select pg_temp.as_user(5);
set local role authenticated;
select is((select jsonb_array_length(public.admin_payment_reconciliation()->'issues')),1,'a superadmin reads the reconciliation with the detected issue');
reset role;
select * from finish();
rollback;
