const express = require('express');
const { protect } = require('../../middleware/auth');
const {
  handleCreateAddress,
  handleGetMyAddresses,
  handleGetAddressById,
  handleUpdateAddress,
  handleSetDefaultAddress,
  handleDeleteAddress,
} = require('../../controllers/address/addressController');

const router = express.Router();

router.get('/',              protect, handleGetMyAddresses);
router.get('/:id',           protect, handleGetAddressById);
router.post('/',             protect, handleCreateAddress);
router.put('/:id',           protect, handleUpdateAddress);
router.patch('/:id/default', protect, handleSetDefaultAddress);
router.delete('/:id',        protect, handleDeleteAddress);

module.exports = router;
