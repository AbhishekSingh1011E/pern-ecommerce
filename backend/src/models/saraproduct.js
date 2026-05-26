const { query } = require("../config/db");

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
    price_low: 'COALESCE(p.discount_price, p.price) ASC',
    price_high: 'COALESCE(p.discount_price, p.price) DESC',
    newest: 'p.created_at DESC',
    oldest: 'p.created_at ASC',
    name_asc: 'p.name ASC',
    name_desc: 'p.name DESC',
    relevance: search ? `similarity(p.name, $${values.indexOf(search) + 1}) DESC` : 'p.created_at DESC',
  };
  const orderBy = sortMap[sort] || sortMap.newest;
  const whereClause = `WHERE ${conditions.join(' AND ')}`;

  const sql = `
    SELECT p.id, p.category_id, p.seller_id, p.name, p.slug, p.description,
           p.sku, p.price, p.discount_price, p.stock_quantity,
           p.images, p.attributes, p.created_at
    FROM products p
    ${whereClause}
    ORDER BY ${orderBy}
    LIMIT $${idx} OFFSET $${idx + 1}
  `;
  values.push(limit, offset);
  const result = await query(sql, values);
  return result.rows;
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

  const sql = `SELECT COUNT(*)::int AS count FROM products WHERE ${conditions.join(' AND ')}`;
  const result = await query(sql, values);
  return result.rows[0].count;
};

const getProductBySlug = async (slug) => {
  const result = await query(
    `SELECT * FROM products WHERE slug = $1 AND is_active = TRUE`,
    [slug]
  );
  return result.rows[0] || null;
};

module.exports = { getAllProducts, getProductsCount, getProductBySlug };
