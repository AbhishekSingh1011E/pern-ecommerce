const { createProduct, findProductBySku, getAllProducts, getProductsCount, getProductById, getProductBySlug, updateProduct, isProductOwner, softDeleteProduct, getActiveOrdersCount } = require('../../models/product/product');

const generateSlug = (name) =>
  name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');

const handleCreateProduct = async (req, res) => {
  try {
    const {
      category_id,
      name,
      description,
      sku,
      price,
      discount_price,
      stock_quantity,
      images,
      attributes,
    } = req.body;

    if (!category_id || !name || !sku || price === undefined) {
      return res.status(400).json({
        success: false,
        message: 'category_id, name, sku, and price are required',
      });
    }

    if (typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({
        success: false,
        message: 'name must be at least 2 characters long',
      });
    }

    const priceNum = Number(price);
    if (Number.isNaN(priceNum) || priceNum < 0) {
      return res.status(400).json({
        success: false,
        message: 'Price must be a valid positive number',
      });
    }

    let discountNum = null;
    if (discount_price !== undefined && discount_price !== null) {
      discountNum = Number(discount_price);
      if (Number.isNaN(discountNum) || discountNum < 0) {
        return res.status(400).json({
          success: false,
          message: 'Discount price must be a valid number',
        });
      }
      if (discountNum > priceNum) {
        return res.status(400).json({
          success: false,
          message: 'Discount price cannot be greater than the original price',
        });
      }
    }

    const stockNum = stock_quantity !== undefined ? Number(stock_quantity) : 0;
    if (!Number.isInteger(stockNum) || stockNum < 0) {
      return res.status(400).json({
        success: false,
        message: 'stock quantity cannot be negative',
      });
    }

    const existing = await findProductBySku(sku.trim());
    if (existing) {
      return res.status(409).json({
        success: false,
        message: `SKU "${sku}" already exists`,
      });
    }

    const slug = `${generateSlug(name)}-${Date.now()}`;

    const product = await createProduct({
      category_id,
      seller_id: req.user?.id || null,
      name: name.trim(),
      slug,
      description: description?.trim() || null,
      sku: sku.trim(),
      price: priceNum,
      discount_price: discountNum,
      stock_quantity: stockNum,
      images: Array.isArray(images) ? images : [],
      attributes: typeof attributes === 'object' && attributes !== null ? attributes : {},
    });

    return res.status(201).json({
      success: true,
      message: 'Product created successfully',
      data: product,
    });
  } catch (err) {
    console.error('createProduct error:', err);
    if (err.code === '23503') {
      return res.status(400).json({
        success: false,
        message: 'Invalid category_id or seller_id',
      });
    }
    if (err.code === '23505') {
      return res.status(409).json({
        success: false,
        message: 'Duplicate entry (SKU or slug already exists)',
      });
    }
    return res.status(500).json({
      success: false,
      message: 'Server error. Please try again later',
    });
  }
};

const handleGetProductById = async (req, res) => {
  try {
    const product = await getProductById(req.params.id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found',
      });
    }

    return res.status(200).json({
      success: true,
      data: product,
    });
  } catch (err) {
    console.error('getProductById error:', err);
    return res.status(500).json({
      success: false,
      message: 'Server error. Please try again later',
    });
  }
};

const handleUpdateProduct = async (req, res) => {
  try {
    const { id } = req.params;

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product id',
      });
    }

    const existing = await getProductById(id);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Product not found',
      });
    }

    const userId = req.user?.id;
    const userRole = req.user?.role;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'User not found',
      });
    }

    const isOwner = await isProductOwner(id, userId);
    const admin = userRole === 'admin';
    if (!isOwner && !admin) {
      return res.status(403).json({
        success: false,
        message: 'You cannot edit this product',
      });
    }

    const updates = {};
    const {
      category_id,
      name,
      description,
      sku,
      price,
      discount_price,
      stock_quantity,
      images,
      attributes,
      is_active,
    } = req.body;

    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim().length < 2) {
        return res.status(400).json({
          success: false,
          message: 'Name must be at least 2 characters long',
        });
      }
      updates.name = name.trim();
    }

    let newPrice = Number(existing.price);
    if (price !== undefined) {
      const priceNum = Number(price);
      if (Number.isNaN(priceNum) || priceNum < 0) {
        return res.status(400).json({
          success: false,
          message: 'Price must be a positive number',
        });
      }
      updates.price = priceNum;
      newPrice = priceNum;
    }

    if (discount_price !== undefined) {
      if (discount_price === null) {
        updates.discount_price = null;
      } else {
        const discountNum = Number(discount_price);
        if (Number.isNaN(discountNum) || discountNum < 0) {
          return res.status(400).json({
            success: false,
            message: 'Discount price must be a valid number',
          });
        }
        if (discountNum > newPrice) {
          return res.status(400).json({
            success: false,
            message: 'Discount price cannot be greater than the original price',
          });
        }
        updates.discount_price = discountNum;
      }
    }

    if (stock_quantity !== undefined) {
      const stockNum = Number(stock_quantity);
      if (!Number.isInteger(stockNum) || stockNum < 0) {
        return res.status(400).json({
          success: false,
          message: 'Stock quantity cannot be negative',
        });
      }
      updates.stock_quantity = stockNum;
    }

    if (sku !== undefined) {
      const trimmedSku = sku.trim();
      if (trimmedSku !== existing.sku) {
        const skuExist = await findProductBySku(trimmedSku);
        if (skuExist) {
          return res.status(409).json({
            success: false,
            message: 'SKU already exists',
          });
        }
      }
      updates.sku = trimmedSku;
    }

    if (category_id !== undefined) updates.category_id = category_id;
    if (description !== undefined) updates.description = description?.trim() || null;
    if (images !== undefined) updates.images = Array.isArray(images) ? images : [];
    if (attributes !== undefined) {
      updates.attributes = typeof attributes === 'object' && attributes !== null ? attributes : {};
    }

    if (is_active !== undefined) {
      if (!admin) {
        return res.status(403).json({
          success: false,
          message: 'Only admins can activate or deactivate products',
        });
      }
      updates.is_active = Boolean(is_active);
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No update fields provided',
      });
    }

    const updated = await updateProduct(id, updates);

    return res.status(200).json({
      success: true,
      message: 'Product updated successfully',
      data: updated,
    });
  } catch (err) {
    console.error('updateProduct error:', err);
    if (err.code === '23503') {
      return res.status(400).json({
        success: false,
        message: 'Invalid category_id',
      });
    }
    if (err.code === '23505') {
      return res.status(409).json({
        success: false,
        message: 'Duplicate entry (SKU or slug already exists)',
      });
    }
    return res.status(500).json({
      success: false,
      message: 'Server error',
    });
  }
};

const handleDeleteProduct = async (req, res) => {
  try {
    const { id } = req.params;

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product id',
      });
    }

    const existing = await getProductById(id);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Product not found',
      });
    }

    const userId = req.user?.id;
    const userRole = req.user?.role;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Please log in first',
      });
    }

    const isOwner = await isProductOwner(id, userId);
    const admin = userRole === 'admin';
    if (!isOwner && !admin) {
      return res.status(403).json({
        success: false,
        message: 'You cannot delete this product',
      });
    }

    const activeOrders = await getActiveOrdersCount(id);
    if (activeOrders > 0) {
      return res.status(409).json({
        success: false,
        message: `Product cannot be deleted because it has ${activeOrders} active order(s)`,
      });
    }

    await softDeleteProduct(id);

    return res.status(200).json({
      success: true,
      message: 'Product deleted successfully',
    });
  } catch (err) {
    console.error('deleteProduct error:', err);
    return res.status(500).json({
      success: false,
      message: 'Server error. Please try again later',
    });
  }
};
const handleGetAllProducts = async(req ,res) => {
  try{
    const limit = Math.min(parseInt(req.query.limit) || 20,100)
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const offset = (page-1)*limit

    const rawSearch =  req.query.search?.trim();
    const search = rawSearch && rawSearch.length >= 2 ? rawSearch : null;

    const category_id = req.query.category_id || null

    let min_price = null;
    let max_price = null;
    if (req.query.min_price !== undefined) {
      const n = Number(req.query.min_price);
      if (Number.isNaN(n) || n < 0) {
        return res.status(400).json({
          success: false,
          message: 'min_price must be a valid positive number',
        });
      }
      min_price = n;
    }
    if (req.query.max_price !== undefined) {
      const n = Number(req.query.max_price);
      if (Number.isNaN(n) || n < 0) {
        return res.status(400).json({
          success: false,
          message: 'max_price must be a valid positive number',
        });
      }
      max_price = n;
    }
    if (min_price !== null && max_price !== null && min_price > max_price) {
       return res.status(400).json({
        success: false,
        message: 'min_price cannot be greater than max_price',
      });
    }

    const allowedSorts = ['price_low', 'price_high', 'newest', 'oldest', 'name_asc', 'name_desc', 'relevance'];
    const sort = allowedSorts.includes(req.query.sort) ? req.query.sort : "newest";
     const filters = { limit, offset, category_id, search, min_price, max_price, sort };
    const countFilters = { category_id, search, min_price, max_price };

    const [products, total] = await Promise.all([
      getAllProducts(filters),
      getProductsCount(countFilters),
    ]);

 return res.status(200).json({
      success: true,
      data: products,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
      filters_applied: { search, category_id, min_price, max_price, sort },
    });
  } catch (err) {
    console.error('getAllProducts error:', err);
    return res.status(500).json({
      success: false,
      message: 'Server error. Please try again later',
    });
  }
};
const handleGetProductBySlug = async (req, res) => {
  try {
    const { slug } = req.params;

    if (!slug || slug.length < 3) {
      return res.status(400).json({
        success: false,
        message: 'Invalid slug',
      });
    }

    const product = await getProductBySlug(slug);
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found',
      });
    }

    return res.status(200).json({
      success: true,
      data: product,
    });
  } catch (err) {
    console.error('getProductBySlug error:', err);
    return res.status(500).json({
      success: false,
      message: 'Server error',
    });
  }
};



module.exports = { handleCreateProduct, handleGetAllProducts, handleGetProductById, handleGetProductBySlug, handleUpdateProduct, handleDeleteProduct };
