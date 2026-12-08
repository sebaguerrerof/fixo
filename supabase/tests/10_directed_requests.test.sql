-- Directed quote requests: only the invited technician sees the request until the customer opens it. Every write rolls back.
begin;
set local search_path=public,extensions;
create extension if not exists pgtap with schema extensions;
select plan(22);

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 ('4a000000-0000-4000-8000-000000000001','dir-customer@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Customer","phone":"+56912345678","terms_accepted":true}'),
 ('4a000000-0000-4000-8000-000000000002','dir-invited@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Invited","phone":"+56912345678","terms_accepted":true,"account_type":"technician","category_ids":["electricidad"]}'),
 ('4a000000-0000-4000-8000-000000000003','dir-other@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Other","phone":"+56912345678","terms_accepted":true,"account_type":"technician","category_ids":["electricidad"]}'),
 ('4a000000-0000-4000-8000-000000000004','dir-stranger@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Stranger","phone":"+56912345678","terms_accepted":true}');
insert into auth.sessions(id,user_id,created_at,updated_at) select id,id,now(),now() from auth.users where id::text like '4a000000-0000-4000-8000-00000000000%';
create function pg_temp.as_user(n integer) returns text language sql as $$
 select set_config('request.jwt.claims',format('{"sub":"4a000000-0000-4000-8000-00000000000%s","session_id":"4a000000-0000-4000-8000-00000000000%s","role":"authenticated"}',n,n),true)
$$;

-- Publish both technicians (privileged fixtures, as in 08): approved application, requirements met, coverage in Ñuñoa.
insert into private.category_requirements(category_id,requirement_key,version,kind,required,document_type,description,created_by)
 values('electricidad','pgtap-directed',1,'internal',true,'identity','Synthetic SQL requirement','4a000000-0000-4000-8000-000000000002');
update public.technician_profiles set coverage_areas=array['Ñuñoa'],city='Santiago',headline='Electricista sintético',bio='Perfil sintético para pruebas de solicitudes dirigidas'
 where user_id in ('4a000000-0000-4000-8000-000000000002','4a000000-0000-4000-8000-000000000003');
update private.technician_applications set primary_category='electricidad',consent_at=now(),state='approved',
 requirement_snapshot=array(select id from private.category_requirements where category_id='electricidad' and active order by id)
 where technician_id in ('4a000000-0000-4000-8000-000000000002','4a000000-0000-4000-8000-000000000003');
insert into public.technician_documents(technician_id,document_type,storage_path,requirement_id,status,inspection_status)
 select t,r.document_type,t||'/'||r.id||'.pdf',r.id,'approved','clean'
 from private.category_requirements r cross join unnest(array['4a000000-0000-4000-8000-000000000002','4a000000-0000-4000-8000-000000000003']::uuid[]) t
 where r.category_id='electricidad' and r.active and r.required;
update private.technician_applications set approved_fingerprint=private.professional_fingerprint(technician_id)
 where technician_id in ('4a000000-0000-4000-8000-000000000002','4a000000-0000-4000-8000-000000000003');
update public.technician_profiles set status='active' where user_id in ('4a000000-0000-4000-8000-000000000002','4a000000-0000-4000-8000-000000000003');
select ok(private.public_technician('4a000000-0000-4000-8000-000000000002') and private.public_technician('4a000000-0000-4000-8000-000000000003'),'fixture: both technicians are published');
select set_config('t.slug',(select slug from public.technician_profiles where user_id='4a000000-0000-4000-8000-000000000002'),true);

create function pg_temp.payload(title text, commune text) returns jsonb language sql as $$
 select jsonb_build_object('categoryId','electricidad','title',title,'description','Solicitud sintética para probar la invitación directa','locationLabel',commune,'address','Dirección sintética')
$$;

select pg_temp.as_user(1);
set local role authenticated;
select set_config('t.request',(public.marketplace_create_directed_request('4a000000-0000-4000-8000-0000000000a1',pg_temp.payload('Revisión sintética dirigida','Ñuñoa'),current_setting('t.slug'))->>'id'),true);
select is((public.marketplace_create_directed_request('4a000000-0000-4000-8000-0000000000a1',pg_temp.payload('Revisión sintética dirigida','Ñuñoa'),current_setting('t.slug'))->>'id'),current_setting('t.request'),'repeating the operation returns the same request');
select throws_ok($$select public.marketplace_create_directed_request('4a000000-0000-4000-8000-0000000000a2',pg_temp.payload('Revisión fuera de cobertura','Arica'),current_setting('t.slug'))$$,'22023',null,'a technician who does not cover the commune cannot be invited');
select throws_ok($$select public.marketplace_create_directed_request('4a000000-0000-4000-8000-0000000000a3',pg_temp.payload('Revisión técnico inexistente','Ñuñoa'),'no-existe')$$,'22023',null,'an unknown technician cannot be invited');
select throws_ok($$select public.marketplace_open_request(current_setting('t.request')::uuid)$$,'PT409',null,'the customer cannot open it before the technician declines or the window ends');
select is(public.marketplace_invitation(current_setting('t.request')::uuid)->>'canOpen','false','the customer sees the invitation and that it cannot be opened yet');
reset role;
select is((select count(*)::int from public.service_requests where title in ('Revisión fuera de cobertura','Revisión técnico inexistente')),0,'a rejected invitation leaves no request behind');
select is((select count(*)::int from private.service_request_invitations where request_id=current_setting('t.request')::uuid),1,'exactly one invitation exists');
select is((select count(*)::int from private.marketplace_events where request_id=current_setting('t.request')::uuid and action='request_directed'),1,'the direction is recorded once');
select ok(private.marketplace_eligible(current_setting('t.request')::uuid,'4a000000-0000-4000-8000-000000000002'),'the invited technician sees the request');
select ok(not private.marketplace_eligible(current_setting('t.request')::uuid,'4a000000-0000-4000-8000-000000000003'),'another technician of the trade does not');

select pg_temp.as_user(3);
set local role authenticated;
select is(public.marketplace_invitation(current_setting('t.request')::uuid),null,'another technician cannot read the invitation');
select throws_ok($$select public.marketplace_decline_invitation(current_setting('t.request')::uuid,'No me corresponde')$$,'PT409',null,'another technician cannot decline it');
reset role;
select pg_temp.as_user(2);
set local role authenticated;
select is(jsonb_array_length(public.marketplace_my_invitations()),1,'the invited technician has one pending invitation');
select lives_ok($$select public.marketplace_decline_invitation(current_setting('t.request')::uuid,'Sin disponibilidad esta semana')$$,'the invited technician declines');
select is(jsonb_array_length(public.marketplace_my_invitations()),0,'a declined invitation is no longer pending');
reset role;
select ok(not private.marketplace_eligible(current_setting('t.request')::uuid,'4a000000-0000-4000-8000-000000000002'),'after declining, the technician no longer sees it');

select pg_temp.as_user(1);
set local role authenticated;
select is(public.marketplace_invitation(current_setting('t.request')::uuid)->>'declineReason','Sin disponibilidad esta semana','the customer sees why it was declined');
select lives_ok($$select public.marketplace_open_request(current_setting('t.request')::uuid)$$,'after the decline the customer opens it to the trade');
reset role;
select ok(private.marketplace_eligible(current_setting('t.request')::uuid,'4a000000-0000-4000-8000-000000000003'),'once opened, the rest of the trade sees it');

-- Expiry path and quote mark.
select pg_temp.as_user(1);
set local role authenticated;
select set_config('t.second',(public.marketplace_create_directed_request('4a000000-0000-4000-8000-0000000000b1',pg_temp.payload('Segunda revisión sintética','Ñuñoa'),current_setting('t.slug'))->>'id'),true);
reset role;
update private.service_request_invitations set expires_at=now()-interval '1 minute',invited_at=now()-interval '25 hours' where request_id=current_setting('t.second')::uuid;
select pg_temp.as_user(1);
set local role authenticated;
select is(public.marketplace_invitation(current_setting('t.second')::uuid)->>'canOpen','true','after 24 hours without an answer the customer can open it');
reset role;
insert into public.quotes(service_request_id,technician_id,labor_clp,description,estimated_duration,available_date,expires_at,status)
 values(current_setting('t.second')::uuid,'4a000000-0000-4000-8000-000000000002',30000,'Propuesta sintética para la invitación','2 horas',now()+interval '2 days',now()+interval '3 days','submitted');
select ok((select quoted_at is not null from private.service_request_invitations where request_id=current_setting('t.second')::uuid),'a submitted quote from the invited technician marks the invitation as answered');

select * from finish();
rollback;
