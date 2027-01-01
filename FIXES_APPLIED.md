# ULM WorkHub Fixes Applied

## Google authentication
- Local development no longer depends on `serve` redirecting `/auth-callback.html` to `/auth-callback`.
- `/auth-callback` is now a real local route that serves `auth-callback.html` without losing the OAuth query string.
- Vercel rewrites `/auth-callback` to `auth-callback.html`.
- The callback handler supports both PKCE `code` responses and implicit-flow access/refresh token hashes.
- HTTP localhost uses Supabase implicit flow to avoid the WebCrypto/PKCE warning. HTTPS production keeps PKCE.

## Service worker
- OAuth callback documents are served directly instead of being redirected.
- API requests are never cached.
- Callback HTML is included in the shell cache.
- Navigation requests remain network-first.

## Premium Profile / SSLCommerz
- Premium Profile remains fixed at BDT 499.
- Checkout API returns JSON errors instead of an HTML page.
- Local development includes a Node API/static server, so `/api/*` routes are actually executed.
- SSLCommerz success/callback handling accepts both query parameters and POST body values.
- Payment validation checks status, amount, currency and transaction type before granting access.
- Verified access is stored in `profile_access` and the payment ledger is updated.
- The frontend safely handles a non-JSON API response, preventing `Unexpected token '<'`.

## Local run
1. Run `npm install`.
2. Copy `.env.example` to `.env.local`.
3. Set the server-side Supabase and SSLCommerz values in `.env.local`.
4. Run `npm run dev`.
5. Open `http://localhost:3000`.

Do not put `SUPABASE_SERVICE_ROLE_KEY`, SSLCommerz store password, or other payment secrets into browser JavaScript.
