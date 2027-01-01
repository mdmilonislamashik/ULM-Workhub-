# ULM WorkHub v36 — Production Audit & Owner Checklist

## Fixed in this build
- Admin File Manager route is present at `/admin/file-manager.html`.
- Added clean `/admin/file-manager` rewrite for Vercel.
- bKash subscription sandbox selection now uses `BKASH_SANDBOX=true` only for sandbox; `false` selects live.
- bKash subscription callback now verifies the returned amount against the stored payment amount before marking it paid.
- Marketplace bKash and SSLCommerz order flows use server-side verification and the `complete_gateway_order_payment` RPC.

## Already present and connected
- Supabase Auth and profile-based admin authorization.
- Admin role/account-status checks.
- Marketplace orders, seller/buyer flows and wallet/accounting migrations.
- Manual payment review flow.
- SSLCommerz marketplace gateway flow.
- bKash marketplace gateway flow.
- Private payment-proof storage/RLS migration.
- Admin payment, users, revenue, earnings and payout screens.

## Not possible to activate from the ZIP alone
These require your real provider/account credentials or external approvals:
1. SSLCommerz merchant Store ID + Store Password.
2. bKash merchant App Key, App Secret, Username and Password.
3. Production `APP_URL` using HTTPS.
4. Supabase server-side `SUPABASE_SERVICE_ROLE_KEY` in the hosting platform only.
5. Any Nagad direct API credentials/merchant contract.
6. Real bank/Rocket/RedotPay merchant destinations for manual payments.
7. Stripe keys/webhook only if Stripe is actually needed.
8. TMDB API key if catalog sync is needed.
9. Ad network/AdSense approval and publisher configuration before ad revenue is real.

## Owner actions before production
- Run the existing WorkHub migrations in Supabase in order, including the admin/profile repair migration.
- Confirm the admin profile returns `role=admin` and `account_status=active`.
- Add production secrets to Vercel/hosting Environment Variables; never put them in browser JS or Git.
- Set `APP_URL=https://your-real-domain`.
- Set `PAYMENT_ENVIRONMENT=live`.
- Set `SSLCOMMERZ_SANDBOX=false`.
- Set `BKASH_SANDBOX=false`.
- Configure SSLCommerz success/fail/cancel/IPN URLs from the deployed domain.
- Configure bKash callback URL from the deployed domain.
- Test one small real transaction for each live gateway before advertising the payment option.
- Test failed, cancelled, duplicate and amount-mismatch callbacks.
- Confirm Supabase RLS/Storage policies after deployment.
- Remove/disable any provider method that has no real merchant destination configured.

## Important distinction
The Admin File Manager currently provides a browser-side workspace. It is not a server filesystem manager and does not upload arbitrary files to the server's disk. For a shared, persistent production file manager, connect it to a dedicated Supabase Storage bucket with admin-only RLS policies.

## Current readiness
- Core app/backend: READY pending production environment verification.
- Admin: READY; owner account is already `admin/active`.
- Marketplace automatic payment: CODE READY; credentials + live provider setup required.
- Manual payment: READY; real merchant destinations must be configured.
- Ads/income provider integrations: NOT automatically live; external approval/configuration required.
