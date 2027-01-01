-- ULM WorkHub v33: production audit completion
-- Repairs payment-method visibility, admin payment review helpers,
-- direct-contact review, wallet/payout reporting, and strict 80/20 accounting.

-- Payment methods: keep one canonical set and make City Bank explicit.
insert into public.payment_methods(method_key,display_name,enabled,sort_order,instructions)
values
  ('bkash','bKash',true,1,'Create a payment request first, then send the exact payable amount.'),
  ('nagad','Nagad',true,2,'Create a payment request first, then send the exact payable amount.'),
  ('rocket','Rocket',true,3,'Create a payment request first, then send the exact payable amount.'),
  ('redotpay','RedotPay',true,4,'Never share passwords, OTPs or PINs.'),
  ('bank','City Bank',true,5,'Use the payment request reference and wait for admin verification.')
on conflict(method_key) do update set
  display_name=excluded.display_name,
  enabled=excluded.enabled,
  sort_order=excluded.sort_order,
  instructions=excluded.instructions,
  updated_at=now();

delete from public.payment_methods where method_key='upay';

alter table public.payment_methods enable row level security;
drop policy if exists payment_methods_public_read on public.payment_methods;
create policy payment_methods_public_read on public.payment_methods
for select to anon,authenticated using(enabled=true or public.is_admin());

create or replace function public.get_active_payment_methods()
returns setof public.payment_methods
language sql stable security definer set search_path=public
as $$
  select * from public.payment_methods
  where enabled=true
  order by sort_order,display_name;
$$;
revoke all on function public.get_active_payment_methods() from public;
grant execute on function public.get_active_payment_methods() to authenticated;

-- Admin can configure a collection destination without giving ordinary users write access.
create or replace function public.admin_set_payment_method(
  p_method_key text,
  p_display_name text,
  p_enabled boolean,
  p_destination text default null,
  p_masked_destination text default null,
  p_destination_label text default null,
  p_instructions text default null
)
returns public.payment_methods
language plpgsql security definer set search_path=public
as $$
declare a uuid:=auth.uid(); r public.payment_methods;
begin
  if a is null or not public.is_admin() then raise exception 'Admin access required'; end if;
  if p_method_key not in ('bkash','nagad','rocket','redotpay','bank') then raise exception 'Unsupported payment method'; end if;
  insert into public.payment_methods(method_key,display_name,enabled,destination,masked_destination,destination_label,instructions,sort_order)
  values(p_method_key,left(coalesce(p_display_name,p_method_key),80),coalesce(p_enabled,true),
         nullif(left(trim(coalesce(p_destination,'')),160),''),
         coalesce(nullif(left(trim(coalesce(p_masked_destination,'')),80),''),'Configured securely'),
         coalesce(nullif(left(trim(coalesce(p_destination_label,'')),80),''),left(coalesce(p_display_name,p_method_key),80)),
         coalesce(nullif(left(trim(coalesce(p_instructions,'')),500),''),'Admin verification required before completion.'),
         case p_method_key when 'bkash' then 1 when 'nagad' then 2 when 'rocket' then 3 when 'redotpay' then 4 else 5 end)
  on conflict(method_key) do update set
    display_name=excluded.display_name, enabled=excluded.enabled, destination=excluded.destination,
    masked_destination=excluded.masked_destination, destination_label=excluded.destination_label,
    instructions=excluded.instructions, sort_order=excluded.sort_order, updated_at=now()
  returning * into r;
  insert into public.admin_logs(admin_id,action,target_type,target_id,details)
  values(a,'payment_method_configured','payment_method',null,jsonb_build_object('method',p_method_key,'enabled',p_enabled));
  return r;
end $$;
revoke all on function public.admin_set_payment_method(text,text,boolean,text,text,text,text) from public;
grant execute on function public.admin_set_payment_method(text,text,boolean,text,text,text,text) to authenticated;

-- Admin dashboard helper: all manual payment requests with linked order state.
create or replace function public.admin_get_payment_review_queue()
returns table(
  id uuid,user_id uuid,order_id uuid,method text,subtotal_amount numeric,
  discount_amount numeric,final_amount numeric,promo_code text,reference_code text,
  transaction_reference text,sender_contact text,details text,status text,
  payment_proof_path text,payment_proof_name text,admin_note text,created_at timestamptz,
  order_status text,seller_amount numeric,platform_amount numeric
)
language plpgsql stable security definer set search_path=public
as $$
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Admin access required'; end if;
  return query
  select r.id,r.user_id,r.order_id,r.method,r.subtotal_amount,r.discount_amount,r.final_amount,
         r.promo_code,r.reference_code,r.transaction_reference,r.sender_contact,r.details,r.status,
         r.payment_proof_path,r.payment_proof_name,r.admin_note,r.created_at,
         o.status,o.seller_amount,o.platform_amount
  from public.manual_payment_requests r
  left join public.orders o on o.id=r.order_id
  where r.status in ('pending','under_review')
  order by r.created_at desc
  limit 200;
end $$;
revoke all on function public.admin_get_payment_review_queue() from public;
grant execute on function public.admin_get_payment_review_queue() to authenticated;

-- Direct-contact requests are separate from marketplace escrow and admin-reviewable.
create or replace function public.admin_get_direct_contact_requests()
returns setof public.direct_contact_payment_requests
language plpgsql stable security definer set search_path=public
as $$
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Admin access required'; end if;
  return query select * from public.direct_contact_payment_requests
    where status in ('pending','contacted') order by created_at desc limit 200;
end $$;
revoke all on function public.admin_get_direct_contact_requests() from public;
grant execute on function public.admin_get_direct_contact_requests() to authenticated;

create or replace function public.admin_update_direct_contact_request(
  p_request_id uuid,p_status text,p_note text default null
)
returns public.direct_contact_payment_requests
language plpgsql security definer set search_path=public
as $$
declare a uuid:=auth.uid(); r public.direct_contact_payment_requests;
begin
  if a is null or not public.is_admin() then raise exception 'Admin access required'; end if;
  if p_status not in ('pending','contacted','completed','cancelled') then raise exception 'Invalid status'; end if;
  update public.direct_contact_payment_requests
    set status=p_status,updated_at=now(),details=case when p_note is null then details else left(details||E'\n\nAdmin note: '||p_note,3000) end
  where id=p_request_id returning * into r;
  if not found then raise exception 'Direct contact request not found'; end if;
  insert into public.admin_logs(admin_id,action,target_type,target_id,details)
  values(a,'direct_contact_status_changed','direct_contact_payment_request',r.id,jsonb_build_object('status',p_status));
  return r;
end $$;
revoke all on function public.admin_update_direct_contact_request(uuid,text,text) from public;
grant execute on function public.admin_update_direct_contact_request(uuid,text,text) to authenticated;

-- Strict order accounting: seller 80%, platform 20%, calculated only from the immutable order amount.
create or replace function public.create_marketplace_order(p_listing_id uuid)
returns public.orders language plpgsql security definer set search_path=public
as $$
declare v_buyer uuid:=auth.uid(); l public.listings; o public.orders; v_seller numeric(12,2); v_platform numeric(12,2);
begin
  if v_buyer is null then raise exception 'Authentication required'; end if;
  select * into l from public.listings where id=p_listing_id and status='published' for share;
  if not found then raise exception 'Listing is not available'; end if;
  if l.seller_id=v_buyer then raise exception 'You cannot order your own listing'; end if;
  v_seller:=round(l.price*0.80,2); v_platform:=round(l.price-v_seller,2);
  insert into public.orders(buyer_id,seller_id,listing_id,amount,platform_amount,seller_amount,status)
  values(v_buyer,l.seller_id,l.id,round(l.price,2),v_platform,v_seller,'pending_payment') returning * into o;
  insert into public.notifications(user_id,title,message,type)
  values(l.seller_id,'New order','A buyer placed an order for your listing.','order');
  return o;
end $$;
revoke all on function public.create_marketplace_order(uuid) from public;
grant execute on function public.create_marketplace_order(uuid) to authenticated;

-- Wallet read helper remains server authoritative; no direct mutation is granted.
create or replace function public.get_wallet_summary()
returns jsonb language plpgsql security definer set search_path=public
as $$
declare w public.wallets; pending numeric(12,2); earned numeric(12,2); paid numeric(12,2);
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  insert into public.wallets(user_id) values(auth.uid()) on conflict(user_id) do nothing;
  select * into w from public.wallets where user_id=auth.uid();
  select coalesce(sum(amount),0) into pending from public.wallet_transactions where user_id=auth.uid() and status='pending';
  select coalesce(sum(amount),0) into earned from public.wallet_transactions where user_id=auth.uid() and type='earning' and status='completed';
  select coalesce(sum(amount),0) into paid from public.payouts where user_id=auth.uid() and status='paid';
  return jsonb_build_object('available_balance',w.available_balance,'pending_balance',w.pending_balance,'total_earned',w.total_earned,'ledger_earned',earned,'paid_out',paid,'pending_ledger',pending);
end $$;
revoke all on function public.get_wallet_summary() from public;
grant execute on function public.get_wallet_summary() to authenticated;

-- Replace the old local/demo Jobs flow with real database-backed jobs and proposals.
create table if not exists public.workhub_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check(char_length(title) between 5 and 180),
  category text not null check(char_length(category) between 2 and 80),
  budget numeric(12,2) not null check(budget>0),
  description text not null check(char_length(description) between 20 and 5000),
  deadline date,
  status text not null default 'published' check(status in ('draft','published','closed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists workhub_jobs_search_idx on public.workhub_jobs(status,created_at desc);

create table if not exists public.workhub_job_proposals (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.workhub_jobs(id) on delete cascade,
  applicant_id uuid not null references auth.users(id) on delete cascade,
  cover_letter text not null check(char_length(cover_letter) between 20 and 5000),
  proposed_budget numeric(12,2) not null check(proposed_budget>0),
  status text not null default 'submitted' check(status in ('submitted','shortlisted','accepted','rejected','withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(job_id,applicant_id)
);
create index if not exists workhub_job_proposals_user_idx on public.workhub_job_proposals(applicant_id,created_at desc);

create table if not exists public.workhub_job_saves (
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid not null references public.workhub_jobs(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id,job_id)
);

alter table public.workhub_jobs enable row level security;
alter table public.workhub_job_proposals enable row level security;
alter table public.workhub_job_saves enable row level security;
drop policy if exists workhub_jobs_read on public.workhub_jobs;
create policy workhub_jobs_read on public.workhub_jobs for select to authenticated using(status='published' or owner_id=auth.uid() or public.is_admin());
drop policy if exists workhub_proposals_read on public.workhub_job_proposals;
create policy workhub_proposals_read on public.workhub_job_proposals for select to authenticated using(applicant_id=auth.uid() or exists(select 1 from public.workhub_jobs j where j.id=job_id and j.owner_id=auth.uid()) or public.is_admin());
drop policy if exists workhub_saves_self on public.workhub_job_saves;
create policy workhub_saves_self on public.workhub_job_saves for select to authenticated using(user_id=auth.uid());
revoke insert,update,delete on public.workhub_jobs from anon,authenticated;
revoke insert,update,delete on public.workhub_job_proposals from anon,authenticated;
revoke insert,update,delete on public.workhub_job_saves from anon,authenticated;

create or replace function public.list_workhub_jobs(p_search text default null,p_sort text default 'new')
returns setof public.workhub_jobs language sql stable security definer set search_path=public
as $$
  select * from public.workhub_jobs
  where status='published'
    and (nullif(trim(p_search),'') is null or title ilike '%'||trim(p_search)||'%' or category ilike '%'||trim(p_search)||'%' or description ilike '%'||trim(p_search)||'%')
  order by
    case when p_sort='budget_desc' then budget end desc nulls last,
    case when p_sort='new' then created_at end desc nulls last,
    created_at desc;
$$;
revoke all on function public.list_workhub_jobs(text,text) from public;
grant execute on function public.list_workhub_jobs(text,text) to authenticated;

create or replace function public.create_workhub_job(p_title text,p_category text,p_budget numeric,p_description text,p_deadline date default null)
returns public.workhub_jobs language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); r public.workhub_jobs;
begin
  if u is null then raise exception 'Authentication required'; end if;
  if p_budget<=0 then raise exception 'Budget must be greater than zero'; end if;
  insert into public.workhub_jobs(owner_id,title,category,budget,description,deadline,status)
  values(u,left(trim(p_title),180),left(trim(p_category),80),round(p_budget,2),left(trim(p_description),5000),p_deadline,'published') returning * into r;
  return r;
end $$;
revoke all on function public.create_workhub_job(text,text,numeric,text,date) from public;
grant execute on function public.create_workhub_job(text,text,numeric,text,date) to authenticated;

create or replace function public.submit_workhub_job_proposal(p_job_id uuid,p_cover_letter text,p_proposed_budget numeric)
returns public.workhub_job_proposals language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); j public.workhub_jobs; r public.workhub_job_proposals;
begin
  if u is null then raise exception 'Authentication required'; end if;
  select * into j from public.workhub_jobs where id=p_job_id and status='published';
  if not found then raise exception 'Job is not available'; end if;
  if j.owner_id=u then raise exception 'You cannot apply to your own job'; end if;
  if p_proposed_budget<=0 then raise exception 'Invalid proposal budget'; end if;
  insert into public.workhub_job_proposals(job_id,applicant_id,cover_letter,proposed_budget)
  values(j.id,u,left(trim(p_cover_letter),5000),round(p_proposed_budget,2))
  on conflict(job_id,applicant_id) do update set cover_letter=excluded.cover_letter,proposed_budget=excluded.proposed_budget,status='submitted',updated_at=now()
  returning * into r;
  return r;
end $$;
revoke all on function public.submit_workhub_job_proposal(uuid,text,numeric) from public;
grant execute on function public.submit_workhub_job_proposal(uuid,text,numeric) to authenticated;

create or replace function public.toggle_workhub_job_save(p_job_id uuid)
returns boolean language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); exists_row boolean;
begin
  if u is null then raise exception 'Authentication required'; end if;
  select exists(select 1 from public.workhub_job_saves where user_id=u and job_id=p_job_id) into exists_row;
  if exists_row then delete from public.workhub_job_saves where user_id=u and job_id=p_job_id; return false; end if;
  insert into public.workhub_job_saves(user_id,job_id) values(u,p_job_id); return true;
end $$;
revoke all on function public.toggle_workhub_job_save(uuid) from public;
grant execute on function public.toggle_workhub_job_save(uuid) to authenticated;

create or replace function public.get_my_workhub_activity()
returns jsonb language plpgsql security definer set search_path=public
as $$
declare u uuid:=auth.uid(); proposals integer; saves integer;
begin
  if u is null then raise exception 'Authentication required'; end if;
  select count(*) into proposals from public.workhub_job_proposals where applicant_id=u;
  select count(*) into saves from public.workhub_job_saves where user_id=u;
  return jsonb_build_object('proposals',proposals,'saved_jobs',saves);
end $$;
revoke all on function public.get_my_workhub_activity() from public;
grant execute on function public.get_my_workhub_activity() to authenticated;

-- Game points are not trusted from the browser: reward keys have server-side bounds.
create or replace function public.grant_game_reward(p_points integer,p_reason text)
returns bigint language plpgsql security definer set search_path=public
as $$
declare v_user uuid:=auth.uid(); v_total bigint; v_key text; min_points integer; max_points integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  v_key:=lower(regexp_replace(coalesce(p_reason,'game_reward'),'[^a-z0-9]+','_','g'));
  case v_key
    when 'daily_bonus' then min_points:=100; max_points:=100;
    when 'reaction_challenge' then min_points:=38; max_points:=110;
    when 'quiz' then min_points:=25; max_points:=125;
    when 'mission' then min_points:=50; max_points:=50;
    when 'streak' then min_points:=150; max_points:=150;
    else raise exception 'Unknown reward type';
  end case;
  if p_points<min_points or p_points>max_points then raise exception 'Invalid reward amount for this challenge'; end if;
  perform pg_advisory_xact_lock(hashtext(v_user::text||':'||v_key));
  if exists(select 1 from public.game_reward_events where user_id=v_user and reward_key=v_key and created_at>=date_trunc('day',now())) then raise exception 'This reward has already been claimed today'; end if;
  insert into public.game_points(user_id,points) values(v_user,p_points)
  on conflict(user_id) do update set points=public.game_points.points+p_points,updated_at=now();
  insert into public.game_reward_events(user_id,reward_key,points,reason) values(v_user,v_key,p_points,left(coalesce(p_reason,''),120));
  select points into v_total from public.game_points where user_id=v_user;
  return v_total;
end $$;
revoke all on function public.grant_game_reward(integer,text) from public;
grant execute on function public.grant_game_reward(integer,text) to authenticated;
