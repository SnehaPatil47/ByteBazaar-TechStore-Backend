const router = require('express').Router();
const auth   = require('../middleware/auth');
const { createPaymentSession, verifyPayment, webhook } = require('../controllers/paymentController');

router.post('/create-session', auth, createPaymentSession);
router.post('/verify',         auth, verifyPayment);
router.post('/webhook',        webhook);

module.exports = router;