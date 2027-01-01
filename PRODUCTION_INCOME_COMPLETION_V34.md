# ULM WorkHub v34 — Production Income Completion

## What was fixed in this build

- Profile page now supports real avatar upload to Supabase Storage.
- Avatar upload is limited to JPG/PNG/WEBP/GIF and 5 MB.
- Each user can only upload/update/delete files inside their own UUID folder.
- Profile changes go through a SECURITY DEFINER RPC; clients cannot change `role` or `account_status`.
- Dashboard/profile/income settings no longer require a broad client-side profile UPDATE policy.
- Income profile changes use a server-side RPC.
- Platform revenue reporting is server-side.
- Completed order accounting is guarded by an 80/20 split constraint.

## Supabase migrations

Apply in order, but do not re-run migrations that are already applied in the production database.

1. `20260805000000_base_ulmflix.sql`
2. `20260805000001_secure_ulmflix.sql`
3. `20260806000000_production_ott.sql`
4. `20260808000000_catalog_payment_upgrade.sql`
5. `20260808000002_workhub_applications_premium_profile.sql`
6. `20260811000001_production_hardening_80_20.sql`
7. `20260811000002_payment_center_pro.sql`
8. `20260811000004_support_center.sql`
9. `20260811000005_payment_hardening.sql`
10. `20260811000006_remove_upay_and_payment_bootstrap.sql`
11. `20260811000007_remove_demo_wallet.sql`
12. `20260811000008_payment_method_repair.sql`
13. `20260812000009_workhub_production_audit.sql`
14. `20260812000010_profile_income_hardening.sql`

### Existing Supabase project

Do not delete the migration history. Link the correct project and run:

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

Review the proposed migration plan before confirming.

### Fresh database

Run all migrations in filename order, or use the Supabase CLI migration workflow from the repository.

## Required production configuration outside SQL

### 1. Payment collection
Configure the actual merchant destinations in the admin Payment Methods screen. Never put live merchant secrets in frontend JavaScript.

### 2. Automatic gateways
If automatic checkout is enabled, configure the required server environment variables for the provider and deploy the webhook endpoints. Test success, failure, cancellation and duplicate webhook delivery.

### 3. Stripe
Configure the secret key, monthly/yearly price IDs, webhook secret and customer portal settings.

### 4. bKash
Configure the production app key/secret, username/password, production mode and callback URL. Do not use sandbox credentials in production.

### 5. SSLCommerz
Configure store ID/password, production mode and IPN/callback URLs.

### 6. AdSense
Replace the placeholder publisher configuration with the real approved AdSense publisher ID and keep `ads.txt` synchronized. AdSense approval is not guaranteed by code alone.

### 7. Email
Configure a transactional email provider for verification, password reset, payment receipts, payout notices and security alerts.

### 8. Storage
Verify `avatars` and `payment-proofs` buckets and their policies in Supabase Storage.

## Income model that is now supported by the architecture

- Marketplace: seller 80%, ULM WorkHub 20% after eligible order completion.
- Premium subscription/profile access through configured gateways.
- Payment offers/discounts with server-side expiry and usage checks.
- Payout requests with server-side balance reservation.
- Admin payment review and proof verification.
- Job/marketplace activity as the primary user acquisition loop.

## Still required for a real business launch

These are external business/operations requirements, not something a migration can magically create:

- Real customers and sellers.
- A verified payment merchant account.
- Refund/dispute policy and operational handling.
- Fraud/risk review for payouts.
- Country-specific tax/compliance review if real-money payouts become material.
- Original content and traffic before relying on advertising revenue.
- Terms, Privacy, Refund, Seller and Marketplace rules published and consistent with the actual service.

## Production acceptance tests

1. Register a new account.
2. Upload a profile image and refresh the page.
3. Confirm the image remains after logout/login.
4. Confirm a normal user cannot change `role` or `account_status`.
5. Create a marketplace listing.
6. Create an order from a second account.
7. Submit a manual payment with proof.
8. Confirm admin can review the proof.
9. Approve the payment and confirm order becomes `paid`.
10. Deliver and accept the order; confirm seller gets exactly 80% and platform gets exactly 20%.
11. Request payout and confirm the wallet reserve changes server-side.
12. Reject a payment and confirm the order remains payable.
13. Test an expired/over-limit promo code.
14. Test duplicate transaction reference.
15. Test invalid/oversized avatar upload.
16. Test automatic gateway success/failure/cancel/webhook replay if the gateway is enabled.
