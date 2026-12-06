-- Main trade from sign up, and the profile photo: only public after review, inspection and an authorization that covers photos.
begin;
set local search_path=public,extensions;
create extension if not exists pgtap with schema extensions;
select plan(13);
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
('48000000-0000-4000-8000-000000000001','photo-tech@local.invalid',now(),'{"terms_accepted":true,"first_name":"Synthetic","last_name":"Photo","phone":"+56912345678","account_type":"technician","category_ids":["electricidad","gasfiteria"]}'),
('48000000-0000-4000-8000-000000000002','photo-other@local.invalid',now(),'{"terms_accepted":true,"first_name":"Synthetic","last_name":"Other","phone":"+56912345678","account_type":"technician","category_ids":["gasfiteria"]}');
select is((select primary_category from private.technician_applications where technician_id='48000000-0000-4000-8000-000000000002'),'gasfiteria','the main trade is known from sign up');
select ok((select primary_category in ('electricidad','gasfiteria') from private.technician_applications where technician_id='48000000-0000-4000-8000-000000000001'),'with several trades one of them is the default');
select ok(not has_function_privilege('anon','public.register_profile_photo(uuid,text)','EXECUTE'),'anonymous users cannot register photos');
select ok(has_function_privilege('anon','public.technician_photo_path(text)','EXECUTE'),'the public path lookup is open and returns nothing unless the photo is public');
insert into storage.objects(bucket_id,name,owner_id) values
('technician-documents','48000000-0000-4000-8000-000000000001/48000000-0000-4000-8000-0000000000a1.jpg','48000000-0000-4000-8000-000000000001'),
('technician-documents','48000000-0000-4000-8000-000000000001/48000000-0000-4000-8000-0000000000a2.jpg','48000000-0000-4000-8000-000000000001');
insert into auth.sessions(id,user_id,created_at,updated_at) values('48000000-0000-4000-8000-000000000001','48000000-0000-4000-8000-000000000001',now(),now());
select set_config('request.jwt.claims','{"sub":"48000000-0000-4000-8000-000000000001","session_id":"48000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select throws_ok($$select public.register_profile_photo('48000000-0000-4000-8000-0000000000a1','48000000-0000-4000-8000-000000000002/other.jpg')$$,'22023',null,'a photo outside the own folder is rejected');
select lives_ok($$select public.register_profile_photo('48000000-0000-4000-8000-0000000000a1','48000000-0000-4000-8000-000000000001/48000000-0000-4000-8000-0000000000a1.jpg')$$,'a photo is registered');
select lives_ok($$select public.register_profile_photo('48000000-0000-4000-8000-0000000000a2','48000000-0000-4000-8000-000000000001/48000000-0000-4000-8000-0000000000a2.jpg')$$,'a newer photo replaces it');
reset role;
select is((select count(*) from public.technician_documents where technician_id='48000000-0000-4000-8000-000000000001' and document_type='profile_photo' and current_document),1::bigint,'only the newest photo is current');
insert into private.category_requirements(category_id,requirement_key,version,kind,required,document_type,description,created_by) values('electricidad','pgtap-photo',1,'internal',true,'identity','Synthetic SQL requirement','48000000-0000-4000-8000-000000000001');
-- Make the profile public through privileged fixtures (they do not claim to scan binary files), then check each condition of the photo.
update private.technician_applications set primary_category='electricidad',consent_at=now(),state='approved',
requirement_snapshot=array(select id from private.category_requirements where category_id='electricidad' and active order by id)
where technician_id='48000000-0000-4000-8000-000000000001';
insert into public.technician_documents(technician_id,document_type,storage_path,requirement_id,status,inspection_status)
select '48000000-0000-4000-8000-000000000001',document_type,'48000000-0000-4000-8000-000000000001/'||id||'.pdf',id,'approved','clean'
from private.category_requirements where category_id='electricidad' and active and required;
update private.technician_applications set approved_fingerprint=private.professional_fingerprint(technician_id) where technician_id='48000000-0000-4000-8000-000000000001';
update public.technician_profiles set status='active' where user_id='48000000-0000-4000-8000-000000000001';
update public.technician_documents set status='approved',inspection_status='clean' where technician_id='48000000-0000-4000-8000-000000000001' and document_type='profile_photo' and current_document;
select ok(private.public_technician('48000000-0000-4000-8000-000000000001') and private.public_photo_path('48000000-0000-4000-8000-000000000001') is null,'approved and clean is not enough without an authorization that covers photos');
insert into private.legal_documents(document,version,sha256,active,includes_photo) values('publicacion','2026-12-20',repeat('a',64),false,true);
insert into private.legal_acceptances(user_id,document,version,sha256,action,source) values('48000000-0000-4000-8000-000000000001','publicacion','2026-12-20',repeat('a',64),'authorized','application');
select is(private.public_photo_path('48000000-0000-4000-8000-000000000001'),'48000000-0000-4000-8000-000000000001/48000000-0000-4000-8000-0000000000a2.jpg','with review, inspection and the covering authorization the photo is public');
set local role anon;
select is((select count(*) from storage.objects where bucket_id='technician-documents' and name='48000000-0000-4000-8000-000000000001/48000000-0000-4000-8000-0000000000a2.jpg'),1::bigint,'an anonymous visitor can read the file of a public photo');
reset role;
update public.technician_documents set status='pending' where technician_id='48000000-0000-4000-8000-000000000001' and document_type='profile_photo' and current_document;
select ok(private.public_photo_path('48000000-0000-4000-8000-000000000001') is null,'a photo pending review is not public');
set local role anon;
select is((select count(*) from storage.objects where bucket_id='technician-documents' and name='48000000-0000-4000-8000-000000000001/48000000-0000-4000-8000-0000000000a2.jpg'),0::bigint,'and cannot read it once it is no longer public');
reset role;
select * from finish();
rollback;
