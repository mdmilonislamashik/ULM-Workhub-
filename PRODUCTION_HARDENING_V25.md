# ULM WorkHub Production Hardening v25

## Revenue split
The production marketplace rule is:
- Seller / client: **80%**
- ULM WorkHub platform: **20%**

For a ৳1,000 completed order:
- Seller/client: ৳800
- Platform: ৳200

The split is calculated inside Supabase `SECURITY DEFINER` functions. Do not implement authoritative balances in browser JavaScript.

## Supabase migration
Run:

`supabase/migrations/20260811000001_production_hardening_80_20.sql`

after the existing ULM WorkHub migrations.

The migration adds/hardens:
- listings and orders
- wallet and wallet transaction ledger
- payout requests and admin processing
- platform ledger
- game points and daily reward events
- notifications and order messages
- admin audit logs
- secure order/payment/settlement RPCs
- 80/20 server-side settlement
- server-authoritative rewards
- profile role/account-status protection
- RLS and direct-write restrictions

## Critical production rule
Never expose a Supabase `service_role` key in browser code.

The existing publishable key is safe to use in browser code only with correct RLS and server-side authorization.

## Payment gateways
The included payment UI is not itself proof of payment. Real payment completion must be confirmed by a trusted server webhook from the gateway before an order is marked paid.

## AdSense
Do not incentivize ad clicks or impressions. Game rewards must remain separate from AdSense activity. Approval is controlled by Google and also depends on content quality and policy compliance.

## Admin
UI checks are not a security boundary. All admin mutations must use RLS or server-side RPC authorization.

## Final QA before launch
1. Apply migrations to a staging Supabase project.
2. Test as anon, normal user, seller and admin.
3. Attempt direct REST inserts/updates against wallets, payouts and ledgers.
4. Verify they fail for normal users.
5. Test payment webhook verification.
6. Test duplicate order settlement and duplicate rewards.
7. Test payout approval/rejection and balance conservation.
8. Configure production OAuth redirect URLs.
9. Remove test/demo credentials and sample financial numbers.
10. Enable monitoring and database backups.
