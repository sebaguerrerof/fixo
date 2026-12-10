-- Admin view of the home assistant conversations: superadmin only, read only, paged, anonymous. Rolls back.
begin;
set local search_path=public,extensions;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 ('4f000000-0000-4000-8000-000000000001','chats-owner@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Owner","phone":"+56912345678","terms_accepted":true}'),
 ('4f000000-0000-4000-8000-000000000002','chats-moderator@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Moderator","phone":"+56912345678","terms_accepted":true}'),
 ('4f000000-0000-4000-8000-000000000003','chats-customer@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Customer","phone":"+56912345678","terms_accepted":true}');
update public.profiles set role='superadmin' where id='4f000000-0000-4000-8000-000000000001';
update public.profiles set role='moderator' where id='4f000000-0000-4000-8000-000000000002';
insert into auth.sessions(id,user_id,created_at,updated_at) select id,id,now(),now() from auth.users where id::text like '4f000000-0000-4000-8000-00000000000%';
create function pg_temp.as_user(n integer) returns text language sql as $$
 select set_config('request.jwt.claims',format('{"sub":"4f000000-0000-4000-8000-00000000000%s","session_id":"4f000000-0000-4000-8000-00000000000%s","role":"authenticated"}',n,n),true)
$$;

-- Fixtures: an old conversation, a recent one with a long first message, and one that never got a visitor message.
insert into private.customer_chat_sessions(id,created_at,last_seen_at,user_turns) values
 ('4f000000-0000-4000-8000-0000000000a1',now()-interval '3 days',now()-interval '3 days',1),
 ('4f000000-0000-4000-8000-0000000000a2',now()-interval '1 hour',now()-interval '1 hour',1),
 ('4f000000-0000-4000-8000-0000000000a3',now()-interval '2 hours',now()-interval '2 hours',0);
insert into private.customer_chat_messages(session_id,role,content) values
 ('4f000000-0000-4000-8000-0000000000a1','user','[{"type":"text","text":"Mensaje antiguo"}]'),
 ('4f000000-0000-4000-8000-0000000000a2','user',jsonb_build_array(jsonb_build_object('type','text','text',repeat('x',300)))),
 ('4f000000-0000-4000-8000-0000000000a2','assistant','[{"type":"text","text":"Respuesta"}]'),
 ('4f000000-0000-4000-8000-0000000000a3','assistant','[{"type":"text","text":"Sin mensaje del visitante"}]');

select ok(not has_function_privilege('anon','public.admin_customer_chat_sessions(integer,timestamptz)','EXECUTE'),'visitors cannot list conversations');
select ok(not has_function_privilege('anon','public.admin_customer_chat_messages(uuid)','EXECUTE'),'visitors cannot read a conversation');
select ok(not has_table_privilege('authenticated','private.customer_chat_messages','SELECT'),'the tables stay unreadable');

select pg_temp.as_user(2);
set local role authenticated;
select throws_ok($$select public.admin_customer_chat_sessions()$$,'42501',null,'a moderator cannot list conversations');
select throws_ok($$select public.admin_customer_chat_messages('4f000000-0000-4000-8000-0000000000a1')$$,'42501',null,'a moderator cannot read a conversation');
reset role;
select pg_temp.as_user(3);
set local role authenticated;
select throws_ok($$select public.admin_customer_chat_sessions()$$,'42501',null,'a customer cannot list conversations');
reset role;

select pg_temp.as_user(1);
set local role authenticated;
select is((select jsonb_agg(e->>'id' order by e->>'lastSeenAt' desc) from jsonb_array_elements(public.admin_customer_chat_sessions()) e where (e->>'id') like '4f000000-%'),'["4f000000-0000-4000-8000-0000000000a2", "4f000000-0000-4000-8000-0000000000a1"]'::jsonb,'the superadmin sees the conversations, newest first, without the ones lacking a visitor message');
select is(length(public.admin_customer_chat_sessions()->0->>'firstMessage'),160,'the preview is cut to 160 characters');
select is(jsonb_array_length(public.admin_customer_chat_sessions(1)),1,'the page size is honoured');
select is((select count(*)::integer from jsonb_array_elements(public.admin_customer_chat_sessions(100, now()-interval '2 days')) e where (e->>'id') like '4f000000-%'),1,'paging backwards skips newer conversations');
select throws_ok($$select public.admin_customer_chat_sessions(0)$$,'22023',null,'an invalid page size is refused');
select is(jsonb_array_length(public.admin_customer_chat_messages('4f000000-0000-4000-8000-0000000000a2')),2,'a conversation comes back in full');
select throws_ok($$select public.admin_customer_chat_messages('4f000000-0000-4000-8000-0000000000ff')$$,'P0002',null,'an unknown conversation is refused');
reset role;

-- Who is asking: linked once, anonymous stays null
reset role;
select ok(not has_function_privilege('anon','public.customer_chat_link_visitor(uuid,uuid)','EXECUTE') and not has_function_privilege('authenticated','public.customer_chat_link_visitor(uuid,uuid)','EXECUTE'),'only the server can link a conversation to an account');
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select public.customer_chat_link_visitor('4f000000-0000-4000-8000-0000000000a2','4f000000-0000-4000-8000-000000000003');
select public.customer_chat_link_visitor('4f000000-0000-4000-8000-0000000000a2','4f000000-0000-4000-8000-000000000001');
select public.customer_chat_link_visitor('4f000000-0000-4000-8000-0000000000a1','4f000000-0000-4000-8000-0000000000ee');
reset role;
select is((select user_id from private.customer_chat_sessions where id='4f000000-0000-4000-8000-0000000000a2'),'4f000000-0000-4000-8000-000000000003'::uuid,'the first link wins and later ones never overwrite it');
select is((select user_id from private.customer_chat_sessions where id='4f000000-0000-4000-8000-0000000000a1'),null::uuid,'an unknown account is never linked');
select pg_temp.as_user(1);
set local role authenticated;
select is((select e->'visitor'->>'email' from jsonb_array_elements(public.admin_customer_chat_sessions()) e where e->>'id'='4f000000-0000-4000-8000-0000000000a2'),'chats-customer@local.invalid','the superadmin sees who is asking');
select is((select e->'visitor'->>'role' from jsonb_array_elements(public.admin_customer_chat_sessions()) e where e->>'id'='4f000000-0000-4000-8000-0000000000a2'),'customer','and their role');
select is((select e->'visitor' from jsonb_array_elements(public.admin_customer_chat_sessions()) e where e->>'id'='4f000000-0000-4000-8000-0000000000a1'),'null'::jsonb,'an anonymous visitor has no identity');
reset role;

select * from finish();
rollback;
