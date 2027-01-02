"use strict";

function validateSslcommerzPayment(data, expected = {}) {
  if (!data || !["VALID", "VALIDATED"].includes(String(data.status || "").toUpperCase())) {
    return { ok: false, error: "Gateway did not confirm a valid payment." };
  }
  const transactionId = String(data.tran_id || "");
  const userId = String(data.value_a || "");
  const amount = Number(data.amount);
  const currency = String(data.currency || "").toUpperCase();
  const productId = String(data.value_b || "");

  if (!transactionId || (expected.transactionId && transactionId !== expected.transactionId)) {
    return { ok: false, error: "Transaction reference does not match." };
  }
  if (!userId || (expected.userId && userId !== expected.userId)) {
    return { ok: false, error: "Payment account does not match." };
  }
  if (!Number.isFinite(amount) || amount <= 0 ||
      (expected.amount != null && Math.round(amount * 100) !== Math.round(Number(expected.amount) * 100))) {
    return { ok: false, error: "Payment amount does not match." };
  }
  if (!currency || (expected.currency && currency !== expected.currency)) {
    return { ok: false, error: "Payment currency does not match." };
  }
  if (expected.productId && productId !== expected.productId) {
    return { ok: false, error: "Payment product does not match." };
  }
  return { ok: true, transactionId, userId, amount, currency, productId };
}

module.exports = { validateSslcommerzPayment };
