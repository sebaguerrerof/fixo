-- A document still uninspected after its retries ran out is queued again after 30 minutes; a recent dead job and an already inspected document are left alone.
begin;
set local search_path=public,extensions;
create extension if not exists pgtap with schema extensions;
select plan(5);
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('52000000-0000-4000-8000-000000000002','watchdog-tech@local.invalid',now(),'{"terms_accepted":true,"first_name":"Synthetic","last_name":"Watchdog","phone":"+56912345678","account_type":"technician","category_ids":["electricidad"],"city":"Ñuñoa"}');
insert into public.technician_documents(id,technician_id,document_type,storage_path,status,inspection_status)
values('52000000-0000-4000-8000-0000000000d1','52000000-0000-4000-8000-000000000002','identity','52000000-0000-4000-8000-000000000002/d1.pdf','pending','quarantined');
update private.inspection_jobs set state='complete' where document_id<>'52000000-0000-4000-8000-0000000000d1';
select set_config('request.jwt.claims','{"role":"service_role"}',true);
-- Retries exhausted a moment ago: it stays dead for now.
update private.inspection_jobs set state='dead',attempts=5,failure_code='inspection_failed',updated_at=now() where document_id='52000000-0000-4000-8000-0000000000d1';
select is(public.claim_professional_inspection(),null,'a job that just ran out of retries is not claimed yet');
select is((select state from private.inspection_jobs where document_id='52000000-0000-4000-8000-0000000000d1'),'dead','and it is still dead');
-- Thirty minutes later it is queued again and claimed with fresh attempts.
update private.inspection_jobs set updated_at=now()-interval '31 minutes' where document_id='52000000-0000-4000-8000-0000000000d1';
select is((public.claim_professional_inspection()->>'document_id')::uuid,'52000000-0000-4000-8000-0000000000d1'::uuid,'an uninspected dead document is claimed again after 30 minutes');
select is((select attempts from private.inspection_jobs where document_id='52000000-0000-4000-8000-0000000000d1'),1,'with its attempts restarted');
-- A document that is already inspected is never queued again.
update public.technician_documents set inspection_status='clean' where id='52000000-0000-4000-8000-0000000000d1';
update private.inspection_jobs set state='dead',updated_at=now()-interval '31 minutes' where document_id='52000000-0000-4000-8000-0000000000d1';
select is(public.claim_professional_inspection(),null,'an inspected document is not queued again');
select * from finish();
rollback;
