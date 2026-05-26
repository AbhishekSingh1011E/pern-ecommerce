const express = require('express');
const { protect } = require('../../middleware/auth');
const {
  handlePlaceOrder,
  handleGetMyOrders,
  handleGetOrderById,
  handleCancelOrder,
  handleUpdateStatus,
  handleGetAllOrders,
} = require('../../controllers/order/orderController');

const router = express.Router();

router.post('/',               protect, handlePlaceOrder);    // POST   /api/orders
router.get('/my',              protect, handleGetMyOrders);   // GET    /api/orders/my
router.get('/',                protect, handleGetAllOrders);  // GET    /api/orders  (admin)
router.get('/:id',             protect, handleGetOrderById);  // GET    /api/orders/:id
router.patch('/:id/cancel',    protect, handleCancelOrder);   // PATCH  /api/orders/:id/cancel
router.patch('/:id/status',    protect, handleUpdateStatus);  // PATCH  /api/orders/:id/status (admin)

module.exports = router;
