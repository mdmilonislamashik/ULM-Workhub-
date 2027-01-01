# ULM WorkHub v17 fixes

- Fixed profile schema mismatch: `auth.js` now reads `display_name`, not nonexistent `full_name`.
- Added a server-side Premium Profile access-status endpoint so the browser no longer directly requests a missing `profile_access` table.
- Added clear database-setup handling for missing `profile_access`.
- Added `supabase/setup-premium-profile.sql` for the one-time Supabase database setup.
- Localhost service-worker registration is disabled and existing local WorkHub/ULMFlix workers/caches are removed to prevent FetchEvent/network errors during development.
- Existing production service-worker behavior remains available on non-localhost origins.
- Premium checkout continues to require server-only SSLCommerz credentials and the Supabase service-role key; no private secrets are included in the ZIP.
