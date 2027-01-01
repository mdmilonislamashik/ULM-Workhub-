-- ULM WorkHub v35: server-authoritative marketplace gateway payments.
create or replace function public.complete_gateway_order_payment(
  p_order_id uuid,
  p_payment_id uuid,
  p_provider text,
  p_amount numeric,
  p_currency text,
  p_provider_reference text,
  p_metadata jsonb default '{}'::jsonb
)
returns public.orders
language plpgsql security definer
set search_path=public
as $$
declare o public.orders; r public.orders;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'Service role required'; end if;
  if p_provider not in ('sslcommerz','bkash') then raise exception 'Unsupported gateway provider'; end if;
  select * into o from public.orders where id=p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if round(coalesce(p_amount,0),2) <> round(o.amount,2) then raise exception 'Gateway amount does not match order amount'; end if;
  if upper(coalesce(p_currency,'')) <> 'BDT' then raise exception 'Unsupported payment currency'; end if;

  update public.payments
  set status='paid', provider=p_provider, method=p_provider,
      amount=round(p_amount,2), currency='BDT',
      reference=left(coalesce(p_provider_reference,''),160),
      metadata=coalesce(metadata,'{}'::jsonb) || coalesce(p_metadata,'{}'::jsonb),
      updated_at=now()
  where id=p_payment_id and order_id=p_order_id;
  if not found then raise exception 'Gateway payment record not found'; end if;

  if o.status in ('pending_payment','payment_review') then
    update public.orders set status='paid',updated_at=now() where id=o.id returning * into r;
    insert into public.notifications(user_id,title,message,type)
    values(o.buyer_id,'Payment confirmed',concat('Your marketplace payment for order ',left(o.id::text,8),' has been verified.'),'payment');
    insert into public.notifications(user_id,title,message,type)
    values(o.seller_id,'Order paid',concat('Your marketplace order ',left(o.id::text,8),' is now paid and ready for delivery.'),'order');
    return r;
  end if;

  if o.status in ('paid','in_progress','delivered','completed') then return o; end if;
  raise exception 'Order cannot be paid from status %', o.status;
end $$;

revoke all on function public.complete_gateway_order_payment(uuid,uuid,text,numeric,text,text,jsonb) from public;
grant execute on function public.complete_gateway_order_payment(uuid,uuid,text,numeric,text,text,jsonb) to service_role;
