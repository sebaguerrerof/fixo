begin;
create extension if not exists pgtap with schema extensions;
set search_path = extensions, public, pg_temp;
select plan(16);

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)values
 ('99000000-0000-4000-8000-000000000001','s24-customer@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Customer","phone":"+56912345678","terms_accepted":true}'),
 ('99000000-0000-4000-8000-000000000002','s24-tech@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Technician","phone":"+56912345678","terms_accepted":true,"account_type":"technician"}'),
 ('99000000-0000-4000-8000-000000000005','s24-superadmin@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Superadmin","phone":"+56912345678","terms_accepted":true}');
update public.profiles set role='superadmin' where id='99000000-0000-4000-8000-000000000005';
insert into auth.sessions(id,user_id,created_at,updated_at)select id,id,now(),now() from auth.users where id::text like '99000000-0000-4000-8000-00000000000%';
create function pg_temp.as_user(n integer) returns text language sql as $$
 select set_config('request.jwt.claims',format('{"sub":"99000000-0000-4000-8000-00000000000%s","session_id":"99000000-0000-4000-8000-00000000000%s","role":"authenticated"}',n,n),true)
$$;
select pg_temp.as_user(1);
create temporary table s24_requests(n integer, id uuid);
insert into s24_requests select 1,(public.marketplace_create_request('99000000-0000-4000-8000-000000000010','{"categoryId":"gasfiteria","title":"Trabajo sintético pgTAP S24 uno","description":"Solicitud sintética para verificar la rentabilidad mínima","locationLabel":"Ñuñoa","address":"Dirección sintética privada"}'::jsonb)->>'id')::uuid;
update public.service_requests set created_at=now()-interval '3 days' where customer_id='99000000-0000-4000-8000-000000000001';
insert into s24_requests select 2,(public.marketplace_create_request('99000000-0000-4000-8000-000000000020','{"categoryId":"gasfiteria","title":"Trabajo sintético pgTAP S24 dos","description":"Segunda solicitud sintética para verificar la rentabilidad mínima","locationLabel":"Ñuñoa","address":"Dirección sintética privada"}'::jsonb)->>'id')::uuid;
insert into public.quotes(id,service_request_id,technician_id,labor_clp,materials_clp,description,estimated_duration,available_date,expires_at,status)
 select (case n when 1 then '99000000-0000-4000-8000-000000000011' else '99000000-0000-4000-8000-000000000021' end)::uuid,id,'99000000-0000-4000-8000-000000000002',
  50000,50000,'Trabajo sintético para regresión SQL','2 horas',now()+interval '2 days',now()+interval '3 days','accepted' from s24_requests;
insert into public.jobs(id,service_request_id,quote_id,customer_id,technician_id,snapshot)
 select (case n when 1 then '99000000-0000-4000-8000-000000000012' else '99000000-0000-4000-8000-000000000022' end)::uuid,id,
  (case n when 1 then '99000000-0000-4000-8000-000000000011' else '99000000-0000-4000-8000-000000000021' end)::uuid,
  '99000000-0000-4000-8000-000000000001','99000000-0000-4000-8000-000000000002','{"priceClp":100000,"laborClp":50000,"materialsClp":50000,"diagnosticClp":0,"currency":"CLP"}'::jsonb from s24_requests;
select pg_temp.as_user(5);
set local role authenticated;
select lives_ok($$select public.payment_sandbox_account_set('99000000-0000-4000-8000-000000000001',true,'Cuenta sintética de la prueba pgTAP S24')$$,'fixture: customer authorized for Sandbox');
reset role;

-- 1. defaults: no cost rules and no minimum margin keep today's behaviour
select is((select min_margin_clp from private.marketplace_settings),0,'the minimum margin defaults to 0');
select is((select count(*)::int from private.payment_provider_cost_rules),0,'no provider cost rules are invented');
select pg_temp.as_user(1);
set local role authenticated;
select is((public.payment_prepare('99000000-0000-4000-8000-000000000012',null,1,true,'99000000-0000-4000-8000-0000000000a1',105000))->>'blocked',null,'without rules or minimum margin the payment is prepared as before');
reset role;

-- 2. configuration is superadmin-only and validated
select pg_temp.as_user(1);
set local role authenticated;
select throws_ok($$select public.admin_payment_cost_rule_publish('mercadopago',400,0,0,'Un cliente no puede cargar tarifas')$$,'42501',null,'a customer cannot load provider costs');
select throws_ok($$select public.marketplace_set_profitability(1000,0,'Un cliente no puede cambiar el margen')$$,'42501',null,'a customer cannot change the minimum margin');
reset role;
select pg_temp.as_user(5);
set local role authenticated;
select throws_ok($$select public.admin_payment_cost_rule_publish('otro',400,0,0,'Proveedor desconocido de prueba')$$,'22023',null,'an unknown provider is rejected');
select is((select public.admin_payment_cost_rule_publish('flow',400,0,0,'Costo de prueba pgTAP del proveedor')->>'version'),'1','a superadmin loads cost rule version 1');
select lives_ok($$select public.marketplace_set_profitability(1000,0,'Margen mínimo de prueba pgTAP S24')$$,'a superadmin sets a minimum margin');
reset role;
select is((select count(*)::int from private.marketplace_setting_events where setting='min_margin_clp'),1,'the change is audited');
select throws_ok($$update private.payment_provider_cost_rules set percent_bp=1$$,'PT409',null,'cost rule history is immutable');

-- 3. an unprofitable operation does not generate a charge, records the reason, and keeps the accepted price
-- total 105.000, net commission 4.202, estimated cost 4.200 -> margin 2 < 1.000
select pg_temp.as_user(1);
set local role authenticated;
select is((public.payment_prepare('99000000-0000-4000-8000-000000000022',null,1,true,'99000000-0000-4000-8000-0000000000a2',105000))->>'blocked','true','an operation below the minimum margin is blocked');
select public.payment_prepare('99000000-0000-4000-8000-000000000022',null,1,true,'99000000-0000-4000-8000-0000000000a3',105000);
reset role;
select is((select count(*)::int from private.payment_attempts a join private.payment_orders o on o.id=a.order_id where o.job_id='99000000-0000-4000-8000-000000000022'),0,'no payment attempt (charge) was created');
select is((select count(*)::int from private.payment_profitability_checks where status='insufficient'),1,'the block is recorded once even if the customer retries');
select is((select total_clp from private.payment_orders where job_id='99000000-0000-4000-8000-000000000022'),105000::bigint,'the price accepted by the customer is unchanged');

-- 4. the administrator sees it and can review the rules
select pg_temp.as_user(5);
set local role authenticated;
select is((select jsonb_array_length(public.admin_payment_profitability()->'blocked')),1,'the administrator sees the blocked operation');
reset role;
select * from finish();
rollback;
