const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
  productId: { type: String, required: true },
  name:      { type: String, required: true },
  price:     { type: Number, required: true },
  image:     { type: String },
  quantity:  { type: Number, required: true }
}, { _id: false });

const orderSchema = new mongoose.Schema({
  user:       { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  items:      [orderItemSchema],
  subtotal:   { type: Number, default: 0 },
  discount:   { type: Number, default: 0 },
  couponCode: { type: String, default: '' },
  total:      { type: Number, required: true },
  status: {
    type: String,
    enum: ['pending','paid','processing','shipped','delivered','cancelled'],
    default: 'pending'
  },
  address: {
    fullName: String, line1: String, city: String,
    state: String, pincode: String, phone: String
  },
  payment: {
    cashfree_order_id:   { type: String, default: '' },
    cashfree_payment_id: { type: String, default: '' },
    status:              { type: String, default: 'pending' }
  }
}, { timestamps: true });

module.exports = mongoose.model('Order', orderSchema);