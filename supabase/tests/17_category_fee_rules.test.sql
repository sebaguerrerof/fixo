begin;
create extension if not exists pgtap with schema extensions;
set search_path = extensions, public, pg_temp;
select plan(35);

-- ------------------------------------------------------------------ 1. arithmetic (integer CLP, half up)
select is(private.payment_fee_rule_clp(25000,500,0,null,0,10000),1250::bigint,'old rule (5 %, no min/max/discount) is unchanged');
select is(private.payment_fee_rule_clp(28000,1200,2990,25000,0,2500),3360::bigint,'gasfitería 12 % of 28.000 = 3.360');
select is(private.payment_fee_rule_clp(28000,1200,2990,25000,5000,2500),2990::bigint,'launch discount cannot go below the minimum (min wins)');
select is(private.payment_fee_rule_clp(45000,1500,2990,25000,5000,2500),3375::bigint,'cerrajería with 50 % launch discount = 3.375');
select is(private.payment_fee_rule_clp(1000,1200,2990,25000,0,2500),250::bigint,'a tiny job never pays more than 25 % of its amount');
select is(private.payment_fee_rule_clp(400000,1000,2990,25000,0,2500),25000::bigint,'the maximum fee caps big jobs');
select is(private.payment_fee_rule_clp(15,5000,0,null,0,10000),8::bigint,'rounds half up');

-- ------------------------------------------------------------------ 2. constraints
select throws_ok($$insert into private.payment_pricing_policies(version,fee_basis_points,reason,min_fee_clp,max_fee_clp)values(90,500,'regla inválida',5000,100)$$,'23514',null,'max fee below min fee is rejected');
select throws_ok($$insert into private.payment_pricing_policies(version,fee_basis_points,reason,launch_discount_bp)values(91,500,'descuento sin fecha',5000)$$,'23514',null,'a launch discount needs an end date');
select is((select min_fee_clp from private.payment_pricing_policies where version=1),0,'policy v1 keeps neutral rules (no minimum)');

-- ------------------------------------------------------------------ 3. fixtures (rolled back)
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)values
 ('96000000-0000-4000-8000-000000000001','s17-customer@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Customer","phone":"+56912345678","terms_accepted":true}'),
 ('96000000-0000-4000-8000-000000000002','s17-tech@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Technician","phone":"+56912345678","terms_accepted":true,"account_type":"technician"}'),
 ('96000000-0000-4000-8000-000000000005','s17-superadmin@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Superadmin","phone":"+56912345678","terms_accepted":true}');
update public.profiles set role='superadmin' where id='96000000-0000-4000-8000-000000000005';
insert into auth.sessions(id,user_id,created_at,updated_at)select id,id,now(),now() from auth.users where id::text like '96000000-0000-4000-8000-00000000000%';
create function pg_temp.as_user(n integer) returns text language sql as $$
 select set_config('request.jwt.claims',format('{"sub":"96000000-0000-4000-8000-00000000000%s","session_id":"96000000-0000-4000-8000-00000000000%s","role":"authenticated"}',n,n),true)
$$;
select pg_temp.as_user(1);
create temporary table s17_requests(n integer, cat text, id uuid);
insert into s17_requests select 1,'gasfiteria',(public.marketplace_create_request('96000000-0000-4000-8000-000000000010','{"categoryId":"gasfiteria","title":"Trabajo sintético pgTAP S17 uno","description":"Solicitud sintética para verificar tarifas por rubro","locationLabel":"Ñuñoa","address":"Dirección sintética privada"}')->>'id')::uuid;
update public.service_requests set created_at=now()-interval '3 days' where customer_id='96000000-0000-4000-8000-000000000001';
insert into s17_requests select 2,'jardineria',(public.marketplace_create_request('96000000-0000-4000-8000-000000000020','{"categoryId":"jardineria","title":"Trabajo sintético pgTAP S17 dos","description":"Segunda solicitud sintética para verificar tarifas por rubro","locationLabel":"Ñuñoa","address":"Dirección sintética privada"}')->>'id')::uuid;
insert into public.quotes(id,service_request_id,technician_id,labor_clp,description,estimated_duration,available_date,expires_at,status)
 select (case n when 1 then '96000000-0000-4000-8000-000000000011' else '96000000-0000-4000-8000-000000000021' end)::uuid,id,'96000000-0000-4000-8000-000000000002',28000,'Trabajo sintético para regresión SQL','2 horas',now()+interval '2 days',now()+interval '3 days','accepted' from s17_requests;
insert into public.jobs(id,service_request_id,quote_id,customer_id,technician_id,snapshot)
 select (case n when 1 then '96000000-0000-4000-8000-000000000012' else '96000000-0000-4000-8000-000000000022' end)::uuid,id,
  (case n when 1 then '96000000-0000-4000-8000-000000000011' else '96000000-0000-4000-8000-000000000021' end)::uuid,
  '96000000-0000-4000-8000-000000000001','96000000-0000-4000-8000-000000000002','{"priceClp":28000,"currency":"CLP"}'::jsonb from s17_requests;
select pg_temp.as_user(5);
set local role authenticated;
select lives_ok($$select public.payment_sandbox_account_set('96000000-0000-4000-8000-000000000001',true,'Cuenta sintética de la prueba pgTAP S17')$$,'fixture: customer authorized for Sandbox');
reset role;

-- ------------------------------------------------------------------ 4. publication (superadmin only, atomic, validated)
select pg_temp.as_user(1);
set local role authenticated;
select throws_ok($$select public.payment_policy_publish(1,1000,'[]',2990,25000,2500,0,null,'Un cliente no puede publicar')$$,'42501',null,'a customer cannot publish a fee policy');
select throws_ok($$select public.admin_payment_fee_schedule()$$,'42501',null,'a customer cannot read the admin schedule');
reset role;
select pg_temp.as_user(5);
set local role authenticated;
select throws_ok($$select public.payment_policy_publish(1,1000,'[{"category_id":"no_existe","basis_points":500}]',2990,25000,2500,0,null,'Rubro inexistente')$$,'22023',null,'an unknown rubro is rejected');
select throws_ok($$select public.payment_policy_publish(1,1000,'[{"category_id":"gasfiteria","basis_points":500},{"category_id":"gasfiteria","basis_points":600}]',2990,25000,2500,0,null,'Rubro repetido')$$,'22023',null,'a repeated rubro is rejected');
select throws_ok($$select public.payment_policy_publish(1,1000,'[]',2990,25000,2500,5000,now()-interval '1 day','Descuento vencido')$$,'22023',null,'a launch discount needs a future end date');
select throws_ok($$select public.payment_policy_publish(1,1000,'[]',2990,25000,2500,0,null,'corto')$$,'22023',null,'the reason is mandatory');
select throws_ok($$select public.payment_policy_publish(7,1000,'[]',2990,25000,2500,0,null,'Versión desactualizada')$$,'PT409',null,'a stale version is refused');
select is((select public.payment_policy_publish(1,1000,'[{"category_id":"gasfiteria","basis_points":1200},{"category_id":"jardineria","basis_points":800}]',2990,25000,2500,5000,now()+interval '90 days','Tarifas por rubro de lanzamiento')->>'version'),'2','a superadmin publishes version 2');
select is((select jsonb_array_length(public.admin_payment_fee_schedule()->'category_fees')),2,'the schedule lists the two rubro fees');
reset role;

-- ------------------------------------------------------------------ 5. orders freeze the rule of the job's rubro
select pg_temp.as_user(1);
set local role authenticated;
select throws_ok($$select public.payment_prepare('96000000-0000-4000-8000-000000000012',null,2,true,'96000000-0000-4000-8000-0000000000a1',29000)$$,'PT409',null,'a total different from what the customer saw is refused');
select is((public.payment_prepare('96000000-0000-4000-8000-000000000012',null,2,true,'96000000-0000-4000-8000-0000000000a1',30990))->>'total_clp','30990','gasfitería 28.000: 12 % with 50 % launch gives 1.680, the minimum lifts it to 2.990, total 30.990');
select is((public.payment_prepare('96000000-0000-4000-8000-000000000022',null,2,true,'96000000-0000-4000-8000-0000000000a2'))->>'platform_fee_clp','2990','jardinería 28.000: 8 % discounted is below the minimum, fee 2.990');
select public.job_payments('96000000-0000-4000-8000-000000000012') as customer_view \gset
select is((:'customer_view'::jsonb)->'policy'->'fee_terms'->>'basis_points','1200','the customer sees the rubro percentage');
reset role;
select is((select fee_category_id||':'||fee_basis_points||':'||fee_min_clp||':'||fee_discount_bp||':'||fee_share_cap_bp from private.payment_orders where job_id='96000000-0000-4000-8000-000000000012'),'gasfiteria:1200:2990:5000:2500','the order froze category, percentage, minimum, discount and ceiling');
select is((select fee_basis_points from private.payment_orders where job_id='96000000-0000-4000-8000-000000000022'),800,'the second job froze its own rubro percentage');
select throws_ok($$update private.payment_orders set fee_min_clp=0 where job_id='96000000-0000-4000-8000-000000000012'$$,'PT409',null,'the frozen rule cannot be edited');
select pg_temp.as_user(2);
set local role authenticated;
select public.job_payments('96000000-0000-4000-8000-000000000012') as tech_view \gset
select is((:'tech_view'::jsonb)->'policy'->>'fee_basis_points',null,'the technician receives no percentage');
select is((:'tech_view'::jsonb)->'policy'->'fee_terms','null'::jsonb,'the technician receives no rule');
select is((:'tech_view'::jsonb)->'orders'->0->>'total_clp',null,'the technician receives no customer total');
select is((:'tech_view'::jsonb)->'orders'->0->>'professional_amount_clp','28000','the technician sees the full agreed amount');
reset role;

-- ------------------------------------------------------------------ 6. a global change keeps the rules
select pg_temp.as_user(5);
set local role authenticated;
select lives_ok($$select public.payment_policy_set(2,900,'Cambio global conserva reglas por rubro')$$,'a global change is accepted');
reset role;
select is((select count(*)::int from private.payment_category_fees where policy_version=3),2,'the new version keeps the rubro fees');
select is((select min_fee_clp from private.payment_pricing_policies where version=3),2990,'the new version keeps the minimum');

select throws_ok($$update private.payment_category_fees set fee_basis_points=0 where policy_version=2$$,'PT409',null,'category fees are append-only');
select * from finish();
rollback;
