-- ULM WorkHub production hardening
-- Remove legacy demo wallet storage only if it exists.
-- Real wallet balances must remain ledger-backed and server-authorized.
do $$
begin
  if to_regclass('public.demo_wallet_transactions') is not null then
    execute 'drop table public.demo_wallet_transactions';
  end if;
end $$;
