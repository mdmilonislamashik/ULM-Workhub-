-- ULM WorkHub: final auth + Premium Profile repair
-- Run this entire file once in Supabase SQL Editor using the postgres role.
-- Safe to run repeatedly.

create extension if not exists pgcrypto;

-- Keep the admin check independent from profiles RLS.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
      and (
        not exists (
          select 1
          from information_schema.columns
          where table_schema = 'public'
            and table_name = 'profiles'
            and column_name = 'account_status'
        )
        or coalesce(p.account_status, 'active') = 'active'
      )
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
on public.profiles for select to authenticated
using (auth.uid() = id or public.is_admin());

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
on public.profiles for update to authenticated
using (auth.uid() = id or public.is_admin())
with check (auth.uid() = id or public.is_admin());

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
on public.profiles for insert to authenticated
with check (auth.uid() = id);

create table if not exists public.profile_access (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  transaction_id text not null unique,
  provider_payment_id text,
  amount numeric(12,2) not null default 499,
  currency text not null default 'BDT',
  status text not null default 'pending'
    check (status in ('pending','paid','failed','refunded')),
  paid_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists profile_access_status_idx
  on public.profile_access(status);
create unique index if not exists profile_access_paid_user_idx
  on public.profile_access(user_id) where status = 'paid';

alter table public.profile_access enable row level security;

drop policy if exists "users read own profile access" on public.profile_access;
create policy "users read own profile access"
on public.profile_access for select to authenticated
using (auth.uid() = user_id or public.is_admin());

drop policy if exists "admins manage profile access" on public.profile_access;
create policy "admins manage profile access"
on public.profile_access for all to authenticated
using (public.is_admin())
with check (public.is_admin());

grant select on public.profile_access to authenticated;
grant insert, update, delete on public.profile_access to authenticated;
