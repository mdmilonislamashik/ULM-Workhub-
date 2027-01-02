const { serviceClient } = require('./_supabase');
const { validateSslcommerzPayment } = require('./_sslcommerz-validation');

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return res.status(405).send('Method not allowed');
    const payload = req.body || {};
    const store = process.env.SSLCOMMERZ_STORE_ID;
    const pass = process.env.SSLCOMMERZ_STORE_PASSWORD;
    if (!store || !pass || !payload.val_id || !payload.tran_id) {
      return res.status(400).send('Invalid payment notification');
    }

    const endpoint = String(process.env.SSLCOMMERZ_SANDBOX).toLowerCase() === 'false'
      ? 'https://securepay.sslcommerz.com/validator/api/validationserverAPI.php'
      : 'https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php';
    const validationUrl = new URL(endpoint);
    validationUrl.searchParams.set('val_id', payload.val_id);
    validationUrl.searchParams.set('store_id', store);
    validationUrl.searchParams.set('store_passwd', pass);
    validationUrl.searchParams.set('format', 'json');

    const response = await fetch(validationUrl.toString());
    if (!response.ok) return res.status(502).json({ ok: false, error: 'Gateway validation service unavailable.' });
    const gateway = await response.json();
    const expectedAmount = Number(process.env.PROFILE_ACCESS_PRICE_BDT || 499);
    const validation = validateSslcommerzPayment(gateway, {
      transactionId: String(payload.tran_id),
      amount: expectedAmount,
      currency: 'BDT',
      productId: 'premium_profile_access'
    });
    if (!validation.ok) return res.status(400).json({ ok: false, error: validation.error });

    const db = serviceClient();
    const { data: pending, error: lookupError } = await db.from('profile_access')
      .select('id,user_id,transaction_id,amount,currency,status')
      .eq('provider', 'sslcommerz').eq('transaction_id', validation.transactionId).maybeSingle();
    if (lookupError) throw lookupError;
    if (!pending || pending.user_id !== validation.userId ||
        Number(pending.amount) !== validation.amount || pending.currency !== 'BDT') {
      return res.status(409).json({ ok: false, error: 'No matching pending Premium Profile transaction.' });
    }
    if (pending.status === 'paid') return res.status(200).json({ ok: true, duplicate: true });

    const paidAt = new Date().toISOString();
    const { error: updateError } = await db.from('profile_access').update({
      provider_payment_id: gateway.bank_tran_id || payload.val_id,
      amount: validation.amount, currency: validation.currency,
      status: 'paid', paid_at: paidAt, metadata: gateway
    }).eq('id', pending.id);
    if (updateError) throw updateError;

    const { error: revenueError } = await db.rpc('record_revenue_event', {
      p_source: 'premium_profile', p_amount: validation.amount, p_currency: 'BDT',
      p_external_id: `premium_profile:${validation.transactionId}`,
      p_note: 'Premium Profile one-time access'
    });
    if (revenueError) throw revenueError;

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Premium Profile IPN processing failed:', error);
    return res.status(error.status || 500).json({ ok: false, error: 'Payment notification could not be processed.' });
  }
};
