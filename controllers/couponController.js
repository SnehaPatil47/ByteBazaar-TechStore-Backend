const Coupon = require('../models/Coupon');

// Apply coupon — called from checkout
exports.applyCoupon = async (req, res) => {
  try {
    const { code, cartTotal } = req.body;
    if (!code) return res.status(400).json({ message: 'Coupon code is required.' });

    const coupon = await Coupon.findOne({ code: code.trim().toUpperCase() });

    if (!coupon)            return res.status(404).json({ message: 'Invalid coupon code.' });
    if (!coupon.isActive)   return res.status(400).json({ message: 'This coupon is no longer active.' });
    if (coupon.expiresAt && new Date() > coupon.expiresAt)
                            return res.status(400).json({ message: 'This coupon has expired.' });
    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit)
                            return res.status(400).json({ message: 'This coupon has reached its usage limit.' });
    if (cartTotal < coupon.minOrder)
                            return res.status(400).json({ message: `Minimum order of ₹${coupon.minOrder.toLocaleString('en-IN')} required for this coupon.` });

    // Calculate discount
    let discount = 0;
    if (coupon.type === 'percent') {
      discount = Math.round((cartTotal * coupon.value) / 100);
      if (coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
    } else {
      discount = Math.min(coupon.value, cartTotal); // flat, can't exceed cart total
    }

    const finalTotal = cartTotal - discount;

    res.json({
      valid:      true,
      discount,
      finalTotal,
      message:    coupon.type === 'percent'
        ? `${coupon.value}% off applied! You save ₹${discount.toLocaleString('en-IN')}`
        : `₹${discount.toLocaleString('en-IN')} off applied!`,
      couponCode: coupon.code
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Increment usage when order is placed
exports.incrementUsage = async (code) => {
  if (!code) return;
  await Coupon.findOneAndUpdate(
    { code: code.toUpperCase() },
    { $inc: { usedCount: 1 } }
  );
};

// Admin: create coupon
exports.createCoupon = async (req, res) => {
  try {
    const coupon = await Coupon.create(req.body);
    res.status(201).json(coupon);
  } catch (err) {
    if (err.code === 11000) return res.status(400).json({ message: 'Coupon code already exists.' });
    res.status(400).json({ message: err.message });
  }
};

// Admin: list all coupons
exports.listCoupons = async (req, res) => {
  try {
    const coupons = await Coupon.find().sort({ createdAt: -1 });
    res.json(coupons);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Admin: delete coupon
exports.deleteCoupon = async (req, res) => {
  try {
    await Coupon.findByIdAndDelete(req.params.id);
    res.json({ message: 'Coupon deleted.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Seed default coupons
exports.seedCoupons = async (req, res) => {
  try {
    await Coupon.deleteMany({});
    await Coupon.insertMany([
      { code: 'SAVE10',  type: 'percent', value: 10, minOrder: 500,  maxDiscount: 500,  usageLimit: null, expiresAt: null },
      { code: 'FIRST50', type: 'flat',    value: 50, minOrder: 200,  maxDiscount: null, usageLimit: 100,  expiresAt: null },
      { code: 'FLAT200', type: 'flat',    value: 200,minOrder: 1000, maxDiscount: null, usageLimit: 50,   expiresAt: null },
      { code: 'TECH20',  type: 'percent', value: 20, minOrder: 2000, maxDiscount: 1000, usageLimit: 200,  expiresAt: null },
    ]);
    res.json({ message: 'Seeded 4 coupons: SAVE10, FIRST50, FLAT200, TECH20' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Public: show active, non-expired coupons to all users (no sensitive data)
exports.publicCoupons = async (req, res) => {
  try {
    const now = new Date();
    const coupons = await Coupon.find({
      isActive: true,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
      $or: [{ usageLimit: null }, { $expr: { $lt: ['$usedCount', '$usageLimit'] } }]
    }).select('code type value minOrder maxDiscount usageLimit usedCount expiresAt').sort({ createdAt: -1 });
    res.json(coupons);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};