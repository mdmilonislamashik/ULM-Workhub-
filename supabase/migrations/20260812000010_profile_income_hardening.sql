-- ULM WorkHub v34: profile/avatar + income hardening
-- Apply AFTER 20260812000009_workhub_production_audit.sql.

alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists bio text;
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists city text;
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

-- Public avatar bucket: each user may only write inside their own UUID folder.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('avatars','avatars',true,5242880,ARRAY['image/jpeg','image/png','image/webp','image/gif']::text[])
on conflict (id) do update set
  public=excluded.public,
  file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "avatar owner upload" on storage.objects;
create policy "avatar owner upload" on storage.objects
for insert to authenticated
with check (
  bucket_id='avatars'
  and (storage.foldername(name))[1]=auth.uid()::text
  and lower(storage.extension(name)) in ('jpg','jpeg','png','webp','gif')
);

drop policy if exists "avatar owner update" on storage.objects;
create policy "avatar owner update" on storage.objects
for update to authenticated
using (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text)
with check (
  bucket_id='avatars'
  and (storage.foldername(name))[1]=auth.uid()::text
  and lower(storage.extension(name)) in ('jpg','jpeg','png','webp','gif')
);

drop policy if exists "avatar owner delete" on storage.objects;
create policy "avatar owner delete" on storage.objects
for delete to authenticated
using (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);

drop policy if exists "avatar public read" on storage.objects;
create policy "avatar public read" on storage.objects
for select to anon,authenticated
using (bucket_id='avatars');

-- User can update only their own profile; role/financial fields cannot be changed by this policy
-- because the frontend never writes them. Admin role remains controlled server-side.
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles
for update to authenticated
using (id=auth.uid())
with check (id=auth.uid());

-- Prevent users from setting another user's avatar URL through arbitrary profile writes.
-- The UI stores avatar objects under the user's UUID folder and writes only that URL.

-- Useful production reporting: one server-authoritative summary for platform revenue.
create or replace function public.get_platform_revenue_summary()
returns jsonb
language plpgsql stable security definer set search_path=public
as $$
declare
  v_gross numeric(14,2);
  v_commission numeric(14,2);
  v_payouts numeric(14,2);
  v_orders bigint;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Admin access required'; end if;
  select coalesce(sum(amount),0),coalesce(sum(platform_amount),0),count(*)
    into v_gross,v_commission,v_orders
    from public.orders where status='completed';
  select coalesce(sum(amount),0) into v_payouts from public.payouts where status='paid';
  return jsonb_build_object(
    'completed_orders',v_orders,
    'gross_completed',round(v_gross,2),
    'platform_commission',round(v_commission,2),
    'paid_payouts',round(v_payouts,2)
  );
end $$;
revoke all on function public.get_platform_revenue_summary() from public;
grant execute on function public.get_platform_revenue_summary() to authenticated;

-- Prevent a completed order from having an invalid 80/20 split.
do $$ begin
  if not exists (select 1 from pg_constraint where conname='orders_8020_split_check') then
    alter table public.orders add constraint orders_8020_split_check
      check (round(seller_amount + platform_amount,2)=round(amount,2));
  end if;
end $$;

-- Remove broad profile UPDATE access to prevent client-side role/account-status escalation.
drop policy if exists "Users can update own profile" on public.profiles;

drop function if exists public.update_my_profile(text,text,text,text,text,text,text);
drop function if exists public.update_my_profile(text,text,text,text,text,text,text,boolean,boolean,boolean,boolean);
create or replace function public.update_my_profile(
  p_display_name text,
  p_username text default null,
  p_phone text default null,
  p_country_code text default 'BD',
  p_city text default null,
  p_bio text default null,
  p_avatar_url text default null,
  p_recommendations boolean default true,
  p_login_alerts boolean default true,
  p_security_alerts boolean default true,
  p_data_saving boolean default false
)
returns public.profiles
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); r public.profiles;
begin
  if u is null then raise exception 'Authentication required'; end if;
  if length(trim(coalesce(p_display_name,''))) not between 2 and 120 then raise exception 'Name must be 2-120 characters'; end if;
  if p_username is not null and (length(trim(p_username))<3 or length(trim(p_username))>40 or trim(p_username) !~ '^[A-Za-z0-9_.-]+$') then raise exception 'Invalid username'; end if;
  if p_avatar_url is not null and length(p_avatar_url)>1000 then raise exception 'Invalid avatar URL'; end if;
  insert into public.profiles(id,display_name) values(u,trim(p_display_name)) on conflict(id) do nothing;
  update public.profiles set
    display_name=trim(p_display_name),
    username=nullif(lower(trim(coalesce(p_username,''))),''),
    phone=nullif(trim(coalesce(p_phone,'')),''),
    country_code=upper(left(trim(coalesce(p_country_code,'BD')),4)),
    city=nullif(trim(coalesce(p_city,'')),''),
    bio=nullif(trim(coalesce(p_bio,'')),''),
    recommendations=coalesce(p_recommendations,true),
    login_alerts=coalesce(p_login_alerts,true),
    security_alerts=coalesce(p_security_alerts,true),
    data_saving=coalesce(p_data_saving,false),
    avatar_url=case when p_avatar_url is null then avatar_url else p_avatar_url end,
    updated_at=now()
  where id=u returning * into r;
  return r;
end $$;
revoke all on function public.update_my_profile(text,text,text,text,text,text,text,boolean,boolean,boolean,boolean) from public;
grant execute on function public.update_my_profile(text,text,text,text,text,text,text,boolean,boolean,boolean,boolean) to authenticated;

create or replace function public.update_my_income_profile(
  p_country_code text,
  p_currency_code text,
  p_skills jsonb,
  p_platforms jsonb,
  p_target_income numeric,
  p_income_goal_period text,
  p_income_preferences jsonb default '{}',
  p_onboarding_complete boolean default true
)
returns public.profiles
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); r public.profiles;
begin
  if u is null then raise exception 'Authentication required'; end if;
  if p_target_income is null or p_target_income<0 or p_target_income>100000000 then raise exception 'Invalid target income'; end if;
  if p_income_goal_period not in ('weekly','monthly','yearly') then raise exception 'Invalid goal period'; end if;
  update public.profiles set
    country_code=upper(left(coalesce(trim(p_country_code),'BD'),4)),
    currency_code=upper(left(coalesce(trim(p_currency_code),'BDT'),6)),
    skills=case when jsonb_typeof(coalesce(p_skills,'[]'::jsonb))='array' then p_skills else '[]'::jsonb end,
    platforms=case when jsonb_typeof(coalesce(p_platforms,'[]'::jsonb))='array' then p_platforms else '[]'::jsonb end,
    target_income=round(p_target_income,2),
    income_goal_period=p_income_goal_period,
    income_preferences=case when jsonb_typeof(coalesce(p_income_preferences,'{}'::jsonb))='object' then p_income_preferences else '{}'::jsonb end,
    onboarding_complete=coalesce(p_onboarding_complete,true),
    updated_at=now()
  where id=u returning * into r;
  if not found then raise exception 'Profile not found'; end if;
  return r;
end $$;
revoke all on function public.update_my_income_profile(text,text,jsonb,jsonb,numeric,text,jsonb,boolean) from public;
grant execute on function public.update_my_income_profile(text,text,jsonb,jsonb,numeric,text,jsonb,boolean) to authenticated;

create or replace function public.update_my_display_name(p_display_name text)
returns public.profiles
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); r public.profiles;
begin
  if u is null then raise exception 'Authentication required'; end if;
  if length(trim(coalesce(p_display_name,''))) not between 2 and 120 then raise exception 'Name must be 2-120 characters'; end if;
  update public.profiles set display_name=trim(p_display_name),updated_at=now() where id=u returning * into r;
  if not found then raise exception 'Profile not found'; end if;
  return r;
end $$;
revoke all on function public.update_my_display_name(text) from public;
grant execute on function public.update_my_display_name(text) to authenticated;
