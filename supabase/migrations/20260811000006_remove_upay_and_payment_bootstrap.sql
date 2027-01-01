-- ULM WorkHub v29: remove Upay and harden payment-method bootstrap.
-- Run after the earlier payment migrations. Safe to re-run.

create table if not exists public.payment_methods (
  method_key text primary key,
  display_name text not null,
  enabled boolean not null default true,
  masked_destination text not null default 'Protected',
  instructions text not null default 'Admin verification required before completion.',
  sort_order integer not null default 100,
  updated_at timestamptz not null default now()
);

alter table public.payment_methods add column if not exists destination text;
alter table public.payment_methods add column if not exists destination_label text;
alter table public.payment_methods add column if not exists enabled boolean not null default true;
alter table public.payment_methods add column if not exists masked_destination text not null default 'Protected';
alter table public.payment_methods add column if not exists instructions text not null default 'Admin verification required before completion.';
alter table public.payment_methods add column if not exists sort_order integer not null default 100;
alter table public.payment_methods add column if not exists updated_at timestamptz not null default now();

insert into public.payment_methods(method_key,display_name,enabled,masked_destination,destination,destination_label,instructions,sort_order)
values
('bkash','bKash',true,'019*****326','01975805326','bKash','Create a payment request first. Send the exact payable amount after receiving the request reference.',1),
('nagad','Nagad',true,'019*****326','01975805326','Nagad','Admin verification is required before an order is marked paid.',2),
('rocket','Rocket',true,'019*****326','01975805326','Rocket','Use only after a payment request/reference has been created.',3),
('redotpay','RedotPay',true,'4937••••••••8569','4937242025218569','RedotPay','Never share passwords, OTPs or PINs.',4),
('bank','City Bank',true,'2205••••••9001','2205027419001','City Bank Account','Use only after a payment request/reference has been created.',5)
on conflict(method_key) do update set enabled=excluded.enabled,display_name=excluded.display_name,masked_destination=excluded.masked_destination,destination=excluded.destination,destination_label=excluded.destination_label,instructions=excluded.instructions,sort_order=excluded.sort_order,updated_at=now();

delete from public.payment_methods where method_key='upay';

alter table public.payment_methods enable row level security;
drop policy if exists payment_methods_public_read on public.payment_methods;
create policy payment_methods_public_read on public.payment_methods for select to anon,authenticated using(enabled=true or public.is_admin());

create or replace function public.get_active_payment_methods()
returns setof public.payment_methods
language sql stable security definer set search_path=public
as $$ select * from public.payment_methods where enabled=true order by sort_order,display_name $$;
revoke all on function public.get_active_payment_methods() from public;
grant execute on function public.get_active_payment_methods() to authenticated;

-- Remove Upay from the server-authoritative allow-list.
do $$ begin
  if to_regprocedure('public.create_manual_payment_request(text,text,numeric,text,text,text,text,uuid,text,text)') is not null then
    execute $fn$
      create or replace function public.create_manual_payment_request(
        p_request_type text,p_method text,p_amount numeric,p_reference text,p_sender_contact text,p_details text,
        p_promo_code text default null,p_order_id uuid default null,p_proof_path text default null,p_proof_name text default null)
      returns public.manual_payment_requests language plpgsql security definer set search_path=public as $body$
      declare u uuid:=auth.uid(); d numeric(12,2):=0; final_amount numeric(12,2):=round(p_amount,2); o public.payment_offers; v_order public.orders; v_offer_id uuid; used_count integer:=0; global_count integer:=0; r public.manual_payment_requests;
      begin
        if u is null then raise exception 'Authentication required'; end if;
        if p_amount<=0 or p_amount>10000000 then raise exception 'Invalid payment amount'; end if;
        if length(trim(coalesce(p_reference,'')))<4 then raise exception 'Transaction reference is required'; end if;
        if length(trim(coalesce(p_sender_contact,'')))<4 then raise exception 'Sender contact is required'; end if;
        if length(trim(coalesce(p_details,'')))<5 then raise exception 'Payment details are required'; end if;
        if p_method not in ('bkash','nagad','rocket','redotpay','bank') then raise exception 'Unsupported payment method'; end if;
        if not exists(select 1 from public.payment_methods where method_key=p_method and enabled=true) then raise exception 'Payment method is currently unavailable'; end if;
        if p_proof_path is not null and split_part(p_proof_path,'/',1)<>u::text then raise exception 'Invalid payment proof path'; end if;
        if p_order_id is not null then select * into v_order from public.orders where id=p_order_id and buyer_id=u and status in ('pending_payment','payment_review') for update; if not found then raise exception 'Order not found or not payable by this account'; end if; end if;
        if exists(select 1 from public.manual_payment_requests where method=p_method and lower(transaction_reference)=lower(trim(p_reference)) and status not in ('rejected','cancelled')) then raise exception 'This transaction reference has already been submitted'; end if;
        if nullif(trim(coalesce(p_promo_code,'')),'') is not null then
          select * into o from public.payment_offers where upper(code)=upper(trim(p_promo_code)) and active=true and starts_at<=now() and (ends_at is null or ends_at>now()) for update;
          if not found then raise exception 'Offer code is invalid or expired'; end if;
          if p_amount<o.min_amount then raise exception 'Minimum amount for this offer is ৳% ',to_char(o.min_amount,'FM999999990.00'); end if;
          select count(*) into used_count from public.payment_offer_uses uo where uo.offer_id=o.id and uo.user_id=u and (uo.request_id is null or exists(select 1 from public.manual_payment_requests mr where mr.id=uo.request_id and mr.status not in ('rejected','cancelled')));
          if o.per_user_limit is not null and used_count>=o.per_user_limit then raise exception 'You have already used this offer'; end if;
          if o.usage_limit is not null then select count(*) into global_count from public.payment_offer_uses uo where uo.offer_id=o.id and (uo.request_id is null or exists(select 1 from public.manual_payment_requests mr where mr.id=uo.request_id and mr.status not in ('rejected','cancelled'))); if global_count>=o.usage_limit then raise exception 'This offer has reached its usage limit'; end if; end if;
          if o.discount_type='percent' then d:=round(p_amount*o.discount_value/100,2); else d:=o.discount_value; end if; if o.max_discount is not null then d:=least(d,o.max_discount); end if; d:=least(d,p_amount-0.01); final_amount:=round(p_amount-d,2); v_offer_id:=o.id;
        end if;
        if p_order_id is not null and final_amount<>v_order.amount then raise exception 'Payment amount does not match the order payable amount'; end if;
        insert into public.manual_payment_requests(user_id,order_id,request_type,method,subtotal_amount,discount_amount,final_amount,promo_code,reference_code,transaction_reference,sender_contact,details,payment_proof_path,payment_proof_name)
        values(u,p_order_id,left(coalesce(p_request_type,'OTHER'),40),p_method,round(p_amount,2),d,final_amount,nullif(upper(trim(coalesce(p_promo_code,''))),''),'PAY-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),trim(p_reference),left(trim(p_sender_contact),80),left(trim(p_details),3000),left(nullif(trim(coalesce(p_proof_path,'')),''),500),left(nullif(trim(coalesce(p_proof_name,'')),''),255)) returning * into r;
        if v_offer_id is not null then insert into public.payment_offer_uses(offer_id,user_id,request_id,discount_amount) values(v_offer_id,u,r.id,d); end if;
        return r;
      end $body$;
    $fn$;
  end if;
end $$;
