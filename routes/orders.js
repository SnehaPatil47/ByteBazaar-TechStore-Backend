const router = require('express').Router();
const auth   = require('../middleware/auth');
const ctrl   = require('../controllers/orderController');

router.get('/cart',    auth, ctrl.getCart);
router.post('/cart',   auth, ctrl.syncCart);
router.delete('/cart', auth, ctrl.clearCart);
router.post('/',       auth, ctrl.placeOrder);
router.get('/mine',    auth, ctrl.myOrders);
router.get('/all',     auth, ctrl.allOrders);
router.patch('/:id',   auth, ctrl.updateStatus);

module.exports = router;
