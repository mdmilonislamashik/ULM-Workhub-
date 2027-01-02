const { serviceClient } = require('./_supabase');
const { validateSslcommerzPayment } = require('./_sslcommerz-validation');

const PLANS = {
  premium_monthly: { amount: 1090, days: 30, name: 'Premium Monthly' },
  premium_yearly: { amount: 5490, days: 365, name: 'Premium Yearly' }
};

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return res.status(405).send('Method not allowed');
    const payload = req.body || {};
    const store = process.env.SSLCOMMERZ_STORE_ID;
    const pass = process.env.SSLCOMMERZ_STORE_PASSWORD;
    if (!store || !pass) return res.status(503).send('Payment gateway is not configured.');
    if (!payload.val_id || !payload.tran_id) return res.status(400).send('Missing payment reference.');

    const endpoint = String(process.env.SSLCOMMERZ_SANDBOX).toLowerCase() === 'false'
      ? 'https://securepay.sslcommerz.com/validator/api/validationserverAPI.php'
      : 'https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php';
    const validationUrl = new URL(endpoint);
    validationUrl.searchParams.set('val_id', payload.val_id);
    validationUrl.searchParams.set('store_id', store);
    validationUrl.searchParams.set('store_passwd', pass);
    validationUrl.searchParams.set('format', 'json');

    const gatewayResponse = await fetch(validationUrl.toString());
    if (!gatewayResponse.ok) return res.status(502).json({ ok: false, error: 'Gateway validation service unavailable.' });
    const gateway = await gatewayResponse.json();
    const plan = PLANS[String(gateway.value_b || '')];
    if (!plan) return res.status(400).json({ ok: false, error: 'Unknown subscription plan.' });

    const validation = validateSslcommerzPayment(gateway, {
      transactionId: String(payload.tran_id),
      userId: String(gateway.value_a || ''),
      amount: plan.amount,
      currency: 'BDT',
      productId: String(gateway.value_b)
    });
    if (!validation.ok) return res.status(400).json({ ok: false, error: validation.error });

    const db = serviceClient();
    const { data: pending, error: lookupError } = await db.from('payments')
      .select('id,user_id,provider_payment_id,amount,currency,status,type,metadata')
      .eq('provider', 'sslcommerz').eq('provider_payment_id', validation.transactionId)
      .eq('type', 'subscription').maybeSingle();
    if (lookupError) throw lookupError;
    if (!pending || pending.user_id !== validation.userId ||
        Number(pending.amount) !== validation.amount || pending.currency !== 'BDT' ||
        pending.metadata?.plan_id !== validation.productId) {
      return res.status(409).json({ ok: false, error: 'No matching pending subscription transaction.' });
    }
    if (pending.status === 'paid') return res.status(200).json({ ok: true, duplicate: true });

    const { error: subscriptionError } = await db.from('subscriptions').upsert({
      user_id: validation.userId, provider: 'sslcommerz',
      provider_subscription_id: validation.transactionId,
      plan_id: validation.productId, plan_name: plan.name, status: 'active',
      current_period_end: new Date(Date.now() + plan.days * 86400000).toISOString(),
      metadata: { validation: gateway }
    }, { onConflict: 'provider_subscription_id' });
    if (subscriptionError) throw subscriptionError;

    // Revenue events use a unique transaction key, so a retried IPN is safe.
    const { error: revenueError } = await db.rpc('record_revenue_event', {
      p_source: 'subscription', p_amount: validation.amount, p_currency: 'BDT',
      p_external_id: `subscription:sslcommerz:${validation.transactionId}`,
      p_note: `Premium ${validation.productId}`
    });
    if (revenueError) throw revenueError;

    const { error: paymentError } = await db.from('payments').update({
      status: 'paid', metadata: { ...pending.metadata, validation: gateway, bank_tran_id: gateway.bank_tran_id || null }
    }).eq('id', pending.id);
    if (paymentError) throw paymentError;

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('SSLCommerz IPN processing failed:', error);
    return res.status(error.status || 500).json({ ok: false, error: 'Payment notification could not be processed.' });
  }
};
