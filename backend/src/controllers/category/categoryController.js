const {
  createCategory,
  getAllCategories,
  getCategoryById,
  getCategoryBySlug,
  updateCategory,
  softDeleteCategory,
  getCategoryProductCount,
  getSubcategoryCount,
} = require('../../models/category/category');

const generateSlug = (name) =>
  name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const handleCreateCategory = async (req, res) => {
  try {
    if (req.user?.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Only admins can create categories',
      });
    }

    const { name, description, parent_id, image_url } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Category name must be at least 2 characters long',
      });
    }

    if (parent_id !== undefined && parent_id !== null) {
      if (!uuidRegex.test(parent_id)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid parent_id',
        });
      }
      const parent = await getCategoryById(parent_id);
      if (!parent) {
        return res.status(400).json({
          success: false,
          message: 'Parent category does not exist',
        });
      }
    }

    const slug = generateSlug(name);
    const slugExists = await getCategoryBySlug(slug);
    if (slugExists) {
      return res.status(409).json({
        success: false,
        message: `Category "${name}" already exists`,
      });
    }

    const category = await createCategory({
      name: name.trim(),
      slug,
      description: description?.trim() || null,
      parent_id: parent_id || null,
      image_url: image_url?.trim() || null,
    });

    return res.status(201).json({
      success: true,
      message: 'Category created successfully',
      data: category,
    });
  } catch (err) {
    console.error('createCategory error:', err);
    if (err.code === '23505') {
      return res.status(409).json({
        success: false,
        message: 'Duplicate entry (slug already exists)',
      });
    }
    if (err.code === '23503') {
      return res.status(400).json({
        success: false,
        message: 'Invalid parent_id',
      });
    }
    return res.status(500).json({
      success: false,
      message: 'Server error. Please try again later',
    });
  }
};

const handleGetAllCategories = async (req, res) => {
  try {
    let parent_id;

    if (req.query.top === 'true') {
      parent_id = null;
    } else if (req.query.parent_id) {
      if (!uuidRegex.test(req.query.parent_id)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid parent_id',
        });
      }
      parent_id = req.query.parent_id;
    }

    const categories = await getAllCategories({ parent_id });

    return res.status(200).json({
      success: true,
      data: categories,
      count: categories.length,
    });
  } catch (err) {
    console.error('getAllCategories error:', err);
    return res.status(500).json({
      success: false,
      message: 'Server error. Please try again later',
    });
  }
};

const handleGetCategoryById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!uuidRegex.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid category id',
      });
    }

    const category = await getCategoryById(id);
    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Category not found',
      });
    }

    return res.status(200).json({
      success: true,
      data: category,
    });
  } catch (err) {
    console.error('getCategoryById error:', err);
    return res.status(500).json({
      success: false,
      message: 'Server error',
    });
  }
};

const handleUpdateCategory = async (req, res) => {
  try {
    if (req.user?.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Only admins can update categories',
      });
    }

    const { id } = req.params;
    if (!uuidRegex.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid category id',
      });
    }

    const existing = await getCategoryById(id);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Category not found',
      });
    }

    const { name, description, parent_id, image_url } = req.body;
    const updates = {};

    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim().length < 2) {
        return res.status(400).json({
          success: false,
          message: 'Name must be at least 2 characters long',
        });
      }
      updates.name = name.trim();

      const newSlug = generateSlug(name);
      if (newSlug !== existing.slug) {
        const slugExists = await getCategoryBySlug(newSlug);
        if (slugExists) {
          return res.status(409).json({
            success: false,
            message: 'A category with this name already exists',
          });
        }
        updates.slug = newSlug;
      }
    }

    if (parent_id !== undefined) {
      if (parent_id === null) {
        updates.parent_id = null;
      } else {
        if (!uuidRegex.test(parent_id)) {
          return res.status(400).json({
            success: false,
            message: 'Invalid parent_id',
          });
        }
        if (parent_id === id) {
          return res.status(400).json({
            success: false,
            message: 'A category cannot be its own parent',
          });
        }
        const parent = await getCategoryById(parent_id);
        if (!parent) {
          return res.status(400).json({
            success: false,
            message: 'Parent category does not exist',
          });
        }
        updates.parent_id = parent_id;
      }
    }

    if (description !== undefined) {
      updates.description = description?.trim() || null;
    }
    if (image_url !== undefined) {
      updates.image_url = image_url?.trim() || null;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No update fields provided',
      });
    }

    const updated = await updateCategory(id, updates);

    return res.status(200).json({
      success: true,
      message: 'Category updated successfully',
      data: updated,
    });
  } catch (err) {
    console.error('updateCategory error:', err);
    if (err.code === '23505') {
      return res.status(409).json({
        success: false,
        message: 'Duplicate slug',
      });
    }
    return res.status(500).json({
      success: false,
      message: 'Server error',
    });
  }
};

const handleDeleteCategory = async (req, res) => {
  try {
    if (req.user?.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Only admins can delete categories',
      });
    }

    const { id } = req.params;
    if (!uuidRegex.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid category id',
      });
    }

    const existing = await getCategoryById(id);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Category not found',
      });
    }

    const productCount = await getCategoryProductCount(id);
    if (productCount > 0) {
      return res.status(409).json({
        success: false,
        message: `Category cannot be deleted because it has ${productCount} active product(s)`,
      });
    }

    const subCount = await getSubcategoryCount(id);
    if (subCount > 0) {
      return res.status(409).json({
        success: false,
        message: `Category cannot be deleted because it has ${subCount} subcategory(s). Delete or move them first`,
      });
    }

    await softDeleteCategory(id);

    return res.status(200).json({
      success: true,
      message: 'Category deleted successfully',
    });
  } catch (err) {
    console.error('deleteCategory error:', err);
    return res.status(500).json({
      success: false,
      message: 'Server error. Please try again later',
    });
  }
};

module.exports = {
  handleCreateCategory,
  handleGetAllCategories,
  handleGetCategoryById,
  handleUpdateCategory,
  handleDeleteCategory,
};
