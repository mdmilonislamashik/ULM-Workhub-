// Consolidated Vercel Hobby-plan function for order.
// Legacy /api/* URLs are mapped here by vercel.json rewrites.
const create_order_bkash = require('../lib/api-handlers/create-order-bkash.js');
const order_bkash_callback = require('../lib/api-handlers/order-bkash-callback.js');
const create_order_sslcommerz_session = require('../lib/api-handlers/create-order-sslcommerz-session.js');
const order_sslcommerz_callback = require('../lib/api-handlers/order-sslcommerz-callback.js');
const order_sslcommerz_ipn = require('../lib/api-handlers/order-sslcommerz-ipn.js');

const routes = {
  'create-order-bkash': create_order_bkash,
  'order-bkash-callback': order_bkash_callback,
  'create-order-sslcommerz-session': create_order_sslcommerz_session,
  'order-sslcommerz-callback': order_sslcommerz_callback,
  'order-sslcommerz-ipn': order_sslcommerz_ipn
};

module.exports = async (req, res) => {
  const action = String(req.query?.action || '').trim();
  const handler = routes[action];
  if (!handler) {
    return res.status(404).json({
      error: `Unknown order action.`,
      action: action || null
    });
  }
  return handler(req, res);
};
