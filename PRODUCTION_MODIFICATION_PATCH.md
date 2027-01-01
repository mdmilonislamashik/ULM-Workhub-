# ULM WorkHub v36 — Production Modification Patch

This build keeps the v36 WorkHub systems and uses the v20 profile behavior/layout.

## Changes
- Profile page restored to the v20 profile flow, including the admin panel card.
- Admin authorization now checks `profiles.role` first, so an old database that does not yet have `account_status` cannot lock the owner out solely because of a schema mismatch.
- Newer databases still require `account_status=active` when that column is available.
- Payment Center copy now presents SSLCommerz and bKash Direct as the real gateway path, with server-side verification, while keeping manual bKash/Nagad/Rocket/RedotPay/Bank as a verified fallback.
- Existing v36 payment APIs, callbacks, webhook/IPN handlers and server-side payment state machine are retained.

## Required Supabase step
Run this migration in the Supabase SQL Editor before testing admin/profile/payment production flows:

`supabase/migrations/20260812000013_workhub_admin_profile_repair.sql`

Then verify the owner Auth account has `profiles.role = 'admin'` and `account_status = 'active'`.

## Gateway production requirement
The frontend cannot create real gateway transactions by itself. The deployment must have the required SSLCommerz/bKash server credentials configured for the existing `/api/create-order-sslcommerz-session`, `/api/create-order-bkash`, profile-access and callback/webhook endpoints.

Never put gateway secrets in browser JavaScript.
