const { serviceClient } = require('./_supabase');

async function getToken() {
  const sandbox = String(process.env.BKASH_SANDBOX).toLowerCase() === 'true';
  const base = sandbox ? 'https://tokenized.sandbox.bka.sh/v1.2.0-beta' : 'https://tokenized.pay.bka.sh/v1.2.0-beta';
  const response = await fetch(base + '/tokenized/checkout/token/grant', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json', Accept: 'application/json',
      username: process.env.BKASH_USERNAME, password: process.env.BKASH_PASSWORD
    },
    body: JSON.stringify({ app_key: process.env.BKASH_APP_KEY, app_secret: process.env.BKASH_APP_SECRET })
  });
  const data = await response.json();
  if (!response.ok || !data.id_token) throw new Error(data.statusMessage || 'bKash token grant failed.');
  return { base, token: data.id_token };
}

module.exports = async (req, res) => {
  const target = process.env.APP_URL || req.headers.origin || 'https://ulm-workhub.vercel.app';
  const redirect = (status, error) => {
    const url = new URL('/dashboard.html', target);
    url.searchParams.set('payment', status);
    url.searchParams.set('provider', 'bkash');
    if (error) url.searchParams.set('error', error);
    res.writeHead(302, { Location: url.toString() });
    res.end();
  };

  try {
    const paymentID = String(req.query?.paymentID || '');
    if (String(req.query?.status || '') !== 'success' || !paymentID) throw new Error('bKash payment was not completed.');

    const { base, token } = await getToken();
    const response = await fetch(base + '/tokenized/checkout/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: token, 'X-App-Key': process.env.BKASH_APP_KEY },
      body: JSON.stringify({ paymentID })
    });
    const gateway = await response.json();
    if (!response.ok || gateway.transactionStatus !== 'Completed' || (gateway.paymentID && gateway.paymentID !== paymentID)) {
      throw new Error(gateway.statusMessage || 'bKash payment could not be verified.');
    }

    const db = serviceClient();
    const { data: pending, error: lookupError } = await db.from('payments')
      .select('id,user_id,amount,currency,status,metadata')
      .eq('provider', 'bkash').eq('provider_payment_id', paymentID).maybeSingle();
    if (lookupError) throw lookupError;
    if (!pending) throw new Error('Matching pending bKash payment was not found.');
    if (pending.status === 'paid') return redirect('success');
    if (pending.status !== 'pending') throw new Error('bKash payment is not awaiting verification.');

    const amount = Number(gateway.amount);
    const currency = String(gateway.currency || 'BDT').toUpperCase();
    if (!Number.isFinite(amount) || Math.round(amount * 100) !== Math.round(Number(pending.amount) * 100) || currency !== 'BDT' || pending.currency !== 'BDT') {
      throw new Error('bKash amount or currency does not match the pending payment.');
    }
    const planId = String(pending.metadata?.planId || '');
    const plans = {
      premium_monthly: { name: 'Premium Monthly', days: 30 },
      premium_yearly: { name: 'Premium Yearly', days: 365 }
    };
    const plan = plans[planId];
    if (!plan || !pending.user_id) throw new Error('Pending bKash subscription details are invalid.');

    const reference = String(gateway.trxID || paymentID);
    const { error: revenueError } = await db.rpc('record_revenue_event', {
      p_source: 'subscription', p_amount: amount, p_currency: 'BDT',
      p_external_id: `subscription:bkash:${reference}`, p_note: `Premium ${planId}`
    });
    if (revenueError) throw revenueError;

    const { error: subscriptionError } = await db.from('subscriptions').upsert({
      user_id: pending.user_id, provider: 'bkash', provider_subscription_id: reference,
      plan_id: planId, plan_name: plan.name, status: 'active',
      current_period_end: new Date(Date.now() + plan.days * 86400000).toISOString(),
      metadata: gateway
    }, { onConflict: 'provider_subscription_id' });
    if (subscriptionError) throw subscriptionError;

    const { error: paymentError } = await db.from('payments').update({
      amount, currency: 'BDT', status: 'paid',
      metadata: { ...pending.metadata, provider_response: gateway, provider_reference: reference },
      updated_at: new Date().toISOString()
    }).eq('id', pending.id).eq('status', 'pending');
    if (paymentError) throw paymentError;
    return redirect('success');
  } catch (error) {
    console.error('bKash callback verification failed:', error);
    return redirect('failed', error.message || 'bKash payment verification failed.');
  }
};
