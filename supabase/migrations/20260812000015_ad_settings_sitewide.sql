-- ULM WorkHub: sitewide advertising configuration
-- Migration: 20260812000015_ad_settings_sitewide.sql
-- Purpose:
--   Stores the public AdSense configuration used by js/ads.js and admin/ads.html.
--   Publisher/slot identifiers are configuration values, not payment secrets.
--   Public users may read enabled configuration; only admins may write it.
--
-- IMPORTANT:
--   Apply this migration SQL in Supabase SQL Editor or through Supabase CLI.
--   Do NOT paste the filename itself into SQL Editor.

create table if not exists public.ad_settings (
  id integer primary key check (id = 1),
  enabled boolean not null default false,
  publisher_id text not null default '',
  auto_ads boolean not null default false,
  require_consent boolean not null default true,
  top_slot text not null default '',
  mid_slot text not null default '',
  bottom_slot text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.ad_settings
  add column if not exists enabled boolean not null default false,
  add column if not exists publisher_id text not null default '',
  add column if not exists auto_ads boolean not null default false,
  add column if not exists require_consent boolean not null default true,
  add column if not exists top_slot text not null default '',
  add column if not exists mid_slot text not null default '',
  add column if not exists bottom_slot text not null default '',
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists updated_by uuid references auth.users(id) on delete set null;

insert into public.ad_settings (id)
values (1)
on conflict (id) do nothing;

alter table public.ad_settings enable row level security;

drop policy if exists "ad_settings_public_read" on public.ad_settings;
create policy "ad_settings_public_read"
on public.ad_settings
for select
to anon, authenticated
using (true);

drop policy if exists "ad_settings_admin_update" on public.ad_settings;
create policy "ad_settings_admin_update"
on public.ad_settings
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "ad_settings_admin_insert" on public.ad_settings;
create policy "ad_settings_admin_insert"
on public.ad_settings
for insert
to authenticated
with check (public.is_admin());

grant select on public.ad_settings to anon, authenticated;
grant insert, update on public.ad_settings to authenticated;

comment on table public.ad_settings is
'Public advertising configuration. Publisher ID and ad slot IDs are not payment secrets. Admin-only writes.';
