const express = require('express');
const { protect } = require('../../middleware/auth');
const {
  handleGetCart,
  handleAddToCart,
  handleUpdateCartItem,
  handleRemoveFromCart,
  handleClearCart,
} = require('../../controllers/cart/cartController');

const router = express.Router();

router.get('/',       protect, handleGetCart);          // GET    /api/cart
router.post('/',      protect, handleAddToCart);         // POST   /api/cart
router.put('/:id',    protect, handleUpdateCartItem);    // PUT    /api/cart/:id
router.delete('/clear', protect, handleClearCart);
router.delete('/:id', protect, handleRemoveFromCart);

module.exports = router;
