const { serviceClient } = require('./_supabase');

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return res.status(405).send('Method not allowed');

    const p = req.body || {};
    const store = process.env.SSLCOMMERZ_STORE_ID;
    const pass = process.env.SSLCOMMERZ_STORE_PASSWORD;
    if (!store || !pass || !p.val_id) return res.status(400).send('Invalid payment notification');

    const expectedAmount = Number(process.env.PROFILE_ACCESS_PRICE_BDT || 499);
    const endpoint = String(process.env.SSLCOMMERZ_SANDBOX).toLowerCase() === 'false'
      ? 'https://securepay.sslcommerz.com/validator/api/validationserverAPI.php'
      : 'https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php';

    const r = await fetch(`${endpoint}?val_id=${encodeURIComponent(p.val_id)}&store_id=${encodeURIComponent(store)}&store_passwd=${encodeURIComponent(pass)}&format=json`);
    const d = await r.json();
    if (!r.ok || (d.status !== 'VALID' && d.status !== 'VALIDATED')) return res.status(400).json({ ok: false, status: d.status || 'INVALID' });

    const amount = Number(d.amount || p.amount);
    const currency = String(d.currency || p.currency || '').toUpperCase();
    const userId = p.value_a || d.value_a;
    const tranId = p.tran_id || d.tran_id;
    if (!userId || !tranId || (p.value_b && p.value_b !== 'premium_profile_access')) return res.status(400).send('Invalid profile access transaction');
    if (amount !== expectedAmount || currency !== 'BDT') return res.status(400).send('Invalid Premium Profile amount or currency');

    const db = serviceClient();
    const paymentId = d.bank_tran_id || p.val_id;
    const paidAt = new Date().toISOString();
    await db.rpc('record_revenue_event', { p_source: 'premium_profile', p_amount: amount, p_currency: currency, p_external_id: `premium_profile:${paymentId}`, p_note: 'Premium Profile one-time access' });
    const { error } = await db.from('profile_access').upsert({
      user_id: userId, provider: 'sslcommerz', transaction_id: tranId, provider_payment_id: paymentId,
      amount, currency, status: 'paid', paid_at: paidAt, metadata: d
    }, { onConflict: 'transaction_id' });
    if (error) throw error;

    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
};
