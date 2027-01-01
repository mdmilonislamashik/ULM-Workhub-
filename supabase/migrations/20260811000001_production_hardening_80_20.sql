-- ULM WorkHub production hardening
-- Financial split: CLIENT/SELLER = 80%, PLATFORM = 20%.
-- Run this migration in Supabase after the existing schema/migrations.
-- All financial and reward mutations are SECURITY DEFINER RPCs.

create extension if not exists pgcrypto;

alter table public.profiles add column if not exists account_status text not null default 'active';
alter table public.profiles add column if not exists updated_at timestamptz not null default now();
do $$ begin
  if not exists (select 1 from pg_constraint where conname='profiles_account_status_check') then
    alter table public.profiles add constraint profiles_account_status_check check(account_status in ('active','suspended','pending','blocked'));
  end if;
end $$;

create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references auth.users(id) on delete cascade,
  title text not null check(char_length(title) between 3 and 180),
  description text not null default '',
  price numeric(12,2) not null check(price >= 0),
  category text,
  listing_type text not null default 'service',
  status text not null default 'draft',
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists listings_seller_idx on public.listings(seller_id);
create index if not exists listings_status_idx on public.listings(status);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users(id) on delete restrict,
  seller_id uuid not null references auth.users(id) on delete restrict,
  listing_id uuid not null references public.listings(id) on delete restrict,
  amount numeric(12,2) not null check(amount >= 0),
  platform_amount numeric(12,2) not null default 0 check(platform_amount >= 0),
  seller_amount numeric(12,2) not null default 0 check(seller_amount >= 0),
  status text not null default 'pending_payment',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_buyer_idx on public.orders(buyer_id);
create index if not exists orders_seller_idx on public.orders(seller_id);
create index if not exists orders_status_idx on public.orders(status);

alter table public.payments add column if not exists order_id uuid references public.orders(id) on delete set null;
alter table public.payments add column if not exists payer_id uuid references auth.users(id) on delete set null;
alter table public.payments add column if not exists method text;
alter table public.payments add column if not exists reference text;
alter table public.payments add column if not exists verified_by uuid references auth.users(id) on delete set null;
alter table public.payments add column if not exists verified_at timestamptz;
alter table public.payments add column if not exists updated_at timestamptz default now();

create table if not exists public.wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  available_balance numeric(12,2) not null default 0 check(available_balance >= 0),
  pending_balance numeric(12,2) not null default 0 check(pending_balance >= 0),
  total_earned numeric(12,2) not null default 0 check(total_earned >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  type text not null,
  amount numeric(12,2) not null check(amount >= 0),
  description text,
  status text not null default 'completed',
  created_at timestamptz not null default now()
);
create index if not exists wallet_tx_user_idx on public.wallet_transactions(user_id,created_at desc);

create table if not exists public.payouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(12,2) not null check(amount > 0),
  method text not null,
  destination text not null,
  status text not null default 'pending',
  admin_note text,
  processed_by uuid references auth.users(id) on delete set null,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists payouts_user_idx on public.payouts(user_id,created_at desc);
create index if not exists payouts_status_idx on public.payouts(status);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  message text not null,
  type text not null default 'system',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.order_messages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  message text not null check(char_length(message) between 1 and 10000),
  created_at timestamptz not null default now()
);

create table if not exists public.admin_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users(id) on delete restrict,
  action text not null,
  target_type text,
  target_id uuid,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.game_points (
  user_id uuid primary key references auth.users(id) on delete cascade,
  points bigint not null default 0 check(points >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.game_reward_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reward_key text not null,
  points bigint not null check(points > 0),
  reason text,
  created_at timestamptz not null default now()
);
-- Daily reward uniqueness is enforced transactionally by the RPC below.
-- Avoid expression indexes on timestamptz/date because timezone settings can make them non-immutable.

create table if not exists public.platform_ledger (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  type text not null,
  amount numeric(12,2) not null check(amount >= 0),
  description text,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public
as $$
  select exists(select 1 from public.profiles where id=auth.uid() and role='admin' and coalesce(account_status,'active')='active');
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

drop policy if exists "Listings public published read" on public.listings;
create policy "Listings public published read" on public.listings for select to anon,authenticated
using(status='published' or seller_id=auth.uid() or public.is_admin());

drop policy if exists "Listings seller create" on public.listings;
create policy "Listings seller create" on public.listings for insert to authenticated
with check(seller_id=auth.uid() and exists(select 1 from public.profiles where id=auth.uid() and coalesce(account_status,'active')='active'));

drop policy if exists "Listings seller edit" on public.listings;
create policy "Listings seller edit" on public.listings for update to authenticated
using(seller_id=auth.uid() or public.is_admin())
with check(seller_id=auth.uid() or public.is_admin());

-- Lock down direct client writes to financial tables.
do $$ declare t text; begin
  foreach t in array array['wallets','wallet_transactions','payouts','game_points','game_reward_events','platform_ledger','orders','order_messages'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

drop policy if exists "wallet self read" on public.wallets;
create policy "wallet self read" on public.wallets for select to authenticated using(auth.uid()=user_id);

drop policy if exists "wallet transactions self read" on public.wallet_transactions;
create policy "wallet transactions self read" on public.wallet_transactions for select to authenticated using(auth.uid()=user_id);

drop policy if exists "payouts self read" on public.payouts;
create policy "payouts self read" on public.payouts for select to authenticated using(auth.uid()=user_id or public.is_admin());

drop policy if exists "orders buyer seller read" on public.orders;
create policy "orders buyer seller read" on public.orders for select to authenticated using(auth.uid()=buyer_id or auth.uid()=seller_id or public.is_admin());

drop policy if exists "order messages participant read" on public.order_messages;
create policy "order messages participant read" on public.order_messages for select to authenticated
using(exists(select 1 from public.orders o where o.id=order_id and (o.buyer_id=auth.uid() or o.seller_id=auth.uid() or public.is_admin())));

drop policy if exists "notifications self read" on public.notifications;
create policy "notifications self read" on public.notifications for select to authenticated using(auth.uid()=user_id or public.is_admin());

drop policy if exists "admin logs admin read" on public.admin_logs;
create policy "admin logs admin read" on public.admin_logs for select to authenticated using(public.is_admin());

drop policy if exists "game points self read" on public.game_points;
create policy "game points self read" on public.game_points for select to authenticated using(auth.uid()=user_id);

-- No INSERT/UPDATE/DELETE policies are intentionally granted on financial ledgers.
-- SECURITY DEFINER functions below are the mutation boundary.

create or replace function public.get_my_wallet()
returns public.wallets
language plpgsql security definer set search_path=public
as $$
declare v public.wallets;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  insert into public.wallets(user_id) values(auth.uid()) on conflict(user_id) do nothing;
  select * into v from public.wallets where user_id=auth.uid();
  return v;
end $$;
revoke all on function public.get_my_wallet() from public;
grant execute on function public.get_my_wallet() to authenticated;

create or replace function public.get_my_points()
returns bigint
language sql stable security definer set search_path=public
as $$
  select coalesce((select points from public.game_points where user_id=auth.uid()),0);
$$;
revoke all on function public.get_my_points() from public;
grant execute on function public.get_my_points() to authenticated;

create or replace function public.grant_game_reward(p_points integer, p_reason text)
returns bigint
language plpgsql security definer set search_path=public
as $$
declare v_user uuid:=auth.uid(); v_total bigint; v_key text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_points <= 0 or p_points > 1000 then raise exception 'Invalid reward amount'; end if;
  v_key := lower(regexp_replace(coalesce(p_reason,'game_reward'),'[^a-z0-9]+','_','g'));
  perform pg_advisory_xact_lock(hashtext(v_user::text || ':' || v_key));
  if exists(select 1 from public.game_reward_events where user_id=v_user and reward_key=v_key and created_at >= date_trunc('day',now())) then
    raise exception 'This reward has already been claimed today';
  end if;
  insert into public.game_points(user_id,points) values(v_user,p_points)
  on conflict(user_id) do update set points=public.game_points.points+p_points,updated_at=now();
  insert into public.game_reward_events(user_id,reward_key,points,reason) values(v_user,v_key,p_points,left(coalesce(p_reason,''),120));
  select points into v_total from public.game_points where user_id=v_user;
  return v_total;
end $$;
revoke all on function public.grant_game_reward(integer,text) from public;
grant execute on function public.grant_game_reward(integer,text) to authenticated;

create or replace function public.create_marketplace_order(p_listing_id uuid)
returns public.orders
language plpgsql security definer set search_path=public
as $$
declare
  v_buyer uuid:=auth.uid(); l public.listings; o public.orders;
  v_platform numeric(12,2); v_seller numeric(12,2);
begin
  if v_buyer is null then raise exception 'Authentication required'; end if;
  select * into l from public.listings where id=p_listing_id and status='published' for share;
  if not found then raise exception 'Listing is not available'; end if;
  if l.seller_id=v_buyer then raise exception 'You cannot order your own listing'; end if;
  -- 80% to seller, 20% to platform.
  v_seller:=round(l.price*0.80,2);
  v_platform:=round(l.price-v_seller,2);
  insert into public.orders(buyer_id,seller_id,listing_id,amount,platform_amount,seller_amount,status)
  values(v_buyer,l.seller_id,l.id,l.price,v_platform,v_seller,'pending_payment') returning * into o;
  insert into public.notifications(user_id,title,message,type) values(l.seller_id,'New order','A buyer placed an order for your listing.','order');
  return o;
end $$;
revoke all on function public.create_marketplace_order(uuid) from public;
grant execute on function public.create_marketplace_order(uuid) to authenticated;

create or replace function public.accept_marketplace_order(p_order_id uuid)
returns public.orders
language plpgsql security definer set search_path=public
as $$
declare v_user uuid:=auth.uid(); o public.orders; r public.orders;
begin
  select * into o from public.orders where id=p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if o.buyer_id<>v_user then raise exception 'Only the buyer can accept this order'; end if;
  if o.status<>'delivered' then raise exception 'Order must be delivered first'; end if;
  if exists(select 1 from public.wallet_transactions where order_id=o.id and type='earning') then raise exception 'Order already finalized'; end if;
  update public.orders set status='completed',updated_at=now() where id=o.id returning * into r;
  insert into public.wallets(user_id) values(o.seller_id) on conflict(user_id) do nothing;
  update public.wallets set available_balance=available_balance+o.seller_amount,total_earned=total_earned+o.seller_amount,updated_at=now() where user_id=o.seller_id;
  insert into public.wallet_transactions(user_id,order_id,type,amount,description,status)
  values(o.seller_id,o.id,'earning',o.seller_amount,'Marketplace earning (80% seller share)','completed');
  insert into public.platform_ledger(order_id,type,amount,description)
  values(o.id,'order_commission',o.platform_amount,'Platform commission (20%)');
  insert into public.notifications(user_id,title,message,type)
  values(o.seller_id,'Order completed',concat('You earned ৳',to_char(o.seller_amount,'FM999999990.00'),' (80% seller share).'),'earning');
  return r;
end $$;
revoke all on function public.accept_marketplace_order(uuid) from public;
grant execute on function public.accept_marketplace_order(uuid) to authenticated;

create or replace function public.request_payout(p_amount numeric,p_method text,p_destination text)
returns public.payouts
language plpgsql security definer set search_path=public
as $$
declare v_user uuid:=auth.uid(); w public.wallets; p public.payouts;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_amount<=0 then raise exception 'Invalid payout amount'; end if;
  if length(trim(coalesce(p_destination,'')))<4 then raise exception 'Payout destination is required'; end if;
  insert into public.wallets(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into w from public.wallets where user_id=v_user for update;
  if w.available_balance<p_amount then raise exception 'Insufficient available balance'; end if;
  update public.wallets set available_balance=available_balance-p_amount,pending_balance=pending_balance+p_amount,updated_at=now() where user_id=v_user;
  insert into public.payouts(user_id,amount,method,destination,status) values(v_user,round(p_amount,2),left(p_method,30),left(trim(p_destination),160),'pending') returning * into p;
  insert into public.wallet_transactions(user_id,type,amount,description,status) values(v_user,'payout_hold',round(p_amount,2),'Payout request reserved from available balance','pending');
  return p;
end $$;
revoke all on function public.request_payout(numeric,text,text) from public;
grant execute on function public.request_payout(numeric,text,text) to authenticated;

create or replace function public.admin_process_payout(p_payout_id uuid,p_approve boolean,p_note text default null)
returns public.payouts
language plpgsql security definer set search_path=public
as $$
declare a uuid:=auth.uid(); p public.payouts; r public.payouts;
begin
  if a is null or not public.is_admin() then raise exception 'Admin access required'; end if;
  select * into p from public.payouts where id=p_payout_id for update;
  if not found then raise exception 'Payout not found'; end if;
  if p.status<>'pending' then raise exception 'Payout is not pending'; end if;
  if p_approve then
    update public.wallets set pending_balance=greatest(0,pending_balance-p.amount),updated_at=now() where user_id=p.user_id;
    update public.payouts set status='paid',admin_note=p_note,processed_by=a,processed_at=now() where id=p.id returning * into r;
  else
    update public.wallets set available_balance=available_balance+p.amount,pending_balance=greatest(0,pending_balance-p.amount),updated_at=now() where user_id=p.user_id;
    update public.payouts set status='rejected',admin_note=p_note,processed_by=a,processed_at=now() where id=p.id returning * into r;
  end if;
  insert into public.admin_logs(admin_id,action,target_type,target_id,details) values(a,case when p_approve then 'payout_paid' else 'payout_rejected' end,'payout',p.id,jsonb_build_object('amount',p.amount,'note',p_note));
  return r;
end $$;
revoke all on function public.admin_process_payout(uuid,boolean,text) from public;
grant execute on function public.admin_process_payout(uuid,boolean,text) to authenticated;

-- Prevent direct role/account-status tampering by normal users.
create or replace function public.protect_profile_security_fields()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if old.role is distinct from new.role and coalesce(auth.jwt()->>'role','')<>'service_role' and not public.is_admin() then
    raise exception 'Only an administrator can change roles';
  end if;
  if old.account_status is distinct from new.account_status and coalesce(auth.jwt()->>'role','')<>'service_role' and not public.is_admin() then
    raise exception 'Only an administrator can change account status';
  end if;
  return new;
end $$;
drop trigger if exists protect_profile_security_fields on public.profiles;
create trigger protect_profile_security_fields before update on public.profiles for each row execute function public.protect_profile_security_fields();

-- Revoke direct write access to the protected financial tables from API roles.
do $$ declare t text; begin
  foreach t in array array['wallets','wallet_transactions','payouts','game_points','game_reward_events','platform_ledger','orders','order_messages'] loop
    execute format('revoke insert, update, delete on public.%I from anon, authenticated',t);
  end loop;
end $$;

-- Security-conscious indexes and defaults.
create index if not exists payments_order_idx on public.payments(order_id);
create index if not exists admin_logs_created_idx on public.admin_logs(created_at desc);

create or replace function public.submit_marketplace_payment(p_order_id uuid,p_method text,p_amount numeric,p_reference text)
returns public.payments
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); o public.orders; p public.payments;
begin
  if u is null then raise exception 'Authentication required'; end if;
  select * into o from public.orders where id=p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if o.buyer_id<>u then raise exception 'Only the buyer can submit payment'; end if;
  if o.status not in ('pending_payment','payment_review') then raise exception 'Order is not awaiting payment'; end if;
  if round(p_amount,2)<>round(o.amount,2) then raise exception 'Payment amount does not match order total'; end if;
  if p_method not in ('bkash','nagad','rocket','redotpay','bank','gateway') then raise exception 'Unsupported payment method'; end if;
  if length(trim(coalesce(p_reference,'')))<4 then raise exception 'Payment reference is required'; end if;
  insert into public.payments(order_id,payer_id,method,amount,reference,status,provider,currency,type)
  values(o.id,u,p_method,round(p_amount,2),trim(p_reference),'submitted',p_method,'BDT','marketplace')
  returning * into p;
  update public.orders set status='payment_review',updated_at=now() where id=o.id;
  return p;
end $$;
revoke all on function public.submit_marketplace_payment(uuid,text,numeric,text) from public;
grant execute on function public.submit_marketplace_payment(uuid,text,numeric,text) to authenticated;

create or replace function public.seller_deliver_order(p_order_id uuid,p_message text)
returns public.orders
language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); o public.orders; r public.orders;
begin
  select * into o from public.orders where id=p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if o.seller_id<>u then raise exception 'Only the seller can deliver'; end if;
  if o.status not in ('paid','in_progress') then raise exception 'Order is not ready for delivery'; end if;
  update public.orders set status='delivered',updated_at=now() where id=o.id returning * into r;
  insert into public.order_messages(order_id,sender_id,message) values(o.id,u,left(trim(p_message),10000));
  insert into public.notifications(user_id,title,message,type) values(o.buyer_id,'Order delivered','Your seller marked the order as delivered.','order');
  return r;
end $$;
revoke all on function public.seller_deliver_order(uuid,text) from public;
grant execute on function public.seller_deliver_order(uuid,text) to authenticated;

create or replace function public.admin_verify_marketplace_payment(p_payment_id uuid,p_approve boolean,p_note text default null)
returns public.payments
language plpgsql security definer set search_path=public
as $$
declare a uuid:=auth.uid(); p public.payments; o public.orders; r public.payments;
begin
  if a is null or not public.is_admin() then raise exception 'Admin access required'; end if;
  select * into p from public.payments where id=p_payment_id for update;
  if not found then raise exception 'Payment not found'; end if;
  select * into o from public.orders where id=p.order_id for update;
  if p_approve then
    update public.payments set status='verified',verified_by=a,verified_at=now(),updated_at=now() where id=p.id returning * into r;
    update public.orders set status='paid',updated_at=now() where id=o.id and status='payment_review';
  else
    update public.payments set status='failed',verified_by=a,verified_at=now(),updated_at=now() where id=p.id returning * into r;
    update public.orders set status='pending_payment',updated_at=now() where id=o.id and status='payment_review';
  end if;
  insert into public.admin_logs(admin_id,action,target_type,target_id,details)
  values(a,case when p_approve then 'verify_payment' else 'reject_payment' end,'payment',p.id,jsonb_build_object('note',p_note));
  return r;
end $$;
revoke all on function public.admin_verify_marketplace_payment(uuid,boolean,text) from public;
grant execute on function public.admin_verify_marketplace_payment(uuid,boolean,text) to authenticated;
