-- Administration metrics: read-only, administrators only, synthetic traffic excluded by default. Deltas against a baseline, so
-- existing local data does not matter. Every write rolls back.
begin;
set local search_path=public,extensions;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 ('4c000000-0000-4000-8000-000000000001','metrics-customer@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Customer","phone":"+56912345678","terms_accepted":true}'),
 ('4c000000-0000-4000-8000-000000000002','metrics-tech@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Technician","phone":"+56912345678","terms_accepted":true,"account_type":"technician"}'),
 ('4c000000-0000-4000-8000-000000000003','metrics-moderator@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Moderator","phone":"+56912345678","terms_accepted":true}');
update public.profiles set role='moderator' where id='4c000000-0000-4000-8000-000000000003';
insert into auth.sessions(id,user_id,created_at,updated_at) select id,id,now(),now() from auth.users where id::text like '4c000000-0000-4000-8000-00000000000%';
create function pg_temp.as_user(n integer) returns text language sql as $$
 select set_config('request.jwt.claims',format('{"sub":"4c000000-0000-4000-8000-00000000000%s","session_id":"4c000000-0000-4000-8000-00000000000%s","role":"authenticated"}',n,n),true)
$$;
create function pg_temp.metrics(exclude boolean) returns jsonb language plpgsql as $$
declare result jsonb;
begin
 perform pg_temp.as_user(3);
 set local role authenticated;
 result := public.admin_marketplace_metrics(30,'jardineria',exclude);
 reset role;
 return result;
end; $$;

select is(private.metric_hours(array[3600,7200,10800]::double precision[]),'{"n": 3, "p90": 2.8, "median": 2.0}'::jsonb,'median and p90 are reported in hours');
select is(private.metric_hours(null)->>'n','0','no durations, no figures');
select ok(not has_function_privilege('anon','public.admin_marketplace_metrics(integer,text,boolean)','EXECUTE'),'visitors cannot read metrics');

select set_config('t.base',pg_temp.metrics(false)::text,true);
select set_config('t.base_real',pg_temp.metrics(true)::text,true);

-- One synthetic request with a quote, accepted, completed and rated (2 hours to the first quote).
select pg_temp.as_user(1);
select set_config('t.request',(public.marketplace_create_request('4c000000-0000-4000-8000-0000000000a1',jsonb_build_object('categoryId','jardineria','title','Poda sintética para métricas','description','Solicitud sintética para probar las métricas','locationLabel','Ñuñoa','address','Dirección sintética'))->>'id'),true);
update public.service_requests set created_at=now()-interval '3 hours' where id=current_setting('t.request')::uuid;
insert into private.marketplace_events(request_id,actor_id,action,created_at) values(current_setting('t.request')::uuid,'4c000000-0000-4000-8000-000000000002','quote_submitted',now()-interval '1 hour');
insert into public.quotes(id,service_request_id,technician_id,labor_clp,description,estimated_duration,available_date,expires_at,status)
 values('4c000000-0000-4000-8000-0000000000b1',current_setting('t.request')::uuid,'4c000000-0000-4000-8000-000000000002',25000,'Trabajo sintético para regresión SQL','2 horas',now()+interval '2 days',now()+interval '3 days','accepted');
insert into public.jobs(id,service_request_id,quote_id,customer_id,technician_id,snapshot)
 values('4c000000-0000-4000-8000-0000000000c1',current_setting('t.request')::uuid,'4c000000-0000-4000-8000-0000000000b1','4c000000-0000-4000-8000-000000000001','4c000000-0000-4000-8000-000000000002','{"priceClp":25000,"currency":"CLP"}'::jsonb);
update public.jobs set status='completed',revision=revision+1 where id='4c000000-0000-4000-8000-0000000000c1';
insert into private.job_reviews(job_id,technician_id,customer_id,stars) values('4c000000-0000-4000-8000-0000000000c1','4c000000-0000-4000-8000-000000000002','4c000000-0000-4000-8000-000000000001',5);

select set_config('t.after',pg_temp.metrics(false)::text,true);
create function pg_temp.delta(path text) returns int language sql as $$
 select (current_setting('t.after')::jsonb #>> string_to_array(path,','))::int - (current_setting('t.base')::jsonb #>> string_to_array(path,','))::int
$$;
select is(pg_temp.delta('funnel,published'),1,'the request is counted as published');
select is(pg_temp.delta('funnel,withQuote'),1,'and as having a quote');
select is(pg_temp.delta('funnel,accepted'),1,'and as accepted');
select is(pg_temp.delta('funnel,completed'),1,'and as completed');
select is(pg_temp.delta('funnel,rated'),1,'and as rated');
select is(pg_temp.delta('funnel,paid'),0,'without a verified payment it is not counted as paid');
select ok((current_setting('t.after')::jsonb #>> '{timesHours,publishToFirstQuote,n}')::int>=1,'publication to first quote has a measurement');
select is(pg_temp.metrics(true)->'funnel',current_setting('t.base_real')::jsonb->'funnel','synthetic accounts are excluded by default');

select pg_temp.as_user(1);
set local role authenticated;
select throws_ok($$select public.admin_marketplace_metrics(30,null,true)$$,'42501',null,'a customer cannot read metrics');
reset role;
select pg_temp.as_user(3);
set local role authenticated;
select throws_ok($$select public.admin_marketplace_metrics(15,null,true)$$,'22023',null,'only 7, 30 or 90 days');
select is(public.admin_marketplace_metrics(7,null,true)->>'periodDays','7','a moderator reads the metrics');
reset role;

select * from finish();
rollback;
