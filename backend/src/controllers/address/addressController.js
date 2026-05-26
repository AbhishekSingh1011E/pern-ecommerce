const {
  createAddress,
  getUserAddresses,
  getAddressById,
  updateAddress,
  setDefaultAddress,
  deleteAddress,
} = require('../../models/address/address');

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const validateAddressFields = (data, isUpdate = false) => {
  const { address_type, full_name, phone, line1, city, state, postal_code } = data;
  const required = (val) => val !== undefined && val !== null && String(val).trim() !== '';

  if (!isUpdate || full_name !== undefined) {
    if (!required(full_name) || full_name.trim().length < 2)
      return 'full_name must be at least 2 characters long';
  }
  if (!isUpdate || phone !== undefined) {
    if (!required(phone) || !/^[6-9]\d{9}$/.test(String(phone).trim()))
      return 'phone must be a valid 10-digit Indian number';
  }
  if (!isUpdate || line1 !== undefined) {
    if (!required(line1) || line1.trim().length < 3)
      return 'line1 address must be at least 3 characters long';
  }
  if (!isUpdate || city !== undefined) {
    if (!required(city)) return 'city is required';
  }
  if (!isUpdate || state !== undefined) {
    if (!required(state)) return 'state is required';
  }
  if (!isUpdate || postal_code !== undefined) {
    if (!required(postal_code) || !/^\d{6}$/.test(String(postal_code).trim()))
      return 'postal_code must be a valid 6-digit code';
  }
  if (address_type !== undefined && !['shipping', 'billing', 'both'].includes(address_type))
    return 'address_type must be shipping, billing, or both';

  return null;
};

const handleCreateAddress = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId)
      return res.status(401).json({ success: false, message: 'Please log in first' });

    const error = validateAddressFields(req.body, false);
    if (error)
      return res.status(400).json({ success: false, message: error });

    const { address_type, full_name, phone, line1, line2, city, state, postal_code, country, is_default } = req.body;

    const address = await createAddress({
      user_id: userId,
      address_type: address_type || 'shipping',
      full_name: full_name.trim(),
      phone: String(phone).trim(),
      line1: line1.trim(),
      line2: line2?.trim() || null,
      city: city.trim(),
      state: state.trim(),
      postal_code: String(postal_code).trim(),
      country: country?.trim() || 'India',
      is_default: Boolean(is_default),
    });

    return res.status(201).json({
      success: true,
      message: 'Address added successfully',
      data: address,
    });
  } catch (err) {
    console.error('createAddress error:', err);
    return res.status(500).json({ success: false, message: 'Server error. Please try again later' });
  }
};

const handleGetMyAddresses = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId)
      return res.status(401).json({ success: false, message: 'Please log in first' });

    const addresses = await getUserAddresses(userId);
    return res.status(200).json({ success: true, data: addresses, count: addresses.length });
  } catch (err) {
    console.error('getMyAddresses error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

const handleGetAddressById = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { id } = req.params;

    if (!uuidRegex.test(id))
      return res.status(400).json({ success: false, message: 'Invalid address id' });

    const address = await getAddressById(id);
    if (!address)
      return res.status(404).json({ success: false, message: 'Address not found' });

    if (address.user_id !== userId)
      return res.status(403).json({ success: false, message: 'You do not own this address' });

    return res.status(200).json({ success: true, data: address });
  } catch (err) {
    console.error('getAddressById error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

const handleUpdateAddress = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { id } = req.params;

    if (!uuidRegex.test(id))
      return res.status(400).json({ success: false, message: 'Invalid address id' });

    const existing = await getAddressById(id);
    if (!existing)
      return res.status(404).json({ success: false, message: 'Address not found' });

    if (existing.user_id !== userId)
      return res.status(403).json({ success: false, message: 'You do not own this address' });

    const error = validateAddressFields(req.body, true);
    if (error)
      return res.status(400).json({ success: false, message: error });

    const { address_type, full_name, phone, line1, line2, city, state, postal_code, country } = req.body;
    const updates = {};
    if (address_type !== undefined) updates.address_type = address_type;
    if (full_name !== undefined)    updates.full_name = full_name.trim();
    if (phone !== undefined)        updates.phone = String(phone).trim();
    if (line1 !== undefined)        updates.line1 = line1.trim();
    if (line2 !== undefined)        updates.line2 = line2?.trim() || null;
    if (city !== undefined)         updates.city = city.trim();
    if (state !== undefined)        updates.state = state.trim();
    if (postal_code !== undefined)  updates.postal_code = String(postal_code).trim();
    if (country !== undefined)      updates.country = country?.trim() || 'India';

    if (Object.keys(updates).length === 0)
      return res.status(400).json({ success: false, message: 'No update fields provided' });

    const updated = await updateAddress(id, updates);
    return res.status(200).json({ success: true, message: 'Address updated successfully', data: updated });
  } catch (err) {
    console.error('updateAddress error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

const handleSetDefaultAddress = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { id } = req.params;

    if (!uuidRegex.test(id))
      return res.status(400).json({ success: false, message: 'Invalid address id' });

    const existing = await getAddressById(id);
    if (!existing)
      return res.status(404).json({ success: false, message: 'Address not found' });

    if (existing.user_id !== userId)
      return res.status(403).json({ success: false, message: 'You do not own this address' });

    const updated = await setDefaultAddress(userId, id);
    return res.status(200).json({ success: true, message: 'Default address set successfully', data: updated });
  } catch (err) {
    console.error('setDefaultAddress error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

const handleDeleteAddress = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { id } = req.params;

    if (!uuidRegex.test(id))
      return res.status(400).json({ success: false, message: 'Invalid address id' });

    const existing = await getAddressById(id);
    if (!existing)
      return res.status(404).json({ success: false, message: 'Address not found' });

    if (existing.user_id !== userId)
      return res.status(403).json({ success: false, message: 'You do not own this address' });

    await deleteAddress(id);
    return res.status(200).json({ success: true, message: 'Address deleted successfully' });
  } catch (err) {
    console.error('deleteAddress error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = {
  handleCreateAddress,
  handleGetMyAddresses,
  handleGetAddressById,
  handleUpdateAddress,
  handleSetDefaultAddress,
  handleDeleteAddress,
};
