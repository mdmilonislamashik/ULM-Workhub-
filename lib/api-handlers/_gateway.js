function appUrl() {
  const value = String(process.env.APP_URL || '').trim().replace(/\/+$/,'');
  if (!value || !/^https:\/\//i.test(value)) {
    const e = new Error('APP_URL must be configured as an HTTPS production URL.');
    e.status = 503;
    throw e;
  }
  return value;
}
function parseAmount(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}
module.exports = { appUrl, parseAmount };
