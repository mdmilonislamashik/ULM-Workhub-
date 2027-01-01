-- ULM WorkHub Payment Center Pro
-- Manual payments, offers/discounts, direct-contact requests.
-- Server-authoritative. No full payment destinations are stored in public-facing code.
create table if not exists public.payment_methods (
  method_key text primary key,
  display_name text not null,
  enabled boolean not null default true,
  masked_destination text not null default 'Protected',
  instructions text not null default 'Admin verification required before completion.',
  sort_order integer not null default 100,
  updated_at timestamptz not null default now()
);
create table if not exists public.payment_offers (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  title text not null,
  description text,
  discount_type text not null check(discount_type in ('percent','fixed')),
  discount_value numeric(12,2) not null check(discount_value>0),
  max_discount numeric(12,2),
  min_amount numeric(12,2) not null default 0 check(min_amount>=0),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  usage_limit integer,
  per_user_limit integer not null default 1,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.payment_offer_uses (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.payment_offers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid,
  discount_amount numeric(12,2) not null check(discount_amount>=0),
  created_at timestamptz not null default now()
);
create index if not exists payment_offer_uses_user_idx on public.payment_offer_uses(offer_id,user_id,created_at desc);
create table if not exists public.manual_payment_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  request_type text not null,
  method text not null,
  subtotal_amount numeric(12,2) not null check(subtotal_amount>0),
  discount_amount numeric(12,2) not null default 0 check(discount_amount>=0),
  final_amount numeric(12,2) not null check(final_amount>0),
  promo_code text,
  reference_code text unique not null,
  transaction_reference text not null,
  sender_contact text not null,
  details text not null,
  status text not null default 'pending' check(status in ('pending','under_review','verified','rejected','cancelled')),
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists manual_payment_user_idx on public.manual_payment_requests(user_id,created_at desc);
create index if not exists manual_payment_status_idx on public.manual_payment_requests(status,created_at desc);
create unique index if not exists manual_payment_tx_ref_unique on public.manual_payment_requests(method,lower(transaction_reference));
create table if not exists public.direct_contact_payment_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reference_code text unique not null,
  name text not null,
  phone text not null,
  method text not null,
  amount numeric(12,2) not null check(amount>0),
  details text not null,
  status text not null default 'pending' check(status in ('pending','contacted','completed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists direct_contact_user_idx on public.direct_contact_payment_requests(user_id,created_at desc);

insert into public.payment_methods(method_key,display_name,masked_destination,instructions,sort_order) values
('bkash','bKash','Admin configured','Create a request first. Send the exact payable amount after receiving the request reference.',1),
('nagad','Nagad','Admin configured','Admin verification is required before an order is marked paid.',2),
('rocket','Rocket','Admin configured','Use only after a payment request/reference has been created.',3),
('redotpay','RedotPay','Admin configured','International/manual option. Destination is controlled by admin.',4),
('bank','Bank Transfer','Protected','Bank destination is configured securely by admin.',5)
on conflict(method_key) do update set display_name=excluded.display_name,instructions=excluded.instructions,sort_order=excluded.sort_order,updated_at=now();
insert into public.payment_offers(code,title,description,discount_type,discount_value,max_discount,min_amount,per_user_limit,active)
values('WELCOME10','Welcome 10% Off','New customers can save 10% on an eligible payment.','percent',10,300,500,1,true)
on conflict(code) do nothing;

alter table public.payment_methods enable row level security;
alter table public.payment_offers enable row level security;
alter table public.payment_offer_uses enable row level security;
alter table public.manual_payment_requests enable row level security;
alter table public.direct_contact_payment_requests enable row level security;

drop policy if exists payment_methods_public_read on public.payment_methods;
create policy payment_methods_public_read on public.payment_methods for select to anon,authenticated using(enabled=true or public.is_admin());
drop policy if exists payment_offers_public_read on public.payment_offers;
create policy payment_offers_public_read on public.payment_offers for select to authenticated using(active=true or public.is_admin());
drop policy if exists payment_offer_uses_self_read on public.payment_offer_uses;
create policy payment_offer_uses_self_read on public.payment_offer_uses for select to authenticated using(user_id=auth.uid() or public.is_admin());
drop policy if exists manual_payment_self_read on public.manual_payment_requests;
create policy manual_payment_self_read on public.manual_payment_requests for select to authenticated using(user_id=auth.uid() or public.is_admin());
drop policy if exists direct_contact_self_read on public.direct_contact_payment_requests;
create policy direct_contact_self_read on public.direct_contact_payment_requests for select to authenticated using(user_id=auth.uid() or public.is_admin());

do $$ declare t text; begin foreach t in array array['payment_methods','payment_offers','payment_offer_uses','manual_payment_requests','direct_contact_payment_requests'] loop execute format('revoke insert, update, delete on public.%I from anon, authenticated',t); end loop; end $$;

create or replace function public.get_active_payment_methods()
returns setof public.payment_methods language sql stable security definer set search_path=public as $$
  select * from public.payment_methods where enabled=true order by sort_order,display_name;
$$;
revoke all on function public.get_active_payment_methods() from public;
grant execute on function public.get_active_payment_methods() to authenticated;

create or replace function public.get_active_payment_offers()
returns table(code text,title text,description text,discount_type text,discount_value numeric,max_discount numeric,min_amount numeric,ends_at timestamptz)
language sql stable security definer set search_path=public as $$
  select code,title,description,discount_type,discount_value,max_discount,min_amount,ends_at from public.payment_offers
  where active=true and starts_at<=now() and (ends_at is null or ends_at>now()) order by created_at desc;
$$;
revoke all on function public.get_active_payment_offers() from public;
grant execute on function public.get_active_payment_offers() to authenticated;

create or replace function public.calculate_payment_discount(p_amount numeric,p_code text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare o public.payment_offers; used_count integer; d numeric(12,2); final_amount numeric(12,2);
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_amount<=0 then raise exception 'Invalid amount'; end if;
 select * into o from public.payment_offers where upper(code)=upper(trim(p_code)) and active=true and starts_at<=now() and (ends_at is null or ends_at>now()) for share;
 if not found then raise exception 'Offer code is invalid or expired'; end if;
 if p_amount<o.min_amount then raise exception 'Minimum amount for this offer is ৳% ',to_char(o.min_amount,'FM999999990.00'); end if;
 select count(*) into used_count from public.payment_offer_uses where offer_id=o.id and user_id=auth.uid();
 if o.per_user_limit is not null and used_count>=o.per_user_limit then raise exception 'You have already used this offer'; end if;
 if o.discount_type='percent' then d:=round(p_amount*o.discount_value/100,2); else d:=o.discount_value; end if;
 if o.max_discount is not null then d:=least(d,o.max_discount); end if;
 d:=least(d,p_amount-0.01); final_amount:=round(p_amount-d,2);
 return jsonb_build_object('code',o.code,'discount_amount',d,'final_amount',final_amount,'message',concat(o.title,' applied. You save ৳',to_char(d,'FM999999990.00')));
end $$;
revoke all on function public.calculate_payment_discount(numeric,text) from public;
grant execute on function public.calculate_payment_discount(numeric,text) to authenticated;

create or replace function public.create_manual_payment_request(p_request_type text,p_method text,p_amount numeric,p_reference text,p_sender_contact text,p_details text,p_promo_code text default null)
returns public.manual_payment_requests language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); d numeric(12,2):=0; final_amount numeric(12,2):=round(p_amount,2); o public.payment_offers; v_offer_id uuid; used_count integer; r public.manual_payment_requests; ref text;
begin
 if u is null then raise exception 'Authentication required'; end if;
 if p_amount<=0 or p_amount>10000000 then raise exception 'Invalid payment amount'; end if;
 if length(trim(coalesce(p_reference,'')))<4 then raise exception 'Transaction reference is required'; end if;
 if length(trim(coalesce(p_sender_contact,'')))<4 then raise exception 'Sender contact is required'; end if;
 if length(trim(coalesce(p_details,'')))<5 then raise exception 'Payment details are required'; end if;
 if p_method not in ('bkash','nagad','rocket','redotpay','bank') then raise exception 'Unsupported payment method'; end if;
 if not exists(select 1 from public.payment_methods where method_key=p_method and enabled=true) then raise exception 'Payment method is currently unavailable'; end if;
 if exists(select 1 from public.manual_payment_requests where method=p_method and lower(transaction_reference)=lower(trim(p_reference)) and status not in ('rejected','cancelled')) then raise exception 'This transaction reference has already been submitted'; end if;
 if nullif(trim(coalesce(p_promo_code,'')),'') is not null then
   select * into o from public.payment_offers where upper(code)=upper(trim(p_promo_code)) and active=true and starts_at<=now() and (ends_at is null or ends_at>now()) for share;
   if not found then raise exception 'Offer code is invalid or expired'; end if;
   if p_amount<o.min_amount then raise exception 'Minimum amount for this offer is ৳% ',to_char(o.min_amount,'FM999999990.00'); end if;
   select count(*) into used_count from public.payment_offer_uses where offer_id=o.id and user_id=u;
   if o.per_user_limit is not null and used_count>=o.per_user_limit then raise exception 'You have already used this offer'; end if;
   if o.discount_type='percent' then d:=round(p_amount*o.discount_value/100,2); else d:=o.discount_value; end if;
   if o.max_discount is not null then d:=least(d,o.max_discount); end if;
   d:=least(d,p_amount-0.01); final_amount:=round(p_amount-d,2);
 end if;
 ref:='PAY-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
 insert into public.manual_payment_requests(user_id,request_type,method,subtotal_amount,discount_amount,final_amount,promo_code,reference_code,transaction_reference,sender_contact,details)
 values(u,left(coalesce(p_request_type,'OTHER'),40),p_method,round(p_amount,2),d,final_amount,nullif(upper(trim(coalesce(p_promo_code,''))),''),ref,trim(p_reference),left(trim(p_sender_contact),80),left(trim(p_details),3000)) returning * into r;
 if nullif(trim(coalesce(p_promo_code,'')),'') is not null then select id into v_offer_id from public.payment_offers where upper(code)=upper(trim(p_promo_code)); insert into public.payment_offer_uses(offer_id,user_id,request_id,discount_amount) values(v_offer_id,u,r.id,d); end if;
 return r;
end $$;
revoke all on function public.create_manual_payment_request(text,text,numeric,text,text,text,text) from public;
grant execute on function public.create_manual_payment_request(text,text,numeric,text,text,text,text) to authenticated;

create or replace function public.create_direct_contact_payment_request(p_name text,p_phone text,p_method text,p_amount numeric,p_details text)
returns public.direct_contact_payment_requests language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); r public.direct_contact_payment_requests; ref text;
begin
 if u is null then raise exception 'Authentication required'; end if;
 if length(trim(coalesce(p_name,'')))<2 or length(trim(coalesce(p_phone,'')))<6 then raise exception 'Name and contact number are required'; end if;
 if p_amount<=0 or p_amount>10000000 then raise exception 'Invalid amount'; end if;
 if length(trim(coalesce(p_details,'')))<5 then raise exception 'Contract details are required'; end if;
 if not exists(select 1 from public.payment_methods where method_key=p_method and enabled=true) then raise exception 'Payment method is currently unavailable'; end if;
 ref:='DIRECT-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
 insert into public.direct_contact_payment_requests(user_id,reference_code,name,phone,method,amount,details) values(u,ref,left(trim(p_name),120),left(trim(p_phone),40),p_method,round(p_amount,2),left(trim(p_details),3000)) returning * into r;
 insert into public.notifications(user_id,title,message,type) values(u,'Direct payment request sent',concat('Reference ',ref,' has been sent for manual coordination.'),'payment');
 return r;
end $$;
revoke all on function public.create_direct_contact_payment_request(text,text,text,numeric,text) from public;
grant execute on function public.create_direct_contact_payment_request(text,text,text,numeric,text) to authenticated;

create or replace function public.admin_verify_manual_payment_request(p_request_id uuid,p_approve boolean,p_note text default null)
returns public.manual_payment_requests language plpgsql security definer set search_path=public as $$
declare a uuid:=auth.uid(); r public.manual_payment_requests; o public.orders;
begin
 if a is null or not public.is_admin() then raise exception 'Admin access required'; end if;
 select * into r from public.manual_payment_requests where id=p_request_id for update;
 if not found then raise exception 'Payment request not found'; end if;
 if r.status not in ('pending','under_review') then raise exception 'Payment request is already resolved'; end if;
 if p_approve then update public.manual_payment_requests set status='verified',verified_by=a,verified_at=now(),admin_note=p_note,updated_at=now() where id=r.id returning * into r; else update public.manual_payment_requests set status='rejected',verified_by=a,verified_at=now(),admin_note=p_note,updated_at=now() where id=r.id returning * into r; end if;
 insert into public.admin_logs(admin_id,action,target_type,target_id,details) values(a,case when p_approve then 'manual_payment_verified' else 'manual_payment_rejected' end,'manual_payment_request',r.id,jsonb_build_object('amount',r.final_amount,'method',r.method,'reference',r.reference_code,'note',p_note));
 return r;
end $$;
revoke all on function public.admin_verify_manual_payment_request(uuid,boolean,text) from public;
grant execute on function public.admin_verify_manual_payment_request(uuid,boolean,text) to authenticated;
