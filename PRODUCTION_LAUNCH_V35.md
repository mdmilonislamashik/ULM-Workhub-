# ULM WorkHub v35 — Production Launch

This build is WorkHub-focused. The old ULMFlix movie/series/content/file-manager admin controls have been removed from the owner console.

## What changed

- Removed OTT/ULMFlix admin control pages and dead navigation.
- Removed the frontend demo catalog fallback. Production catalog/API configuration is now required.
- Added real marketplace gateway checkout for:
  - SSLCOMMERZ hosted checkout
  - bKash tokenized checkout
  - Existing manual bKash/Nagad/Rocket/RedotPay/Bank verification
- Gateway payments are recorded in the `payments` table and become `paid` only after provider-side verification.
- Added server-side amount/currency/order ownership checks.
- Added idempotent gateway order completion RPC.
- Added risk handling for SSLCOMMERZ: risky transactions are held for review.
- Added HTTPS-only `APP_URL` enforcement for callbacks.
- Added the missing `stripe` server dependency required by the existing Stripe API routes.
- Kept the WorkHub wallet, seller 80/20 accounting, payout review, jobs and marketplace flows.

## Supabase migration

Run the existing migrations in order, then:

`supabase/migrations/20260812000011_marketplace_gateway_payments.sql`

Do not delete existing migration history.

## Vercel/server environment

Set these as server-side environment variables:

```text
APP_URL=https://your-real-domain.example
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...

SSLCOMMERZ_STORE_ID=...
SSLCOMMERZ_STORE_PASSWORD=...
SSLCOMMERZ_SANDBOX=false

BKASH_APP_KEY=...
BKASH_APP_SECRET=...
BKASH_USERNAME=...
BKASH_PASSWORD=...
BKASH_SANDBOX=false

STRIPE_SECRET_KEY=...
STRIPE_WEBHOOK_SECRET=...
STRIPE_PRICE_MONTHLY=...
STRIPE_PRICE_YEARLY=...
```

Never place service-role, gateway, Stripe secret, merchant password or private-key values in browser JavaScript.

## Merchant panel callbacks

Configure the following URLs in the corresponding merchant dashboards after the real domain is deployed:

- SSLCOMMERZ IPN: `/api/order-sslcommerz-ipn`
- SSLCOMMERZ success/fail/cancel callbacks are created automatically by the server.
- bKash callback: `/api/order-bkash-callback`
- Stripe webhook: `/api/stripe-webhook`

For SSLCOMMERZ, keep the IPN listener enabled and validate the transaction server-side. The provider documentation explicitly requires server-side validation of status, amount and currency before treating a transaction as valid.

## Live-money acceptance test

Before accepting customer money:

1. Use sandbox/test credentials and complete one successful marketplace payment.
2. Test cancel and failure.
3. Test duplicate IPN/callback delivery.
4. Confirm a mismatched amount does not mark the order paid.
5. Confirm a risky SSLCOMMERZ transaction is held.
6. Confirm the browser returning to the site without a valid provider notification does not mark the order paid.
7. Test a second user buying from a seller account.
8. Complete delivery and buyer acceptance; confirm seller receives 80% and platform receives 20%.
9. Request a payout and verify the admin workflow.
10. Switch to live merchant credentials only after the sandbox acceptance tests pass.

## Important

The ZIP can contain the production payment code, but it cannot contain your merchant credentials or make live transactions without the merchant accounts being approved and configured. Real-money launch also requires your refund, dispute, privacy, terms, tax and business compliance processes to match the actual service.
