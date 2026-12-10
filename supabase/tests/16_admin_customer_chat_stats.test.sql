-- Admin statistics of the home assistant: superadmin only, windowed, counted from what is stored. Deltas against a baseline. Rolls back.
begin;
set local search_path=public,extensions;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 ('50000000-0000-4000-8000-000000000001','stats-owner@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Owner","phone":"+56912345678","terms_accepted":true}'),
 ('50000000-0000-4000-8000-000000000002','stats-moderator@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Moderator","phone":"+56912345678","terms_accepted":true}'),
 ('50000000-0000-4000-8000-000000000003','stats-customer@local.invalid',now(),'{"first_name":"Synthetic","last_name":"Customer","phone":"+56912345678","terms_accepted":true}');
update public.profiles set role='superadmin' where id='50000000-0000-4000-8000-000000000001';
update public.profiles set role='moderator' where id='50000000-0000-4000-8000-000000000002';
insert into auth.sessions(id,user_id,created_at,updated_at) select id,id,now(),now() from auth.users where id::text like '50000000-0000-4000-8000-00000000000%';
create function pg_temp.as_user(n integer) returns text language sql as $$
 select set_config('request.jwt.claims',format('{"sub":"50000000-0000-4000-8000-00000000000%s","session_id":"50000000-0000-4000-8000-00000000000%s","role":"authenticated"}',n,n),true)
$$;
create function pg_temp.stats() returns jsonb language plpgsql as $$
declare r jsonb;
begin perform pg_temp.as_user(1); set local role authenticated; r := public.admin_customer_chat_stats(7); reset role; return r; end; $$;
create function pg_temp.count_of(items jsonb, field text, wanted text) returns integer language sql as $$
 select coalesce((select (e->>'count')::integer from jsonb_array_elements(items) e where e->>field=wanted),0)
$$;

select ok(not has_function_privilege('anon','public.admin_customer_chat_stats(integer)','EXECUTE'),'visitors cannot read the statistics');
select set_config('t.base',pg_temp.stats()::text,true);

-- Fixtures: a signed-in conversation that searched a rubro, an anonymous one with an unresolved question, and an old one.
insert into private.customer_chat_sessions(id,user_id,user_turns) values
 ('50000000-0000-4000-8000-0000000000a1','50000000-0000-4000-8000-000000000003',1),
 ('50000000-0000-4000-8000-0000000000a2',null,1);
insert into private.customer_chat_sessions(id,created_at,last_seen_at,user_turns) values ('50000000-0000-4000-8000-0000000000a3',now()-interval '20 days',now()-interval '20 days',1);
insert into private.customer_chat_messages(session_id,role,content,input_tokens,output_tokens,created_at) values
 ('50000000-0000-4000-8000-0000000000a1','user','[{"type":"text","text":"¿Hay gasfíteres en Ñuñoa?"}]',null,null,now()),
 ('50000000-0000-4000-8000-0000000000a1','assistant','[{"type":"tool_use","id":"t1","name":"consultar_catalogo","input":{"rubro":"gasfiteria","comuna":"Ñuñoa"}}]',100,20,now()),
 ('50000000-0000-4000-8000-0000000000a1','user','[{"type":"tool_result","tool_use_id":"t1","content":"{}"}]',null,null,now()),
 ('50000000-0000-4000-8000-0000000000a1','assistant','[{"type":"text","text":"Sí, hay uno."}]',50,10,now()),
 ('50000000-0000-4000-8000-0000000000a2','user','[{"type":"text","text":"¿Hacen descuentos por volumen?"}]',null,null,now()),
 ('50000000-0000-4000-8000-0000000000a2','assistant','[{"type":"tool_use","id":"t2","name":"registrar_pregunta_sin_respuesta","input":{"pregunta":"Descuentos por volumen","motivo":"sin_politica"}}]',80,15,now()),
 ('50000000-0000-4000-8000-0000000000a3','user','[{"type":"text","text":"Mensaje antiguo fuera de la ventana"}]',null,null,now()-interval '20 days');
select set_config('t.after',pg_temp.stats()::text,true);

select is((current_setting('t.after')::jsonb->>'conversations')::integer-(current_setting('t.base')::jsonb->>'conversations')::integer,2,'two conversations in the window; the old one is left out');
select is((current_setting('t.after')::jsonb->>'loggedInConversations')::integer-(current_setting('t.base')::jsonb->>'loggedInConversations')::integer,1,'one of them was signed in');
select is((current_setting('t.after')::jsonb->>'visitorMessages')::integer-(current_setting('t.base')::jsonb->>'visitorMessages')::integer,2,'tool results are not counted as visitor messages');
select is((current_setting('t.after')::jsonb->>'catalogLookups')::integer-(current_setting('t.base')::jsonb->>'catalogLookups')::integer,1,'catalog lookups are counted');
select is((current_setting('t.after')::jsonb->>'unresolvedCount')::integer-(current_setting('t.base')::jsonb->>'unresolvedCount')::integer,1,'unresolved questions are counted');
select is((current_setting('t.after')::jsonb->>'inputTokens')::integer-(current_setting('t.base')::jsonb->>'inputTokens')::integer,230,'tokens are summed');
select is(pg_temp.count_of(current_setting('t.after')::jsonb->'rubros','rubro','gasfiteria')-pg_temp.count_of(current_setting('t.base')::jsonb->'rubros','rubro','gasfiteria'),1,'the searched rubro is counted');
select is(pg_temp.count_of(current_setting('t.after')::jsonb->'comunas','comuna','Ñuñoa')-pg_temp.count_of(current_setting('t.base')::jsonb->'comunas','comuna','Ñuñoa'),1,'the searched comuna is counted');
select ok(exists(select 1 from jsonb_array_elements(current_setting('t.after')::jsonb->'unresolved') e where e->>'question'='Descuentos por volumen' and e->>'reason'='sin_politica'),'the unresolved question is listed with its reason');
select ok(exists(select 1 from jsonb_array_elements(current_setting('t.after')::jsonb->'questions') e where e->>'text'='¿Hay gasfíteres en Ñuñoa?') and not exists(select 1 from jsonb_array_elements(current_setting('t.after')::jsonb->'questions') e where e->>'text' like 'Mensaje antiguo%'),'recent visitor questions are listed, old ones are not');
select ok(jsonb_array_length(current_setting('t.after')::jsonb->'daily')>=7,'the daily series covers the whole window');

-- Access and input
select pg_temp.as_user(2);
set local role authenticated;
select throws_ok($$select public.admin_customer_chat_stats(7)$$,'42501',null,'a moderator cannot read the statistics');
reset role;
select pg_temp.as_user(1);
set local role authenticated;
select throws_ok($$select public.admin_customer_chat_stats(0)$$,'22023',null,'a period below 1 day is refused');
select throws_ok($$select public.admin_customer_chat_stats(31)$$,'22023',null,'a period beyond the 30-day retention is refused');
reset role;

select * from finish();
rollback;
