-- ULM WorkHub marketplace trust workflows
alter table public.profiles add column if not exists seller_verified boolean not null default false;

create table if not exists public.seller_verification_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  business_name text not null check (char_length(business_name) between 2 and 120),
  verification_type text not null check (verification_type in ('individual','business')),
  evidence_url text,
  note text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewer_id uuid references public.profiles(id),
  reviewer_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists seller_verification_user_created_idx on public.seller_verification_requests(user_id,created_at desc);
create unique index if not exists seller_verification_one_pending_per_user on public.seller_verification_requests(user_id) where status='pending';

create table if not exists public.marketplace_disputes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  opened_by uuid not null references public.profiles(id),
  reason text not null check (reason in ('not_received','not_as_described','late_delivery','payment_issue','communication','other')),
  description text not null check (char_length(description) between 20 and 4000),
  previous_order_status text not null check (previous_order_status in ('paid','in_progress','delivered','completed')),
  status text not null default 'open' check (status in ('open','under_review','resolved_buyer','resolved_seller','closed')),
  resolution_note text,
  resolved_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists marketplace_disputes_order_idx on public.marketplace_disputes(order_id,created_at desc);
create unique index if not exists marketplace_disputes_one_open_per_order on public.marketplace_disputes(order_id) where status in ('open','under_review');

alter table public.seller_verification_requests enable row level security;
alter table public.marketplace_disputes enable row level security;
drop policy if exists seller_verification_read_own_or_admin on public.seller_verification_requests;
create policy seller_verification_read_own_or_admin on public.seller_verification_requests for select to authenticated using (user_id=auth.uid() or public.is_admin());
drop policy if exists marketplace_disputes_read_participants_or_admin on public.marketplace_disputes;
create policy marketplace_disputes_read_participants_or_admin on public.marketplace_disputes for select to authenticated using (
  public.is_admin() or exists(select 1 from public.orders o where o.id=order_id and (o.buyer_id=auth.uid() or o.seller_id=auth.uid()))
);
revoke all on public.seller_verification_requests from anon, authenticated;
revoke all on public.marketplace_disputes from anon, authenticated;
grant select on public.seller_verification_requests, public.marketplace_disputes to authenticated;
grant select, insert on public.order_messages to authenticated;

create or replace function public.request_seller_verification(
  p_business_name text, p_verification_type text, p_evidence_url text default null, p_note text default null
) returns public.seller_verification_requests
language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_user uuid:=auth.uid(); v_row public.seller_verification_requests;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if coalesce((select account_status from public.profiles where id=v_user),'active') <> 'active' then raise exception 'Active account required'; end if;
  if length(trim(coalesce(p_business_name,''))) not between 2 and 120 then raise exception 'Business or display name must be 2–120 characters'; end if;
  if p_verification_type not in ('individual','business') then raise exception 'Invalid verification type'; end if;
  if p_evidence_url is not null and (length(p_evidence_url)>500 or p_evidence_url !~ '^https://') then raise exception 'Evidence link must be a valid HTTPS URL'; end if;
  insert into public.seller_verification_requests(user_id,business_name,verification_type,evidence_url,note)
  values(v_user,trim(p_business_name),p_verification_type,nullif(trim(p_evidence_url),''),nullif(trim(p_note),''))
  returning * into v_row;
  return v_row;
exception when unique_violation then raise exception 'You already have a pending seller verification request'; end $$;

create or replace function public.open_marketplace_dispute(
  p_order_id uuid, p_reason text, p_description text
) returns public.marketplace_disputes
language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_user uuid:=auth.uid(); v_order public.orders; v_row public.marketplace_disputes;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select * into v_order from public.orders where id=p_order_id for update;
  if not found or (v_order.buyer_id<>v_user and v_order.seller_id<>v_user) then raise exception 'Order not found or access denied'; end if;
  if v_order.status not in ('paid','in_progress','delivered','completed') then raise exception 'A dispute can only be opened for a paid or active order'; end if;
  if v_order.status='completed' and v_order.updated_at < now()-interval '7 days' then raise exception 'The dispute window for this completed order has expired'; end if;
  if p_reason not in ('not_received','not_as_described','late_delivery','payment_issue','communication','other') then raise exception 'Invalid dispute reason'; end if;
  if length(trim(coalesce(p_description,''))) not between 20 and 4000 then raise exception 'Please describe the issue in 20–4000 characters'; end if;
  insert into public.marketplace_disputes(order_id,opened_by,reason,description,previous_order_status) values(p_order_id,v_user,p_reason,trim(p_description),v_order.status) returning * into v_row;
  update public.orders set status='disputed',updated_at=now() where id=p_order_id and status<>'disputed';
  insert into public.notifications(user_id,title,message,type) values
    (case when v_user=v_order.buyer_id then v_order.seller_id else v_order.buyer_id end,'Order dispute opened','A dispute was opened for an order. Please review the order and contact support.','order');
  return v_row;
exception when unique_violation then raise exception 'An open dispute already exists for this order'; end $$;

create or replace function public.submit_marketplace_review(
  p_order_id uuid, p_rating integer, p_comment text default null
) returns public.reviews
language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_user uuid:=auth.uid(); v_order public.orders; v_row public.reviews;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_rating not between 1 and 5 then raise exception 'Rating must be between 1 and 5'; end if;
  select * into v_order from public.orders where id=p_order_id;
  if not found or v_order.buyer_id<>v_user then raise exception 'Only the buyer can review this order'; end if;
  if v_order.status<>'completed' then raise exception 'Reviews are available after an order is completed'; end if;
  insert into public.reviews(order_id,reviewer_id,seller_id,rating,comment)
  values(p_order_id,v_user,v_order.seller_id,p_rating,nullif(trim(p_comment),''))
  returning * into v_row;
  return v_row;
exception when unique_violation then raise exception 'You have already reviewed this order'; end $$;

create or replace function public.admin_review_seller_verification(
  p_request_id uuid, p_approve boolean, p_note text default null
) returns public.seller_verification_requests
language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_row public.seller_verification_requests;
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  update public.seller_verification_requests
  set status=case when p_approve then 'approved' else 'rejected' end,
      reviewer_id=auth.uid(),reviewer_note=nullif(trim(p_note),''),reviewed_at=now(),updated_at=now()
  where id=p_request_id and status='pending' returning * into v_row;
  if not found then raise exception 'Pending verification request not found'; end if;
  update public.profiles set seller_verified=p_approve,updated_at=now() where id=v_row.user_id;
  return v_row;
end $$;

create or replace function public.admin_resolve_marketplace_dispute(
  p_dispute_id uuid, p_resolution text, p_note text
) returns public.marketplace_disputes
language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_row public.marketplace_disputes; v_order_id uuid;
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  if p_resolution not in ('resolved_buyer','resolved_seller','closed') then raise exception 'Invalid resolution'; end if;
  update public.marketplace_disputes
  set status=p_resolution,resolution_note=trim(p_note),resolved_by=auth.uid(),updated_at=now()
  where id=p_dispute_id and status in ('open','under_review') returning * into v_row;
  if not found then raise exception 'Open dispute not found'; end if;
  -- Do not mark a refund or release seller funds automatically. Restore the previous workflow only for seller-favouring/closed outcomes; buyer-favouring outcomes remain disputed until a separately verified refund is processed.
  if p_resolution in ('resolved_seller','closed') then
    update public.orders set status=v_row.previous_order_status,updated_at=now() where id=v_row.order_id and status='disputed';
  end if;
  return v_row;
end $$;

drop policy if exists "Authenticated users can create reviews" on public.reviews;
revoke all on function public.request_seller_verification(text,text,text,text) from public, anon;
revoke all on function public.open_marketplace_dispute(uuid,text,text) from public, anon;
revoke all on function public.submit_marketplace_review(uuid,integer,text) from public, anon;
revoke all on function public.admin_review_seller_verification(uuid,boolean,text) from public, anon;
revoke all on function public.admin_resolve_marketplace_dispute(uuid,text,text) from public, anon;
grant execute on function public.request_seller_verification(text,text,text,text) to authenticated;
grant execute on function public.open_marketplace_dispute(uuid,text,text) to authenticated;
grant execute on function public.submit_marketplace_review(uuid,integer,text) to authenticated;
grant execute on function public.admin_review_seller_verification(uuid,boolean,text) to authenticated;
grant execute on function public.admin_resolve_marketplace_dispute(uuid,text,text) to authenticated;
