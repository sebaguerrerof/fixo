-- Customer agent chat: service role only, bounded sessions, 30-day retention, rate limits, approved policies only. Rolls back.
begin;
set local search_path=public,extensions;
create extension if not exists pgtap with schema extensions;
select plan(22);

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 ('4e000000-0000-4000-8000-000000000001','chat-customer@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Customer","phone":"+56912345678","terms_accepted":true}'),
 ('4e000000-0000-4000-8000-000000000002','chat-owner@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Owner","phone":"+56912345678","terms_accepted":true}');
update public.profiles set role='superadmin' where id='4e000000-0000-4000-8000-000000000002';
insert into private.agent_policies(id,title,category,body,source,status,decided_at,decided_by) values
 ('4e000000-0000-4000-8000-0000000000a1','Política aprobada de prueba','tono','El agente responde con cordialidad y frases breves.','admin','approved',now(),'4e000000-0000-4000-8000-000000000002'),
 ('4e000000-0000-4000-8000-0000000000a2','Política propuesta de prueba','tono','Esta política todavía no fue decidida por el administrador.','admin','proposed',null,null),
 ('4e000000-0000-4000-8000-0000000000a3','Política rechazada de prueba','tono','Esta política fue rechazada por el administrador.','admin','rejected',now(),'4e000000-0000-4000-8000-000000000002');

-- Nobody but the service role
select ok(not has_function_privilege('anon','public.customer_chat_session_start()','EXECUTE'),'visitors cannot call the chat functions');
select ok(not has_function_privilege('authenticated','public.customer_chat_append(uuid,text,jsonb,integer,integer)','EXECUTE'),'signed-in users cannot call them either');
select ok(not has_table_privilege('service_role','private.customer_chat_messages','SELECT'),'tables are only reachable through the functions');
select ok(has_function_privilege('service_role','public.customer_chat_policies()','EXECUTE'),'the server can read the approved policies');
select set_config('request.jwt.claims','{"sub":"4e000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
select throws_ok($$select public.customer_chat_session_start()$$,'42501',null,'a signed-in customer is refused');
reset role;

-- Service role: a conversation
set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('t.session',public.customer_chat_session_start()::text,true);
select ok(current_setting('t.session')::uuid is not null,'a session opens');
select ok(public.customer_chat_append(current_setting('t.session')::uuid,'user','[{"type":"text","text":"Hola"}]'::jsonb)>0,'a visitor turn is stored');
select ok(public.customer_chat_append(current_setting('t.session')::uuid,'assistant','[{"type":"text","text":"¡Hola!"}]'::jsonb,100,20)>0,'an assistant turn is stored');
select is(jsonb_array_length(public.customer_chat_messages(current_setting('t.session')::uuid)),2,'messages come back in order');
select throws_ok($$select public.customer_chat_append(current_setting('t.session')::uuid,'system','[{"type":"text","text":"x"}]'::jsonb)$$,'22023',null,'only user and assistant roles');
select throws_ok($$select public.customer_chat_append(current_setting('t.session')::uuid,'user','{"type":"text"}'::jsonb)$$,'23514',null,'content must be a list of blocks');
select throws_ok($$select public.customer_chat_messages('4e000000-0000-4000-8000-0000000000ff')$$,'P0002',null,'an unknown session is refused');

-- Only approved policies reach the agent
select ok(public.customer_chat_policies()::text like '%Política aprobada de prueba%','approved policies are served');
select ok(public.customer_chat_policies()::text not like '%propuesta de prueba%' and public.customer_chat_policies()::text not like '%rechazada de prueba%','proposed and rejected policies never are');

-- Rate limiter
select is((public.customer_chat_rate_hit('ip','hash:t14',2,3600))->>'allowed','true','first hit allowed');
select is((public.customer_chat_rate_hit('ip','hash:t14',2,3600))->>'allowed','true','second hit allowed');
select is((public.customer_chat_rate_hit('ip','hash:t14',2,3600))->>'allowed','false','third hit within the window is denied');
select throws_ok($$select public.customer_chat_rate_hit('other','x',2,3600)$$,'22023',null,'unknown scopes are refused');

-- Turn limit per session (tool results of the turn in progress are not counted)
reset role;
update private.customer_chat_sessions set user_turns=30 where id=current_setting('t.session')::uuid;
set local role service_role;
select throws_ok($$select public.customer_chat_append(current_setting('t.session')::uuid,'user','[{"type":"text","text":"una más"}]'::jsonb)$$,'P0429',null,'a session is limited to 30 visitor turns');
select ok(public.customer_chat_append(current_setting('t.session')::uuid,'user','[{"type":"tool_result","tool_use_id":"toolu_1","content":"ok"}]'::jsonb)>0,'tool results are not limited');

-- Retention: 30 days
reset role;
update private.customer_chat_sessions set last_seen_at=now()-interval '31 days' where id=current_setting('t.session')::uuid;
set local role service_role;
select throws_ok($$select public.customer_chat_messages(current_setting('t.session')::uuid)$$,'P0002',null,'an expired conversation is no longer readable');
select public.customer_chat_session_start();
reset role;
select is((select count(*) from private.customer_chat_sessions where id=current_setting('t.session')::uuid),0::bigint,'expired conversations are purged');

select * from finish();
rollback;
