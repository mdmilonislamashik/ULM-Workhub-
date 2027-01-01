-- ULM WorkHub Revenue Engine
-- Run AFTER 20260812000015_ad_settings_sitewide.sql.
-- Server-authoritative revenue events for premium sales and marketplace commission.

create or replace function public.record_revenue_event(
  p_source text,
  p_amount numeric,
  p_currency text default 'BDT',
  p_external_id text default null,
  p_note text default null,
  p_occurred_at timestamptz default now()
)
returns public.revenue_events
language plpgsql
security definer
set search_path=public
as $$
declare r public.revenue_events;
begin
  if coalesce(p_amount,0) <= 0 then raise exception 'Revenue amount must be positive'; end if;
  insert into public.revenue_events(source,amount,currency,external_id,note,occurred_at)
  values(left(trim(p_source),60),round(p_amount,2),upper(coalesce(p_currency,'BDT')),nullif(left(trim(p_external_id),180),''),left(trim(coalesce(p_note,'')),500),coalesce(p_occurred_at,now()))
  on conflict (external_id) do update set amount=excluded.amount,currency=excluded.currency,note=excluded.note,occurred_at=excluded.occurred_at
  returning * into r;
  return r;
end $$;
revoke all on function public.record_revenue_event(text,numeric,text,text,text,timestamptz) from public;
grant execute on function public.record_revenue_event(text,numeric,text,text,text,timestamptz) to service_role;

-- Admin reporting helper with revenue source totals.
create or replace function public.get_revenue_breakdown()
returns jsonb
language plpgsql stable security definer set search_path=public
as $$
declare result jsonb;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Admin access required'; end if;
  select coalesce(jsonb_object_agg(source,total), '{}'::jsonb) into result
  from (select source,round(sum(amount),2) total from public.revenue_events group by source order by source) x;
  return result;
end $$;
revoke all on function public.get_revenue_breakdown() from public;
grant execute on function public.get_revenue_breakdown() to authenticated;
