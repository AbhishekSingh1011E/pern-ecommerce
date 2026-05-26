const {
  createOrderFromCart,
  getUserOrders,
  getUserOrdersCount,
  getOrderById,
  cancelOrder,
  updateOrderStatus,
  getAllOrders,
  getAllOrdersCount,
} = require('../../models/order/order');

const { getCartItems, clearCart } = require('../../models/cart/cart');
const { getAddressById }          = require('../../models/address/address');

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VALID_STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'returned'];
const CANCELLABLE    = ['pending', 'confirmed'];
const TERMINAL       = ['delivered', 'cancelled', 'returned'];

const handlePlaceOrder = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId)
      return res.status(401).json({ success: false, message: 'Please log in first' });

    const { address_id, shipping_fee } = req.body;

    if (!address_id || !uuidRegex.test(address_id))
      return res.status(400).json({ success: false, message: 'Valid address_id is required' });

    const address = await getAddressById(address_id);
    if (!address)
      return res.status(404).json({ success: false, message: 'Address not found' });
    if (address.user_id !== userId)
      return res.status(403).json({ success: false, message: 'You do not own this address' });

    const cartItems = await getCartItems(userId);
    if (!cartItems || cartItems.length === 0)
      return res.status(400).json({ success: false, message: 'Cart is empty. Add a product first' });

    let shippingFee = 0;
    if (shipping_fee !== undefined) {
      const n = Number(shipping_fee);
      if (Number.isNaN(n) || n < 0)
        return res.status(400).json({ success: false, message: 'shipping_fee must be a valid number' });
      shippingFee = n;
    }

    const order = await createOrderFromCart({ userId, addressId: address_id, cartItems, shippingFee });
    await clearCart(userId);

    return res.status(201).json({ success: true, message: 'Order placed successfully', data: order });
  } catch (err) {
    if (err.custom && (err.code === 'INSUFFICIENT_STOCK' || err.code === 'PRODUCT_UNAVAILABLE'))
      return res.status(409).json({ success: false, message: err.message });
    console.error('placeOrder error:', err);
    return res.status(500).json({ success: false, message: 'Could not place order. Please try again later' });
  }
};

const handleGetMyOrders = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId)
      return res.status(401).json({ success: false, message: 'Please log in first' });

    const limit  = Math.min(parseInt(req.query.limit) || 20, 100);
    const page   = Math.max(parseInt(req.query.page)  || 1,  1);
    const offset = (page - 1) * limit;

    const [orders, total] = await Promise.all([
      getUserOrders({ userId, limit, offset }),
      getUserOrdersCount(userId),
    ]);

    return res.status(200).json({
      success: true,
      data: orders,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    console.error('getMyOrders error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

const handleGetOrderById = async (req, res) => {
  try {
    const userId   = req.user?.id;
    const userRole = req.user?.role;
    const { id }   = req.params;

    if (!uuidRegex.test(id))
      return res.status(400).json({ success: false, message: 'Invalid order id' });

    const order = await getOrderById(id);
    if (!order)
      return res.status(404).json({ success: false, message: 'Order not found' });

    if (order.user_id !== userId && userRole !== 'admin')
      return res.status(403).json({ success: false, message: 'You do not own this order' });

    return res.status(200).json({ success: true, data: order });
  } catch (err) {
    console.error('getOrderById error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

const handleCancelOrder = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { id } = req.params;

    if (!uuidRegex.test(id))
      return res.status(400).json({ success: false, message: 'Invalid order id' });

    const order = await getOrderById(id);
    if (!order)
      return res.status(404).json({ success: false, message: 'Order not found' });
    if (order.user_id !== userId)
      return res.status(403).json({ success: false, message: 'You do not own this order' });

    if (!CANCELLABLE.includes(order.status))
      return res.status(409).json({
        success: false,
        message: `Order cannot be cancelled while status is "${order.status}"`,
      });

    const cancelled = await cancelOrder(id);
    return res.status(200).json({ success: true, message: 'Order cancelled successfully', data: cancelled });
  } catch (err) {
    console.error('cancelOrder error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

const handleUpdateStatus = async (req, res) => {
  try {
    if (req.user?.role !== 'admin')
      return res.status(403).json({ success: false, message: 'Only admins can update order status' });

    const { id }     = req.params;
    const { status } = req.body;

    if (!uuidRegex.test(id))
      return res.status(400).json({ success: false, message: 'Invalid order id' });

    if (!status || !VALID_STATUSES.includes(status))
      return res.status(400).json({
        success: false,
        message: `status must be one of: ${VALID_STATUSES.join(', ')}`,
      });

    const order = await getOrderById(id);
    if (!order)
      return res.status(404).json({ success: false, message: 'Order not found' });

    if (TERMINAL.includes(order.status))
      return res.status(409).json({
        success: false,
        message: `Order status cannot be changed when current status is "${order.status}"`,
      });

    const updated = await updateOrderStatus(id, status);
    return res.status(200).json({ success: true, message: `Order status updated to "${status}"`, data: updated });
  } catch (err) {
    console.error('updateStatus error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

const handleGetAllOrders = async (req, res) => {
  try {
    if (req.user?.role !== 'admin')
      return res.status(403).json({ success: false, message: 'Only admins can view all orders' });

    const limit  = Math.min(parseInt(req.query.limit) || 20, 100);
    const page   = Math.max(parseInt(req.query.page)  || 1,  1);
    const offset = (page - 1) * limit;
    const status = VALID_STATUSES.includes(req.query.status) ? req.query.status : null;

    const [orders, total] = await Promise.all([
      getAllOrders({ limit, offset, status }),
      getAllOrdersCount({ status }),
    ]);

    return res.status(200).json({
      success: true,
      data: orders,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    console.error('getAllOrders error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = {
  handlePlaceOrder,
  handleGetMyOrders,
  handleGetOrderById,
  handleCancelOrder,
  handleUpdateStatus,
  handleGetAllOrders,
};
