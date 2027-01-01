const { createClient } = require('@supabase/supabase-js');

function serviceClient() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || /^(replace_me|YOUR_|REPLACE_WITH_)/i.test(String(key))) {
    const error = new Error('Server Supabase service-role key is not configured. Add SUPABASE_SERVICE_ROLE_KEY to .env.local (local) or Vercel Environment Variables (production).');
    error.status = 503;
    throw error;
  }
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

function publicClient(accessToken = '') {
  let url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  let key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;

  // Local development convenience: read the already-public browser Supabase
  // configuration when .env.local has not been created yet. No service-role
  // secret is ever read from browser config.
  if (!url || !key) {
    try {
      const fs = require('fs');
      const path = require('path');
      const source = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'supabase-config.js'), 'utf8');
      const urlMatch = source.match(/window\.ULMFLIX_CONFIG\.SUPABASE_URL\s*=\s*["']([^"']+)["']/);
      const keyMatch = source.match(/window\.ULMFLIX_CONFIG\.SUPABASE_PUBLISHABLE_KEY\s*=\s*["']([^"']+)["']/);
      url = url || urlMatch?.[1];
      key = key || keyMatch?.[1];
    } catch (_) {}
  }

  if (!url || !key || key.startsWith('YOUR_') || key === 'REPLACE_WITH_ULM_WORKHUB_PUBLISHABLE_KEY') {
    const error = new Error('Public Supabase configuration is missing on the server.');
    error.status = 503;
    throw error;
  }

  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined
  });
}

function getBearer(req) {
  const value = req.headers.authorization || '';
  return value.startsWith('Bearer ') ? value.slice(7) : '';
}

async function requireUser(req, { admin = false } = {}) {
  const token = getBearer(req);
  if (!token) {
    const error = new Error('Authentication required.');
    error.status = 401;
    throw error;
  }
  // Token verification does not require the service-role key. This keeps
  // local authentication usable even before payment secrets are configured.
  const supabase = publicClient(token);
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    const e = new Error('Invalid or expired session.');
    e.status = 401;
    throw e;
  }
  if (admin) {
    const adminDb = serviceClient();
    const { data: profile, error: profileError } = await adminDb
      .from('profiles').select('role').eq('id', data.user.id).single();
    if (profileError || profile?.role !== 'admin') {
      const e = new Error('Admin access required.');
      e.status = 403;
      throw e;
    }
  }
  return { supabase, user: data.user };
}

function json(res, status, payload) {
  res.status(status).json(payload);
}

module.exports = { serviceClient, requireUser, json };
