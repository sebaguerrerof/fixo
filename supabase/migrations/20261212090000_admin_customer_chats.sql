-- Read-only access for the superadmin to the conversations of the home page assistant (stored anonymously for 30 days).
-- The tables stay unreadable to every role; these two functions are the only way in, and they re-check the superadmin.
begin;

-- Most recent first. Conversations that never got a visitor message are not listed. before_seen pages backwards.
create function public.admin_customer_chat_sessions(page_size integer default 50, before_seen timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
begin
 perform private.require_superadmin();
 if page_size is null or page_size not between 1 and 100 then raise exception 'Tamaño de página inválido' using errcode='22023'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'createdAt',s.created_at,'lastSeenAt',s.last_seen_at,'turns',s.user_turns,'firstMessage',s.first_message) order by s.last_seen_at desc)
  from (select c.id,c.created_at,c.last_seen_at,c.user_turns,
         (select left(m.content->0->>'text',160) from private.customer_chat_messages m where m.session_id=c.id and m.role='user' and m.content->0->>'type'='text' order by m.id limit 1) as first_message
        from private.customer_chat_sessions c
        where (before_seen is null or c.last_seen_at<before_seen)
          and exists(select 1 from private.customer_chat_messages x where x.session_id=c.id and x.role='user' and x.content->0->>'type'='text')
        order by c.last_seen_at desc limit page_size) s),'[]'::jsonb);
end; $$;

create function public.admin_customer_chat_messages(target uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
begin
 perform private.require_superadmin();
 if not exists(select 1 from private.customer_chat_sessions where id=target) then raise exception 'Conversación no encontrada' using errcode='P0002'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'role',m.role,'content',m.content,'createdAt',m.created_at) order by m.id) from private.customer_chat_messages m where m.session_id=target),'[]'::jsonb);
end; $$;

revoke all on function public.admin_customer_chat_sessions(integer,timestamptz), public.admin_customer_chat_messages(uuid) from public, anon, authenticated;
grant execute on function public.admin_customer_chat_sessions(integer,timestamptz), public.admin_customer_chat_messages(uuid) to authenticated;

commit;
