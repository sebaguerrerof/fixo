-- Job reviews: after confirming a completed job, the customer rates the technician once (1 to 5 stars, optional comment).
-- Reviews are immutable; an administrator can hide one (with a reason) and that is the only change allowed. Public metrics
-- (rating, review_count, completed_jobs) are recomputed from the source tables, never edited by hand.
begin;

create table private.job_reviews(
 job_id uuid primary key references public.jobs(id) on delete cascade,
 technician_id uuid not null references public.profiles(id) on delete cascade,
 customer_id uuid not null references public.profiles(id) on delete cascade,
 stars smallint not null check(stars between 1 and 5),
 comment text check(comment is null or length(trim(comment)) between 10 and 1000),
 created_at timestamptz not null default now(),
 hidden_at timestamptz,
 hidden_by uuid references public.profiles(id),
 hidden_reason text check(hidden_reason is null or length(trim(hidden_reason)) between 10 and 500),
 check((hidden_at is null) = (hidden_by is null) and (hidden_at is null) = (hidden_reason is null)));
create index job_reviews_technician_idx on private.job_reviews(technician_id, created_at desc);
create index job_reviews_customer_idx on private.job_reviews(customer_id);
create index job_reviews_hidden_by_idx on private.job_reviews(hidden_by);
alter table private.job_reviews enable row level security;
revoke all on private.job_reviews from public, anon, authenticated, service_role;

-- Only hiding may change a review, and only once.
create function private.job_reviews_guard()
returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if tg_op='DELETE' then raise exception 'Las calificaciones no se eliminan' using errcode='42501'; end if;
 if old.hidden_at is not null or new.job_id<>old.job_id or new.technician_id<>old.technician_id or new.customer_id<>old.customer_id
  or new.stars<>old.stars or new.comment is distinct from old.comment or new.created_at<>old.created_at or new.hidden_at is null then
  raise exception 'Las calificaciones no se modifican' using errcode='42501'; end if;
 return new;
end; $$;
create trigger job_reviews_guard before update or delete on private.job_reviews for each row execute function private.job_reviews_guard();

create function private.refresh_technician_metrics(target uuid)
returns void language sql security definer set search_path=pg_catalog as $$
 update public.technician_metrics m set
  rating=coalesce((select round(avg(r.stars)::numeric,1) from private.job_reviews r where r.technician_id=target and r.hidden_at is null),0),
  review_count=(select count(*) from private.job_reviews r where r.technician_id=target and r.hidden_at is null),
  completed_jobs=(select count(*) from public.jobs j where j.technician_id=target and j.status='completed'),
  updated_at=now()
 where m.technician_id=target;
$$;

create function private.refresh_metrics_on_job_completion()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if new.status is distinct from old.status and 'completed' in (new.status, old.status) then perform private.refresh_technician_metrics(new.technician_id); end if;
 return new;
end; $$;
create trigger refresh_metrics_on_job_completion after update of status on public.jobs for each row execute function private.refresh_metrics_on_job_completion();

create function public.job_submit_review(target_job uuid, stars integer, review_comment text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid; j public.jobs; clean text := nullif(trim(coalesce(review_comment,'')),'');
begin
 actor := private.marketplace_actor('customer');
 select * into j from public.jobs where id=target_job for update;
 if not found or j.customer_id<>actor then raise exception 'Trabajo no disponible' using errcode='42501'; end if;
 if j.status<>'completed' then raise exception 'Solo puedes calificar un trabajo terminado' using errcode='PT409'; end if;
 if stars is null or stars not between 1 and 5 or (clean is not null and length(clean) not between 10 and 1000) then
  raise exception 'Calificación inválida' using errcode='22023'; end if;
 if exists(select 1 from private.job_reviews where job_id=target_job) then raise exception 'Ya calificaste este trabajo' using errcode='PT409'; end if;
 insert into private.job_reviews(job_id,technician_id,customer_id,stars,comment) values(target_job,j.technician_id,actor,stars,clean);
 perform private.job_emit(target_job,actor,'job_reviewed',j.status,j.status,jsonb_build_object('stars',stars));
 perform private.refresh_technician_metrics(j.technician_id);
 return jsonb_build_object('stars',stars,'comment',clean);
end; $$;

-- The review of a job, for its customer, its technician or an administrator.
create function public.job_review(target_job uuid)
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select jsonb_build_object('stars',r.stars,'comment',r.comment,'createdAt',r.created_at,'hidden',r.hidden_at is not null)
 from private.job_reviews r
 where r.job_id=target_job and private.is_active_account()
 and (r.customer_id=(select auth.uid()) or r.technician_id=(select auth.uid()) or private.is_admin());
$$;

-- Visible reviews of a public technician. Only the customer's first name is shown.
create function public.technician_public_reviews(technician_slug text, page_number integer default 1)
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select coalesce(jsonb_agg(jsonb_build_object('stars',x.stars,'comment',x.comment,'createdAt',x.created_at,'customerName',x.first_name) order by x.created_at desc),'[]')
 from (select r.stars,r.comment,r.created_at,split_part(trim(p.full_name),' ',1) first_name
  from public.technician_profiles t join private.job_reviews r on r.technician_id=t.user_id join public.profiles p on p.id=r.customer_id
  where t.slug=technician_slug and private.public_technician(t.user_id) and r.hidden_at is null
  order by r.created_at desc limit 20 offset (greatest(coalesce(page_number,1),1)-1)*20) x;
$$;

create function public.admin_hide_review(target_job uuid, reason text)
returns void language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid := auth.uid(); technician uuid; clean text := trim(coalesce(reason,''));
begin
 perform private.require_administrator();
 if length(clean) not between 10 and 500 then raise exception 'Explica el motivo (10 a 500 caracteres)' using errcode='22023'; end if;
 update private.job_reviews set hidden_at=now(), hidden_by=actor, hidden_reason=clean where job_id=target_job and hidden_at is null
  returning technician_id into technician;
 if technician is null then raise exception 'Calificación no disponible' using errcode='PT409'; end if;
 perform private.job_emit(target_job,actor,'review_hidden',null,null);
 perform private.refresh_technician_metrics(technician);
end; $$;

-- Completed jobs that existed before this migration are counted now.
select private.refresh_technician_metrics(technician_id) from public.technician_metrics;

revoke all on function private.job_reviews_guard(), private.refresh_technician_metrics(uuid), private.refresh_metrics_on_job_completion()
 from public, anon, authenticated, service_role;
revoke all on function public.job_submit_review(uuid,integer,text), public.job_review(uuid), public.technician_public_reviews(text,integer),
 public.admin_hide_review(uuid,text) from public, anon;
grant execute on function public.job_submit_review(uuid,integer,text), public.job_review(uuid), public.admin_hide_review(uuid,text) to authenticated;
grant execute on function public.technician_public_reviews(text,integer) to anon, authenticated;

commit;
