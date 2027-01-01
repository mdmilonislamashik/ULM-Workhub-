# Migration cleanup in this build

## Sitewide Ads SQL

A standalone SQL Editor file is included at the project root:

`sql_ad_settings_sitewide.sql`

Use this file when applying the sitewide ads configuration manually in the Supabase SQL Editor.

The equivalent migration remains at:

`supabase/migrations/20260812000015_ad_settings_sitewide.sql`

**Do not run both files against the same database.** Use either the migration workflow or the standalone SQL Editor file.

## Other migrations

Existing production migrations are retained because this repository cannot safely determine whether a migration has already been applied to the deployed Supabase database. Removing a migration only because it looks old can create schema drift or break a future migration sequence.

Payment hardening, marketplace gateway settlement, demo-wallet cleanup, revenue, admin-profile, and site-settings migrations are therefore retained.

## Security cleanup

The production archive does not include `.env.local`, `node_modules`, or `.vercel`. Configure secrets through local environment variables or Vercel Environment Variables.
