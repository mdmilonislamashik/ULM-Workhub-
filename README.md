# ULM WorkHub

ULM WorkHub is a responsive digital work and marketplace platform. The project includes job and project discovery, a services and digital-products marketplace, account profiles, wallet and payment workflows, games and points, support pages, and an administration area.

## Project structure

- `index.html` — public WorkHub homepage
- `welcome.html`, `login.html`, `register.html`, `reset-password.html` — authentication pages
- `dashboard.html`, `profile.html`, `settings.html` — account workspace
- `jobs.html`, `projects.html`, `marketplace.html`, `seller.html` — work and marketplace
- `wallet.html`, `payment-center.html`, `payouts.html`, `orders.html` — payment and order interfaces
- `games.html`, `earn.html`, `earn-hub.html`, `global-income.html` — games, points and earning areas
- `admin/` — administration pages
- `api/` and `lib/api-handlers/` — server-side API routes and payment handlers
- `supabase/` — database schema, migrations and repair scripts
- `css/` and `js/` — shared frontend styles and application modules

## Local preview

Requirements: Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open the local URL printed by the development server. For a static-only preview, you can also use a local static server, but server-side API routes will not run in that mode.

## Configuration

- Frontend Supabase URL and publishable key are configured in `js/config.js` and `js/supabase-config.js`.
- Private service-role, payment-provider and webhook secrets must be configured as Vercel environment variables. Never place them in browser JavaScript or commit real secrets.
- `.env.example` and `.env.local.example` contain placeholders only.
- Configure Supabase Auth redirect URLs for the exact preview and production domains you use.
- Review the relevant SQL migrations and RLS policies in `supabase/` before applying database changes.
- Payment integrations require valid merchant credentials and end-to-end sandbox verification before enabling live payments.

## Validation

```bash
npm run check
```

This checks the Node development-server entry point. Also run JavaScript syntax checks and manually test login, registration, OAuth callback, marketplace actions, wallet/payment flows and admin permissions in a protected preview before promoting a release.

## Security notes

- The browser must only use the Supabase publishable key. Never expose a Supabase service-role key, payment secret, webhook secret or private signing key.
- Real wallet balances, commissions and payouts must be calculated and authorized server-side.
- Game rewards are platform points, not cash.
- Use only lawful, user-owned or properly licensed files and media.
