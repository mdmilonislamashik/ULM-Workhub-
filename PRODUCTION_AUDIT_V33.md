# ULM WorkHub v33 — Production Audit & Repair

## Completed

1. **Payment methods** — Payment Center always renders bKash, Nagad, Rocket, RedotPay and City Bank. Supabase remains the authoritative source; the frontend has a safe label-only fallback so a broken RPC cannot leave an empty selector.
2. **`payment_methods`** — Table, columns, RLS, active-method RPC and admin configuration RPC are repaired in `20260812000009_workhub_production_audit.sql`.
3. **Demo financial systems removed** — WorkHub wallet, jobs, admin revenue, admin users, admin earnings, admin payouts and admin project screens no longer use illustrative/local financial data.
4. **Real wallet** — Wallet balance and transactions come from Supabase. No browser balance is used for withdrawals.
5. **Payment → order** — Manual payment approval atomically marks a linked eligible order as `paid`; amount and buyer are validated server-side.
6. **Admin payment review** — Queue, proof links, approval/rejection, order linkage and direct-contact review are available in Admin → Payment Operations.
7. **Offers** — Offer expiry, minimum amount, per-user usage and global usage limits are enforced in server-side RPCs.
8. **80/20** — Marketplace order accounting is server-side: seller 80%, platform 20%. Seller funds are released only after completion.
9. **Payment proof** — Private `payment-proofs` bucket, owner-only upload, owner/admin read, short-lived signed admin URLs, and orphan cleanup on failed request creation.
10. **Direct Contact & Payment** — Separate database-backed request flow with admin status management. It is explicitly outside marketplace escrow.
11. **Broken script link** — Added `js/sw-register.js` and a minimal `sw.js`, eliminating the repeated missing service-worker script reference without introducing aggressive caching.
12. **Games Code Runner** — HTML/CSS/JavaScript browser sandbox remains in Games → Code Lab, with local editor persistence and sandboxed iframe execution.
13. **Security** — Financial tables have no direct client mutation policies; protected mutations use security-definer RPCs. Game reward amounts are now constrained server-side by reward type.
14. **Jobs** — Replaced local seeded jobs with Supabase-backed jobs, proposals and saved jobs. New RPCs create jobs, list jobs, submit proposals and toggle saves.
15. **Admin dashboards** — Payment methods, payment review, payouts, 80/20 earnings, revenue, users and overview now read live database data rather than fake rows.

## Supabase migration order

Run all migrations in `supabase/migrations/` in filename order. The new final repair is:

`20260812000009_workhub_production_audit.sql`

After deployment, verify:

```sql
select * from public.get_active_payment_methods();
select * from public.admin_get_payment_review_queue();
```

The second query requires an authenticated admin session.

## Important deployment note

The frontend cannot create real gateway payments by itself. Manual payment verification is intentionally admin-controlled. Automatic bKash/other gateway APIs require provider credentials and signed webhook endpoints configured in server-side environment variables.
