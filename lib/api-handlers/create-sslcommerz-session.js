const { requireUser, json, serviceClient } = require('./_supabase');
const crypto = require('crypto');

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
    const { user } = await requireUser(req);
    const { planId = 'premium_monthly' } = req.body || {};
    const plans = {
      premium_monthly: { amount: 1090, days: 30, name: 'Premium Monthly' },
      premium_yearly: { amount: 5490, days: 365, name: 'Premium Yearly' }
    };
    const plan = plans[planId];
    if (!plan) return json(res, 400, { error: 'Invalid plan.' });

    const store = process.env.SSLCOMMERZ_STORE_ID;
    const pass = process.env.SSLCOMMERZ_STORE_PASSWORD;
    if (!store || !pass || store === 'replace_me') return json(res, 503, { error: 'SSLCommerz is not configured.' });

    const base = process.env.APP_URL || 'https://ulm-workhub.vercel.app';
    const tranId = `ULM-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    const endpoint = String(process.env.SSLCOMMERZ_SANDBOX).toLowerCase() === 'false'
      ? 'https://securepay.sslcommerz.com/gwprocess/v4/api.php'
      : 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php';
    const body = new URLSearchParams({
      store_id: store, store_passwd: pass, total_amount: plan.amount.toFixed(2), currency: 'BDT',
      tran_id: tranId, success_url: `${base}/api/sslcommerz-callback?status=success`,
      fail_url: `${base}/api/sslcommerz-callback?status=failed`,
      cancel_url: `${base}/api/sslcommerz-callback?status=cancelled`,
      ipn_url: `${base}/api/sslcommerz-ipn`,
      cus_name: user.user_metadata?.name || user.email?.split('@')[0] || 'Customer',
      cus_email: user.email || '', cus_add1: 'Bangladesh', cus_city: 'Dhaka',
      cus_country: 'Bangladesh', cus_phone: '', shipping_method: 'NO',
      product_name: `ULM WorkHub ${plan.name}`, product_category: 'subscription',
      product_profile: 'general', value_a: user.id, value_b: planId
    });

    const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
    const gateway = await response.json();
    if (!response.ok || !gateway.GatewayPageURL) {
      return json(res, 502, { error: gateway.failedreason || 'SSLCommerz session could not be created.' });
    }

    // Persist the server-generated transaction before the customer leaves for checkout.
    const db = serviceClient();
    const { error: saveError } = await db.from('payments').insert({
      user_id: user.id, provider: 'sslcommerz', provider_payment_id: tranId,
      amount: plan.amount, currency: 'BDT', status: 'pending', type: 'subscription',
      metadata: { plan_id: planId, gateway_session_key: gateway.sessionkey || null }
    });
    if (saveError) throw saveError;

    return json(res, 200, { url: gateway.GatewayPageURL, transactionId: tranId });
  } catch (error) {
    return json(res, error.status || 500, { error: error.message || 'Payment initialization failed.' });
  }
};
