-- ULM WorkHub v36: admin/profile production repair
-- Idempotent. Run after the existing WorkHub migrations.
-- Fixes missing profile columns, auto-creates profiles for Auth users,
-- and restores the intended owner admin account without weakening RBAC.

create extension if not exists pgcrypto;

alter table public.profiles add column if not exists display_name text;
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists role text not null default 'user';
alter table public.profiles add column if not exists country_code text default 'BD';
alter table public.profiles add column if not exists currency_code text default 'BDT';
alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists city text;
alter table public.profiles add column if not exists bio text;
alter table public.profiles add column if not exists recommendations boolean not null default true;
alter table public.profiles add column if not exists login_alerts boolean not null default true;
alter table public.profiles add column if not exists security_alerts boolean not null default true;
alter table public.profiles add column if not exists data_saving boolean not null default false;
alter table public.profiles add column if not exists skills jsonb not null default '[]'::jsonb;
alter table public.profiles add column if not exists platforms jsonb not null default '[]'::jsonb;
alter table public.profiles add column if not exists target_income numeric(12,2) not null default 0;
alter table public.profiles add column if not exists income_goal_period text not null default 'monthly';
alter table public.profiles add column if not exists income_preferences jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists onboarding_complete boolean not null default false;
alter table public.profiles add column if not exists account_status text not null default 'active';
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

-- Normalize legacy/null values before constraints/policies depend on them.
update public.profiles set role='user' where role is null or role not in ('user','editor','admin');
update public.profiles set account_status='active' where account_status is null or account_status='';
update public.profiles set currency_code='BDT' where currency_code is null or currency_code='';
update public.profiles set country_code='BD' where country_code is null or country_code='';

-- Keep the role domain strict even if an older table was created without it.
do $$ begin
  if not exists (select 1 from pg_constraint where conname='profiles_role_check') then
    alter table public.profiles add constraint profiles_role_check check (role in ('user','editor','admin'));
  end if;
exception when duplicate_object then null; end $$;

do $$ begin
  if not exists (select 1 from pg_constraint where conname='profiles_income_goal_period_check') then
    alter table public.profiles add constraint profiles_income_goal_period_check check (income_goal_period in ('weekly','monthly','yearly'));
  end if;
exception when duplicate_object then null; end $$;

-- Ensure every newly authenticated user gets a profile row.
create or replace function public.handle_new_workhub_user()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
begin
  insert into public.profiles(id, display_name, country_code, currency_code)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'name'),''), nullif(split_part(new.email,'@',1),''), 'WorkHub Member'),
    coalesce(nullif(upper(new.raw_user_meta_data->>'country_code'),''),'BD'),
    coalesce(nullif(upper(new.raw_user_meta_data->>'currency_code'),''),'BDT')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_workhub on auth.users;
create trigger on_auth_user_created_workhub
after insert on auth.users
for each row execute function public.handle_new_workhub_user();

-- Repair missing profiles for users who already existed before the trigger.
insert into public.profiles(id, display_name, country_code, currency_code)
select u.id,
       coalesce(nullif(trim(u.raw_user_meta_data->>'name'),''), nullif(split_part(u.email,'@',1),''), 'WorkHub Member'),
       coalesce(nullif(upper(u.raw_user_meta_data->>'country_code'),''),'BD'),
       coalesce(nullif(upper(u.raw_user_meta_data->>'currency_code'),''),'BDT')
from auth.users u
on conflict (id) do nothing;

-- Restore the intended owner account. This does not grant admin to arbitrary users.
-- Change this email if the deployment owner uses another Auth account.
update public.profiles p
set role='admin', account_status='active', updated_at=now()
from auth.users u
where u.id=p.id
  and lower(coalesce(u.email,''))=lower('mdmilonislamashik@gmail.com');

-- Admin authorization remains server/RLS controlled.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path=public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id=auth.uid()
      and p.role='admin'
      and coalesce(p.account_status,'active')='active'
  );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- Profile reads/writes remain limited to the owner or an authenticated admin.
alter table public.profiles enable row level security;
drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile" on public.profiles
for select to authenticated
using (auth.uid()=id or public.is_admin());

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile" on public.profiles
for insert to authenticated
with check (auth.uid()=id);

-- Never allow a browser user to self-promote.
drop trigger if exists protect_profile_role on public.profiles;
create or replace function public.prevent_workhub_role_change()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
begin
  if old.role is distinct from new.role and coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'Only server-side administration can change user roles';
  end if;
  return new;
end;
$$;
create trigger protect_profile_role
before update on public.profiles
for each row execute function public.prevent_workhub_role_change();
