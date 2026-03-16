const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  name:        { type: String, required: true, trim: true },
  brand:       { type: String, required: true },
  price:       { type: Number, required: true },
  originalPrice: { type: Number },
  discount:    { type: String },
  rating:      { type: Number, default: 0 },
  image:       { type: String, required: true },
  description: { type: String, default: '' },
  category:    { type: String, default: '' },
  stock:       { type: Number, default: 100 },
  isBestSeller:{ type: Boolean, default: false }
}, { timestamps: true });

productSchema.index({ name: 'text', description: 'text', brand: 'text' });

module.exports = mongoose.model('Product', productSchema);
