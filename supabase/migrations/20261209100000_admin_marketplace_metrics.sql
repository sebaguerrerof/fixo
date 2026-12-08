-- Read-only marketplace metrics for administration (docs/product/FLUJO_CLIENTE.md section 3): funnel, times and health of the
-- standard requests published in the last 7, 30 or 90 days, optionally for one category. Synthetic accounts (.invalid e-mails)
-- are excluded by default so test traffic never mixes with real figures. Sandbox amounts are labeled as such and never real money.
begin;

-- Median and 90th percentile, in hours, of a set of durations in seconds.
create function private.metric_hours(seconds double precision[])
returns jsonb language sql immutable set search_path=pg_catalog as $$
 select jsonb_build_object('n',count(x),
  'median',round((percentile_cont(0.5) within group(order by x)/3600)::numeric,1),
  'p90',round((percentile_cont(0.9) within group(order by x)/3600)::numeric,1))
 from unnest(coalesce(seconds,'{}'::double precision[])) x where x is not null and x>=0;
$$;

create function public.admin_marketplace_metrics(period_days integer default 30, category text default null, exclude_synthetic boolean default true)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare since timestamptz; result jsonb;
begin
 perform private.require_administrator();
 if period_days is null or period_days not in (7,30,90) then raise exception 'Período inválido' using errcode='22023'; end if;
 since := now()-make_interval(days=>period_days);
 with r as (
  select sr.id, sr.customer_id, sr.created_at, sr.status
  from public.service_requests sr join auth.users u on u.id=sr.customer_id
  where sr.created_at>=since and sr.priority='standard' and (category is null or sr.category_id=category)
  and (not coalesce(exclude_synthetic,true) or lower(u.email) not like '%.invalid')),
 fq as (select r.id, min(e.created_at) first_quote from r join private.marketplace_events e on e.request_id=r.id and e.action='quote_submitted' group by r.id),
 j as (select jb.id, jb.service_request_id, jb.created_at, jb.status, jb.customer_confirmed_at, r.created_at request_created_at
  from public.jobs jb join r on r.id=jb.service_request_id),
 paid as (select o.job_id, min(o.paid_at) paid_at from private.payment_orders o join j on j.id=o.job_id
  where o.origin='initial' and o.status='paid' group by o.job_id),
 sched as (select distinct p.job_id from private.job_schedule_proposals p join j on j.id=p.job_id where p.state='accepted'),
 rev as (select rv.job_id, rv.stars from private.job_reviews rv join j on j.id=rv.job_id where rv.hidden_at is null),
 inv as (select i.* from private.service_request_invitations i join r on r.id=i.request_id),
 money as (select o.professional_amount_clp, o.platform_fee_clp, o.total_clp from private.payment_orders o join j on j.id=o.job_id where o.status='paid')
 select jsonb_build_object(
  'periodDays',period_days,'category',category,'excludeSynthetic',coalesce(exclude_synthetic,true),'generatedAt',now(),
  'funnel',jsonb_build_object(
   'published',(select count(*) from r),
   'directed',(select count(*) from inv),
   'withQuote',(select count(*) from fq),
   'accepted',(select count(*) from j),
   'paid',(select count(*) from paid),
   'scheduled',(select count(*) from sched),
   'completed',(select count(*) from j where j.status='completed'),
   'rated',(select count(*) from rev)),
  'timesHours',jsonb_build_object(
   'publishToFirstQuote',private.metric_hours((select array_agg(extract(epoch from fq.first_quote-r.created_at)) from fq join r on r.id=fq.id)),
   'publishToAcceptance',private.metric_hours((select array_agg(extract(epoch from j.created_at-j.request_created_at)) from j)),
   'acceptanceToPayment',private.metric_hours((select array_agg(extract(epoch from paid.paid_at-j.created_at)) from paid join j on j.id=paid.job_id)),
   'paymentToCompletion',private.metric_hours((select array_agg(extract(epoch from j.customer_confirmed_at-paid.paid_at)) from paid join j on j.id=paid.job_id where j.customer_confirmed_at is not null))),
  'health',jsonb_build_object(
   'cancelledRequests',(select count(*) from r where r.status='cancelled'),
   'cancelledJobs',(select count(*) from j where j.status='cancelled'),
   'jobsWithIncidents',(select count(distinct i.job_id) from private.job_incidents i join j on j.id=i.job_id),
   'directedAnsweredInTime',(select count(*) from inv where coalesce(inv.quoted_at,inv.declined_at)<=inv.expires_at),
   'directedDeclined',(select count(*) from inv where inv.declined_at is not null),
   'directedOpened',(select count(*) from inv where inv.opened_at is not null),
   'ratingAverage',(select round(avg(rev.stars)::numeric,1) from rev),
   'returningCustomers90d',(select count(*) from (select sr.customer_id from public.service_requests sr join auth.users u on u.id=sr.customer_id
     where sr.created_at>=now()-interval '90 days' and sr.priority='standard' and (category is null or sr.category_id=category)
     and (not coalesce(exclude_synthetic,true) or lower(u.email) not like '%.invalid') group by sr.customer_id having count(*)>=2) c)),
  'sandboxAmountsClp',jsonb_build_object(
   'professional',(select coalesce(sum(professional_amount_clp),0) from money),
   'platformFee',(select coalesce(sum(platform_fee_clp),0) from money),
   'total',(select coalesce(sum(total_clp),0) from money))) into result;
 return result;
end; $$;

revoke all on function private.metric_hours(double precision[]) from public, anon, authenticated, service_role;
revoke all on function public.admin_marketplace_metrics(integer,text,boolean) from public, anon;
grant execute on function public.admin_marketplace_metrics(integer,text,boolean) to authenticated;

commit;
