const { serviceClient } = require('./_supabase');
const { validateSslcommerzPayment } = require('./_sslcommerz-validation');

module.exports = async (req, res) => {
  const target = process.env.APP_URL || 'https://ulm-workhub.vercel.app';
  const query = req.query || {};
  const body = req.body || {};
  const status = String(query.status || body.status || 'unknown');
  const redirect = (value, error) => {
    const url = new URL('/premium-profile', target);
    url.searchParams.set('payment', value);
    if (error) url.searchParams.set('error', error);
    res.writeHead(302, { Location: url.toString() });
    res.end();
  };

  try {
    if (status !== 'success') return redirect(status);
    const payload = { ...query, ...body };
    if (!payload.val_id || !payload.tran_id) throw new Error('Payment reference is missing.');
    const store = process.env.SSLCOMMERZ_STORE_ID;
    const pass = process.env.SSLCOMMERZ_STORE_PASSWORD;
    if (!store || !pass) throw new Error('Payment gateway is not configured.');

    const endpoint = String(process.env.SSLCOMMERZ_SANDBOX).toLowerCase() === 'false'
      ? 'https://securepay.sslcommerz.com/validator/api/validationserverAPI.php'
      : 'https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php';
    const validationUrl = new URL(endpoint);
    validationUrl.searchParams.set('val_id', payload.val_id);
    validationUrl.searchParams.set('store_id', store);
    validationUrl.searchParams.set('store_passwd', pass);
    validationUrl.searchParams.set('format', 'json');
    const response = await fetch(validationUrl.toString());
    if (!response.ok) throw new Error('Payment validation service is unavailable.');
    const gateway = await response.json();
    const expectedAmount = Number(process.env.PROFILE_ACCESS_PRICE_BDT || 499);
    const validation = validateSslcommerzPayment(gateway, {
      transactionId: String(payload.tran_id), amount: expectedAmount,
      currency: 'BDT', productId: 'premium_profile_access'
    });
    if (!validation.ok) throw new Error(validation.error);

    const db = serviceClient();
    const { data: pending, error: lookupError } = await db.from('profile_access')
      .select('id,user_id,transaction_id,amount,currency,status')
      .eq('provider', 'sslcommerz').eq('transaction_id', validation.transactionId).maybeSingle();
    if (lookupError) throw lookupError;
    if (!pending || pending.user_id !== validation.userId ||
        Number(pending.amount) !== validation.amount || pending.currency !== 'BDT') {
      throw new Error('No matching pending Premium Profile transaction was found.');
    }
    if (pending.status !== 'paid') {
      const paidAt = new Date().toISOString();
      const { error: accessError } = await db.from('profile_access').update({
        provider_payment_id: gateway.bank_tran_id || payload.val_id,
        status: 'paid', paid_at: paidAt, metadata: gateway
      }).eq('id', pending.id);
      if (accessError) throw accessError;

      const { error: paymentError } = await db.from('payments').upsert({
        user_id: validation.userId, provider: 'sslcommerz',
        provider_payment_id: validation.transactionId, amount: validation.amount,
        currency: 'BDT', status: 'paid', type: 'profile_access',
        metadata: gateway, created_at: paidAt
      }, { onConflict: 'provider_payment_id' });
      if (paymentError) throw paymentError;

      const { error: revenueError } = await db.rpc('record_revenue_event', {
        p_source: 'premium_profile', p_amount: validation.amount, p_currency: 'BDT',
        p_external_id: `premium_profile:${validation.transactionId}`,
        p_note: 'Premium Profile one-time access'
      });
      if (revenueError) throw revenueError;
    }
    return redirect('success');
  } catch (error) {
    console.error('Premium Profile callback validation failed:', error);
    return redirect('failed', error.message || 'Payment verification failed.');
  }
};
