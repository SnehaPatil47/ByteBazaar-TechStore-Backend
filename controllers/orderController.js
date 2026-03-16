const Order  = require('../models/Order');
const User   = require('../models/User');
const { incrementUsage } = require('./couponController');

/* ─── CART ─── */
exports.getCart = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('cart');
    res.json(user.cart || []);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

exports.syncCart = async (req, res) => {
  try {
    const { cart } = req.body;
    if (!Array.isArray(cart)) return res.status(400).json({ message: 'cart must be an array.' });
    const user = await User.findByIdAndUpdate(req.user.id, { cart }, { new: true }).select('cart');
    res.json(user.cart);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

exports.clearCart = async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user.id, { cart: [] });
    res.json({ message: 'Cart cleared.' });
  } catch (err) { res.status(500).json({ message: err.message }); }
};

/* ─── ORDERS ─── */
exports.placeOrder = async (req, res) => {
  try {
    const { items, address, couponCode, discount = 0 } = req.body;
    if (!items || !items.length) return res.status(400).json({ message: 'No items in order.' });

    const subtotal   = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const total      = Math.max(subtotal - discount, 0);

    const order = await Order.create({
      user: req.user.id,
      items,
      subtotal,
      discount,
      couponCode: couponCode || '',
      total,
      address
    });

    // Increment coupon usage if one was applied
    if (couponCode) await incrementUsage(couponCode);

    // Clear cart
    await User.findByIdAndUpdate(req.user.id, { cart: [] });
    res.status(201).json(order);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

exports.myOrders = async (req, res) => {
  try {
    const orders = await Order.find({ user: req.user.id }).sort({ createdAt: -1 });
    res.json(orders);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

exports.allOrders = async (req, res) => {
  try {
    const orders = await Order.find().populate('user', 'name email').sort({ createdAt: -1 });
    res.json(orders);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

exports.updateStatus = async (req, res) => {
  try {
    const order = await Order.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true });
    if (!order) return res.status(404).json({ message: 'Order not found.' });
    res.json(order);
  } catch (err) { res.status(500).json({ message: err.message }); }
};