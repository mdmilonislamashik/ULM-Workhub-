const { serviceClient } = require('./_supabase');

module.exports = async (req, res) => {
  const target = process.env.APP_URL || req.headers.origin || '';
  const query = req.query || {};
  const body = req.body || {};
  const status = String(query.status || body.status || 'unknown');

  const redirect = (value) => {
    res.writeHead(302, { Location: `${target}/premium-profile?payment=${encodeURIComponent(value)}` });
    res.end();
  };

  try {
    if (status !== 'success') return redirect(status);

    const p = { ...query, ...body };
    const valId = p.val_id;
    if (!valId) throw new Error('Payment validation reference is missing.');

    const store = process.env.SSLCOMMERZ_STORE_ID;
    const pass = process.env.SSLCOMMERZ_STORE_PASSWORD;
    if (!store || !pass) throw new Error('Payment gateway is not configured on the server.');

    const expectedAmount = Number(process.env.PROFILE_ACCESS_PRICE_BDT || 499);
    const endpoint = String(process.env.SSLCOMMERZ_SANDBOX).toLowerCase() === 'false'
      ? 'https://securepay.sslcommerz.com/validator/api/validationserverAPI.php'
      : 'https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php';

    const r = await fetch(`${endpoint}?val_id=${encodeURIComponent(valId)}&store_id=${encodeURIComponent(store)}&store_passwd=${encodeURIComponent(pass)}&format=json`);
    const d = await r.json();

    if (!r.ok || (d.status !== 'VALID' && d.status !== 'VALIDATED')) {
      throw new Error('Payment could not be validated.');
    }

    const amount = Number(d.amount);
    const currency = String(d.currency || '').toUpperCase();
    const userId = d.value_a || p.value_a;
    const tranId = d.tran_id || p.tran_id;

    if (!userId || !tranId) throw new Error('Payment identity is incomplete.');
    if (!(amount > 0) || amount !== expectedAmount || currency !== 'BDT') {
      throw new Error('Payment amount or currency does not match the Premium Profile price.');
    }
    if (d.value_b && d.value_b !== 'premium_profile_access') {
      throw new Error('Invalid Premium Profile transaction.');
    }

    const db = serviceClient();
    const paymentId = d.bank_tran_id || valId;
    const paidAt = new Date().toISOString();

    const { error: accessError } = await db.from('profile_access').upsert({
      user_id: userId, provider: 'sslcommerz', transaction_id: tranId, provider_payment_id: paymentId,
      amount, currency, status: 'paid', paid_at: paidAt, metadata: d
    }, { onConflict: 'transaction_id' });
    if (accessError) throw accessError;

    await db.rpc('record_revenue_event', { p_source: 'premium_profile', p_amount: amount, p_currency: currency, p_external_id: `premium_profile:${paymentId}`, p_note: 'Premium Profile one-time access' });

    const { error: paymentError } = await db.from('payments').upsert({
      user_id: userId, provider: 'sslcommerz', provider_payment_id: paymentId, amount, currency,
      status: 'paid', type: 'profile_access', metadata: d, created_at: paidAt
    }, { onConflict: 'provider_payment_id' });
    if (paymentError) console.warn('Payment ledger update failed after access grant:', paymentError.message);

    return redirect('success');
  } catch (e) {
    return res.writeHead(302, { Location: `${target}/premium-profile?payment=failed&error=${encodeURIComponent(e.message || 'Payment verification failed.')}` }), res.end();
  }
};
