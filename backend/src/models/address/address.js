const { query, getClient } = require('../../config/db');

const createAddress = async (data) => {
  const {
    user_id, address_type = 'shipping', full_name, phone,
    line1, line2 = null, city, state, postal_code,
    country = 'India', is_default = false,
  } = data;

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const countRes = await client.query(
      `SELECT COUNT(*) FROM addresses WHERE user_id = $1`,
      [user_id]
    );
    const isFirstAddress = parseInt(countRes.rows[0].count, 10) === 0;
    const shouldBeDefault = is_default || isFirstAddress;

    if (shouldBeDefault) {
      await client.query(
        `UPDATE addresses SET is_default = FALSE WHERE user_id = $1`,
        [user_id]
      );
    }

    const result = await client.query(
      `INSERT INTO addresses
        (user_id, address_type, full_name, phone, line1, line2, city, state, postal_code, country, is_default)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING *`,
      [user_id, address_type, full_name, phone, line1, line2, city, state, postal_code, country, shouldBeDefault]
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

const getUserAddresses = async (userId) => {
  const result = await query(
    `SELECT * FROM addresses
     WHERE user_id = $1
     ORDER BY is_default DESC, created_at DESC`,
    [userId]
  );
  return result.rows;
};

const getAddressById = async (id) => {
  const result = await query(
    `SELECT * FROM addresses WHERE id = $1`,
    [id]
  );
  return result.rows[0] || null;
};

const updateAddress = async (id, updates) => {
  const allowed = ['address_type', 'full_name', 'phone', 'line1', 'line2', 'city', 'state', 'postal_code', 'country'];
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
    `UPDATE addresses SET ${fields.join(', ')}
     WHERE id = $${idx} RETURNING *`,
    values
  );
  return result.rows[0] || null;
};

const setDefaultAddress = async (userId, addressId) => {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE addresses SET is_default = FALSE WHERE user_id = $1`,
      [userId]
    );
    const result = await client.query(
      `UPDATE addresses SET is_default = TRUE, updated_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [addressId, userId]
    );
    await client.query('COMMIT');
    return result.rows[0] || null;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

const deleteAddress = async (id) => {
  const result = await query(
    `DELETE FROM addresses WHERE id = $1 RETURNING id`,
    [id]
  );
  return result.rows[0] || null;
};

module.exports = {
  createAddress,
  getUserAddresses,
  getAddressById,
  updateAddress,
  setDefaultAddress,
  deleteAddress,
};
