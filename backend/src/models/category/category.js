const { query } = require('../config/db');

const createCategory = async ({
  name,
  slug,
  description = null,
  parent_id = null,
  image_url = null,
}) => {
  const result = await query(
    `INSERT INTO categories (name, slug, description, parent_id, image_url)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [name, slug, description, parent_id, image_url]
  );
  return result.rows[0];
};

const getAllCategories = async ({ parent_id = undefined } = {}) => {
  let sql = `
    SELECT id, parent_id, name, slug, description, image_url, created_at
    FROM categories
    WHERE is_active = TRUE
  `;
  const values = [];

  if (parent_id === null) {
    sql += ` AND parent_id IS NULL`;
  } else if (parent_id !== undefined) {
    values.push(parent_id);
    sql += ` AND parent_id = $1`;
  }

  sql += ` ORDER BY name ASC`;

  const result = await query(sql, values);
  return result.rows;
};

const getCategoryById = async (id) => {
  const result = await query(
    `SELECT * FROM categories WHERE id = $1 AND is_active = TRUE`,
    [id]
  );
  return result.rows[0] || null;
};

const getCategoryBySlug = async (slug) => {
  const result = await query(
    `SELECT * FROM categories WHERE slug = $1 AND is_active = TRUE`,
    [slug]
  );
  return result.rows[0] || null;
};

const updateCategory = async (id, updates) => {
  const allowed = ['name', 'slug', 'description', 'parent_id', 'image_url'];
  const fields = [];
  const values = [];
  let idx = 1;

  for (const key of allowed) {
    if (updates[key] !== undefined) {
      fields.push(`${key} = $${idx++}`);
      values.push(updates[key]);
    }
  }

  if (fields.length === 0) return null;

  fields.push(`updated_at = NOW()`);
  values.push(id);

  const result = await query(
    `UPDATE categories
     SET ${fields.join(', ')}
     WHERE id = $${idx} AND is_active = TRUE
     RETURNING *`,
    values
  );
  return result.rows[0] || null;
};

const softDeleteCategory = async (id) => {
  const result = await query(
    `UPDATE categories
     SET is_active = FALSE, updated_at = NOW()
     WHERE id = $1
     RETURNING id`,
    [id]
  );
  return result.rows[0] || null;
};

const getCategoryProductCount = async (categoryId) => {
  const result = await query(
    `SELECT COUNT(*) FROM products
     WHERE category_id = $1 AND is_active = TRUE`,
    [categoryId]
  );
  return parseInt(result.rows[0].count, 10);
};

const getSubcategoryCount = async (parentId) => {
  const result = await query(
    `SELECT COUNT(*) FROM categories
     WHERE parent_id = $1 AND is_active = TRUE`,
    [parentId]
  );
  return parseInt(result.rows[0].count, 10);
};

module.exports = {
  createCategory,
  getAllCategories,
  getCategoryById,
  getCategoryBySlug,
  updateCategory,
  softDeleteCategory,
  getCategoryProductCount,
  getSubcategoryCount,
};
