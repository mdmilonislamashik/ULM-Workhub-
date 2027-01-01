# ULM WorkHub production migrations

This folder contains the incremental production migrations included in this v36 build.

## Included migrations

1. `20260808000002_workhub_applications_premium_profile.sql`
2. `20260811000001_production_hardening_80_20.sql`
3. `20260811000002_payment_center_pro.sql`
4. `20260811000004_support_center.sql`
5. `20260811000005_payment_hardening.sql`
6. `20260811000006_remove_upay_and_payment_bootstrap.sql`
7. `20260811000007_remove_demo_wallet.sql`
8. `20260811000008_payment_method_repair.sql`
9. `20260812000009_workhub_production_audit.sql`
10. `20260812000010_profile_income_hardening.sql`
11. `20260812000011_marketplace_gateway_payments.sql`
12. `20260812000012_site_settings_production.sql`
13. `20260812000013_workhub_admin_profile_repair.sql`
14. `20260812000014_production_payment_settlement_alignment.sql`
15. `20260812000015_ad_settings_sitewide.sql`

## Why the existing migrations were retained

The existing payment, support, wallet, profile and settlement migrations are sequential production repairs. The repository alone cannot prove that any of them are unused in an already-running Supabase project. In particular, the payment-method repair migration is relevant to the earlier blank-payment-method issue.

For that reason, this cleanup removes the **duplicate root-level ad SQL file** but does not blindly delete production migrations that may already be part of the database history.

The v36 migration set also intentionally keeps `20260811000007_remove_demo_wallet.sql`, because it removes legacy demo-wallet storage rather than creating demo transactions.

## Ad migration

`20260812000015_ad_settings_sitewide.sql` creates/repairs `public.ad_settings`, seeds the single configuration row, enables RLS, permits public read access, and restricts writes to admins.

## Existing production database

Do not delete migration history from Supabase just to make the local folder shorter. Before applying a migration to an existing project, confirm whether that migration has already been applied.

For the sitewide ads migration, use the SQL in:

`supabase/migrations/20260812000015_ad_settings_sitewide.sql`

Do not paste the filename itself into Supabase SQL Editor.
