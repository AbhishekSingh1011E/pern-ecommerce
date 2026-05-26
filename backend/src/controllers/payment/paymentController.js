const { createPayment, getPaymentByOrderId, updatePaymentStatus } = require('../../models/payment/payment');
const { createRazorpayOrder, verifySignature } = require('../../services/razorpayService');
const { getOrderById, updateOrderStatus } = require('../../models/order/order');
const { query } = require('../../config/db');

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const handleInitiatePayment = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { order_id } = req.body;

    if (!order_id || !uuidRegex.test(order_id)) {
      return res.status(400).json({ success: false, message: 'Invalid order_id' });
    }

    const order = await getOrderById(order_id);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    if (order.user_id !== userId) {
      return res.status(403).json({ success: false, message: 'Unauthorized' });
    }
    if (order.payment_status === 'paid') {
      return res.status(400).json({ success: false, message: 'Order already paid' });
    }

    const rzpOrder = await createRazorpayOrder(order.total_amount, order_id);
    const payment = await createPayment({
      order_id,
      user_id: userId,
      gateway_order_id: rzpOrder.id,
      amount: order.total_amount,
      currency: 'INR',
      provider: 'razorpay',
    });

    return res.status(201).json({
      success: true,
      message: 'Payment initiated successfully',
      data: {
        payment_id: payment.id,
        razorpay_order_id: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        razorpay_key_id: process.env.RAZORPAY_KEY_ID,
      },
    });
  } catch (err) {
    console.error('handleInitiatePayment error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

const handleVerifyPayment = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ success: false, message: 'All payment details are required' });
    }

    let isValid = false;
    try {
      isValid = verifySignature({ razorpay_order_id, razorpay_payment_id, razorpay_signature });
    } catch {
      isValid = false;
    }

    if (!isValid) {
      return res.status(400).json({ success: false, message: 'Payment signature verification failed' });
    }

    const payRes = await query(
      `SELECT * FROM payments WHERE gateway_order_id = $1`,
      [razorpay_order_id]
    );
    const payment = payRes.rows[0];
    if (!payment) {
      return res.status(404).json({ success: false, message: 'Payment record not found' });
    }
    if (payment.user_id !== userId) {
      return res.status(403).json({ success: false, message: 'You do not own this payment' });
    }

    const updatedPayment = await updatePaymentStatus(payment.id, {
      status: 'captured',
      gateway_payment_id: razorpay_payment_id,
      gateway_signature: razorpay_signature,
    });

    await updateOrderStatus(payment.order_id, 'placed');
    await query(
      `UPDATE orders SET payment_status = 'paid', updated_at = NOW() WHERE id = $1`,
      [payment.order_id]
    );

    return res.status(200).json({
      success: true,
      message: 'Payment verified successfully',
      data: updatedPayment,
    });
  } catch (err) {
    console.error('handleVerifyPayment error:', err);
    return res.status(500).json({ success: false, message: 'Payment verification failed' });
  }
};

const handleGetPaymentStatus = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { orderId } = req.params;

    if (!uuidRegex.test(orderId)) {
      return res.status(400).json({ success: false, message: 'Invalid order id' });
    }

    const payment = await getPaymentByOrderId(orderId);
    if (!payment) {
      return res.status(404).json({ success: false, message: 'Payment record for this order was not found' });
    }
    if (payment.user_id !== userId) {
      return res.status(403).json({ success: false, message: 'You do not own this payment' });
    }

    return res.status(200).json({ success: true, data: payment });
  } catch (err) {
    console.error('handleGetPaymentStatus error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { handleInitiatePayment, handleVerifyPayment, handleGetPaymentStatus };
