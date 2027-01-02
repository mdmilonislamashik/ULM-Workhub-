const { serviceClient } = require('./_supabase');
const { validateSslcommerzPayment } = require('./_sslcommerz-validation');

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return res.status(405).send('Method not allowed');
    const raw = req.body || {};
    const payload = typeof raw === 'string' ? Object.fromEntries(new URLSearchParams(raw)) : raw;
    const store = process.env.SSLCOMMERZ_STORE_ID;
    const pass = process.env.SSLCOMMERZ_STORE_PASSWORD;
    if (!store || !pass) return res.status(503).send('Payment gateway is not configured.');
    if (!payload.val_id || !payload.tran_id) return res.status(400).send('Missing payment reference.');

    const db = serviceClient();
    const { data: payment, error: lookupError } = await db.from('payments')
      .select('id,user_id,order_id,amount,status,provider_payment_id')
      .eq('provider', 'sslcommerz').eq('provider_payment_id', String(payload.tran_id)).maybeSingle();
    if (lookupError) throw lookupError;
    if (!payment) return res.status(404).send('Pending payment record not found.');
    if (payment.status === 'paid') return res.status(200).json({ ok: true, duplicate: true });
    if (!['pending', 'review'].includes(String(payment.status || '').toLowerCase())) {
      return res.status(409).json({ ok: false, error: 'Payment is not awaiting validation.' });
    }

    const sandbox = String(process.env.SSLCOMMERZ_SANDBOX).toLowerCase() === 'true';
    const endpoint = sandbox
      ? 'https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php'
      : 'https://securepay.sslcommerz.com/validator/api/validationserverAPI.php';
    const validationUrl = new URL(endpoint);
    validationUrl.searchParams.set('val_id', payload.val_id);
    validationUrl.searchParams.set('store_id', store);
    validationUrl.searchParams.set('store_passwd', pass);
    validationUrl.searchParams.set('format', 'json');

    const response = await fetch(validationUrl.toString());
    if (!response.ok) return res.status(502).json({ ok: false, error: 'Gateway validation service unavailable.' });
    const gateway = await response.json();
    const validation = validateSslcommerzPayment(gateway, {
      transactionId: String(payment.provider_payment_id),
      userId: String(payment.user_id),
      amount: Number(payment.amount),
      currency: 'BDT'
    });
    if (!validation.ok || String(gateway.value_b || '') !== String(payment.order_id) ||
        String(gateway.value_c || '') !== String(payment.provider_payment_id)) {
      return res.status(400).json({ ok: false, error: validation.error || 'Order identity does not match the verified payment.' });
    }

    if (String(gateway.risk_level || '0') === '1') {
      const { error } = await db.from('payments').update({
        status: 'review', metadata: { validation: gateway, ipn_received_at: new Date().toISOString() },
        updated_at: new Date().toISOString()
      }).eq('id', payment.id).eq('status', 'pending');
      if (error) throw error;
      return res.status(202).json({ ok: true, review: true });
    }

    const { error: completionError } = await db.rpc('complete_gateway_order_payment', {
      p_order_id: payment.order_id,
      p_payment_id: payment.id,
      p_provider: 'sslcommerz',
      p_amount: validation.amount,
      p_currency: 'BDT',
      p_provider_reference: String(gateway.bank_tran_id || validation.transactionId),
      p_metadata: { validation: gateway, ipn: { tran_id: validation.transactionId, val_id: payload.val_id } }
    });
    if (completionError) throw completionError;
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Marketplace SSLCommerz IPN failed:', error);
    return res.status(error.status || 500).json({ ok: false, error: 'Marketplace payment notification could not be processed.' });
  }
};
