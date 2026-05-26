const express = require('express');
const { protect } = require('../../middleware/auth');
const {
  handleCreateCategory,
  handleGetAllCategories,
  handleGetCategoryById,
  handleUpdateCategory,
  handleDeleteCategory,
} = require('../../controllers/category/categoryController');

const router = express.Router();

// Public routes
router.get('/',    handleGetAllCategories);  // GET /api/categories

router.get('/:id', handleGetCategoryById);   // GET /api/categories/:id

// Admin routes
router.post('/',    protect, handleCreateCategory);   // POST   /api/categories

router.put('/:id',  protect, handleUpdateCategory);   // PUT    /api/categories/:id

router.delete('/:id', protect, handleDeleteCategory);

module.exports = router;
