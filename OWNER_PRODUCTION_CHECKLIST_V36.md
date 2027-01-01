# Owner Production Checklist v36

- [ ] Apply all Supabase migrations in filename order.
- [ ] Confirm `get_active_payment_methods()` returns bKash, Nagad, Rocket, RedotPay and City Bank.
- [ ] Confirm Upay is absent.
- [ ] Confirm the owner Auth account has `profiles.role = 'admin'` and `account_status = 'active'`.
- [ ] Configure payment merchant credentials in Vercel/server environment variables.
- [ ] Configure provider callbacks/webhooks.
- [ ] Configure Supabase Storage buckets and policies for avatars/payment proofs.
- [ ] Test manual payment approval and order settlement.
- [ ] Test 80% seller / 20% platform accounting.
- [ ] Configure real AdSense publisher ID only after approval.
- [ ] Replace the placeholder `ads.txt` publisher line with the real approved publisher entry.
- [ ] Test login/logout and private-page redirects on the production domain.
- [ ] Test admin access with the owner account and confirm a normal user is rejected.
