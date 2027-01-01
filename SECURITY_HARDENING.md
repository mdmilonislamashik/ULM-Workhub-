# ULM WorkHub Security Hardening

This release improves the client-side security experience, but no website can be guaranteed to be impossible to hack. The real security boundary is the server/database.

## Included in this release
- Password show/hide control on every password input.
- Password strength feedback on login/register/reset password forms.
- Global logout from the account menu using Supabase global sign-out.
- Login page detects an existing authenticated session and offers Logout.
- PKCE is used automatically on secure contexts.
- Session tokens are managed by Supabase Auth rather than custom password storage.
- Vercel security headers: `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS, and COOP.
- Client code does not contain a Supabase service-role key.

## Required production security settings
1. Keep the Supabase publishable key in browser code only. Never expose `SUPABASE_SERVICE_ROLE_KEY`, database passwords, payment secrets, or OAuth client secrets.
2. Enable Row Level Security (RLS) on every user-owned table.
3. Use least-privilege RLS policies. A client must never be trusted to set `role=admin`, payout amounts, commission percentages, wallet balances, or payment status.
4. Perform all money movement and 80/20 ledger calculations in trusted server-side code or database functions.
5. Enable Supabase Auth email/rate-limit protections and configure allowed redirect URLs to production domains only.
6. Enable MFA/2FA for administrator accounts and restrict admin routes with server-side authorization.
7. Rotate any secret that may have been exposed during development. Do not commit `.env`, payment credentials, or service-role keys.
8. Validate and sanitize uploaded files, filenames, image URLs, webhook payloads, and user-generated HTML on the server.
9. Keep payment webhooks signature-verified and idempotent.
10. Review Supabase logs and Vercel logs for authentication, API, and webhook anomalies.

## Important
Password visibility is a convenience feature. It does not weaken Supabase password hashing because the password is only toggled between `password` and `text` input types in the browser.
