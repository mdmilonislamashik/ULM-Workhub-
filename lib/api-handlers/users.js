const { requireUser, json, serviceClient } = require('./_supabase');

module.exports = async (req, res) => {
  try {
    if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
    // requireUser verifies the caller's JWT and checks profiles.role server-side.
    const { user } = await requireUser(req, { admin: true });
    const adminDb = serviceClient();
    const page = Math.max(1, Math.floor(Number(req.query?.page || 1)));
    const perPage = Math.min(100, Math.max(1, Math.floor(Number(req.query?.perPage || 50))));
    const { data, error } = await adminDb.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const ids = (data.users || []).map((account) => account.id);
    let profiles = [];
    if (ids.length) {
      const result = await adminDb.from('profiles')
        .select('id,display_name,avatar_url,role,currency_code,created_at').in('id', ids);
      if (result.error) throw result.error;
      profiles = result.data || [];
    }
    const map = new Map(profiles.map((profile) => [profile.id, profile]));
    return json(res, 200, {
      users: (data.users || []).map((account) => ({
        id: account.id, email: account.email, created_at: account.created_at,
        email_confirmed_at: account.email_confirmed_at, last_sign_in_at: account.last_sign_in_at,
        profile: map.get(account.id) || null
      })),
      total: data.total || 0,
      page,
      perPage,
      requestedBy: user.id
    });
  } catch (error) {
    return json(res, error.status || 500, { error: error.message || 'Server error' });
  }
};
