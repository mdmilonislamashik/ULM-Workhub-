# ULMFlix Rework Changelog

## v2
- Unified navigation and 3-dot menu
- Fixed authentication mismatch
- Fixed details page
- Fixed watchlist behavior
- Added no-key production mode
- Removed exposed secret environment file
- Removed duplicate Supabase client
- Improved responsive/mobile styling
- Improved player URL validation
- Added safer, clearer documentation


## v3 Professional Admin Update — 2026-08-01
- Added **Admin Panel** to the public site's 3-dot menu.
- Redesigned the admin dashboard with a cleaner control-center layout, modern cards, improved spacing, shadows and responsive behavior.
- Unified the admin header/sidebar across Dashboard, Movies, Users and Settings.
- Improved mobile sidebar behavior with outside-click and Escape-to-close support.
- Kept legal/licensed video URL usage only; no unauthorized streaming sources were added.


## v16 validation/finalization
- Supabase auth flow now selects PKCE when Web Crypto is available and falls back to implicit flow for insecure LAN HTTP development.
- OAuth callback continues to support both `?code=` PKCE and `#access_token=` implicit responses.
- Removed obsolete backup JavaScript files, including a malformed PowerShell backup that could fail syntax checks.
- `.env.local.example` now contains the supplied public Supabase URL and publishable key.
- Local `/favicon.ico` route remains mapped to the included SVG asset.
- Local `/auth-callback` is served directly with the original query string, with no redirect.
