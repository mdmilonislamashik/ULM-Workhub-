# ULM WorkHub v15 - Authentication + Premium Profile Fixes

## Fixed in this build

1. Google OAuth callback no longer references an undefined `data` variable.
2. OAuth callback supports both PKCE `?code=` and legacy implicit `#access_token=` responses.
3. A one-time OAuth code is never exchanged twice after refresh.
4. OAuth now always starts from `window.location.origin`, preventing localhost/LAN-IP PKCE verifier mismatch.
5. Supabase client uses PKCE consistently.
6. Service worker never caches `/auth-callback` or `/api/*` requests.
7. Service worker cache version was bumped and a registration/update helper was added.
8. Local server now supports the API response methods used by payment callbacks (`writeHead`, `end`, `setHeader`).
9. API user-token verification no longer requires the Supabase service-role key.
10. Local API can read the already-public browser Supabase configuration when `.env.local` is absent.
11. Premium checkout no longer reports a missing server Supabase key before payment configuration is checked.
12. `favicon.ico` is served from the included favicon asset by the local server.
13. Local development uses `node dev-server.js`, not the static `serve` command.

## Important: payment credentials are still required

The ZIP cannot contain your private Supabase service-role key or SSLCommerz credentials.
Before real Premium Profile payments work, create `.env.local` from `.env.local.example` and set:

- `SUPABASE_SERVICE_ROLE_KEY`
- `SSLCOMMERZ_STORE_ID`
- `SSLCOMMERZ_STORE_PASSWORD`
- `APP_URL=http://localhost:3000` for local testing
- `SSLCOMMERZ_SANDBOX=true` for sandbox testing

Never put service-role/payment secrets in browser JavaScript.

## Google OAuth local testing

Use one origin consistently. Recommended:

`http://localhost:3000`

In Supabase Authentication URL Configuration, add:

`http://localhost:3000/auth-callback`

If you also test from the LAN IP, add:

`http://192.168.0.101:3000/auth-callback`

Then start the project with:

```bash
npm install
npm run dev
```

Open the same origin you configured, preferably `http://localhost:3000`.

## If an old service worker is still controlling the browser

Open Chrome DevTools -> Application -> Service Workers and unregister the old ULM WorkHub/ULMFlix worker once. Reload the page. The new `sw-register.js` will then register `/sw.js` and update it without caching OAuth callbacks.

## Premium Profile

The price remains fixed at BDT 499. The frontend never grants access from a client-side success flag. Access is granted by the server-side SSLCommerz validation callback and stored in `profile_access` with status `paid`.
