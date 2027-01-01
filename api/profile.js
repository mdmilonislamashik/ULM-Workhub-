// Consolidated Vercel Hobby-plan function for profile.
// Legacy /api/* URLs are mapped here by vercel.json rewrites.
const create_profile_access_session = require('../lib/api-handlers/create-profile-access-session.js');
const profile_access_callback = require('../lib/api-handlers/profile-access-callback.js');
const profile_access_ipn = require('../lib/api-handlers/profile-access-ipn.js');
const profile_access_status = require('../lib/api-handlers/profile-access-status.js');

const routes = {
  'create-profile-access-session': create_profile_access_session,
  'profile-access-callback': profile_access_callback,
  'profile-access-ipn': profile_access_ipn,
  'profile-access-status': profile_access_status
};

module.exports = async (req, res) => {
  const action = String(req.query?.action || '').trim();
  const handler = routes[action];
  if (!handler) {
    return res.status(404).json({
      error: `Unknown profile action.`,
      action: action || null
    });
  }
  return handler(req, res);
};
