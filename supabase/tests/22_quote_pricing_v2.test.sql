begin;
create extension if not exists pgtap with schema extensions;
set search_path = extensions, public, pg_temp;
select plan(18);

-- 1. defaults keep the current behaviour until a superadmin publishes a labor-based version
select is((select commission_base from private.payment_pricing_policies where version=1),'total','policy v1 keeps the total base');
select is((select vat_basis_points from private.payment_pricing_policies where version=1),1900,'policy v1 carries a configurable 19 % VAT (informative until published)');
select throws_ok($$insert into private.payment_pricing_policies(version,fee_basis_points,reason,commission_base)values(95,500,'base inválida de prueba','otra')$$,'23514',null,'an unknown commission base is rejected');
select throws_ok($$insert into private.payment_pricing_policies(version,fee_basis_points,reason,vat_basis_points)values(96,500,'iva inválido de prueba',6000)$$,'23514',null,'a VAT above 50 % is rejected');

-- 2. fixtures (rolled back)
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)values
 ('97000000-0000-4000-8000-000000000001','s22-customer@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Customer","phone":"+56912345678","terms_accepted":true}'),
 ('97000000-0000-4000-8000-000000000002','s22-tech@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Technician","phone":"+56912345678","terms_accepted":true,"account_type":"technician"}'),
 ('97000000-0000-4000-8000-000000000005','s22-superadmin@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Superadmin","phone":"+56912345678","terms_accepted":true}');
update public.profiles set role='superadmin' where id='97000000-0000-4000-8000-000000000005';
insert into auth.sessions(id,user_id,created_at,updated_at)select id,id,now(),now() from auth.users where id::text like '97000000-0000-4000-8000-00000000000%';
create function pg_temp.as_user(n integer) returns text language sql as $$
 select set_config('request.jwt.claims',format('{"sub":"97000000-0000-4000-8000-00000000000%s","session_id":"97000000-0000-4000-8000-00000000000%s","role":"authenticated"}',n,n),true)
$$;
select pg_temp.as_user(1);
create temporary table s22_requests(n integer, id uuid);
insert into s22_requests select 1,(public.marketplace_create_request('97000000-0000-4000-8000-000000000010','{"categoryId":"gasfiteria","title":"Trabajo sintético pgTAP S22 uno","description":"Solicitud sintética para verificar la comisión sobre mano de obra","locationLabel":"Ñuñoa","address":"Dirección sintética privada"}'::jsonb)->>'id')::uuid;
update public.service_requests set created_at=now()-interval '3 days' where customer_id='97000000-0000-4000-8000-000000000001';
insert into s22_requests select 2,(public.marketplace_create_request('97000000-0000-4000-8000-000000000020','{"categoryId":"gasfiteria","title":"Trabajo sintético pgTAP S22 dos","description":"Segunda solicitud sintética sin desglose de mano de obra","locationLabel":"Ñuñoa","address":"Dirección sintética privada"}'::jsonb)->>'id')::uuid;
insert into public.quotes(id,service_request_id,technician_id,labor_clp,materials_clp,diagnostic_clp,diagnostic_visit,description,estimated_duration,available_date,expires_at,status)
 select (case n when 1 then '97000000-0000-4000-8000-000000000011' else '97000000-0000-4000-8000-000000000021' end)::uuid,id,'97000000-0000-4000-8000-000000000002',
  (case n when 1 then 50000 else 100000 end),(case n when 1 then 40000 else 0 end),(case n when 1 then 10000 else 0 end),(case n when 1 then true else false end),'Trabajo sintético para regresión SQL','2 horas',now()+interval '2 days',now()+interval '3 days','accepted' from s22_requests;
insert into public.jobs(id,service_request_id,quote_id,customer_id,technician_id,snapshot)
 select (case n when 1 then '97000000-0000-4000-8000-000000000012' else '97000000-0000-4000-8000-000000000022' end)::uuid,id,
  (case n when 1 then '97000000-0000-4000-8000-000000000011' else '97000000-0000-4000-8000-000000000021' end)::uuid,
  '97000000-0000-4000-8000-000000000001','97000000-0000-4000-8000-000000000002',
  (case n when 1 then '{"priceClp":100000,"laborClp":50000,"materialsClp":40000,"diagnosticClp":10000,"currency":"CLP"}' else '{"priceClp":100000,"currency":"CLP"}' end)::jsonb from s22_requests;
select pg_temp.as_user(5);
set local role authenticated;
select lives_ok($$select public.payment_sandbox_account_set('97000000-0000-4000-8000-000000000001',true,'Cuenta sintética de la prueba pgTAP S22')$$,'fixture: customer authorized for Sandbox');
reset role;

-- 3. only a superadmin changes the tax treatment; it creates a NEW version and keeps the rest of the rule
select pg_temp.as_user(1);
set local role authenticated;
select throws_ok($$select public.payment_policy_set_tax(1,'services',1900,'Un cliente no puede cambiar la base')$$,'42501',null,'a customer cannot change the tax treatment');
reset role;
select pg_temp.as_user(5);
set local role authenticated;
select throws_ok($$select public.payment_policy_set_tax(1,'otra',1900,'Base desconocida de prueba')$$,'22023',null,'an unknown base is refused');
select throws_ok($$select public.payment_policy_set_tax(9,'services',1900,'Versión desactualizada de prueba')$$,'PT409',null,'a stale version is refused');
select is((select public.payment_policy_set_tax(1,'services',1900,'Comisión sobre servicios del técnico, IVA incluido')->>'version'),'2','a superadmin publishes version 2 with the labor base');
-- a later publication must carry the tax treatment forward instead of resetting it to the default
select is((select public.payment_policy_publish(2,1000,'[]',0,null,10000,0,null,'Comisión del 10 % sobre mano de obra')->>'version'),'3','version 3 is published');
reset role;
select is((select commission_base||':'||vat_basis_points from private.payment_pricing_policies where version=3),'services:1900','publishing keeps the services base and the VAT');

-- 4. the order freezes base, components and the VAT split (ejemplo del plan: 60.000 de mano de obra + 40.000 de materiales, 10 %)
select pg_temp.as_user(1);
set local role authenticated;
select is((public.payment_prepare('97000000-0000-4000-8000-000000000012',null,3,true,'97000000-0000-4000-8000-0000000000a1',106000))->>'total_clp','106000','the customer pays Q + commission on labor only: 100.000 + 6.000');
select throws_ok($$select public.payment_prepare('97000000-0000-4000-8000-000000000022',null,3,true,'97000000-0000-4000-8000-0000000000a2')$$,'PT409',null,'a contract without a labor breakdown cannot be charged under the labor base');
reset role;
select is((select fee_base_kind||':'||fee_base_clp||':'||labor_clp||':'||materials_clp||':'||platform_fee_clp from private.payment_orders where job_id='97000000-0000-4000-8000-000000000012'),'services:60000:50000:40000:6000','the order froze the services base (labor + diagnostic visit) and the components');
select is((select fee_net_clp||':'||fee_vat_clp||':'||fee_vat_bp from private.payment_orders where job_id='97000000-0000-4000-8000-000000000012'),'5042:958:1900','commission is split into net and VAT without adding VAT twice');
select is((select professional_amount_clp from private.payment_orders where job_id='97000000-0000-4000-8000-000000000012'),100000::bigint,'the technician amount Q is not reduced by the commission');
select throws_ok($$update private.payment_orders set fee_base_clp=100000 where job_id='97000000-0000-4000-8000-000000000012'$$,'PT409',null,'the frozen base cannot be edited');
select throws_ok($$insert into private.job_extra_charges(job_id,proposed_by,operation_id,concept,amount_clp,labor_clp,materials_clp)values('97000000-0000-4000-8000-000000000012','97000000-0000-4000-8000-000000000002',gen_random_uuid(),'Adicional con desglose incoherente',5000,3000,3000)$$,'23514',null,'an extra whose split does not add up is rejected');
select * from finish();
rollback;
