const express = require('express');
const router = express.Router();
const { authenticate } = require('../../middleware/auth');
const {
  handleInitiatePayment,
  handleVerifyPayment,
  handleGetPaymentStatus,
} = require('../../controllers/payment/paymentController');

router.post('/initiate',        authenticate, handleInitiatePayment);
router.post('/verify',          authenticate, handleVerifyPayment);
router.get('/order/:orderId',   authenticate, handleGetPaymentStatus);

module.exports = router;
