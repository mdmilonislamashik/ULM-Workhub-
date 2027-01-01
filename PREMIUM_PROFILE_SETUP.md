# ULM WorkHub Premium Profile

The project includes a fixed-price, one-time premium profile offer at BDT 499. The browser never contains the service-role key or SSLCommerz secret.

## Customer flow
1. Customer opens `/premium-profile`.
2. The customer can see a preview but the full profile is locked.
3. The customer signs in if needed.
4. Customer pays the fixed price of **BDT 499** through SSLCommerz.
5. The server validates the gateway transaction.
6. `profile_access.status` becomes `paid`.
7. The full profile is unlocked for that account.

## Required Vercel environment variables
Set these in Vercel Project Settings > Environment Variables:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `APP_URL`
- `SSLCOMMERZ_STORE_ID`
- `SSLCOMMERZ_STORE_PASSWORD`
- `SSLCOMMERZ_SANDBOX` (`true` for testing, `false` for live)
- `PROFILE_ACCESS_PRICE_BDT=499`

## Database
Apply:

`supabase/migrations/20260808000002_workhub_applications_premium_profile.sql`

This creates:
- `applications`
- `profile_access`
- insert/read/admin RLS policies

## Admin
Use:
- `/admin`
- `/admin/applications.html`
- `/admin/profile-access.html`

Admin pages require an authenticated Supabase user whose `profiles.role` is `admin`.

## Important
Do not grant premium access using localStorage. Payment verification and access records must remain server-side.
