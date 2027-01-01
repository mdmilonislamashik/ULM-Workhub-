-- ULM WorkHub v32 production repair: payment methods must be visible to authenticated users.
-- Safe to run repeatedly. This repairs deployments where the payment table/function
-- existed but the bootstrap migration was not fully applied.

create table if not exists public.payment_methods (
  method_key text primary key,
  display_name text not null,
  enabled boolean not null default true,
  masked_destination text not null default 'Protected',
  instructions text not null default 'Admin verification required before payment completion.',
  sort_order integer not null default 100,
  updated_at timestamptz not null default now()
);

alter table public.payment_methods add column if not exists destination text;
alter table public.payment_methods add column if not exists destination_label text;
alter table public.payment_methods add column if not exists enabled boolean not null default true;
alter table public.payment_methods add column if not exists masked_destination text not null default 'Protected';
alter table public.payment_methods add column if not exists instructions text not null default 'Admin verification required before payment completion.';
alter table public.payment_methods add column if not exists sort_order integer not null default 100;
alter table public.payment_methods add column if not exists updated_at timestamptz not null default now();

insert into public.payment_methods
(method_key,display_name,enabled,masked_destination,destination,destination_label,instructions,sort_order)
values
('bkash','bKash',true,'019*****326','01975805326','bKash','Create a payment request first. Send the exact payable amount after receiving the request reference.',1),
('nagad','Nagad',true,'019*****326','01975805326','Nagad','Create a payment request first. Admin verification is required before completion.',2),
('rocket','Rocket',true,'019*****326','01975805326','Rocket','Create a payment request first. Use only the exact payable amount.',3),
('redotpay','RedotPay',true,'4937••••••••8569','4937242025218569','RedotPay','Never share passwords, OTPs or PINs.',4),
('bank','City Bank',true,'2205••••••9001','2205027419001','City Bank Account','Create a payment request first. Admin verification is required before completion.',5)
on conflict(method_key) do update set
  display_name=excluded.display_name,
  enabled=excluded.enabled,
  masked_destination=excluded.masked_destination,
  destination=excluded.destination,
  destination_label=excluded.destination_label,
  instructions=excluded.instructions,
  sort_order=excluded.sort_order,
  updated_at=now();

delete from public.payment_methods where method_key='upay';

alter table public.payment_methods enable row level security;
drop policy if exists payment_methods_public_read on public.payment_methods;
create policy payment_methods_public_read
on public.payment_methods for select
to anon, authenticated
using (enabled=true or public.is_admin());

create or replace function public.get_active_payment_methods()
returns setof public.payment_methods
language sql
stable
security definer
set search_path=public
as $$
  select *
  from public.payment_methods
  where enabled=true
  order by sort_order, display_name;
$$;

revoke all on function public.get_active_payment_methods() from public;
grant execute on function public.get_active_payment_methods() to authenticated;

-- Verify with:
-- select * from public.get_active_payment_methods();
