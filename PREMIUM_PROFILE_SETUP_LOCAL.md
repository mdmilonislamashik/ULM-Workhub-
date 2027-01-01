# Premium Profile local setup

1. Copy `.env.local.example` to `.env.local`. The supplied public Supabase URL/key are already filled in.
2. Add the real Supabase service-role key to `.env.local` for payment record writes.
3. Add the real SSLCommerz store ID/password. Keep `SSLCOMMERZ_SANDBOX=true` while testing.
4. Run the SQL in `supabase/repair-premium-profile.sql` in the Supabase SQL Editor.
5. Run `npm run dev` and open only `http://localhost:3000`.
6. For Google OAuth, make sure Supabase Auth allows `http://localhost:3000/auth-callback` as a redirect URL and Google uses the same callback origin configured in Supabase.
7. Do not use `192.168.0.101:3000` during the same OAuth session.
8. If an older service worker is still registered, the new worker unregisters itself on localhost; a manual unregister in DevTools can be used once if Chrome retains the old worker.
