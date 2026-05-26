const {
  getCartItems,
  getCartItem,
  getCartItemByProduct,
  addToCart,
  updateCartQuantity,
  removeFromCart,
  clearCart,
} = require('../../models/cart/cart');

const { getProductById } = require('../../models/product/product');

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const handleGetCart = async (req, res) => {
  try {
    const userId = req.user?.id;
    const items = await getCartItems(userId);

    const subtotal = items.reduce((sum, item) => {
      const price = Number(item.discount_price ?? item.price);
      return sum + price * item.quantity;
    }, 0);

    return res.status(200).json({
      success: true,
      data: items,
      count: items.length,
      subtotal: parseFloat(subtotal.toFixed(2)),
    });
  } catch (err) {
    console.error('getCart error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

const handleAddToCart = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { product_id, quantity = 1 } = req.body;

    if (!product_id || !uuidRegex.test(product_id))
      return res.status(400).json({ success: false, message: 'Valid product_id is required' });

    const qty = parseInt(quantity);
    if (isNaN(qty) || qty < 1)
      return res.status(400).json({ success: false, message: 'Quantity must be at least 1' });

    const product = await getProductById(product_id);
    if (!product)
      return res.status(404).json({ success: false, message: 'Product not found' });

    if (product.stock_quantity < 1)
      return res.status(409).json({ success: false, message: 'Product is out of stock' });

    const existing = await getCartItemByProduct(userId, product_id);
    const totalQty = (existing?.quantity || 0) + qty;
    if (totalQty > product.stock_quantity)
      return res.status(409).json({
        success: false,
        message: `Only ${product.stock_quantity} units are available`,
      });

    const item = await addToCart(userId, product_id, qty);
    return res.status(200).json({ success: true, message: 'Item added to cart', data: item });
  } catch (err) {
    console.error('addToCart error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

const handleUpdateCartItem = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { id } = req.params;
    const { quantity } = req.body;

    if (!uuidRegex.test(id))
      return res.status(400).json({ success: false, message: 'Invalid cart item id' });

    const qty = parseInt(quantity);
    if (isNaN(qty) || qty < 1)
      return res.status(400).json({ success: false, message: 'Quantity must be at least 1' });

    const item = await getCartItem(id);
    if (!item)
      return res.status(404).json({ success: false, message: 'Cart item not found' });

    if (item.user_id !== userId)
      return res.status(403).json({ success: false, message: 'You do not own this cart item' });

    const product = await getProductById(item.product_id);
    if (qty > product.stock_quantity)
      return res.status(409).json({
        success: false,
        message: `Only ${product.stock_quantity} units are available`,
      });

    const updated = await updateCartQuantity(id, qty);
    return res.status(200).json({ success: true, message: 'Quantity updated successfully', data: updated });
  } catch (err) {
    console.error('updateCartItem error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

const handleRemoveFromCart = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { id } = req.params;

    if (!uuidRegex.test(id))
      return res.status(400).json({ success: false, message: 'Invalid cart item id' });

    const item = await getCartItem(id);
    if (!item)
      return res.status(404).json({ success: false, message: 'Cart item not found' });

    if (item.user_id !== userId)
      return res.status(403).json({ success: false, message: 'You do not own this cart item' });

    await removeFromCart(id);
    return res.status(200).json({ success: true, message: 'Item removed from cart' });
  } catch (err) {
    console.error('removeFromCart error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

const handleClearCart = async (req, res) => {
  try {
    await clearCart(req.user?.id);
    return res.status(200).json({ success: true, message: 'Cart cleared successfully' });
  } catch (err) {
    console.error('clearCart error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = {
  handleGetCart,
  handleAddToCart,
  handleUpdateCartItem,
  handleRemoveFromCart,
  handleClearCart,
};
