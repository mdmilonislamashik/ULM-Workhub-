const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateSslcommerzPayment } = require('../lib/api-handlers/_sslcommerz-validation');

const root = path.resolve(__dirname, '..');

test('SSLCommerz accepts only matching, verified BDT transactions', () => {
  const good = { status: 'VALID', tran_id: 'TX-1', value_a: 'user-1', value_b: 'premium_profile_access', amount: '499.00', currency: 'BDT' };
  assert.equal(validateSslcommerzPayment(good, { transactionId: 'TX-1', userId: 'user-1', productId: 'premium_profile_access', amount: 499, currency: 'BDT' }).ok, true);
  assert.equal(validateSslcommerzPayment({ ...good, status: 'FAILED' }, { amount: 499, currency: 'BDT' }).ok, false);
  assert.equal(validateSslcommerzPayment({ ...good, tran_id: 'OTHER' }, { transactionId: 'TX-1' }).ok, false);
  assert.equal(validateSslcommerzPayment({ ...good, value_a: 'other-user' }, { userId: 'user-1' }).ok, false);
  assert.equal(validateSslcommerzPayment({ ...good, amount: '1.00' }, { amount: 499 }).ok, false);
  assert.equal(validateSslcommerzPayment({ ...good, currency: 'USD' }, { currency: 'BDT' }).ok, false);
  assert.equal(validateSslcommerzPayment({ ...good, value_b: 'wrong-product' }, { productId: 'premium_profile_access' }).ok, false);
});

test('core WorkHub pages and shared client assets exist', () => {
  for (const file of ['index.html', 'welcome.html', 'login.html', 'register.html', 'jobs.html', 'earn-hub.html', 'projects.html', 'marketplace.html', 'games.html', 'wallet.html', 'payment-center.html', 'dashboard.html', 'features.html', 'support.html', 'profile.html', 'premium-profile.html', 'js/auth.js', 'css/workhub.css']) {
    assert.equal(fs.existsSync(path.join(root, file)), true, file + ' must exist');
  }
});

test('authentication source retains password, registration and Google flows', () => {
  const auth = fs.readFileSync(path.join(root, 'js/auth.js'), 'utf8');
  assert.match(auth, /signInWithPassword/);
  assert.match(auth, /signUp/);
  assert.match(auth, /signInWithOAuth/);
  assert.match(auth, /resetPasswordForEmail/);
  assert.match(auth, /function safeRedirect/);
});

test('payment handlers only grant access after a matching pending transaction', () => {
  const subscriptionIpn = fs.readFileSync(path.join(root, 'lib/api-handlers/sslcommerz-ipn.js'), 'utf8');
  const profileIpn = fs.readFileSync(path.join(root, 'lib/api-handlers/profile-access-ipn.js'), 'utf8');
  const profileCallback = fs.readFileSync(path.join(root, 'lib/api-handlers/profile-access-callback.js'), 'utf8');
  for (const source of [subscriptionIpn, profileIpn, profileCallback]) {
    assert.match(source, /validateSslcommerzPayment/);
    assert.match(source, /maybeSingle/);
    assert.match(source, /pending\.user_id !== validation\.userId/);
  }
});

test('marketplace payment IPN binds the gateway transaction to its exact order and buyer', () => {
  const source = fs.readFileSync(path.join(root, 'lib/api-handlers/order-sslcommerz-ipn.js'), 'utf8');
  assert.match(source, /validateSslcommerzPayment/);
  assert.match(source, /gateway\.value_b.*payment\.order_id/);
  assert.match(source, /gateway\.value_c.*payment\.provider_payment_id/);
  assert.match(source, /completionError/);
});

test('bKash callback uses matching sandbox mode and requires a matching pending BDT payment', () => {
  const callback = fs.readFileSync(path.join(root, 'lib/api-handlers/bkash-callback.js'), 'utf8');
  const create = fs.readFileSync(path.join(root, 'lib/api-handlers/bkash-create.js'), 'utf8');
  assert.match(callback, /BKASH_SANDBOX.*=== 'true'/);
  assert.match(callback, /Matching pending bKash payment/);
  assert.match(callback, /pending\.currency !== 'BDT'/);
  assert.match(create, /Invalid subscription plan/);
});

test('account deletion verifies the user then uses the server admin client', () => {
  const source = fs.readFileSync(path.join(root, 'lib/api-handlers/account-delete.js'), 'utf8');
  assert.match(source, /requireUser\(req\)/);
  assert.match(source, /serviceClient\(\)/);
  assert.match(source, /adminDb\.auth\.admin\.deleteUser/);
});

test('admin user listing uses service-role admin API only after server authorization', () => {
  const users = fs.readFileSync(path.join(root, 'lib/api-handlers/users.js'), 'utf8');
  assert.match(users, /requireUser\(req, \{ admin: true \}\)/);
  assert.match(users, /serviceClient\(\)/);
  assert.match(users, /adminDb\.auth\.admin\.listUsers/);
});

test('About page copy and metadata describe the digital WorkHub product', () => {
  const about = fs.readFileSync(path.join(root, 'about.html'), 'utf8');
  assert.match(about, /digital workspace/i);
  assert.doesNotMatch(about, /movie discovery and entertainment website/i);
  assert.match(about, /canonical.*about\.html/i);
});

test('SEO sitemap references existing public pages only', () => {
  const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  const urls = [...sitemap.matchAll(/<loc>https:\/\/ulm-workhub\.vercel\.app\/([^<]*)<\/loc>/g)].map((m) => m[1] || 'index.html');
  assert.ok(urls.length >= 8, 'sitemap should include public landing pages');
  for (const url of urls) assert.equal(fs.existsSync(path.join(root, url)), true, url + ' must exist');
});
