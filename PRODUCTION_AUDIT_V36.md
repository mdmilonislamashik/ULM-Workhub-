# ULM WorkHub v36 Production Audit

## Overall conclusion

The project has a substantial production architecture, but it is **not yet fully income-ready** without
the owner's production configuration and final acceptance tests.

### Fixed in this repair package

- Added a central authentication guard for private user pages.
- Added admin-role protection for every `/admin/*` page.
- Login redirects users back to the page they originally requested.
- Public SEO/content pages remain accessible without login, which is important for discoverability and AdSense.
- Removed browser LocalStorage fallback for monetization settings. Financial/monetization configuration must come from Supabase.
- Kept the income-planning UI separate from actual wallet/revenue data.
- Clarified AdSense configuration messaging so an empty publisher ID is not presented as an active AdSense setup.

## Important findings still requiring owner configuration

### 1. AdSense is not configured
`js/config.js` contains an empty `ADSENSE_PUBLISHER_ID`, and `ads.txt` still contains a placeholder.
Therefore AdSense is **not active**. This cannot be completed without the owner's actual approved
AdSense publisher ID.

### 2. Automatic payment gateways require merchant credentials
The code contains SSLCommerz and bKash server endpoints, but live acceptance requires the owner's
merchant credentials, production callbacks and webhook/IPN configuration.

### 3. Wallet income is real only after a completed transaction
The wallet ledger is server-authoritative. The site cannot generate money merely because the Income
Center contains income-stream options. Revenue requires real marketplace transactions, subscriptions,
featured placements, or advertising traffic.

### 4. 80/20 accounting is present
Marketplace settlement calculates seller = 80% and platform = 20% server-side. This is enforced by
database functions and the order split constraint.

### 5. Payment methods are configured
The migration defines bKash, Nagad, Rocket, RedotPay and City Bank and removes Upay. The active-method
RPC is the source of truth.

### 6. Profile system is substantially implemented
Profile data, avatar upload, protected role/account status and server-side profile update RPCs are present.
The new authentication guard now prevents unauthenticated users from opening private account pages.

## Income-readiness score

**Architecture: Strong**
**Security model: Strong, subject to Supabase migration/RLS verification**
**Payment integration: Partially production-ready**
**Wallet/commission ledger: Production architecture present**
**AdSense: Not configured**
**Business revenue: Depends on real customers, transactions and approved merchant/ad accounts**

## Recommended production acceptance test

1. Register a new user.
2. Confirm email if enabled.
3. Login and open Profile, Wallet, Orders and Income.
4. Logout and verify those pages redirect to Login.
5. Open Home, Guides, Features and Marketplace while logged out and verify they remain public.
6. Create a seller listing.
7. Purchase from a second account.
8. Submit a payment request.
9. Verify payment in Admin.
10. Complete the order and verify exact 80% seller / 20% platform ledger entries.
11. Request a payout and verify the server-side balance reservation.
12. Test rejected payout and balance restoration.
13. Test expired and usage-limited offers.
14. Configure and test one real payment gateway in sandbox before production.
15. Configure actual AdSense publisher ID and `ads.txt` only after approval.
