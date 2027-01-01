// Future provider adapter template.
// Do not put real API keys here.

export async function createPayment(order) {
  throw new Error("Connect an approved payment provider before enabling automatic payments.");
}

export function verifyWebhook(request) {
  throw new Error("Implement provider-specific signature verification.");
}

export async function getPaymentStatus(transactionId) {
  throw new Error("Connect provider status API.");
}
