# ULM WorkHub Payment Architecture

## Phase 1: Free / Manual
1. Buyer creates an order.
2. Server creates an immutable order ID and amount.
3. Buyer selects a configured payment method.
4. System provides masked/authorized payment instructions.
5. Buyer submits payment reference or proof.
6. Admin verifies the transaction outside the frontend.
7. Server changes order from `PAYMENT_PENDING` to `PAID`.
8. Ledger records gross amount and the configured 80/20 split.
9. Seller/client balance becomes eligible according to order rules.
10. Withdrawal remains pending until approved.

## Phase 2: Automatic
Implement an adapter per approved provider:
- createPayment(order)
- verifyWebhook(request)
- getPaymentStatus(transaction)
- refundPayment(transaction)

Never trust a browser callback as proof of payment.

## Required server-side states
DRAFT -> PAYMENT_PENDING -> PAID -> IN_PROGRESS -> DELIVERED -> COMPLETED
                                  \-> PAYMENT_FAILED
COMPLETED -> BALANCE_PENDING -> BALANCE_AVAILABLE -> PAYOUT_PENDING -> PAID_OUT

## Revenue ledger
For an eligible gross transaction:
- client/reward share = 20%
- platform share = 80%

Calculate these values server-side and store the exact ledger entries. Do not calculate withdrawable balances from frontend JavaScript.

## Secrets
Store provider credentials, webhook secrets and bank/payment account details in environment/secret storage. Never commit live credentials.
