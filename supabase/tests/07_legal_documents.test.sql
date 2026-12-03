-- Evidence of acceptance: only current versions, own records only, no direct access.
begin;
set local search_path=public,extensions;
create extension if not exists pgtap with schema extensions;
select plan(15);
select is((select count(*) from private.legal_documents where active),6::bigint,'one current version per document');
select ok(not has_table_privilege('authenticated','private.legal_acceptances','SELECT') and not has_table_privilege('service_role','private.legal_acceptances','UPDATE'),'evidence has no direct grants');
select ok(not has_function_privilege('anon','public.record_legal_acceptance(jsonb,text)','EXECUTE'),'anonymous users cannot record evidence');
select ok(not has_function_privilege('authenticated','public.retention_candidates()','EXECUTE') and not has_function_privilege('authenticated','public.retention_purge_document(uuid)','EXECUTE'),'retention is reserved to the service role');
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('47000000-0000-4000-8000-000000000001','legal-current@local.invalid',now(),'{"terms_accepted":true,"first_name":"Synthetic","last_name":"Current","phone":"+56912345678","legal_documents":{"terminos":"2026-12-03","privacidad":"2026-12-03","publicacion":"2026-12-03"}}'),
('47000000-0000-4000-8000-000000000002','legal-forged@local.invalid',now(),'{"terms_accepted":true,"first_name":"Synthetic","last_name":"Forged","phone":"+56912345678","legal_documents":{"terminos":"2020-01-01"}}');
select results_eq($$select document,action,source from private.legal_acceptances where user_id='47000000-0000-4000-8000-000000000001' order by document$$,
 $$values ('privacidad','authorized','signup'),('terminos','accepted','signup')$$,'sign up stores what was shown and never the publication authorization');
select is((select terms_version from private.account_details where user_id='47000000-0000-4000-8000-000000000001'),'2026-12-03','account keeps the accepted terms version');
select ok((select terms_version is null from private.account_details where user_id='47000000-0000-4000-8000-000000000002') and not exists(select 1 from private.legal_acceptances where user_id='47000000-0000-4000-8000-000000000002'),'a stale or forged version leaves no evidence');
insert into auth.sessions(id,user_id,created_at,updated_at) values('47000000-0000-4000-8000-000000000002','47000000-0000-4000-8000-000000000002',now(),now());
select set_config('request.jwt.claims','{"sub":"47000000-0000-4000-8000-000000000002","session_id":"47000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
set local role authenticated;
select throws_ok($$select public.record_legal_acceptance('{"terminos":"2020-01-01"}','application')$$,'22023',null,'an old version cannot be recorded');
select lives_ok($$select public.record_legal_acceptance('{"publicacion":"2026-12-03"}','application')$$,'current publication authorization is recorded');
select is(jsonb_array_length(public.my_legal_acceptances()),1,'a user reads only their own evidence');
reset role;
-- Retention only reaches documents of unfinished or rejected applications with 90 days without activity.
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('47000000-0000-4000-8000-000000000003','legal-tech@local.invalid',now(),'{"terms_accepted":true,"first_name":"Synthetic","last_name":"Technician","phone":"+56912345678","account_type":"technician"}');
insert into public.technician_documents(id,technician_id,document_type,storage_path,created_at) values
('47000000-0000-4000-8000-0000000000d1','47000000-0000-4000-8000-000000000003','identity','47000000-0000-4000-8000-000000000003/old.pdf',now()-interval '100 days'),
('47000000-0000-4000-8000-0000000000d2','47000000-0000-4000-8000-000000000003','identity','47000000-0000-4000-8000-000000000003/new.pdf',now());
update private.technician_applications set state='rejected',updated_at=now()-interval '100 days' where technician_id='47000000-0000-4000-8000-000000000003';
select results_eq($$select document_id from private.expired_application_documents()$$,$$values ('47000000-0000-4000-8000-0000000000d1'::uuid)$$,'only the old document of an idle rejected application expires');
select ok(not public.retention_purge_document('47000000-0000-4000-8000-0000000000d2'),'a recent document is never purged');
update private.technician_applications set state='approved' where technician_id='47000000-0000-4000-8000-000000000003';
select ok(not public.retention_purge_document('47000000-0000-4000-8000-0000000000d1'),'documents of an approved application are never purged');
update private.technician_applications set state='rejected',updated_at=now()-interval '100 days' where technician_id='47000000-0000-4000-8000-000000000003';
select ok(public.retention_purge_document('47000000-0000-4000-8000-0000000000d1'),'an expired document is purged');
select is((select count(*) from public.technician_documents where technician_id='47000000-0000-4000-8000-000000000003'),1::bigint,'the recent document remains');
select * from finish();
rollback;
