# ULM WorkHub v20 - Setup Before Run

## 1. Supabase browser configuration
Already configured in `js/supabase-config.js` for the current ULM WorkHub Production project.

Project URL:
`https://vmxmkrwkwgbsvjpckeix.supabase.co`

The browser publishable key is intentionally stored in the public client config. Never put a Supabase service-role key in browser files.

## 2. Local server secrets
Copy `.env.local.example` to `.env.local` in the project root.

You MUST provide:
- `SUPABASE_SERVICE_ROLE_KEY` for server-side payment records and verified callbacks.
- `SSLCOMMERZ_STORE_ID`
- `SSLCOMMERZ_STORE_PASSWORD`

Keep `.env.local` private and never upload it to GitHub or the ZIP.

## 3. Premium Profile
Price is fixed at BDT 499 by `PROFILE_ACCESS_PRICE_BDT=499`.

Run this SQL once in Supabase SQL Editor:
`supabase/repair-premium-profile.sql`

The SQL creates/repairs `profile_access`, RLS, and `public.is_admin()`.

## 4. Local test
Run:

`npm install`
`npm run dev`

Then open ONLY:
`http://localhost:3000`

Do not mix `localhost` and `192.168.0.101` during OAuth testing.

## 5. OAuth
The client now prefers PKCE whenever WebCrypto is available, including modern localhost development. The callback handles authorization-code and legacy implicit responses.

In Supabase Authentication URL Configuration, add:
- `http://localhost:3000/auth-callback`
- Production callback URL after deployment

## 6. Service worker
Local development automatically unregisters old service workers and clears old WorkHub caches. If Chrome still shows an old worker, Application -> Service Workers -> Unregister once, then hard reload.

## 7. Safe diagnostics
Open:
`http://localhost:3000/api/health`

This reports whether Supabase and SSLCommerz server variables are configured without exposing their secret values.

### v36 admin/profile repair
If `/admin/` shows "Access denied" or the profile page reports `profiles.display_name does not exist`, run:
`supabase/migrations/20260812000013_workhub_admin_profile_repair.sql`
in the configured Supabase project's SQL Editor. Then sign out/in once.
