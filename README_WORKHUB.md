# ULM WorkHub 2.0

A video-free digital work platform starter built from the uploaded ULMFlix project.

## Main modules
- Jobs marketplace
- Buy & sell digital services/products
- Game Center with points
- Wallet and payout-request UI
- Payment method selection: bKash, Nagad, Rocket, Card/Stripe
- Income Center
- Personal dashboard
- 100+ feature map
- Responsive dark UI
- Local-first demo storage
- Existing Supabase integration files are preserved for backend connection

## Run
```bash
npm install
npm run dev
```
Then open http://localhost:3000

## Important production work
Real-money payments, game rewards, payouts, escrow, KYC, anti-fraud, commissions and admin actions must be server-side. Do not trust localStorage for balances or rewards. Connect a verified payment gateway and a database with row-level security before launch.


## Monetization / AdSense readiness
This version adds:
- Diversified monetization center
- AdSense-ready responsive slots with consent gate
- SEO metadata, sitemap and robots.txt
- Original WorkHub-focused Guides content
- Updated privacy/terms advertising language
- Clear separation between game points and ad-click incentives
- Monetization blueprint and AdSense setup guide

### Before production
The site can be monetization-ready in the UI, but revenue features still require server-side enforcement, payment verification, Supabase RLS, anti-fraud controls and provider approval. AdSense requires Google's own review and an approved publisher ID.
