const { pool } = require('../config/db');

const createProduct = async (data) => {
  const {
    category_id,
    seller_id = null,
    name,
    slug,
    description = null,
    sku,
    price,
    discount_price = null,
    stock_quantity = 0,
    images = [],
    attributes = {},
  } = data;

  const sql = `
    INSERT INTO products
      (category_id, seller_id, name, slug, description, sku,
       price, discount_price, stock_quantity, images, attributes)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    RETURNING *
  `;
  const values = [
    category_id, seller_id, name, slug, description, sku,
    price, discount_price, stock_quantity,
    JSON.stringify(images), JSON.stringify(attributes),
  ];
  const { rows } = await pool.query(sql, values);
  return rows[0];
};

const getAllProducts = async ({
  limit = 20,
  offset = 0,
  category_id = null,
  search = null,
  min_price = null,
  max_price = null,
  sort = 'newest',
} = {}) => {
  const conditions = ['p.is_active = TRUE'];
  const values = [];
  let idx = 1;

  if (category_id) {
    conditions.push(`p.category_id = $${idx++}`);
    values.push(category_id);
  }
  if (search) {
    conditions.push(`(p.name % $${idx} OR p.name ILIKE '%' || $${idx} || '%')`);
    values.push(search);
    idx++;
  }
  if (min_price !== null) {
    conditions.push(`COALESCE(p.discount_price, p.price) >= $${idx++}`);
    values.push(min_price);
  }
  if (max_price !== null) {
    conditions.push(`COALESCE(p.discount_price, p.price) <= $${idx++}`);
    values.push(max_price);
  }

  const sortMap = {
    price_low:  'COALESCE(p.discount_price, p.price) ASC',
    price_high: 'COALESCE(p.discount_price, p.price) DESC',
    newest:     'p.created_at DESC',
    oldest:     'p.created_at ASC',
    name_asc:   'p.name ASC',
    name_desc:  'p.name DESC',
    relevance:  search ? `similarity(p.name, $${values.indexOf(search) + 1}) DESC` : 'p.created_at DESC',
  };
  const orderBy = sortMap[sort] || sortMap.newest;

  const sql = `
    SELECT p.id, p.category_id, p.seller_id, p.name, p.slug, p.description,
           p.sku, p.price, p.discount_price, p.stock_quantity,
           p.images, p.attributes, p.created_at
    FROM products p
    WHERE ${conditions.join(' AND ')}
    ORDER BY ${orderBy}
    LIMIT $${idx} OFFSET $${idx + 1}
  `;
  values.push(limit, offset);
  const { rows } = await pool.query(sql, values);
  return rows;
};

const getProductsCount = async ({
  category_id = null,
  search = null,
  min_price = null,
  max_price = null,
} = {}) => {
  const conditions = ['is_active = TRUE'];
  const values = [];
  let idx = 1;

  if (category_id) {
    conditions.push(`category_id = $${idx++}`);
    values.push(category_id);
  }
  if (search) {
    conditions.push(`(name % $${idx} OR name ILIKE '%' || $${idx} || '%')`);
    values.push(search);
    idx++;
  }
  if (min_price !== null) {
    conditions.push(`COALESCE(discount_price, price) >= $${idx++}`);
    values.push(min_price);
  }
  if (max_price !== null) {
    conditions.push(`COALESCE(discount_price, price) <= $${idx++}`);
    values.push(max_price);
  }

  const { rows } = await pool.query(
    `SELECT COUNT(*)::int AS count FROM products WHERE ${conditions.join(' AND ')}`,
    values
  );
  return rows[0].count;
};

const getProductBySlug = async (slug) => {
  const { rows } = await pool.query(
    `SELECT * FROM products WHERE slug = $1 AND is_active = TRUE`,
    [slug]
  );
  return rows[0] || null;
};

const getProductById = async (id) => {
  const { rows } = await pool.query(
    `SELECT * FROM products WHERE id = $1 AND is_active = TRUE`,
    [id]
  );
  return rows[0] || null;
};

const findProductBySku = async (sku) => {
  const { rows } = await pool.query(
    `SELECT id FROM products WHERE sku = $1`,
    [sku]
  );
  return rows[0] || null;
};

const updateProduct = async (id, updates) => {
  const allowedFields = [
    'category_id', 'name', 'slug', 'description', 'sku',
    'price', 'discount_price', 'stock_quantity',
    'images', 'attributes', 'is_active',
  ];

  const setClauses = [];
  const values = [];
  let paramIndex = 1;

  for (const field of allowedFields) {
    if (updates[field] !== undefined) {
      setClauses.push(`${field} = $${paramIndex}`);
      if (field === 'images' || field === 'attributes') {
        values.push(JSON.stringify(updates[field]));
      } else {
        values.push(updates[field]);
      }
      paramIndex++;
    }
  }

  if (setClauses.length === 0) return null;

  values.push(id);

  const query = `
    UPDATE products
    SET ${setClauses.join(', ')}, updated_at = NOW()
    WHERE id = $${paramIndex}
    RETURNING *
  `;
  const { rows } = await pool.query(query, values);
  return rows[0] || null;
};

const isProductOwner = async (productId, sellerId) => {
  const { rows } = await pool.query(
    `SELECT seller_id FROM products WHERE id = $1`,
    [productId]
  );
  if (rows.length === 0) return false;
  return rows[0].seller_id === sellerId;
};

const softDeleteProduct = async (id) => {
  const { rows } = await pool.query(
    `UPDATE products
     SET is_active = FALSE, updated_at = NOW()
     WHERE id = $1 AND is_active = TRUE
     RETURNING id, name, is_active`,
    [id]
  );
  return rows[0] || null;
};

const getActiveOrdersCount = async (productId) => {
  const { rows } = await pool.query(
    `SELECT COUNT(*)::int AS count
     FROM order_items oi
     JOIN orders o ON oi.order_id = o.id
     WHERE oi.product_id = $1
       AND o.status IN ('pending', 'confirmed', 'processing', 'shipped')`,
    [productId]
  );
  return rows[0].count;
};

const hardDeleteProduct = async (id) => {
  const { rows } = await pool.query(
    `DELETE FROM products WHERE id = $1 RETURNING id`,
    [id]
  );
  return rows[0] || null;
};

module.exports = {
  createProduct,
  findProductBySku,
  getAllProducts,
  getProductsCount,
  getProductById,
  getProductBySlug,
  updateProduct,
  isProductOwner,
  softDeleteProduct,
  getActiveOrdersCount,
  hardDeleteProduct,
};
