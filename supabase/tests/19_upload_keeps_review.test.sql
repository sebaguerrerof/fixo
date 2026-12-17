-- Uploading a document while the application is under review keeps it in review; an approved one still goes back to draft.
begin;
set local search_path=public,extensions;
create extension if not exists pgtap with schema extensions;
select plan(8);
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('50000000-0000-4000-8000-000000000001','upload-tech@local.invalid',now(),'{"terms_accepted":true,"first_name":"Synthetic","last_name":"Upload","phone":"+56912345678","account_type":"technician","category_ids":["electricidad"],"city":"Ñuñoa","coverage_areas":"Ñuñoa"}');
insert into auth.sessions(id,user_id,created_at,updated_at) values('50000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001',now(),now());
insert into private.category_requirements(category_id,requirement_key,version,kind,required,document_type,description,created_by)
values('electricidad','pgtap-upload',1,'internal',true,'identity','Synthetic identity requirement','50000000-0000-4000-8000-000000000001');
update public.technician_profiles set coverage_areas=array['Ñuñoa'],city='Ñuñoa' where user_id='50000000-0000-4000-8000-000000000001';
insert into private.legal_acceptances(user_id,document,version,sha256,action,source)
select '50000000-0000-4000-8000-000000000001',document,version,sha256,'authorized','application' from private.legal_documents where document='publicacion' and active;
insert into storage.objects(bucket_id,name,owner_id) values
('technician-documents','50000000-0000-4000-8000-000000000001/50000000-0000-4000-8000-0000000000d1.pdf','50000000-0000-4000-8000-000000000001'),
('technician-documents','50000000-0000-4000-8000-000000000001/50000000-0000-4000-8000-0000000000d2.pdf','50000000-0000-4000-8000-000000000001'),
('technician-documents','50000000-0000-4000-8000-000000000001/50000000-0000-4000-8000-0000000000d3.pdf','50000000-0000-4000-8000-000000000001');
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000001","session_id":"50000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select lives_ok($$select public.save_professional_application('{"city":"Ñuñoa","headline":"","bio":"","coverage":["Ñuñoa"],"categories":["electricidad"],"primaryCategory":"electricidad","specialties":[],"years":0,"price":0,"availability":"","portfolio":[]}'::jsonb,(public.professional_application()->>'revision')::integer,'50000000-0000-4000-8000-0000000000b1')$$,'a draft is saved');
select lives_ok($$select public.register_professional_document('50000000-0000-4000-8000-0000000000d1',(select id from private.category_requirements where category_id='electricidad' and active and required),'50000000-0000-4000-8000-000000000001/50000000-0000-4000-8000-0000000000d1.pdf',null)$$,'the identity document is registered');
select lives_ok($$select public.submit_professional_application((public.professional_application()->>'revision')::integer,true,'50000000-0000-4000-8000-0000000000b2')$$,'the application is submitted');
reset role;
select is((select state from private.technician_applications where technician_id='50000000-0000-4000-8000-000000000001'),'submitted','it is under review');
create temp table before_upload as select revision from private.technician_applications where technician_id='50000000-0000-4000-8000-000000000001';
set local role authenticated;
select lives_ok($$select public.register_professional_document('50000000-0000-4000-8000-0000000000d2',(select id from private.category_requirements where category_id='electricidad' and active and required),'50000000-0000-4000-8000-000000000001/50000000-0000-4000-8000-0000000000d2.pdf','50000000-0000-4000-8000-0000000000d1')$$,'the document is replaced while under review');
reset role;
select ok((select state='submitted' and revision>(select revision from before_upload) from private.technician_applications where technician_id='50000000-0000-4000-8000-000000000001')
 and (select status from public.technician_profiles where user_id='50000000-0000-4000-8000-000000000001')='pending_verification','it stays in review, with a new revision');
-- An approved application that changes its evidence still goes back to draft and is unpublished.
update private.technician_applications set state='approved',consent_at=now(),requirement_snapshot=array(select id from private.category_requirements where category_id='electricidad' and active order by id) where technician_id='50000000-0000-4000-8000-000000000001';
update public.technician_documents set status='approved',inspection_status='clean' where technician_id='50000000-0000-4000-8000-000000000001' and current_document;
update private.technician_applications set approved_fingerprint=private.professional_fingerprint(technician_id) where technician_id='50000000-0000-4000-8000-000000000001';
update public.technician_profiles set status='active' where user_id='50000000-0000-4000-8000-000000000001';
set local role authenticated;
select lives_ok($$select public.register_professional_document('50000000-0000-4000-8000-0000000000d3',(select id from private.category_requirements where category_id='electricidad' and active and required),'50000000-0000-4000-8000-000000000001/50000000-0000-4000-8000-0000000000d3.pdf','50000000-0000-4000-8000-0000000000d2')$$,'an approved technician replaces the document');
reset role;
select ok((select state from private.technician_applications where technician_id='50000000-0000-4000-8000-000000000001')='draft' and not private.public_technician('50000000-0000-4000-8000-000000000001'),'then it goes back to draft and is unpublished');
select * from finish();
rollback;
