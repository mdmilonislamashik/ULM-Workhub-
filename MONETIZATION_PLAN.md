# ULM WorkHub Monetization Plan

## Revenue architecture

### 1. Marketplace commission
Primary revenue source. Completed orders use the configured 20% platform / 80% seller model. The database RPC and server-side order settlement must remain the source of truth.

### 2. Premium profiles
Charge for enhanced profile presentation, verified identity badges where actually verified, portfolio visibility and lead tools.

### 3. Featured listings
Offer clearly labeled promotional placement for sellers and job posters. Keep paid placement separate from organic ranking logic.

### 4. Job boosts
Optional urgent, featured and extended-visibility packages.

### 5. Subscriptions
Bundle premium profile, seller analytics, additional listing capacity and business tools into monthly/annual plans.

### 6. Digital products
Support templates, code, design assets, educational resources and other lawful original digital products.

### 7. Advertising
Google AdSense can monetize editorial/help pages and other eligible content. Do not incentivize clicks or impressions.

### 8. Direct sponsorships
Sell clearly disclosed placements to relevant businesses. Keep sponsor content distinguishable from editorial content.

### 9. Affiliate partnerships
Use relevant software, hosting, productivity and education offers with an explicit affiliate disclosure.

### 10. Games
Use games for engagement and retention. Keep virtual points separate from AdSense incentives. Only add real-money or rewarded-ad mechanics when the provider and legal/compliance framework explicitly support them.

## Production rules
- Never trust localStorage for money, points, order state or payouts.
- Calculate commission server-side.
- Verify payment callbacks server-side.
- Use Supabase RLS for user-owned records.
- Add fraud/rate limits to order creation, payment submission and payout requests.
- Keep admin actions server-authorized.
- Maintain audit logs for payments, refunds, payouts and commission changes.
