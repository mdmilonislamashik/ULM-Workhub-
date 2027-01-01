# ULM WorkHub v36 Production Audit

## Fixed in this audit patch
- Removed frontend payment-method fallback that could show configured-looking methods when Supabase RPC was unavailable.
- Payment methods are now database-authoritative; an unavailable RPC disables the payment request controls instead of fabricating methods.
- Removed public access to core app pages through the client auth guard. Jobs, marketplace, games, wallet, payment center, seller, dashboard, projects, earn and profile now require an authenticated session. Public/legal/auth pages remain accessible.
- Fixed the migration-level manual payment approval implementation so it uses the actual `public.payments` columns (`order_id`, `payer_id`, `method`, `amount`, `reference`, `status`, `verified_by`, `verified_at`, `currency`, `metadata`).
- Added canonical `verify_manual_payment()` and `settle_completed_order()` production functions.
- Added duplicate transaction and duplicate verified-payment protection.
- Reworked buyer order acceptance to settle only after a verified payment and to prevent duplicate seller earnings.
- Standardized seller 80% / ULM WorkHub 20% settlement using the actual wallet schema.
- Kept the existing `admin_verify_manual_payment_request()` RPC name so the current Admin Payment Operations page remains compatible.
- Upay remains removed from the active payment set.

## Existing items that still require owner configuration
- Real Supabase production environment variables and Vercel secrets.
- Real merchant destinations in Admin Payment Methods.
- Real WhatsApp/business contact information.
- Real legal/business identity on public legal pages.
- Real AdSense publisher ID and approved `ads.txt` entry.
- A single active admin profile is used as the platform wallet account by the completion settlement path.

## Important
This audit does not create fake orders, fake payments, demo wallet balances, or test income. Empty production tables correctly render empty states.
