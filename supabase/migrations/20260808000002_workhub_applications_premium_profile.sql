-- ULM WorkHub: application intake + paid premium profile access
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  full_name text not null,
  email text not null,
  phone text,
  date_of_birth date,
  country text,
  address text,
  application_type text,
  purpose text,
  description text,
  notes text,
  payment_method text,
  transaction_id text,
  payment_number text,
  amount numeric(12,2) not null default 0,
  status text not null default 'pending' check(status in ('pending','approved','completed','rejected','failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists applications_status_idx on public.applications(status);
create index if not exists applications_created_at_idx on public.applications(created_at desc);
alter table public.applications enable row level security;
drop policy if exists "public can submit applications" on public.applications;
create policy "public can submit applications" on public.applications for insert to anon, authenticated with check(true);
drop policy if exists "admins manage applications" on public.applications;
create policy "admins manage applications" on public.applications for all to authenticated using(public.is_admin()) with check(public.is_admin());

create table if not exists public.profile_access (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  transaction_id text not null unique,
  provider_payment_id text,
  amount numeric(12,2) not null default 499,
  currency text not null default 'BDT',
  status text not null default 'pending' check(status in ('pending','paid','failed','refunded')),
  paid_at timestamptz,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create unique index if not exists profile_access_paid_user_idx on public.profile_access(user_id) where status='paid';
create index if not exists profile_access_status_idx on public.profile_access(status);
alter table public.profile_access enable row level security;
drop policy if exists "users read own profile access" on public.profile_access;
create policy "users read own profile access" on public.profile_access for select to authenticated using(auth.uid()=user_id or public.is_admin());
drop policy if exists "admins manage profile access" on public.profile_access;
create policy "admins manage profile access" on public.profile_access for all to authenticated using(public.is_admin()) with check(public.is_admin());
