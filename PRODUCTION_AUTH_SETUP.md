# ULM WorkHub Supabase Authentication Setup

Supabase project URL:
https://vmxmkrwkwgbsvjpckeix.supabase.co

## 1. Frontend publishable key

Open `js/supabase-config.js` and replace:

`REPLACE_WITH_ULM_WORKHUB_PUBLISHABLE_KEY`

with the **publishable/anon key** from Supabase Project Settings -> API.

Never place a `service_role` key, database password, OAuth client secret, or payment secret in frontend files.

## 2. Supabase URL Configuration

For local testing:

Site URL:
`http://localhost:3000`

Redirect URL:
`http://localhost:3000/**`

For production, replace the Site URL with your real HTTPS domain and add:
`https://YOUR-DOMAIN/**`

## 3. Google OAuth

Google Cloud OAuth Web Client redirect URI:
`https://vmxmkrwkwgbsvjpckeix.supabase.co/auth/v1/callback`

Supabase -> Authentication -> Sign In / Providers -> Google:
- Enable Google
- Client ID: Google Web Client ID
- Client Secret: Google OAuth Client Secret
- Skip nonce checks: OFF
- Allow users without an email: OFF

The frontend redirects Google users to `/auth-callback.html` after Supabase authentication.

## 4. Local test

Run:

`npm install`

then:

`npm run dev`

Open:
`http://localhost:3000/login.html`

Do not use `file://` URLs for OAuth testing.
