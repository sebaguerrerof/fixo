-- Agent policy builder: superadmin only, proposals never self-approve, edits need a new decision, history is append-only,
-- usage is limited and the initial base starts as proposals. Every write rolls back.
begin;
set local search_path=public,extensions;
create extension if not exists pgtap with schema extensions;
select plan(25);

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 ('4d000000-0000-4000-8000-000000000001','agent-superadmin@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Owner","phone":"+56912345678","terms_accepted":true}'),
 ('4d000000-0000-4000-8000-000000000002','agent-moderator@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Moderator","phone":"+56912345678","terms_accepted":true}'),
 ('4d000000-0000-4000-8000-000000000003','agent-customer@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Customer","phone":"+56912345678","terms_accepted":true}');
update public.profiles set role='superadmin' where id='4d000000-0000-4000-8000-000000000001';
update public.profiles set role='moderator' where id='4d000000-0000-4000-8000-000000000002';
insert into auth.sessions(id,user_id,created_at,updated_at) select id,id,now(),now() from auth.users where id::text like '4d000000-0000-4000-8000-00000000000%';
create function pg_temp.as_user(n integer) returns text language sql as $$
 select set_config('request.jwt.claims',format('{"sub":"4d000000-0000-4000-8000-00000000000%s","session_id":"4d000000-0000-4000-8000-00000000000%s","role":"authenticated"}',n,n),true)
$$;

-- Initial base
select ok((select count(*) from private.agent_policies where source='seed')>=10,'the initial base is seeded');
select is((select count(*) from private.agent_policies where source='seed' and status<>'proposed'),0::bigint,'the initial base starts as proposals, none approved');
select is((select count(*) from private.agent_policy_events e join private.agent_policies p on p.id=e.policy_id where p.source='seed' and e.action='proposed'),
 (select count(*) from private.agent_policies where source='seed'),'every seeded policy has its history entry');

-- Access
select ok(not has_function_privilege('anon','public.admin_agent_policies(text)','EXECUTE'),'visitors cannot read policies');
select ok(not has_table_privilege('authenticated','private.agent_policies','SELECT'),'policies are not readable directly');
select pg_temp.as_user(2);
set local role authenticated;
select throws_ok($$select public.admin_agent_policies(null)$$,'42501',null,'a moderator cannot read policies');
select throws_ok($$select public.admin_agent_conversation_start('x')$$,'42501',null,'a moderator cannot talk with the builder');
reset role;
select pg_temp.as_user(3);
set local role authenticated;
select throws_ok($$select public.admin_agent_policy_propose(null,'Política de cliente','general','Un cliente no puede proponer políticas de agente.')$$,'42501',null,'a customer cannot propose');
reset role;

-- Conversation and messages
select pg_temp.as_user(1);
set local role authenticated;
select set_config('t.conv',public.admin_agent_conversation_start('  Políticas   de pagos  ')::text,true);
select is((public.admin_agent_conversations()->0->>'title'),'Políticas de pagos','titles are trimmed and collapsed');
select ok(public.admin_agent_message_append(current_setting('t.conv')::uuid,'user','[{"type":"text","text":"Hola"}]'::jsonb)>0,'a user turn is stored');
select ok(public.admin_agent_message_append(current_setting('t.conv')::uuid,'assistant','[{"type":"text","text":"Hola, ¿qué política creamos?"}]'::jsonb,120,30)>0,'an assistant turn is stored');
select is(jsonb_array_length(public.admin_agent_conversation_messages(current_setting('t.conv')::uuid)),2,'messages come back in order');
select throws_ok($$select public.admin_agent_message_append(current_setting('t.conv')::uuid,'system','[{"type":"text","text":"x"}]'::jsonb)$$,'22023',null,'only user and assistant roles');
select throws_ok($$select public.admin_agent_message_append(current_setting('t.conv')::uuid,'user','{"type":"text"}'::jsonb)$$,'23514',null,'content must be a list of blocks');

-- Proposals and decisions
select set_config('t.policy',(public.admin_agent_policy_propose(current_setting('t.conv')::uuid,'Horario de atención del agente','limites','El agente responde a cualquier hora, pero deriva a soporte en horario hábil.','Prueba')->>'id'),true);
select is(public.admin_agent_policies('proposed')->0->>'id',current_setting('t.policy'),'an agent proposal waits for a decision');
select throws_ok($$select public.admin_agent_policy_propose(null,'horario de atención del agente','limites','Texto duplicado para la misma política del agente.')$$,'23505',null,'no duplicate titles');
select throws_ok($$select public.admin_agent_policy_propose(null,'Categoría inválida','otra','Una política con una categoría que no existe.')$$,'23514',null,'categories are a closed list');
select throws_ok($$select public.admin_agent_policy_decide(current_setting('t.policy')::uuid,'approved',null,99)$$,'PT409',null,'a stale revision cannot decide');
select is(public.admin_agent_policy_decide(current_setting('t.policy')::uuid,'approved','Correcta',1)->>'status','approved','the superadmin approves');
select is(public.admin_agent_policy_edit(current_setting('t.policy')::uuid,'Horario de atención del agente','limites','El agente responde a cualquier hora y deriva a soporte en horario hábil de Chile.',2)->>'status','proposed','editing an approved policy needs a new decision');
reset role;
select is((select string_agg(action,',' order by id) from private.agent_policy_events where policy_id=current_setting('t.policy')::uuid),'proposed,approved,edited','every change is in the history');
select throws_ok($$update private.agent_policy_events set note='x'$$,'42501',null,'the history is append-only');

-- Usage limit: 40 user turns per hour
insert into private.agent_messages(conversation_id,role,content,actor_id)
 select current_setting('t.conv')::uuid,'user','[{"type":"text","text":"x"}]'::jsonb,'4d000000-0000-4000-8000-000000000001' from generate_series(1,39);
set local role authenticated;
select throws_ok($$select public.admin_agent_message_append(current_setting('t.conv')::uuid,'user','[{"type":"text","text":"una más"}]'::jsonb)$$,'P0429',null,'user turns are limited per hour');
select ok(public.admin_agent_message_append(current_setting('t.conv')::uuid,'assistant','[{"type":"text","text":"respuesta"}]'::jsonb)>0,'the limit does not block the pending assistant answer');
select ok(public.admin_agent_message_append(current_setting('t.conv')::uuid,'user','[{"type":"tool_result","tool_use_id":"toolu_1","content":"ok"}]'::jsonb)>0,'tool results of the turn in progress are not limited');
reset role;

select * from finish();
rollback;
