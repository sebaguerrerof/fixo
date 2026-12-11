-- Express onboarding: the identity document is the only mandatory item; the profile text is optional and, once approved,
-- editable without losing the publication. Changing the trades goes back to review.
begin;
set local search_path=public,extensions;
create extension if not exists pgtap with schema extensions;
select plan(10);
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('49000000-0000-4000-8000-000000000001','express-tech@local.invalid',now(),'{"terms_accepted":true,"first_name":"Synthetic","last_name":"Express","phone":"+56912345678","account_type":"technician","category_ids":["electricidad","gasfiteria"],"city":"Ñuñoa","coverage_areas":"Ñuñoa"}');
insert into auth.sessions(id,user_id,created_at,updated_at) values('49000000-0000-4000-8000-000000000001','49000000-0000-4000-8000-000000000001',now(),now());
insert into private.category_requirements(category_id,requirement_key,version,kind,required,document_type,description,created_by)
values('electricidad','pgtap-express',1,'internal',true,'identity','Synthetic identity requirement','49000000-0000-4000-8000-000000000001');
update public.technician_profiles set coverage_areas=array['Ñuñoa'],city='Ñuñoa' where user_id='49000000-0000-4000-8000-000000000001';
insert into public.technician_documents(technician_id,document_type,storage_path,requirement_id,status,inspection_status)
select '49000000-0000-4000-8000-000000000001',document_type,'49000000-0000-4000-8000-000000000001/'||id||'.pdf',id,'pending','quarantined'
from private.category_requirements where category_id='electricidad' and active and required;
insert into private.legal_acceptances(user_id,document,version,sha256,action,source)
select '49000000-0000-4000-8000-000000000001',document,version,sha256,'authorized','application' from private.legal_documents where document='publicacion' and active;
select set_config('request.jwt.claims','{"sub":"49000000-0000-4000-8000-000000000001","session_id":"49000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select lives_ok($$select public.save_professional_application('{"city":"Ñuñoa","headline":"","bio":"","coverage":["Ñuñoa"],"categories":["electricidad","gasfiteria"],"primaryCategory":"electricidad","specialties":[],"years":0,"price":0,"availability":"","portfolio":[]}'::jsonb,(public.professional_application()->>'revision')::integer,'49000000-0000-4000-8000-0000000000b1')$$,'a draft with no presentation, experience or availability can be saved');
select lives_ok($$select public.submit_professional_application((public.professional_application()->>'revision')::integer,true,'49000000-0000-4000-8000-0000000000b2')$$,'it can be submitted with only the identity document, the trade and the coverage');
reset role;
select is((select state from private.technician_applications where technician_id='49000000-0000-4000-8000-000000000001'),'submitted','the application is in review');
-- Approve through privileged fixtures, as the other tests do.
update private.technician_applications set state='approved',consent_at=now(),requirement_snapshot=array(select id from private.category_requirements where category_id='electricidad' and active order by id)
where technician_id='49000000-0000-4000-8000-000000000001';
update public.technician_documents set status='approved',inspection_status='clean' where technician_id='49000000-0000-4000-8000-000000000001';
update private.technician_applications set approved_fingerprint=private.professional_fingerprint(technician_id) where technician_id='49000000-0000-4000-8000-000000000001';
update public.technician_profiles set status='active' where user_id='49000000-0000-4000-8000-000000000001';
select ok(private.public_technician('49000000-0000-4000-8000-000000000001'),'approved and published');
set local role authenticated;
select lives_ok($$select public.save_professional_application('{"city":"Ñuñoa","headline":"Electricista en Ñuñoa","bio":"Instalaciones y reparaciones eléctricas domiciliarias","coverage":["Ñuñoa","Providencia"],"categories":["electricidad","gasfiteria"],"primaryCategory":"electricidad","specialties":[],"years":8,"price":25000,"availability":"Lunes a sábado","portfolio":[]}'::jsonb,(public.professional_application()->>'revision')::integer,'49000000-0000-4000-8000-0000000000b3')$$,'an approved technician completes the optional profile');
reset role;
select is((select state from private.technician_applications where technician_id='49000000-0000-4000-8000-000000000001'),'approved','the application stays approved');
select ok(private.public_technician('49000000-0000-4000-8000-000000000001'),'and the profile stays published');
select is((select bio from public.technician_profiles where user_id='49000000-0000-4000-8000-000000000001'),'Instalaciones y reparaciones eléctricas domiciliarias','the new text was saved');
set local role authenticated;
select lives_ok($$select public.save_professional_application('{"city":"Ñuñoa","headline":"Electricista en Ñuñoa","bio":"Instalaciones y reparaciones eléctricas domiciliarias","coverage":["Ñuñoa"],"categories":["electricidad"],"primaryCategory":"electricidad","specialties":[],"years":8,"price":25000,"availability":"Lunes a sábado","portfolio":[]}'::jsonb,(public.professional_application()->>'revision')::integer,'49000000-0000-4000-8000-0000000000b4')$$,'changing the trades is accepted');
reset role;
select ok(not private.public_technician('49000000-0000-4000-8000-000000000001') and (select state from private.technician_applications where technician_id='49000000-0000-4000-8000-000000000001')='draft','but it goes back to review and is unpublished');
select * from finish();
rollback;
