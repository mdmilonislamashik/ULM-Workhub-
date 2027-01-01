# ULM WorkHub Revenue Engine

This build adds server-authoritative revenue-event tracking for:

- Marketplace platform commission (20%)
- Premium Profile one-time access
- Premium monthly/yearly subscriptions through configured gateways

## One required database step

Run this migration in Supabase SQL Editor, after the existing WorkHub migrations:

`supabase/migrations/20260812000016_revenue_engine.sql`

The marketplace settlement migration (`20260812000014_production_payment_settlement_alignment.sql`) now records the 20% commission idempotently by order ID.

## Owner configuration still required

Set production gateway credentials only as server environment variables:

- `APP_URL`
- `SSLCOMMERZ_STORE_ID`
- `SSLCOMMERZ_STORE_PASSWORD`
- `SSLCOMMERZ_SANDBOX=false`
- `BKASH_APP_KEY`
- `BKASH_APP_SECRET`
- `BKASH_USERNAME`
- `BKASH_PASSWORD`
- `BKASH_SANDBOX=false`

For Stripe subscriptions, configure the existing Stripe variables and webhook.

AdSense remains approval/configuration dependent; this build does not fabricate ad revenue.
