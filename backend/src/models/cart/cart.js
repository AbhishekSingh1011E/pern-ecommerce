const { pool } = require('../../config/db');

const getCartItems = async (userId) => {
  const { rows } = await pool.query(
    `SELECT
       ci.id, ci.quantity, ci.created_at,
       p.id AS product_id, p.name, p.slug, p.sku,
       p.price, p.discount_price, p.stock_quantity,
       p.images, p.is_active
     FROM cart_items ci
     JOIN products p ON ci.product_id = p.id
     WHERE ci.user_id = $1
     ORDER BY ci.created_at DESC`,
    [userId]
  );
  return rows;
};

const getCartItem = async (cartItemId) => {
  const { rows } = await pool.query(
    `SELECT * FROM cart_items WHERE id = $1`,
    [cartItemId]
  );
  return rows[0] || null;
};

const getCartItemByProduct = async (userId, productId) => {
  const { rows } = await pool.query(
    `SELECT * FROM cart_items WHERE user_id = $1 AND product_id = $2`,
    [userId, productId]
  );
  return rows[0] || null;
};

const addToCart = async (userId, productId, quantity) => {
  const { rows } = await pool.query(
    `INSERT INTO cart_items (user_id, product_id, quantity)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id, product_id)
     DO UPDATE SET quantity = cart_items.quantity + EXCLUDED.quantity, updated_at = NOW()
     RETURNING *`,
    [userId, productId, quantity]
  );
  return rows[0];
};

const updateCartQuantity = async (cartItemId, quantity) => {
  const { rows } = await pool.query(
    `UPDATE cart_items SET quantity = $1, updated_at = NOW()
     WHERE id = $2 RETURNING *`,
    [quantity, cartItemId]
  );
  return rows[0] || null;
};

const removeFromCart = async (cartItemId) => {
  const { rows } = await pool.query(
    `DELETE FROM cart_items WHERE id = $1 RETURNING id`,
    [cartItemId]
  );
  return rows[0] || null;
};

const clearCart = async (userId) => {
  await pool.query(`DELETE FROM cart_items WHERE user_id = $1`, [userId]);
};

module.exports = {
  getCartItems,
  getCartItem,
  getCartItemByProduct,
  addToCart,
  updateCartQuantity,
  removeFromCart,
  clearCart,
};
