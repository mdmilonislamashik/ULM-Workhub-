const { requireUser, json } = require('./_supabase');

module.exports = async (req, res) => {
  try {
    if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });

    const { supabase, user } = await requireUser(req);
    const { data, error } = await supabase
      .from('profile_access')
      .select('status,paid_at,amount,currency,transaction_id')
      .eq('user_id', user.id)
      .eq('status', 'paid')
      .order('paid_at', { ascending: false, nullsFirst: false })
      .limit(1);

    if (error) {
      const message = String(error.message || '');
      const missing = error.code === 'PGRST205' ||
        (/profile_access/i.test(message) && /schema cache|does not exist|relation/i.test(message));
      if (missing) {
        return json(res, 503, {
          setupRequired: true,
          unlocked: false,
          error: 'Premium Profile database setup is required. Run supabase/repair-premium-profile.sql in the Supabase SQL Editor.'
        });
      }
      throw error;
    }

    const paid = Array.isArray(data) && data.length > 0 ? data[0] : null;
    return json(res, 200, {
      unlocked: Boolean(paid),
      access: paid ? {
        status: paid.status,
        paidAt: paid.paid_at,
        amount: paid.amount,
        currency: paid.currency,
        transactionId: paid.transaction_id
      } : null
    });
  } catch (e) {
    return json(res, e.status || 500, {
      unlocked: false,
      error: e.message || 'Could not check Premium Profile access.'
    });
  }
};
