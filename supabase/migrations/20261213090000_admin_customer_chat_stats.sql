-- Statistics of the home assistant for the superadmin: volume, who uses it, what rubros people search, which questions the
-- agent could not resolve (it logs them with a tool call), and the visitors' recent questions for the admin to group by topic.
-- Read-only; conversations are anonymous and kept 30 days, so the window is at most 30 days.
begin;

create function public.admin_customer_chat_stats(period_days integer default 7)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare since timestamptz; result jsonb;
begin
 perform private.require_superadmin();
 if period_days is null or period_days not between 1 and 30 then raise exception 'Período inválido' using errcode='22023'; end if;
 since := now()-make_interval(days=>period_days);
 result := (
  with msgs as (
    select m.id,m.session_id,m.role,m.content,m.input_tokens,m.output_tokens,m.created_at,s.user_id
    from private.customer_chat_messages m join private.customer_chat_sessions s on s.id=m.session_id where m.created_at>=since),
  visitor as (select * from msgs where role='user' and content->0->>'type'='text'),
  tools as (select m.session_id,m.created_at,b from msgs m, jsonb_array_elements(m.content) b where m.role='assistant' and b->>'type'='tool_use'),
  days as (select generate_series((since at time zone 'America/Santiago')::date,(now() at time zone 'America/Santiago')::date,interval '1 day')::date as day),
  per_day as (select (created_at at time zone 'America/Santiago')::date as day,count(distinct session_id) as n,count(*) as m from visitor group by 1)
  select jsonb_build_object(
   'periodDays',period_days,
   'conversations',(select count(distinct session_id) from visitor),
   'loggedInConversations',(select count(distinct session_id) from visitor where user_id is not null),
   'visitorMessages',(select count(*) from visitor),
   'assistantReplies',(select count(*) from msgs where role='assistant' and exists(select 1 from jsonb_array_elements(content) b where b->>'type'='text')),
   'inputTokens',coalesce((select sum(input_tokens) from msgs),0),
   'outputTokens',coalesce((select sum(output_tokens) from msgs),0),
   'catalogLookups',(select count(*) from tools where b->>'name'='consultar_catalogo'),
   'unresolvedCount',(select count(*) from tools where b->>'name'='registrar_pregunta_sin_respuesta'),
   'daily',(select coalesce(jsonb_agg(jsonb_build_object('day',d.day,'conversations',coalesce(p.n,0),'messages',coalesce(p.m,0)) order by d.day),'[]'::jsonb) from days d left join per_day p on p.day=d.day),
   'rubros',(select coalesce(jsonb_agg(jsonb_build_object('rubro',r.rubro,'count',r.n) order by r.n desc,r.rubro),'[]'::jsonb) from (
      select lower(trim(b->'input'->>'rubro')) as rubro,count(*) as n from tools where b->>'name'='consultar_catalogo' and nullif(trim(b->'input'->>'rubro'),'') is not null group by 1 order by 2 desc,1 limit 10) r),
   'comunas',(select coalesce(jsonb_agg(jsonb_build_object('comuna',r.comuna,'count',r.n) order by r.n desc,r.comuna),'[]'::jsonb) from (
      select trim(b->'input'->>'comuna') as comuna,count(*) as n from tools where b->>'name'='consultar_catalogo' and nullif(trim(b->'input'->>'comuna'),'') is not null group by 1 order by 2 desc,1 limit 10) r),
   'unresolved',(select coalesce(jsonb_agg(jsonb_build_object('at',u.created_at,'sessionId',u.session_id,'question',left(u.b->'input'->>'pregunta',200),'reason',u.b->'input'->>'motivo') order by u.created_at desc),'[]'::jsonb) from (
      select session_id,created_at,b from tools where b->>'name'='registrar_pregunta_sin_respuesta' order by created_at desc limit 50) u),
   'questions',(select coalesce(jsonb_agg(jsonb_build_object('text',q.t,'at',q.created_at,'sessionId',q.session_id) order by q.created_at desc),'[]'::jsonb) from (
      select left(content->0->>'text',200) as t,created_at,session_id from visitor order by created_at desc limit 400) q)
  ));
 return result;
end; $$;

revoke all on function public.admin_customer_chat_stats(integer) from public, anon, authenticated;
grant execute on function public.admin_customer_chat_stats(integer) to authenticated;

commit;
