-- Flow Sandbox opened to every customer behind an audited platform switch. SQL fixture identities only; no Flow, every write rolls back.
begin;
set local search_path=public,extensions;
create extension if not exists pgtap with schema extensions;
select plan(22);

select ok(not private.payments_sandbox_open(),'the switch starts closed');
select is(public.marketplace_public_settings(),'{"paymentsSandboxOpen": false}'::jsonb,'anyone can read whether Sandbox payments are open');
select ok(has_function_privilege('anon','public.marketplace_public_settings()','EXECUTE') and not has_function_privilege('anon','public.marketplace_set_payments_sandbox_open(boolean,text)','EXECUTE'),'anonymous visitors read the setting but cannot change it');
select ok(not has_table_privilege('authenticated','private.marketplace_settings','UPDATE') and not has_table_privilege('authenticated','private.marketplace_setting_events','SELECT'),'settings and their history have no direct grants');

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 ('49000000-0000-4000-8000-000000000001','open-customer@example.com',now(),'{"first_name":"Real","last_name":"Customer","phone":"+56912345678","terms_accepted":true}'),
 ('49000000-0000-4000-8000-000000000002','open-tech@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Technician","phone":"+56912345678","terms_accepted":true,"account_type":"technician"}'),
 ('49000000-0000-4000-8000-000000000003','open-moderator@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Moderator","phone":"+56912345678","terms_accepted":true}'),
 ('49000000-0000-4000-8000-000000000004','open-superadmin@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Superadmin","phone":"+56912345678","terms_accepted":true}');
update public.profiles set role='moderator' where id='49000000-0000-4000-8000-000000000003';
update public.profiles set role='superadmin' where id='49000000-0000-4000-8000-000000000004';
insert into auth.sessions(id,user_id,created_at,updated_at) select id,id,now(),now() from auth.users where id::text like '49000000-0000-4000-8000-00000000000%';
create function pg_temp.as_user(n integer) returns text language sql as $$
 select set_config('request.jwt.claims',format('{"sub":"49000000-0000-4000-8000-00000000000%s","session_id":"49000000-0000-4000-8000-00000000000%s","role":"authenticated"}',n,n),true)
$$;
-- Jobs: one created while closed (before), one created while open (after).
create function pg_temp.make_job(n integer) returns uuid language plpgsql as $$
declare r uuid; q uuid := format('49000000-0000-4000-8000-0000000001%s1',n)::uuid; j uuid := format('49000000-0000-4000-8000-0000000001%s2',n)::uuid;
begin
 perform pg_temp.as_user(1);
 r := (public.marketplace_create_request(format('49000000-0000-4000-8000-0000000001%s0',n)::uuid,jsonb_build_object('categoryId','jardineria','title','Trabajo sintético abierto '||n,'description','Solicitud sintética para pagos Sandbox abiertos','locationLabel','Ñuñoa','address','Dirección sintética'))->>'id')::uuid;
 insert into public.quotes(id,service_request_id,technician_id,labor_clp,description,estimated_duration,available_date,expires_at,status)
  values(q,r,'49000000-0000-4000-8000-000000000002',25000,'Trabajo sintético para regresión SQL','2 horas',now()+interval '2 days',now()+interval '3 days','accepted');
 insert into public.jobs(id,service_request_id,quote_id,customer_id,technician_id,snapshot)
  values(j,r,q,'49000000-0000-4000-8000-000000000001','49000000-0000-4000-8000-000000000002','{"priceClp":25000,"currency":"CLP"}'::jsonb);
 return j;
end; $$;
select set_config('t.before',pg_temp.make_job(1)::text,true);
select is((select mode from private.job_execution_policies where job_id=current_setting('t.before')::uuid),'disabled','a job created while closed keeps the disabled policy');

select pg_temp.as_user(1);
set local role authenticated;
select throws_ok($$select public.payment_prepare(current_setting('t.before')::uuid,null,1,true,'49000000-0000-4000-8000-0000000000c1')$$,'42501',null,'while closed a real customer cannot pay in Sandbox');
reset role;

select pg_temp.as_user(3);
set local role authenticated;
select throws_ok($$select public.marketplace_set_payments_sandbox_open(true,'Un moderador intenta abrir pagos')$$,'42501',null,'a moderator cannot open Sandbox payments');
reset role;
select pg_temp.as_user(4);
set local role authenticated;
select throws_ok($$select public.marketplace_set_payments_sandbox_open(true,'corto')$$,'22023',null,'a reason of at least 10 characters is required');
select lives_ok($$select public.marketplace_set_payments_sandbox_open(true,'Abrir Sandbox para recorrer el flujo completo')$$,'a superadmin opens Sandbox payments');
select lives_ok($$select public.marketplace_set_payments_sandbox_open(true,'Repetir no crea otro registro')$$,'setting the same value again is accepted');
reset role;
select is((select count(*)::int from private.marketplace_setting_events),1,'only real changes are recorded, with actor and reason');
select throws_ok($$delete from private.marketplace_setting_events$$,'42501',null,'the settings history is append-only');
select is(public.marketplace_public_settings()->>'paymentsSandboxOpen','true','the public setting reflects the change');

select set_config('t.after',pg_temp.make_job(2)::text,true);
select ok((select mode='payment_required' and approved_by is null from private.job_execution_policies where job_id=current_setting('t.after')::uuid),'a job created while open requires the Sandbox payment, without a manual window');
select ok(not private.payment_sandbox_account_allowed('49000000-0000-4000-8000-000000000002'),'a technician is never enabled to pay by the open switch');

select pg_temp.as_user(1);
set local role authenticated;
select is((public.job_payments(current_setting('t.after')::uuid))->>'sandbox_enabled','true','the read model tells a real customer that Sandbox payment is available');
select lives_ok($$select public.payment_prepare(current_setting('t.after')::uuid,null,1,true,'49000000-0000-4000-8000-0000000000c2')$$,'a real customer prepares the Sandbox payment');
reset role;
select ok(not private.job_execution_allowed(current_setting('t.after')::uuid),'without a verified payment the job cannot be executed');

-- Verified payment through the worker path.
select set_config('t.attempt',(select a.id::text from private.payment_attempts a join private.payment_orders o on o.id=a.order_id where o.job_id=current_setting('t.after')::uuid),true);
select set_config('t.commerce',(select commerce_order from private.payment_attempts where id=current_setting('t.attempt')::uuid),true);
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select public.payment_attempt_begin_create(current_setting('t.attempt')::uuid);
select public.payment_attempt_set_checkout(current_setting('t.attempt')::uuid,7001,'\x0102'::bytea,'test-key');
select is((public.payment_apply_observation(current_setting('t.attempt')::uuid,'open-paid',7001,current_setting('t.commerce'),2,26250,'CLP',300,null))->>'result','applied','the verified Sandbox payment is applied');
reset role;
select ok(private.job_execution_allowed(current_setting('t.after')::uuid),'with the verified payment the job can be executed');

select pg_temp.as_user(4);
set local role authenticated;
select public.marketplace_set_payments_sandbox_open(false,'Cerrar Sandbox después de la prueba');
reset role;
select ok(private.job_execution_allowed(current_setting('t.after')::uuid) and not private.payment_sandbox_account_allowed('49000000-0000-4000-8000-000000000001'),'closing stops new payments but keeps jobs already paid under it executable');
select ok(not private.job_execution_allowed(current_setting('t.before')::uuid),'the job created before opening is still governed by its own policy');

select * from finish();
rollback;
