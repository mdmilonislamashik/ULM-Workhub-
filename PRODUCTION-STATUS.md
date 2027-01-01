# ULM WorkHub Production Build

User-facing demo wallet controls and demo labels are removed. Real money features must use the Supabase-backed order, payment, wallet ledger, payout and authorization flows.

Before accepting real payments, verify migrations, RLS, Auth redirects, payment destinations/secrets, and the 80% earner / 20% platform ledger allocation.
