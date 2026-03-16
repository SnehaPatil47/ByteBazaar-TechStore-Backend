const { Cashfree } = require('cashfree-pg');
const crypto = require('crypto');
const Order  = require('../models/Order');

Cashfree.XClientId     = process.env.CASHFREE_APP_ID;
Cashfree.XClientSecret = process.env.CASHFREE_SECRET_KEY;
Cashfree.XEnvironment  = process.env.CASHFREE_ENV === 'production'
  ? Cashfree.Environment.PRODUCTION
  : Cashfree.Environment.SANDBOX;

exports.createPaymentSession = async (req, res) => {
  try {
    const { orderId } = req.body;
    const order = await Order.findById(orderId).populate('user', 'name email');
    if (!order) return res.status(404).json({ message: 'Order not found.' });
    if (order.user._id.toString() !== req.user.id)
      return res.status(403).json({ message: 'Unauthorized.' });

    const cfOrderId = `bb_${orderId}_${Date.now()}`;

    const request = {
      order_id:       cfOrderId,
      order_amount:   order.total,
      order_currency: 'INR',
      customer_details: {
        customer_id:    req.user.id,
        customer_name:  order.user.name,
        customer_email: order.user.email,
        customer_phone: order.address?.phone || '9999999999'
      },
      order_meta: {
        return_url: `${process.env.CLIENT_URL}/orders?order_id=${orderId}&cf_order_id=${cfOrderId}`
      },
      order_note: `ByteBazaar Order #${orderId.slice(-8).toUpperCase()}`
    };

    const response = await Cashfree.PGCreateOrder('2023-08-01', request);

    await Order.findByIdAndUpdate(orderId, {
      'payment.cashfree_order_id': cfOrderId,
      'payment.status': 'initiated'
    });

    res.json({
      payment_session_id: response.data.payment_session_id,
      cf_order_id:        cfOrderId,
      order_id:           orderId,
      amount:             order.total
    });
  } catch (err) {
    console.error('Cashfree create session error:', err?.response?.data || err.message);
    res.status(500).json({ message: 'Payment initialization failed. ' + (err?.response?.data?.message || err.message) });
  }
};

exports.verifyPayment = async (req, res) => {
  try {
    const { cf_order_id, order_id } = req.body;

    const response = await Cashfree.PGOrderFetchPayments('2023-08-01', cf_order_id);
    const payments = response.data;

    if (!payments || payments.length === 0)
      return res.status(400).json({ message: 'No payment found for this order.' });

    const successPayment = payments.find(p => p.payment_status === 'SUCCESS');
    if (!successPayment)
      return res.status(400).json({ message: 'Payment not completed yet.' });

    const order = await Order.findByIdAndUpdate(
      order_id,
      {
        status: 'paid',
        payment: {
          cashfree_order_id:   cf_order_id,
          cashfree_payment_id: successPayment.cf_payment_id,
          status:              'success'
        }
      },
      { new: true }
    );

    res.json({ success: true, order });
  } catch (err) {
    console.error('Cashfree verify error:', err?.response?.data || err.message);
    res.status(500).json({ message: 'Payment verification failed. ' + (err?.response?.data?.message || err.message) });
  }
};

exports.webhook = async (req, res) => {
  try {
    const signature = req.headers['x-webhook-signature'];
    const timestamp = req.headers['x-webhook-timestamp'];
    const expected  = crypto
      .createHmac('sha256', process.env.CASHFREE_SECRET_KEY)
      .update(timestamp + JSON.stringify(req.body))
      .digest('base64');

    if (expected !== signature)
      return res.status(401).json({ message: 'Invalid webhook signature.' });

    const event = req.body;
    if (event.type === 'PAYMENT_SUCCESS_WEBHOOK') {
      await Order.findOneAndUpdate(
        { 'payment.cashfree_order_id': event.data.order.cf_order_id },
        {
          status: 'paid',
          'payment.cashfree_payment_id': event.data.payment.cf_payment_id,
          'payment.status': 'success'
        }
      );
    }
    res.json({ received: true });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};