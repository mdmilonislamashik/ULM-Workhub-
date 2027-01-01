# ULM WorkHub v32 — Production Hardening

## Fixed in this build

- Payment Center no longer renders an empty payment-method selector when the RPC is temporarily unavailable.
- Added a safe fallback selector for bKash, Nagad, Rocket, RedotPay and City Bank. Merchant destinations are never hard-coded in the fallback.
- Added `supabase/migrations/20260811000008_payment_method_repair.sql` to repair the payment-method table, RLS policy, seed records and RPC.
- Wallet no longer uses browser/localStorage demo balances. It reads the server-authoritative `get_my_wallet()` RPC and wallet transaction ledger.
- Payout requests now call the server-authoritative `request_payout()` RPC.
- Removed fake rewarded-ad money/reward behavior.
- Removed fake local job posting/proposal storage and fake project earning simulation.
- Game reward labels no longer say “demo”; rewards continue through the server-side reward RPC.
- Upay remains removed.

## Supabase step

Run the new migration after the existing migrations. If using Supabase CLI:

`supabase db push`

Or paste `supabase/migrations/20260811000008_payment_method_repair.sql` into the Supabase SQL Editor.

Then verify:

`select * from public.get_active_payment_methods();`

You should see five enabled methods: bKash, Nagad, Rocket, RedotPay and City Bank.

## Important

The automatic gateway section is intentionally not marked as live. A real gateway must be enabled only after its provider credentials, server-side webhook/IPN verification and signature validation are configured.
