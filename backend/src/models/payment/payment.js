const { query } = require('../../config/db');

const createPayment = async ({ order_id, user_id, gateway_order_id, amount, currency = 'INR', provider = 'razorpay' }) => {
  const res = await query(
    `INSERT INTO payments (order_id, user_id, gateway_order_id, amount, currency, provider, status)
     VALUES ($1, $2, $3, $4, $5, $6, 'pending')
     RETURNING *`,
    [order_id, user_id, gateway_order_id, amount, currency, provider]
  );
  return res.rows[0];
};

const getPaymentByOrderId = async (order_id) => {
  const res = await query(
    `SELECT * FROM payments WHERE order_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [order_id]
  );
  return res.rows[0];
};

const updatePaymentStatus = async (id, { status, gateway_payment_id, gateway_signature }) => {
  const res = await query(
    `UPDATE payments
     SET status = $1,
         provider_payment_id = $2,
         provider_signature  = $3,
         paid_at             = CASE WHEN $1 = 'captured' THEN NOW() ELSE paid_at END,
         updated_at          = NOW()
     WHERE id = $4
     RETURNING *`,
    [status, gateway_payment_id, gateway_signature, id]
  );
  return res.rows[0];
};

module.exports = { createPayment, getPaymentByOrderId, updatePaymentStatus };
