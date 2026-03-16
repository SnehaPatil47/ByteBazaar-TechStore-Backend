const mongoose = require('mongoose');

const couponSchema = new mongoose.Schema({
  code:        { type: String, required: true, unique: true, uppercase: true, trim: true },
  type:        { type: String, enum: ['percent', 'flat'], required: true },
  value:       { type: Number, required: true },   // 10 = 10% off OR ₹10 off
  minOrder:    { type: Number, default: 0 },        // minimum cart total to apply
  maxDiscount: { type: Number, default: null },     // cap for percent coupons (e.g. max ₹500 off)
  usageLimit:  { type: Number, default: null },     // null = unlimited
  usedCount:   { type: Number, default: 0 },
  expiresAt:   { type: Date,   default: null },     // null = never expires
  isActive:    { type: Boolean, default: true }
}, { timestamps: true });

module.exports = mongoose.model('Coupon', couponSchema);