-- ULM WorkHub v28: payment hardening, Upay, order linking, proof uploads and offer limits
-- Run AFTER 20260811000004_support_center.sql.

alter table public.manual_payment_requests
  add column if not exists payment_proof_path text,
  add column if not exists payment_proof_name text;

alter table public.manual_payment_requests
  add column if not exists order_id uuid references public.orders(id) on delete set null;

create index if not exists manual_payment_order_idx
  on public.manual_payment_requests(order_id, created_at desc);

insert into public.payment_methods(method_key,display_name,enabled,masked_destination,destination,destination_label,instructions,sort_order)
values
('upay','Upay',true,'019*****326','01975805326','Upay','Create a payment request first. Admin verification is required before an order is marked paid.',4)
on conflict (method_key) do update set
 enabled=excluded.enabled, display_name=excluded.display_name,
 masked_destination=excluded.masked_destination, destination=excluded.destination,
 destination_label=excluded.destination_label, instructions=excluded.instructions,
 sort_order=excluded.sort_order, updated_at=now();

-- Private bucket for payment receipts/screenshots.
insert into storage.buckets(id,name,public)
values ('payment-proofs','payment-proofs',false)
on conflict (id) do update set public=false;

drop policy if exists "payment_proof_insert_own" on storage.objects;
create policy "payment_proof_insert_own" on storage.objects
for insert to authenticated
with check (
  bucket_id='payment-proofs'
  and split_part(name,'/',1)=auth.uid()::text
);

drop policy if exists "payment_proof_select_own_or_admin" on storage.objects;
create policy "payment_proof_select_own_or_admin" on storage.objects
for select to authenticated
using (
  bucket_id='payment-proofs'
  and (split_part(name,'/',1)=auth.uid()::text or public.is_admin())
);

-- Rebuild the payment request function with Upay support, atomic offer limits,
-- optional order linking and proof path storage.
drop function if exists public.create_manual_payment_request(text,text,numeric,text,text,text,text);

create or replace function public.create_manual_payment_request(
  p_request_type text,
  p_method text,
  p_amount numeric,
  p_reference text,
  p_sender_contact text,
  p_details text,
  p_promo_code text default null,
  p_order_id uuid default null,
  p_proof_path text default null,
  p_proof_name text default null
)
returns public.manual_payment_requests
language plpgsql
security definer
set search_path=public
as $$
declare
  u uuid:=auth.uid();
  d numeric(12,2):=0;
  final_amount numeric(12,2):=round(p_amount,2);
  o public.payment_offers;
  v_order public.orders;
  v_offer_id uuid;
  used_count integer:=0;
  global_count integer:=0;
  r public.manual_payment_requests;
begin
  if u is null then raise exception 'Authentication required'; end if;
  if p_amount<=0 or p_amount>10000000 then raise exception 'Invalid payment amount'; end if;
  if length(trim(coalesce(p_reference,'')))<4 then raise exception 'Transaction reference is required'; end if;
  if length(trim(coalesce(p_sender_contact,'')))<4 then raise exception 'Sender contact is required'; end if;
  if length(trim(coalesce(p_details,'')))<5 then raise exception 'Payment details are required'; end if;
  if p_method not in ('bkash','nagad','rocket','upay','redotpay','bank') then raise exception 'Unsupported payment method'; end if;
  if not exists(select 1 from public.payment_methods where method_key=p_method and enabled=true) then raise exception 'Payment method is currently unavailable'; end if;

  if p_proof_path is not null and split_part(p_proof_path,'/',1)<>u::text then
    raise exception 'Invalid payment proof path';
  end if;

  if p_order_id is not null then
    select * into v_order from public.orders
    where id=p_order_id and buyer_id=u and status in ('pending_payment','payment_review')
    for update;
    if not found then raise exception 'Order not found or not payable by this account'; end if;
  end if;

  if exists(
    select 1 from public.manual_payment_requests
    where method=p_method
      and lower(transaction_reference)=lower(trim(p_reference))
      and status not in ('rejected','cancelled')
  ) then
    raise exception 'This transaction reference has already been submitted';
  end if;

  if nullif(trim(coalesce(p_promo_code,'')),'') is not null then
    -- Lock the offer row so usage_limit and per_user_limit cannot be bypassed
    -- by concurrent requests.
    select * into o
    from public.payment_offers
    where upper(code)=upper(trim(p_promo_code))
      and active=true
      and starts_at<=now()
      and (ends_at is null or ends_at>now())
    for update;

    if not found then raise exception 'Offer code is invalid or expired'; end if;
    if p_amount<o.min_amount then
      raise exception 'Minimum amount for this offer is ৳% ',to_char(o.min_amount,'FM999999990.00');
    end if;

    select count(*) into used_count
    from public.payment_offer_uses uo
    where uo.offer_id=o.id
      and uo.user_id=u
      and (
        uo.request_id is null
        or exists(
          select 1 from public.manual_payment_requests mr
          where mr.id=uo.request_id
            and mr.status not in ('rejected','cancelled')
        )
      );

    if o.per_user_limit is not null and used_count>=o.per_user_limit then
      raise exception 'You have already used this offer';
    end if;

    if o.usage_limit is not null then
      select count(*) into global_count
      from public.payment_offer_uses uo
      where uo.offer_id=o.id
        and (
          uo.request_id is null
          or exists(
            select 1 from public.manual_payment_requests mr
            where mr.id=uo.request_id
              and mr.status not in ('rejected','cancelled')
          )
        );
      if global_count>=o.usage_limit then raise exception 'This offer has reached its usage limit'; end if;
    end if;

    if o.discount_type='percent' then d:=round(p_amount*o.discount_value/100,2);
    else d:=o.discount_value;
    end if;
    if o.max_discount is not null then d:=least(d,o.max_discount); end if;
    d:=least(d,p_amount-0.01);
    final_amount:=round(p_amount-d,2);
    v_offer_id:=o.id;
  end if;

  if p_order_id is not null then
    if final_amount<>v_order.amount then
      raise exception 'Payment amount does not match the order payable amount';
    end if;
  end if;

  insert into public.manual_payment_requests(
    user_id,order_id,request_type,method,subtotal_amount,discount_amount,final_amount,
    promo_code,reference_code,transaction_reference,sender_contact,details,
    payment_proof_path,payment_proof_name
  )
  values(
    u,p_order_id,left(coalesce(p_request_type,'OTHER'),40),p_method,round(p_amount,2),d,final_amount,
    nullif(upper(trim(coalesce(p_promo_code,''))),''),'PAY-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),
    trim(p_reference),left(trim(p_sender_contact),80),left(trim(p_details),3000),
    left(nullif(trim(coalesce(p_proof_path,'')),''),500),
    left(nullif(trim(coalesce(p_proof_name,'')),''),255)
  )
  returning * into r;

  if v_offer_id is not null then
    insert into public.payment_offer_uses(offer_id,user_id,request_id,discount_amount)
    values(v_offer_id,u,r.id,d);
  end if;

  return r;
end $$;

revoke all on function public.create_manual_payment_request(text,text,numeric,text,text,text,text,uuid,text,text) from public;
grant execute on function public.create_manual_payment_request(text,text,numeric,text,text,text,text,uuid,text,text) to authenticated;

-- Replace manual verification with an atomic order/payment transition.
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
  o public.orders;
  v_payment_id uuid;
begin
  if a is null or not public.is_admin() then raise exception 'Admin access required'; end if;

  select * into r from public.manual_payment_requests where id=p_request_id for update;
  if not found then raise exception 'Payment request not found'; end if;
  if r.status not in ('pending','under_review') then raise exception 'Payment request is already resolved'; end if;

  if p_approve then
    if r.method not in ('bkash','nagad','rocket','redotpay','bank') then
      raise exception 'Unsupported payment method';
    end if;
    if r.final_amount <= 0 then raise exception 'Invalid payment amount'; end if;
    if length(trim(coalesce(r.transaction_reference,''))) < 4 then
      raise exception 'Transaction reference is required';
    end if;

    if r.order_id is not null then
      select * into o from public.orders where id=r.order_id for update;
      if not found or o.buyer_id<>r.user_id then raise exception 'Linked order is invalid'; end if;
      if o.status not in ('pending_payment','payment_review') then raise exception 'Linked order is not awaiting payment'; end if;
      if round(o.amount,2)<>round(r.final_amount,2) then raise exception 'Payment amount does not match the order amount'; end if;

      if exists(select 1 from public.payments where order_id=o.id and status='verified') then
        raise exception 'This order already has a verified payment';
      end if;

      if exists(
        select 1 from public.payments
        where lower(trim(coalesce(reference,'')))=lower(trim(r.transaction_reference))
          and status in ('pending','submitted','verified')
      ) then
        raise exception 'This transaction reference has already been used';
      end if;

      insert into public.payments(
        order_id,payer_id,method,amount,reference,status,verified_by,verified_at,created_at,updated_at,currency,metadata
      ) values(
        o.id,r.user_id,r.method,round(r.final_amount,2),trim(r.transaction_reference),'verified',a,now(),now(),now(),'BDT',
        jsonb_build_object('manual_payment_request_id',r.id,'reference_code',r.reference_code,'sender_contact',r.sender_contact)
      ) returning id into v_payment_id;

      update public.orders set status='paid',updated_at=now() where id=o.id;

      insert into public.notifications(user_id,title,message,type)
      values(o.buyer_id,'Payment confirmed',concat('Your payment for order ',left(o.id::text,8),' has been verified.'),'payment');
      insert into public.notifications(user_id,title,message,type)
      values(o.seller_id,'Order paid',concat('Order ',left(o.id::text,8),' is now paid and ready for delivery.'),'order');
    else
      if exists(
        select 1 from public.payments
        where lower(trim(coalesce(reference,'')))=lower(trim(r.transaction_reference))
          and status in ('pending','submitted','verified')
      ) then
        raise exception 'This transaction reference has already been used';
      end if;

      insert into public.payments(
        payer_id,method,amount,reference,status,verified_by,verified_at,created_at,updated_at,currency,metadata
      ) values(
        r.user_id,r.method,round(r.final_amount,2),trim(r.transaction_reference),'verified',a,now(),now(),now(),'BDT',
        jsonb_build_object('manual_payment_request_id',r.id,'reference_code',r.reference_code,'sender_contact',r.sender_contact)
      ) returning id into v_payment_id;
    end if;

    update public.manual_payment_requests
    set status='verified',verified_by=a,verified_at=now(),admin_note=p_note,updated_at=now()
    where id=r.id
    returning * into r;
  else
    update public.manual_payment_requests
    set status='rejected',verified_by=a,verified_at=now(),admin_note=p_note,updated_at=now()
    where id=r.id
    returning * into r;
    if r.order_id is not null then
      update public.orders set status='pending_payment',updated_at=now()
      where id=r.order_id and status='payment_review';
    end if;
  end if;

  insert into public.admin_logs(admin_id,action,target_type,target_id,details)
  values(a,case when p_approve then 'manual_payment_verified' else 'manual_payment_rejected' end,
         'manual_payment_request',r.id,
         jsonb_build_object('amount',r.final_amount,'method',r.method,'reference',r.reference_code,'transaction_reference',r.transaction_reference,'note',p_note,'order_id',r.order_id,'payment_id',v_payment_id));
  return r;
end $$;

revoke all on function public.admin_verify_manual_payment_request(uuid,boolean,text) from public;
grant execute on function public.admin_verify_manual_payment_request(uuid,boolean,text) to authenticated;
