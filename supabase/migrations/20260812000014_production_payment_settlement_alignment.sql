-- ULM WorkHub v36: align payment verification and settlement with the actual production schema.
-- This migration is safe for an empty or live database and does not create demo transactions.

-- Canonical payment verification function using the real public.payments columns.
create or replace function public.verify_manual_payment(
  p_request_id uuid,
  p_admin_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  a uuid:=auth.uid();
  r public.manual_payment_requests;
  o public.orders;
  v_payment_id uuid;
begin
  if a is null or not public.is_admin() then raise exception 'Admin access required'; end if;
  select * into r from public.manual_payment_requests where id=p_request_id for update;
  if not found then raise exception 'Payment request not found'; end if;
  if r.status not in ('pending','under_review') then raise exception 'Payment request is already resolved'; end if;
  if r.method not in ('bkash','nagad','rocket','redotpay','bank') then raise exception 'Unsupported payment method'; end if;
  if r.final_amount<=0 then raise exception 'Invalid payment amount'; end if;
  if length(trim(coalesce(r.transaction_reference,'')))<4 then raise exception 'Transaction reference is required'; end if;

  if r.order_id is not null then
    select * into o from public.orders where id=r.order_id for update;
    if not found or o.buyer_id<>r.user_id then raise exception 'Linked order is invalid'; end if;
    if o.status not in ('pending_payment','payment_review') then raise exception 'Linked order is not awaiting payment'; end if;
    if round(o.amount,2)<>round(r.final_amount,2) then raise exception 'Payment amount does not match the order amount'; end if;
    if exists(select 1 from public.payments where order_id=o.id and status='verified') then raise exception 'This order already has a verified payment'; end if;
  end if;

  if exists(
    select 1 from public.payments
    where lower(trim(coalesce(reference,'')))=lower(trim(r.transaction_reference))
      and status in ('pending','submitted','verified')
  ) then raise exception 'This transaction reference has already been used'; end if;

  insert into public.payments(
    order_id,payer_id,method,amount,reference,status,verified_by,verified_at,created_at,updated_at,currency,metadata
  ) values(
    r.order_id,r.user_id,r.method,round(r.final_amount,2),trim(r.transaction_reference),'verified',a,now(),now(),now(),'BDT',
    jsonb_build_object('manual_payment_request_id',r.id,'reference_code',r.reference_code,'sender_contact',r.sender_contact)
  ) returning id into v_payment_id;

  if r.order_id is not null then
    update public.orders set status='paid',updated_at=now() where id=r.order_id;
  end if;

  update public.manual_payment_requests
  set status='verified',verified_by=a,verified_at=now(),admin_note=p_admin_note,updated_at=now()
  where id=r.id;

  perform public.record_revenue_event('marketplace_commission',o.platform_amount,'BDT','marketplace_order:'||o.id,'20% WorkHub platform commission');

  insert into public.admin_logs(admin_id,action,target_type,target_id,details)
  values(a,'manual_payment_verified','manual_payment_request',r.id,
         jsonb_build_object('payment_id',v_payment_id,'order_id',r.order_id,'amount',r.final_amount,'method',r.method));

  return jsonb_build_object('success',true,'request_id',r.id,'payment_id',v_payment_id,'order_id',r.order_id,'order_status',case when r.order_id is null then null else 'paid' end);
end $$;
revoke all on function public.verify_manual_payment(uuid,text) from public;
grant execute on function public.verify_manual_payment(uuid,text) to authenticated;

-- Canonical 80/20 settlement. Uses the actual wallet schema and is idempotent.
create or replace function public.settle_completed_order(
  p_order_id uuid,
  p_platform_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  a uuid:=auth.uid();
  o public.orders;
  p public.payments;
  existing_tx uuid;
begin
  if a is null then raise exception 'Authentication required'; end if;
  if p_platform_user_id is null then raise exception 'Platform account is required'; end if;

  select * into o from public.orders where id=p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if o.buyer_id<>a and not public.is_admin() then raise exception 'Only the buyer or an administrator can settle this order'; end if;
  if o.status<>'completed' then raise exception 'Order is not completed'; end if;
  if o.amount<0 or o.seller_amount<0 or o.platform_amount<0 then raise exception 'Invalid order amounts'; end if;
  if round(o.seller_amount+o.platform_amount,2)<>round(o.amount,2) then raise exception 'Order amounts do not reconcile'; end if;
  if o.seller_amount<>round(o.amount*0.80,2) or o.platform_amount<>round(o.amount*0.20,2) then raise exception 'Invalid 80/20 split'; end if;

  select id into existing_tx
  from public.wallet_transactions
  where order_id=o.id and type='earning' and status<>'reversed'
  limit 1;
  if existing_tx is not null then
    return jsonb_build_object('success',true,'already_settled',true,'order_id',o.id);
  end if;

  select * into p from public.payments where order_id=o.id and status='verified' order by verified_at desc nulls last,created_at desc limit 1;
  if not found then raise exception 'No verified payment exists for this order'; end if;
  if p.verified_by is null or p.verified_at is null then raise exception 'Verified payment is missing verifier metadata'; end if;
  if round(p.amount,2)<round(o.amount,2) then raise exception 'Verified payment is less than order amount'; end if;

  insert into public.wallets(user_id) values(o.seller_id) on conflict(user_id) do nothing;
  insert into public.wallets(user_id) values(p_platform_user_id) on conflict(user_id) do nothing;

  insert into public.wallet_transactions(user_id,order_id,type,amount,description,status)
  values(o.seller_id,o.id,'earning',o.seller_amount,'Marketplace earning (80% seller share)','completed');

  insert into public.wallet_transactions(user_id,order_id,type,amount,description,status)
  values(p_platform_user_id,o.id,'commission',o.platform_amount,'Platform commission (20%)','completed');

  update public.wallets
  set available_balance=available_balance+o.seller_amount,
      total_earned=total_earned+o.seller_amount,
      updated_at=now()
  where user_id=o.seller_id;

  update public.wallets
  set available_balance=available_balance+o.platform_amount,
      total_earned=total_earned+o.platform_amount,
      updated_at=now()
  where user_id=p_platform_user_id;

  perform public.record_revenue_event('marketplace_commission',o.platform_amount,'BDT','marketplace_order:'||o.id,'20% WorkHub platform commission');

  insert into public.admin_logs(admin_id,action,target_type,target_id,details)
  values(a,'order_settled','order',o.id,jsonb_build_object('seller_amount',o.seller_amount,'platform_amount',o.platform_amount,'payment_id',p.id));

  return jsonb_build_object('success',true,'already_settled',false,'order_id',o.id,'seller_amount',o.seller_amount,'platform_amount',o.platform_amount,'payment_id',p.id);
end $$;
revoke all on function public.settle_completed_order(uuid,uuid) from public;
grant execute on function public.settle_completed_order(uuid,uuid) to authenticated;

-- Buyer completion path: release funds only through the canonical settlement function.
create or replace function public.accept_marketplace_order(p_order_id uuid)
returns public.orders
language plpgsql
security definer
set search_path=public
as $$
declare
  u uuid:=auth.uid();
  o public.orders;
  r public.orders;
  platform_id uuid;
begin
  if u is null then raise exception 'Authentication required'; end if;
  select * into o from public.orders where id=p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if o.buyer_id<>u then raise exception 'Only the buyer can accept this order'; end if;
  if o.status<>'delivered' then raise exception 'Order must be delivered first'; end if;

  select id into platform_id
  from public.profiles
  where role='admin' and account_status='active'
  order by created_at asc
  limit 1;
  if platform_id is null then raise exception 'Platform admin account is not configured'; end if;

  update public.orders set status='completed',updated_at=now() where id=o.id returning * into r;
  perform public.settle_completed_order(r.id,platform_id);

  insert into public.notifications(user_id,title,message,type)
  values(r.seller_id,'Order completed',concat('You earned ৳',to_char(r.seller_amount,'FM999999990.00'),' (80% seller share).'),'earning');
  return r;
end $$;
revoke all on function public.accept_marketplace_order(uuid) from public;
grant execute on function public.accept_marketplace_order(uuid) to authenticated;

-- Keep the legacy admin RPC name used by the current admin UI, but route approval
-- through the canonical verification implementation.
create or replace function public.admin_verify_manual_payment_request(
  p_request_id uuid,
  p_approve boolean,
  p_note text default null
)
returns public.manual_payment_requests
language plpgsql
security definer
set search_path=public
as $$
declare
  a uuid:=auth.uid();
  r public.manual_payment_requests;
  result jsonb;
begin
  if a is null or not public.is_admin() then raise exception 'Admin access required'; end if;
  if not p_approve then
    update public.manual_payment_requests
    set status='rejected',verified_by=a,verified_at=now(),admin_note=p_note,updated_at=now()
    where id=p_request_id and status in ('pending','under_review')
    returning * into r;
    if not found then raise exception 'Payment request not found or already resolved'; end if;
    if r.order_id is not null then
      update public.orders set status='pending_payment',updated_at=now() where id=r.order_id and status='payment_review';
    end if;
    return r;
  end if;
  result:=public.verify_manual_payment(p_request_id,p_note);
  select * into r from public.manual_payment_requests where id=p_request_id;
  return r;
end $$;
revoke all on function public.admin_verify_manual_payment_request(uuid,boolean,text) from public;
grant execute on function public.admin_verify_manual_payment_request(uuid,boolean,text) to authenticated;
