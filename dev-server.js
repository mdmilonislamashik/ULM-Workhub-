const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 3000);

function loadEnv(file = '.env.local') {
  const p = path.join(ROOT, file);
  if (!fs.existsSync(p)) return;
  for (const raw of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i < 1) continue;
    const key = line.slice(0, i).trim();
    let value = line.slice(i + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (process.env[key] === undefined) process.env[key] = value;
  }
}
loadEnv();

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.webmanifest': 'application/manifest+json'
};

function makeRes(res) {
  return {
    status(code) { res.statusCode = code; return this; },
    setHeader(name, value) { res.setHeader(name, value); return this; },
    writeHead(code, headers) { res.writeHead(code, headers); return this; },
    end(payload) { res.end(payload); },
    get headersSent() { return res.headersSent; },
    json(payload) { if (!res.headersSent) res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(payload)); },
    send(payload) { res.end(typeof payload === 'string' ? payload : JSON.stringify(payload)); }
  };
}

async function parseBody(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return {};
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  const type = String(req.headers['content-type'] || '');
  if (type.includes('application/json')) { try { return JSON.parse(raw); } catch { return {}; } }
  return Object.fromEntries(new URLSearchParams(raw));
}

function safePath(urlPath) {
  const decoded = decodeURIComponent(urlPath);
  const clean = decoded.replace(/\\/g, '/');
  const absolute = path.resolve(ROOT, `.${clean}`);
  return absolute.startsWith(path.resolve(ROOT)) ? absolute : null;
}

async function handleApi(req, res, pathname, searchParams) {
  if (pathname === '/api/health') {
    return (json => {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({
        ok: true,
        supabaseUrlConfigured: Boolean(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL),
        publicKeyConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY),
        serviceRoleConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY && !/^(YOUR_|REPLACE_WITH_|replace_me)/i.test(process.env.SUPABASE_SERVICE_ROLE_KEY)),
        sslcommerzConfigured: Boolean(process.env.SSLCOMMERZ_STORE_ID && process.env.SSLCOMMERZ_STORE_PASSWORD && !/^(YOUR_|REPLACE_WITH_|replace_me)/i.test(process.env.SSLCOMMERZ_STORE_ID) && !/^(YOUR_|REPLACE_WITH_|replace_me)/i.test(process.env.SSLCOMMERZ_STORE_PASSWORD)),
        appUrl: process.env.APP_URL || null
      }));
    })();
  }
  const name = pathname.slice('/api/'.length).replace(/\/$/, '');
  if (!/^[a-zA-Z0-9_-]+$/.test(name)) return false;
  const file = path.join(ROOT, 'api', `${name}.js`);
  if (!fs.existsSync(file)) return false;
  try {
    req.query = Object.fromEntries(searchParams.entries());
    req.body = await parseBody(req);
    const handler = require(file);
    await handler(req, makeRes(res));
  } catch (err) {
    console.error(`[API ${name}]`, err);
    if (!res.headersSent) {
      res.statusCode = err.status || 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: err.message || 'Internal server error' }));
    }
  }
  return true;
}

const routeFiles = {
  '/': 'index.html', '/login': 'login.html', '/register': 'register.html', '/dashboard': 'dashboard.html',
  '/profile': 'profile.html', '/premium-profile': 'premium-profile.html', '/marketplace': 'marketplace.html',
  '/jobs': 'jobs.html', '/games': 'games.html', '/earn': 'earn.html', '/earn-hub': 'earn-hub.html',
  '/projects': 'projects.html', '/wallet': 'wallet.html', '/settings': 'settings.html', '/application': 'application.html',
  '/auth/callback': 'auth-callback.html', '/auth-callback': 'auth-callback.html'
};

const server = http.createServer(async (req, res) => {
  const parsed = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsed.pathname;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (pathname.startsWith('/api/')) {
    if (await handleApi(req, res, pathname, parsed.searchParams)) return;
    res.statusCode = 404; res.setHeader('Content-Type', 'application/json; charset=utf-8'); return res.end(JSON.stringify({ error: 'API endpoint not found' }));
  }

  let file = routeFiles[pathname];
  if (!file && pathname === '/auth-callback.html') file = 'auth-callback.html';
  if (!file) file = pathname === '/favicon.ico' ? 'favicon.svg' : pathname.slice(1);
  const full = safePath(`/${file}`);
  if (!full || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.statusCode = 404; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return res.end('Not found');
  }
  res.setHeader('Content-Type', MIME[path.extname(full).toLowerCase()] || 'application/octet-stream');
  fs.createReadStream(full).pipe(res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`ULM WorkHub dev server running at http://localhost:${PORT}`);
  console.log(`Network: http://127.0.0.1:${PORT}`);
  console.log('API routes are enabled locally. Put server secrets in .env.local.');
});
