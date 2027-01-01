# ULM WorkHub v28 Production Hardening

## Fixed
1. Payment Center JavaScript syntax error.
2. Upay backend support mismatch.
3. Manual payment -> marketplace order `paid` transition.
4. Dynamic Admin Payment Review queue with approve/reject and proof viewing.
5. Dynamic Admin Support Inbox with ticket status and private attachment viewing.
6. Support attachment URLs no longer store expiring signed URLs.
7. Offer `usage_limit` and `per_user_limit` enforced under a row lock.
8. Payment destination fallback no longer exposes owner destinations when secure RPC fails.
9. Payment proof/screenshot upload via private Supabase Storage bucket.
10. 80/20 terminology standardized to seller 80% / platform 20%.
11. Payment request can carry a marketplace `order_id`.
12. Verified manual marketplace payments create a server-side payment record.
13. Payment Center grouped and made more consistent.
14. Existing JavaScript files pass Node syntax validation.

## Supabase migration order
Run these after the existing v27 migrations, in this exact order:

- `20260811000005_payment_hardening.sql`

If `20260811000001` through `20260811000004` have already succeeded, only run `00005`.

## AdSense
AdSense remains safely disabled until you provide your real Google AdSense publisher ID. Do not replace it with a fake value. In `js/config.js` set:

`ADSENSE_PUBLISHER_ID: "ca-pub-XXXXXXXXXXXXXXXX"`

Then enable `ADSENSE_ENABLED: true` only after your AdSense account/site is approved and the required ad configuration is complete.

## Payment safety
The main marketplace payment flow should be used for orders. Direct contact payments are clearly marked as outside normal marketplace order protection.

Never put passwords, OTPs, PINs, CVV values, secret API keys or recovery codes into support tickets or payment forms.
