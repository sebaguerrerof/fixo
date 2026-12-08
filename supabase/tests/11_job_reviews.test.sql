-- Job reviews: one immutable rating per completed job by its customer; hiding is the only change; public metrics follow. Every write rolls back.
begin;
set local search_path=public,extensions;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 ('4b000000-0000-4000-8000-000000000001','rev-customer@local.invalid',now(),'{"first_name":"Camila","last_name":"Sintética","phone":"+56912345678","terms_accepted":true}'),
 ('4b000000-0000-4000-8000-000000000002','rev-tech@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Technician","phone":"+56912345678","terms_accepted":true,"account_type":"technician","category_ids":["electricidad"]}'),
 ('4b000000-0000-4000-8000-000000000003','rev-other@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Other","phone":"+56912345678","terms_accepted":true}'),
 ('4b000000-0000-4000-8000-000000000004','rev-moderator@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Moderator","phone":"+56912345678","terms_accepted":true}');
update public.profiles set role='moderator' where id='4b000000-0000-4000-8000-000000000004';
insert into auth.sessions(id,user_id,created_at,updated_at) select id,id,now(),now() from auth.users where id::text like '4b000000-0000-4000-8000-00000000000%';
create function pg_temp.as_user(n integer) returns text language sql as $$
 select set_config('request.jwt.claims',format('{"sub":"4b000000-0000-4000-8000-00000000000%s","session_id":"4b000000-0000-4000-8000-00000000000%s","role":"authenticated"}',n,n),true)
$$;

-- Publish the technician (privileged fixture, as in 10).
insert into private.category_requirements(category_id,requirement_key,version,kind,required,document_type,description,created_by)
 values('electricidad','pgtap-reviews',1,'internal',true,'identity','Synthetic SQL requirement','4b000000-0000-4000-8000-000000000002');
update public.technician_profiles set coverage_areas=array['Ñuñoa'],city='Santiago',headline='Electricista sintético',bio='Perfil sintético para pruebas de calificaciones'
 where user_id='4b000000-0000-4000-8000-000000000002';
update private.technician_applications set primary_category='electricidad',consent_at=now(),state='approved',
 requirement_snapshot=array(select id from private.category_requirements where category_id='electricidad' and active order by id)
 where technician_id='4b000000-0000-4000-8000-000000000002';
insert into public.technician_documents(technician_id,document_type,storage_path,requirement_id,status,inspection_status)
 select '4b000000-0000-4000-8000-000000000002',r.document_type,'4b000000-0000-4000-8000-000000000002/'||r.id||'.pdf',r.id,'approved','clean'
 from private.category_requirements r where r.category_id='electricidad' and r.active and r.required;
update private.technician_applications set approved_fingerprint=private.professional_fingerprint(technician_id) where technician_id='4b000000-0000-4000-8000-000000000002';
update public.technician_profiles set status='active' where user_id='4b000000-0000-4000-8000-000000000002';
select set_config('t.slug',(select slug from public.technician_profiles where user_id='4b000000-0000-4000-8000-000000000002'),true);

create function pg_temp.make_job(n integer) returns uuid language plpgsql as $$
declare r uuid; q uuid := format('4b000000-0000-4000-8000-0000000001%s1',n)::uuid; j uuid := format('4b000000-0000-4000-8000-0000000001%s2',n)::uuid;
begin
 perform pg_temp.as_user(1);
 r := (public.marketplace_create_request(format('4b000000-0000-4000-8000-0000000001%s0',n)::uuid,jsonb_build_object('categoryId','electricidad','title','Trabajo sintético calificado '||n,'description','Solicitud sintética para probar calificaciones','locationLabel','Ñuñoa','address','Dirección sintética'))->>'id')::uuid;
 insert into public.quotes(id,service_request_id,technician_id,labor_clp,description,estimated_duration,available_date,expires_at,status)
  values(q,r,'4b000000-0000-4000-8000-000000000002',25000,'Trabajo sintético para regresión SQL','2 horas',now()+interval '2 days',now()+interval '3 days','accepted');
 insert into public.jobs(id,service_request_id,quote_id,customer_id,technician_id,snapshot)
  values(j,r,q,'4b000000-0000-4000-8000-000000000001','4b000000-0000-4000-8000-000000000002','{"priceClp":25000,"currency":"CLP"}'::jsonb);
 return j;
end; $$;
select set_config('t.done',pg_temp.make_job(1)::text,true);
select set_config('t.open',pg_temp.make_job(2)::text,true);
select set_config('t.third',pg_temp.make_job(3)::text,true);

select ok(not has_table_privilege('authenticated','private.job_reviews','SELECT') and not has_table_privilege('anon','private.job_reviews','SELECT'),'reviews have no direct grants');
select ok(has_function_privilege('anon','public.technician_public_reviews(text,integer)','EXECUTE') and not has_function_privilege('anon','public.job_submit_review(uuid,integer,text)','EXECUTE'),'anyone reads public reviews; only signed-in users write');

update public.jobs set status='completed',revision=revision+1 where id=current_setting('t.done')::uuid;
update public.jobs set status='completed',revision=revision+1 where id=current_setting('t.third')::uuid;
select is((select completed_jobs from public.technician_metrics where technician_id='4b000000-0000-4000-8000-000000000002'),2,'completing a job updates the public completed count');

select pg_temp.as_user(1);
set local role authenticated;
select throws_ok($$select public.job_submit_review(current_setting('t.open')::uuid,5,null)$$,'PT409',null,'a job that is not completed cannot be rated');
select throws_ok($$select public.job_submit_review(current_setting('t.done')::uuid,6,null)$$,'22023',null,'stars must be between 1 and 5');
select throws_ok($$select public.job_submit_review(current_setting('t.done')::uuid,5,'corto')$$,'22023',null,'a comment, when given, has at least 10 characters');
select lives_ok($$select public.job_submit_review(current_setting('t.done')::uuid,5,'Muy puntual y prolijo, lo recomiendo.')$$,'the customer rates a completed job');
select throws_ok($$select public.job_submit_review(current_setting('t.done')::uuid,1,null)$$,'PT409',null,'a job is rated only once');
select is(public.job_review(current_setting('t.done')::uuid)->>'stars','5','the customer reads their review');
reset role;

select pg_temp.as_user(3);
set local role authenticated;
select throws_ok($$select public.job_submit_review(current_setting('t.third')::uuid,1,null)$$,'42501',null,'another customer cannot rate the job');
select is(public.job_review(current_setting('t.done')::uuid),null,'another user cannot read the review through the job');
select throws_ok($$select public.admin_hide_review(current_setting('t.done')::uuid,'Contenido inapropiado reportado')$$,'42501',null,'a customer cannot hide reviews');
reset role;

select pg_temp.as_user(2);
set local role authenticated;
select throws_ok($$select public.job_submit_review(current_setting('t.third')::uuid,5,null)$$,'42501',null,'the technician cannot rate their own job');
select is(public.job_review(current_setting('t.done')::uuid)->>'comment','Muy puntual y prolijo, lo recomiendo.','the technician reads the review of their job');
reset role;

select pg_temp.as_user(1);
set local role authenticated;
select lives_ok($$select public.job_submit_review(current_setting('t.third')::uuid,4,null)$$,'a rating without comment is accepted');
reset role;
select is((select (rating,review_count) from public.technician_metrics where technician_id='4b000000-0000-4000-8000-000000000002')::text,'(4.5,2)','the public rating is the average of visible reviews');

set local role anon;
select is(jsonb_array_length(public.technician_public_reviews(current_setting('t.slug'))),2,'visitors see the technician''s reviews');
select is(public.technician_public_reviews(current_setting('t.slug'))->1->>'customerName','Camila','only the customer''s first name is shown');
select is(jsonb_array_length(public.technician_public_reviews('no-existe')),0,'an unknown technician has no reviews');
reset role;

select throws_ok($$update private.job_reviews set stars=1 where job_id=current_setting('t.done')::uuid$$,'42501',null,'a review cannot be edited, even with direct access');

select pg_temp.as_user(4);
set local role authenticated;
select throws_ok($$select public.admin_hide_review(current_setting('t.done')::uuid,'corto')$$,'22023',null,'hiding needs a reason');
select lives_ok($$select public.admin_hide_review(current_setting('t.done')::uuid,'Contenido inapropiado reportado por el técnico')$$,'a moderator hides a review with a reason');
reset role;
select is((select (rating,review_count) from public.technician_metrics where technician_id='4b000000-0000-4000-8000-000000000002')::text,'(4.0,1)','a hidden review no longer counts');
select throws_ok($$delete from private.job_reviews where job_id=current_setting('t.done')::uuid$$,'42501',null,'reviews are never deleted');

select * from finish();
rollback;
