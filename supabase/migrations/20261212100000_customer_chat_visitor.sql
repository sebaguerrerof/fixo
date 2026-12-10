-- When a signed-in person talks to the home assistant, the conversation is linked to their account so the superadmin can see
-- who is asking. Anonymous visitors stay anonymous. The model never receives this link.
begin;

alter table private.customer_chat_sessions add column user_id uuid references public.profiles(id) on delete set null;
create index customer_chat_sessions_user_idx on private.customer_chat_sessions(user_id) where user_id is not null;

-- Links a conversation to an account once; later calls never change an existing link. Service role only.
create function public.customer_chat_link_visitor(target uuid, visitor uuid)
returns void language plpgsql security definer set search_path=pg_catalog as $$
begin
 perform private.require_service_role();
 update private.customer_chat_sessions set user_id=visitor
 where id=target and user_id is null and last_seen_at>=now()-interval '30 days' and exists(select 1 from public.profiles where id=visitor);
end; $$;
revoke all on function public.customer_chat_link_visitor(uuid,uuid) from public, anon, authenticated;
grant execute on function public.customer_chat_link_visitor(uuid,uuid) to service_role;

-- Same signature as before; now each conversation also carries who is asking (null when anonymous).
create or replace function public.admin_customer_chat_sessions(page_size integer default 50, before_seen timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
begin
 perform private.require_superadmin();
 if page_size is null or page_size not between 1 and 100 then raise exception 'Tamaño de página inválido' using errcode='22023'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'createdAt',s.created_at,'lastSeenAt',s.last_seen_at,'turns',s.user_turns,'firstMessage',s.first_message,
    'visitor',case when s.user_id is null then null else jsonb_build_object('id',s.user_id,'name',s.full_name,'email',s.email,'role',s.role) end) order by s.last_seen_at desc)
  from (select c.id,c.created_at,c.last_seen_at,c.user_turns,c.user_id,p.full_name,p.role,u.email,
         (select left(m.content->0->>'text',160) from private.customer_chat_messages m where m.session_id=c.id and m.role='user' and m.content->0->>'type'='text' order by m.id limit 1) as first_message
        from private.customer_chat_sessions c
        left join public.profiles p on p.id=c.user_id
        left join auth.users u on u.id=c.user_id
        where (before_seen is null or c.last_seen_at<before_seen)
          and exists(select 1 from private.customer_chat_messages x where x.session_id=c.id and x.role='user' and x.content->0->>'type'='text')
        order by c.last_seen_at desc limit page_size) s),'[]'::jsonb);
end; $$;

commit;
