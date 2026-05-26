const { query, getClient } = require('../../config/db');

const generateOrderNumber = () => {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `ORD-${date}-${rand}`;
};

const createOrderFromCart = async ({ userId, addressId, cartItems, shippingFee = 0 }) => {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    for (const item of cartItems) {
      const stockRes = await client.query(
        `SELECT stock_quantity, name, is_active FROM products WHERE id = $1 FOR UPDATE`,
        [item.product_id]
      );
      if (stockRes.rows.length === 0 || !stockRes.rows[0].is_active) {
        throw { custom: true, code: 'PRODUCT_UNAVAILABLE', message: `Product "${item.name}" is no longer available` };
      }
      if (stockRes.rows[0].stock_quantity < item.quantity) {
        throw {
          custom: true, code: 'INSUFFICIENT_STOCK',
          message: `Only ${stockRes.rows[0].stock_quantity} units of "${item.name}" are available (requested ${item.quantity})`,
        };
      }
    }

    let subtotal = 0;
    const itemsWithTotal = cartItems.map((item) => {
      const unitPrice = Number(item.discount_price ?? item.price);
      const lineTotal = unitPrice * item.quantity;
      subtotal += lineTotal;
      return { ...item, unitPrice, lineTotal };
    });
    const totalAmount = subtotal + Number(shippingFee);

    const orderNumber = generateOrderNumber();
    const orderRes = await client.query(
      `INSERT INTO orders
         (user_id, shipping_address_id, order_number, subtotal, shipping_amount, total_amount)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [userId, addressId, orderNumber, subtotal, shippingFee, totalAmount]
    );
    const order = orderRes.rows[0];

    for (const item of itemsWithTotal) {
      await client.query(
        `INSERT INTO order_items
           (order_id, product_id, product_name, product_sku, unit_price, quantity, line_total)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [order.id, item.product_id, item.name, item.sku, item.unitPrice, item.quantity, item.lineTotal]
      );
      await client.query(
        `UPDATE products SET stock_quantity = stock_quantity - $1, updated_at = NOW() WHERE id = $2`,
        [item.quantity, item.product_id]
      );
    }

    await client.query('COMMIT');
    return { ...order, items: itemsWithTotal };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

const getUserOrders = async ({ userId, limit = 20, offset = 0 }) => {
  const result = await query(
    `SELECT id, order_number, status, subtotal, shipping_amount, total_amount, created_at
     FROM orders
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT $2 OFFSET $3`,
    [userId, limit, offset]
  );
  return result.rows;
};

const getUserOrdersCount = async (userId) => {
  const result = await query(
    `SELECT COUNT(*)::int AS count FROM orders WHERE user_id = $1`,
    [userId]
  );
  return result.rows[0].count;
};

const getOrderById = async (orderId) => {
  const orderRes = await query(`SELECT * FROM orders WHERE id = $1`, [orderId]);
  if (orderRes.rows.length === 0) return null;

  const itemsRes = await query(
    `SELECT * FROM order_items WHERE order_id = $1`,
    [orderId]
  );
  return { ...orderRes.rows[0], items: itemsRes.rows };
};

const cancelOrder = async (orderId) => {
  const client = await getClient();
  try {
    await client.query('BEGIN');

    const itemsRes = await client.query(
      `SELECT product_id, quantity FROM order_items WHERE order_id = $1`,
      [orderId]
    );

    for (const item of itemsRes.rows) {
      await client.query(
        `UPDATE products SET stock_quantity = stock_quantity + $1, updated_at = NOW() WHERE id = $2`,
        [item.quantity, item.product_id]
      );
    }

    const result = await client.query(
      `UPDATE orders SET status = 'cancelled', cancelled_at = NOW(), updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [orderId]
    );

    await client.query('COMMIT');
    return result.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

const updateOrderStatus = async (orderId, status) => {
  const extra = status === 'delivered' ? ', delivered_at = NOW()' : '';
  const result = await query(
    `UPDATE orders SET status = $1${extra}, updated_at = NOW()
     WHERE id = $2 RETURNING *`,
    [status, orderId]
  );
  return result.rows[0] || null;
};

const getAllOrders = async ({ limit = 20, offset = 0, status = null }) => {
  const values = [];
  let idx = 1;
  let where = '';

  if (status) {
    where = `WHERE o.status = $${idx++}`;
    values.push(status);
  }

  values.push(limit, offset);
  const result = await query(
    `SELECT o.id, o.order_number, o.user_id, o.status,
            o.subtotal, o.shipping_amount, o.total_amount, o.created_at,
            u.email AS user_email
     FROM orders o
     JOIN users u ON o.user_id = u.id
     ${where}
     ORDER BY o.created_at DESC
     LIMIT $${idx++} OFFSET $${idx}`,
    values
  );
  return result.rows;
};

const getAllOrdersCount = async ({ status = null }) => {
  const values = [];
  let sql = `SELECT COUNT(*)::int AS count FROM orders`;
  if (status) {
    sql += ` WHERE status = $1`;
    values.push(status);
  }
  const result = await query(sql, values);
  return result.rows[0].count;
};

module.exports = {
  createOrderFromCart,
  getUserOrders,
  getUserOrdersCount,
  getOrderById,
  cancelOrder,
  updateOrderStatus,
  getAllOrders,
  getAllOrdersCount,
};
