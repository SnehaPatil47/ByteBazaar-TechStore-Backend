const router = require('express').Router();
const auth   = require('../middleware/auth');
const ctrl   = require('../controllers/couponController');

router.get('/public', ctrl.publicCoupons);   // no auth — for the coupons page
router.post('/apply', auth, ctrl.applyCoupon);
router.post('/seed',       ctrl.seedCoupons);
router.get('/',       auth, ctrl.listCoupons);
router.post('/',      auth, ctrl.createCoupon);
router.delete('/:id', auth, ctrl.deleteCoupon);

module.exports = router;