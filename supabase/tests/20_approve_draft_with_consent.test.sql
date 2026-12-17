-- An application sent back to draft can be approved while the technician's consent stands (consent_at set and the active
-- publication authorization accepted). Without either, or for any other decision, it stays blocked.
begin;
set local search_path=public,extensions;
create extension if not exists pgtap with schema extensions;
select plan(7);
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('51000000-0000-4000-8000-000000000001','draft-admin@local.invalid',now(),'{"terms_accepted":true,"first_name":"Synthetic","last_name":"Admin","phone":"+56912345678"}'),
('51000000-0000-4000-8000-000000000002','draft-tech@local.invalid',now(),'{"terms_accepted":true,"first_name":"Synthetic","last_name":"Draft","phone":"+56912345678","account_type":"technician","category_ids":["electricidad"],"city":"Ñuñoa","coverage_areas":"Ñuñoa"}');
update public.profiles set role='superadmin' where id='51000000-0000-4000-8000-000000000001';
insert into auth.sessions(id,user_id,created_at,updated_at) select id,id,now(),now() from auth.users where id in('51000000-0000-4000-8000-000000000001','51000000-0000-4000-8000-000000000002');
insert into private.category_requirements(category_id,requirement_key,version,kind,required,document_type,description,created_by)
values('electricidad','pgtap-draft',1,'internal',true,'identity','Synthetic identity requirement','51000000-0000-4000-8000-000000000001');
update public.technician_profiles set coverage_areas=array['Ñuñoa'],city='Ñuñoa' where user_id='51000000-0000-4000-8000-000000000002';
insert into public.technician_documents(technician_id,document_type,storage_path,requirement_id,status,inspection_status)
select '51000000-0000-4000-8000-000000000002',document_type,'51000000-0000-4000-8000-000000000002/'||id||'.pdf',id,'approved','clean' from private.category_requirements where category_id='electricidad' and active and required;
-- The technician submitted once (consent_at set, requirements snapshot taken) and a later edit sent the application back to draft.
update private.technician_applications set state='draft',primary_category='electricidad',consent_at=now(),
 requirement_snapshot=array(select id from private.category_requirements where category_id='electricidad' and active order by id) where technician_id='51000000-0000-4000-8000-000000000002';
select set_config('test.rev',(select revision::text from private.technician_applications where technician_id='51000000-0000-4000-8000-000000000002'),false);
select set_config('request.jwt.claims','{"sub":"51000000-0000-4000-8000-000000000001","session_id":"51000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select throws_ok($$select public.admin_decide_professional_application('51000000-0000-4000-8000-000000000002','approved',current_setting('test.rev')::integer,'No acceptance on record','51000000-0000-4000-8000-0000000000c1')$$,'22023',null,'a draft without the publication authorization cannot be approved');
reset role;
insert into private.legal_acceptances(user_id,document,version,sha256,action,source)
select '51000000-0000-4000-8000-000000000002',document,version,sha256,'authorized','application' from private.legal_documents where document='publicacion' and active;
update private.technician_applications set consent_at=null where technician_id='51000000-0000-4000-8000-000000000002';
set local role authenticated;
select throws_ok($$select public.admin_decide_professional_application('51000000-0000-4000-8000-000000000002','approved',current_setting('test.rev')::integer,'Never consented','51000000-0000-4000-8000-0000000000c2')$$,'22023',null,'a draft that was never submitted cannot be approved');
reset role;
update private.technician_applications set consent_at=now() where technician_id='51000000-0000-4000-8000-000000000002';
set local role authenticated;
select throws_ok($$select public.admin_decide_professional_application('51000000-0000-4000-8000-000000000002','rejected',current_setting('test.rev')::integer,'Only approval skips the resend','51000000-0000-4000-8000-0000000000c3')$$,'22023',null,'rejecting a draft is still not allowed');
select lives_ok($$select public.admin_decide_professional_application('51000000-0000-4000-8000-000000000002','approved',current_setting('test.rev')::integer,'Consent stands','51000000-0000-4000-8000-0000000000c4')$$,'with consent and the active authorization the draft is approved');
reset role;
select is((select state from private.technician_applications where technician_id='51000000-0000-4000-8000-000000000002'),'approved','the application is approved');
select ok(private.public_technician('51000000-0000-4000-8000-000000000002'),'and the technician is published');
select is((select count(*) from private.professional_events where technician_id='51000000-0000-4000-8000-000000000002' and action='application_decided' and previous_state='draft' and next_state='approved'),1::bigint,'the decision is audited');
select * from finish();
rollback;
