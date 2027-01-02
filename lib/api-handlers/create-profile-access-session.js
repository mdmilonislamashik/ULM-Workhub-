const { requireUser, json, serviceClient } = require('./_supabase');
const crypto = require('crypto');

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
    const { user, supabase } = await requireUser(req);
    const { data: existing, error: accessLookupError } = await supabase.from('profile_access')
      .select('id,status').eq('user_id', user.id).eq('status', 'paid')
      .order('paid_at', { ascending: false, nullsFirst: false }).limit(1);
    if (accessLookupError) {
      const missing = accessLookupError.code === 'PGRST205' ||
        (/profile_access/i.test(accessLookupError.message || '') && /schema cache|does not exist/i.test(accessLookupError.message || ''));
      if (missing) return json(res, 503, { setupRequired: true, error: 'Premium Profile database setup is required. Run supabase/setup-premium-profile.sql in Supabase SQL Editor.' });
      throw accessLookupError;
    }
    if (Array.isArray(existing) && existing.length) return json(res, 200, { unlocked: true });

    const store = process.env.SSLCOMMERZ_STORE_ID;
    const pass = process.env.SSLCOMMERZ_STORE_PASSWORD;
    if (!store || !pass || store === 'replace_me') return json(res, 503, { error: 'SSLCommerz is not configured on the server.' });
    const amount = Number(process.env.PROFILE_ACCESS_PRICE_BDT || 499);
    if (!(amount > 0)) return json(res, 500, { error: 'Premium profile price is not configured correctly.' });

    const base = process.env.APP_URL || 'https://ulm-workhub.vercel.app';
    const tranId = `ULM-PROFILE-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    const endpoint = String(process.env.SSLCOMMERZ_SANDBOX).toLowerCase() === 'false'
      ? 'https://securepay.sslcommerz.com/gwprocess/v4/api.php'
      : 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php';
    const body = new URLSearchParams({
      store_id: store, store_passwd: pass, total_amount: amount.toFixed(2), currency: 'BDT',
      tran_id: tranId, success_url: `${base}/api/profile-access-callback?status=success`,
      fail_url: `${base}/api/profile-access-callback?status=failed`,
      cancel_url: `${base}/api/profile-access-callback?status=cancelled`,
      ipn_url: `${base}/api/profile-access-ipn`,
      cus_name: user.user_metadata?.name || user.email?.split('@')[0] || 'Customer',
      cus_email: user.email || '', cus_add1: 'Bangladesh', cus_city: 'Dhaka',
      cus_country: 'Bangladesh', cus_phone: '', shipping_method: 'NO',
      product_name: 'ULM WorkHub Premium Profile Access',
      product_category: 'professional_profile', product_profile: 'general',
      value_a: user.id, value_b: 'premium_profile_access'
    });

    const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
    const gateway = await response.json();
    if (!response.ok || !gateway.GatewayPageURL) {
      return json(res, 502, { error: gateway.failedreason || 'Payment session could not be created.' });
    }

    const db = serviceClient();
    const { error: saveError } = await db.from('profile_access').insert({
      user_id: user.id, provider: 'sslcommerz', transaction_id: tranId,
      amount, currency: 'BDT', status: 'pending',
      metadata: { gateway_session_key: gateway.sessionkey || null }
    });
    if (saveError) throw saveError;
    return json(res, 200, { url: gateway.GatewayPageURL, transactionId: tranId });
  } catch (error) {
    return json(res, error.status || 500, { error: error.message || 'Payment initialization failed.' });
  }
};
