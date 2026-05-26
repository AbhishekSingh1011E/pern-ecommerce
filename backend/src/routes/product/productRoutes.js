const express = require('express');
const rateLimit = require('express-rate-limit');
const { protect } = require('../../middleware/auth');
const {
  handleCreateProduct,
  handleGetAllProducts,
  handleGetProductById,
   handleGetProductBySlug,
  handleUpdateProduct,
  handleDeleteProduct,
} = require('../../controllers/product/productController');

const router = express.Router();

const createLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { success: false, message: 'Too many requests. Try again after 15 minutes.' },
});

// Public routes
router.get('/',            handleGetAllProducts);    // GET /api/products
router.get('/slug/:slug',  handleGetProductBySlug); // GET /api/products/slug/:slug
router.get('/:id',         handleGetProductById);   // GET /api/products/:id
// Protected routes
router.post('/',    createLimiter, protect, handleCreateProduct);   // POST /api/products
router.put('/:id',    protect, handleUpdateProduct);                 // PUT    /api/products/:id
router.delete('/:id', protect, handleDeleteProduct);

module.exports = router;
