const { requireUser, json, serviceClient } = require('./_supabase');

module.exports = async (req, res) => {
  try {
    if (req.method !== 'DELETE' && req.method !== 'POST') {
      return json(res, 405, { error: 'Method not allowed' });
    }
    const { user } = await requireUser(req);
    // The caller's JWT is verified above; account deletion requires the server-only admin client.
    const adminDb = serviceClient();
    const { error } = await adminDb.auth.admin.deleteUser(user.id);
    if (error) throw error;
    return json(res, 200, { ok: true });
  } catch (error) {
    return json(res, error.status || 500, { error: error.message || 'Could not delete account.' });
  }
};
