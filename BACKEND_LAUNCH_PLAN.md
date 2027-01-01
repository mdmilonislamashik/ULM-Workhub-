# ULM WorkHub v2 backend launch plan

## Money model
For an eligible project reward amount `G`:
- Client reward = `G * 0.20`
- Platform revenue = `G * 0.80`

This is a product rule, not a promise of guaranteed income. Publish the exact definition of "eligible project reward" in the Terms and show the split before acceptance.

## Required production services
- Auth + MFA
- PostgreSQL ledger with integer minor units
- Server-side project/milestone state machine
- Payment gateway integration with signed webhooks
- KYC/eligibility and payout limits
- Idempotent payout jobs
- Anti-fraud/device/account abuse controls
- Immutable audit log
- Disputes/refunds
- Admin RBAC
- Ad-provider policy/consent layer

## Bangladesh payouts
The UI includes bKash, Nagad, Rocket and bank transfer placeholders. Before real payouts, obtain the appropriate merchant/provider approvals and implement their official APIs or an approved payment aggregator.

## Rewarded ads
Only enable rewarded ads where the selected ad network explicitly permits incentivized traffic. Never reward ad clicks, invalid traffic, automation or policy bypasses.

## Email income
The email-services area is for legitimate client work such as copywriting, campaign setup, deliverability QA and inbox operations. Do not build fake-account creation, spam or verification-bypass earning flows.

## Security rule
Never trust browser/localStorage balances. Browser state is demo-only. All withdrawable balances must be calculated and authorized on the server.
