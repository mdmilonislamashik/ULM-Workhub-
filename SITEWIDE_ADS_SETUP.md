# ULM WorkHub Sitewide Ads Manager

## Database setup

The sitewide advertising table is now a proper Supabase migration:

`supabase/migrations/20260812000015_ad_settings_sitewide.sql`

Run the **SQL inside that migration file**, not the filename itself.

If you already applied an older `sql_ad_settings_sitewide.sql` manually, do not run the old duplicate again. The new migration is idempotent for the table/columns/policies used by this build.

## Admin setup

1. Sign in with an admin account.
2. Open `/admin/ads.html`.
3. Enter the approved AdSense Publisher ID.
4. Enter the numeric ad-unit slot IDs for Global Top, Global Mid and Global Bottom when using manual ad units.
5. Enable advertising only after the site and AdSense account are ready.
6. If advertising consent is enabled, accept the consent prompt in a fresh browser before expecting ads to render.

## Sitewide behavior

`js/ads.js` reads the database configuration and creates:

- Global Top: below the public navigation
- Global Mid: inside the main content
- Global Bottom: above the public footer

Existing explicit `[data-ad-slot]` placements remain supported.

Admin pages are not intended to render public sitewide ads.

## Important

- Use only your real, approved AdSense Publisher ID.
- Do not invent `ads.txt` entries or ad-unit IDs.
- Never click your own live ads.
- Never pay, reward or give points to users for clicking or viewing standard AdSense ads.
- Do not use artificial traffic, click exchanges, hidden ads or forced clicks.
- For regions where Google requires a certified consent management platform, use the appropriate Google-approved CMP rather than treating the site's lightweight consent banner as a substitute.

## Existing database warning

Do not delete already-applied Supabase migration history merely to make the local folder shorter. For an existing production project, compare the migrations with the project's actual migration history before applying anything.
