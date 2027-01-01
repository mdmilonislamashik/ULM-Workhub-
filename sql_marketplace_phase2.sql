-- ULM WorkHub Phase 2 Marketplace + Order + Commission
-- Run once in Supabase SQL Editor AFTER Phase 1 schema.
-- Seller receives 20%; platform retains 20%.
-- All money-moving operations happen server-side in SECURITY DEFINER functions.

create table if not exists public.platform_ledger (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  type text not null check (type in ('order_commission','refund','adjustment')),
  amount numeric(12,2) not null check (amount >= 0),
  description text,
  created_at timestamptz not null default now()
);

create index if not exists idx_platform_ledger_order on public.platform_ledger(order_id);

alter table public.platform_ledger enable row level security;
drop policy if exists "Admins can view platform ledger" on public.platform_ledger;
create policy "Admins can view platform ledger"
on public.platform_ledger for select to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin'));

-- Make listing creation/update safer and allow sellers to see their own drafts.
drop policy if exists "Sellers can view their listings" on public.listings;
create policy "Sellers can view their listings"
on public.listings for select to authenticated
using ((select auth.uid()) = seller_id or status = 'published');

-- Remove the older insert policy so duplicate policy names/logic do not create ambiguity.
drop policy if exists "Sellers can create listings" on public.listings;
create policy "Sellers can create listings"
on public.listings for insert to authenticated
with check (
  (select auth.uid()) = seller_id
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.account_status = 'active')
);

-- Sellers may pause/edit their own listings, but cannot directly publish them.
drop policy if exists "Sellers can update their listings" on public.listings;
create policy "Sellers can update their listings"
on public.listings for update to authenticated
using ((select auth.uid()) = seller_id)
with check (
  (select auth.uid()) = seller_id
  and status in ('draft','paused','pending_review')
);

-- Admins can manage listings.
drop policy if exists "Admins can manage listings" on public.listings;
create policy "Admins can manage listings"
on public.listings for all to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin'))
with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin'));

-- Order creation is intentionally RPC-only. No direct client INSERT policy.
drop policy if exists "Users can create orders" on public.orders;
drop policy if exists "Users can update their orders" on public.orders;

-- Payment submission is RPC-only. No direct client INSERT policy.
drop policy if exists "Users can submit payments" on public.payments;

create or replace function public.create_marketplace_order(p_listing_id uuid)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_buyer uuid := auth.uid();
  v_listing public.listings%rowtype;
  v_order public.orders%rowtype;
  v_platform numeric(12,2);
  v_seller numeric(12,2);
begin
  if v_buyer is null then raise exception 'Authentication required'; end if;

  select * into v_listing
  from public.listings
  where id = p_listing_id and status = 'published'
  for share;

  if not found then raise exception 'Listing is not available'; end if;
  if v_listing.seller_id = v_buyer then raise exception 'You cannot order your own listing'; end if;

  v_platform := round(v_listing.price * 0.80, 2);
  v_seller := round(v_listing.price - v_platform, 2);

  insert into public.orders (buyer_id, seller_id, listing_id, amount, platform_amount, seller_amount, status)
  values (v_buyer, v_listing.seller_id, v_listing.id, v_listing.price, v_platform, v_seller, 'pending_payment')
  returning * into v_order;

  insert into public.notifications(user_id, title, message, type)
  values (v_listing.seller_id, 'New order', 'A buyer placed an order for your listing.', 'order');

  return v_order;
end;
$$;

grant execute on function public.create_marketplace_order(uuid) to authenticated;

create or replace function public.submit_marketplace_payment(
  p_order_id uuid,
  p_method text,
  p_amount numeric,
  p_reference text
)
returns public.payments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_order public.orders%rowtype;
  v_payment public.payments%rowtype;
begin
  if v_user is null then raise exception 'Authentication required'; end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.buyer_id <> v_user then raise exception 'Only the buyer can submit payment'; end if;
  if v_order.status not in ('pending_payment','payment_review') then raise exception 'Order is not awaiting payment'; end if;
  if round(p_amount,2) <> round(v_order.amount,2) then raise exception 'Payment amount does not match order total'; end if;
  if p_method not in ('bkash','nagad','rocket','redotpay','bank','gateway') then raise exception 'Unsupported payment method'; end if;
  if nullif(trim(coalesce(p_reference,'')), '') is null then raise exception 'Payment reference is required'; end if;

  insert into public.payments(order_id,payer_id,method,amount,reference,status)
  values (v_order.id,v_user,p_method,round(p_amount,2),trim(p_reference),'submitted')
  returning * into v_payment;

  update public.orders set status = 'payment_review', updated_at = now() where id = v_order.id;
  return v_payment;
end;
$$;

grant execute on function public.submit_marketplace_payment(uuid,text,numeric,text) to authenticated;

create or replace function public.admin_verify_marketplace_payment(p_payment_id uuid, p_approve boolean, p_note text default null)
returns public.payments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := auth.uid();
  v_payment public.payments%rowtype;
  v_order public.orders%rowtype;
  v_result public.payments%rowtype;
begin
  if v_admin is null or not exists (select 1 from public.profiles where id=v_admin and role='admin' and account_status='active') then
    raise exception 'Admin access required';
  end if;

  select * into v_payment from public.payments where id=p_payment_id for update;
  if not found then raise exception 'Payment not found'; end if;
  select * into v_order from public.orders where id=v_payment.order_id for update;

  if p_approve then
    update public.payments set status='verified', verified_by=v_admin, verified_at=now() where id=v_payment.id returning * into v_result;
    update public.orders set status='paid', updated_at=now() where id=v_order.id and status='payment_review';
    insert into public.notifications(user_id,title,message,type)
    values (v_order.seller_id,'Payment verified','The buyer payment for your order has been verified.','payment');
  else
    update public.payments set status='failed', verified_by=v_admin, verified_at=now() where id=v_payment.id returning * into v_result;
    update public.orders set status='pending_payment', updated_at=now() where id=v_order.id and status='payment_review';
  end if;

  insert into public.admin_logs(admin_id,action,target_type,target_id,details)
  values(v_admin,case when p_approve then 'verify_payment' else 'reject_payment' end,'payment',v_payment.id,jsonb_build_object('note',p_note));

  return v_result;
end;
$$;

grant execute on function public.admin_verify_marketplace_payment(uuid,boolean,text) to authenticated;

create or replace function public.seller_deliver_order(p_order_id uuid, p_message text)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_order public.orders%rowtype;
  v_result public.orders%rowtype;
begin
  select * into v_order from public.orders where id=p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.seller_id <> v_user then raise exception 'Only the seller can deliver this order'; end if;
  if v_order.status not in ('paid','in_progress') then raise exception 'Order is not ready for delivery'; end if;

  update public.orders set status='delivered', updated_at=now() where id=v_order.id returning * into v_result;
  insert into public.order_messages(order_id,sender_id,message) values(v_order.id,v_user,trim(p_message));
  insert into public.notifications(user_id,title,message,type) values(v_order.buyer_id,'Order delivered','Your seller marked the order as delivered.','order');
  return v_result;
end;
$$;

grant execute on function public.seller_deliver_order(uuid,text) to authenticated;

-- Finalize the order and atomically credit 20% to the seller and 80% to the platform ledger.
create or replace function public.accept_marketplace_order(p_order_id uuid)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_order public.orders%rowtype;
  v_result public.orders%rowtype;
  v_already boolean;
begin
  select * into v_order from public.orders where id=p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.buyer_id <> v_user then raise exception 'Only the buyer can accept this order'; end if;
  if v_order.status <> 'delivered' then raise exception 'Order must be delivered before acceptance'; end if;

  select exists(select 1 from public.wallet_transactions where order_id=v_order.id and type='earning' and user_id=v_order.seller_id) into v_already;
  if v_already then raise exception 'Order has already been finalized'; end if;

  update public.orders set status='completed', updated_at=now() where id=v_order.id returning * into v_result;

  update public.wallets
  set available_balance=available_balance + v_order.seller_amount,
      total_earned=total_earned + v_order.seller_amount,
      updated_at=now()
  where user_id=v_order.seller_id;

  insert into public.wallet_transactions(user_id,order_id,type,amount,description,status)
  values(v_order.seller_id,v_order.id,'earning',v_order.seller_amount,'Marketplace order earnings (80% seller share)','completed');

  insert into public.platform_ledger(order_id,type,amount,description)
  values(v_order.id,'order_commission',v_order.platform_amount,'Marketplace platform share (80%)');

  insert into public.notifications(user_id,title,message,type)
  values(v_order.seller_id,'Order completed',concat('You earned ৳',to_char(v_order.seller_amount,'FM999999990.00'),' from this order.'),'earning');

  return v_result;
end;
$$;

grant execute on function public.accept_marketplace_order(uuid) to authenticated;

-- Admin can publish a pending listing through a secure RPC.
create or replace function public.admin_set_listing_status(p_listing_id uuid, p_status text, p_note text default null)
returns public.listings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := auth.uid();
  v_listing public.listings%rowtype;
begin
  if v_admin is null or not exists (select 1 from public.profiles where id=v_admin and role='admin' and account_status='active') then
    raise exception 'Admin access required';
  end if;
  if p_status not in ('draft','pending_review','published','paused','rejected','sold_out') then raise exception 'Invalid status'; end if;

  update public.listings set status=p_status, updated_at=now() where id=p_listing_id returning * into v_listing;
  if not found then raise exception 'Listing not found'; end if;

  insert into public.admin_logs(admin_id,action,target_type,target_id,details)
  values(v_admin,'listing_status_change','listing',p_listing_id,jsonb_build_object('status',p_status,'note',p_note));
  return v_listing;
end;
$$;

grant execute on function public.admin_set_listing_status(uuid,text,text) to authenticated;
