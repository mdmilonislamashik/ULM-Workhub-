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

test('SEO sitemap references existing public pages only', () => {
  const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  const urls = [...sitemap.matchAll(/<loc>https:\/\/ulm-workhub\.vercel\.app\/([^<]*)<\/loc>/g)].map((m) => m[1] || 'index.html');
  assert.ok(urls.length >= 8, 'sitemap should include public landing pages');
  for (const url of urls) assert.equal(fs.existsSync(path.join(root, url)), true, url + ' must exist');
});
