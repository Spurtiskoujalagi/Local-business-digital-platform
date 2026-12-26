const express = require('express');
const crypto = require('crypto');
const { isUsingMySQL, getPool, withTransaction, readStore, writeStore } = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth');
const {
  isRazorpayConfigured,
  isRazorpayTestMode,
  buildUpiUri,
  generateQrDataUrl,
  createRazorpayOrder,
  verifyRazorpaySignature
} = require('../services/paymentService');
const { notifyUser } = require('../services/notificationService');

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  try {
    const scope = req.query.scope === 'owner' ? 'owner' : 'customer';
    const uid = Number(req.user.id);

    if (isUsingMySQL()) {
      const pool = getPool();
      if (scope === 'owner' && (req.user.role === 'owner' || req.user.role === 'admin')) {
        const [rows] = await pool.query(
          `SELECT p.*, b.name AS business_name, u.full_name AS customer_name
           FROM payments p
           JOIN businesses b ON b.id = p.business_id
           JOIN users u ON u.id = p.customer_id
           WHERE b.owner_id = ?
           ORDER BY p.created_at DESC`,
          [uid]
        );
        return res.json({ payments: rows, gateway_configured: isRazorpayConfigured() });
      }
      const [rows] = await pool.query(
        `SELECT p.*, b.name AS business_name
         FROM payments p JOIN businesses b ON b.id = p.business_id
         WHERE p.customer_id = ? ORDER BY p.created_at DESC`,
        [uid]
      );
      return res.json({ payments: rows, gateway_configured: isRazorpayConfigured() });
    }

    const store = readStore();
    if (scope === 'owner' && (req.user.role === 'owner' || req.user.role === 'admin')) {
      const myBizIds = new Set(store.businesses.filter((b) => Number(b.owner_id) === uid).map((b) => Number(b.id)));
      const list = store.payments
        .filter((p) => myBizIds.has(Number(p.business_id)))
        .map((p) => {
          const b = store.businesses.find((x) => Number(x.id) === Number(p.business_id));
          const u = store.users.find((x) => Number(x.id) === Number(p.customer_id));
          return { ...p, business_name: b?.name || 'Business', customer_name: u?.full_name || 'Customer' };
        })
        .reverse();
      return res.json({ payments: list, gateway_configured: isRazorpayConfigured() });
    }

    const list = store.payments
      .filter((p) => Number(p.customer_id) === uid)
      .map((p) => {
        const b = store.businesses.find((x) => Number(x.id) === Number(p.business_id));
        return { ...p, business_name: b?.name || 'Business' };
      })
      .reverse();
    return res.json({ payments: list, gateway_configured: isRazorpayConfigured() });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load payment records.' });
  }
});

router.post('/upi-qr', requireAuth, async (req, res) => {
  try {
    const businessId = Number(req.body.business_id);
    const bookingId = req.body.booking_id ? Number(req.body.booking_id) : null;
    const amount = Number(req.body.amount || 0);

    if (!businessId || amount <= 0) {
      return res.status(400).json({ error: 'Valid business and positive payment amount are required.' });
    }

    let business = null;
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query('SELECT * FROM businesses WHERE id = ?', [businessId]);
      business = rows[0];
    } else {
      const store = readStore();
      business = store.businesses.find((b) => Number(b.id) === businessId);
    }

    if (!business) return res.status(404).json({ error: 'Business not found.' });
    if (!business.upi_id) {
      return res.status(400).json({ error: 'This business has not configured a UPI ID yet.' });
    }

    const paymentRef = `PAY-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const upiUri = buildUpiUri({
      upiId: business.upi_id,
      payeeName: business.upi_name || business.name,
      amount,
      paymentRef,
      note: `LocalBiz ${paymentRef}`
    });
    const qrDataUrl = await generateQrDataUrl(upiUri);

    let payment = null;
    if (isUsingMySQL()) {
      const pool = getPool();
      const [resInsert] = await pool.query(
        `INSERT INTO payments (payment_ref, booking_id, business_id, customer_id, amount, upi_uri, gateway_provider, status)
         VALUES (?, ?, ?, ?, ?, ?, 'upi_qr', 'created')`,
        [paymentRef, bookingId, businessId, req.user.id, amount, upiUri]
      );
      const [rows] = await pool.query('SELECT * FROM payments WHERE id = ?', [resInsert.insertId]);
      payment = rows[0];
    } else {
      const store = readStore();
      payment = {
        id: store.counters.payments++,
        payment_ref: paymentRef,
        booking_id: bookingId,
        business_id: businessId,
        customer_id: Number(req.user.id),
        amount,
        upi_uri: upiUri,
        gateway_provider: 'upi_qr',
        gateway_order_id: null,
        gateway_payment_id: null,
        customer_utr_note: null,
        status: 'created',
        verified_by: null,
        verified_at: null,
        created_at: new Date().toISOString()
      };
      store.payments.push(payment);
      writeStore(store);
    }

    return res.status(201).json({
      payment,
      qr_data_url: qrDataUrl,
      upi_id: business.upi_id,
      payee_name: business.upi_name || business.name,
      gateway_configured: isRazorpayConfigured()
    });
  } catch (err) {
    console.error('UPI QR error:', err);
    return res.status(500).json({ error: 'Unable to generate payment QR code.' });
  }
});

// Customer submits UTR/transaction reference for server-side/merchant reconciliation (NEVER auto-marks paid)
router.post('/:id/submit-utr', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const utr = String(req.body.utr || '').trim();
    if (utr.length < 6) {
      return res.status(400).json({ error: 'Please enter a valid UPI transaction reference (min 6 characters).' });
    }

    if (isUsingMySQL()) {
      await withTransaction(async (conn) => {
        const [rows] = await conn.query('SELECT * FROM payments WHERE id = ?', [id]);
        if (!rows[0]) throw Object.assign(new Error('Payment record not found.'), { statusCode: 404 });
        if (Number(rows[0].customer_id) !== Number(req.user.id)) {
          throw Object.assign(new Error('Unauthorized.'), { statusCode: 403 });
        }
        await conn.query(
          "UPDATE payments SET customer_utr_note = ?, status = 'pending_provider_verification' WHERE id = ?",
          [utr, id]
        );
        if (rows[0].booking_id) {
          await conn.query("UPDATE bookings SET payment_status = 'pending_verification' WHERE id = ?", [rows[0].booking_id]);
        }
      });
      return res.json({
        message: 'Reference submitted. Payment remains pending until verified by the payment provider or business settlement.',
        status: 'pending_provider_verification'
      });
    }

    const store = readStore();
    const p = store.payments.find((x) => Number(x.id) === id);
    if (!p) return res.status(404).json({ error: 'Payment record not found.' });
    if (Number(p.customer_id) !== Number(req.user.id)) return res.status(403).json({ error: 'Unauthorized.' });
    p.customer_utr_note = utr;
    p.status = 'pending_provider_verification';
    if (p.booking_id) {
      const bk = store.bookings.find((b) => Number(b.id) === Number(p.booking_id));
      if (bk) bk.payment_status = 'pending_verification';
    }
    writeStore(store);

    return res.json({
      message: 'Reference submitted. Payment remains pending until verified by the payment provider or business settlement.',
      status: 'pending_provider_verification'
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'Unable to submit reference.' });
  }
});

// Create Razorpay order in Test/Live mode (requires RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env)
router.post('/create-order', requireAuth, async (req, res) => {
  try {
    const businessId = Number(req.body.business_id);
    const bookingId = req.body.booking_id ? Number(req.body.booking_id) : null;
    const amount = Number(req.body.amount || 0);
    if (!businessId || amount <= 0) {
      return res.status(400).json({ error: 'Valid business and positive payment amount are required.' });
    }
    if (!isRazorpayConfigured()) {
      return res.status(503).json({
        error: 'Payment gateway requires RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET (rzp_test_...) in .env.',
        gateway_configured: false
      });
    }
    const paymentRef = `PAY-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const order = await createRazorpayOrder({ amount, receipt: paymentRef });

    let payment = null;
    if (isUsingMySQL()) {
      const pool = getPool();
      const [resInsert] = await pool.query(
        `INSERT INTO payments (payment_ref, booking_id, business_id, customer_id, amount, gateway_provider, gateway_order_id, status)
         VALUES (?, ?, ?, ?, ?, 'razorpay', ?, 'created')`,
        [paymentRef, bookingId, businessId, req.user.id, amount, order.id]
      );
      const [rows] = await pool.query('SELECT * FROM payments WHERE id = ?', [resInsert.insertId]);
      payment = rows[0];
    }
    return res.status(201).json({
      payment,
      order,
      key_id: process.env.RAZORPAY_KEY_ID,
      test_mode: isRazorpayTestMode()
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'Unable to create gateway order.' });
  }
});

// Server-side Razorpay signature verification (only succeeds when real RAZORPAY_KEY_SECRET is configured)
router.post('/verify-gateway', requireAuth, async (req, res) => {
  try {
    if (!isRazorpayConfigured()) {
      return res.status(503).json({
        error: 'Automated payment gateway verification requires RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env.'
      });
    }
    const paymentId = Number(req.body.payment_record_id);
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    const ok = verifyRazorpaySignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature
    });
    if (!ok) {
      return res.status(400).json({ error: 'Invalid payment gateway signature.' });
    }

    if (isUsingMySQL()) {
      await withTransaction(async (conn) => {
        const [rows] = await conn.query('SELECT * FROM payments WHERE id = ?', [paymentId]);
        if (!rows[0]) throw Object.assign(new Error('Payment record not found.'), { statusCode: 404 });
        await conn.query(
          "UPDATE payments SET gateway_provider = 'razorpay', gateway_order_id = ?, gateway_payment_id = ?, status = 'verified', verified_at = CURRENT_TIMESTAMP WHERE id = ?",
          [razorpay_order_id, razorpay_payment_id, paymentId]
        );
        if (rows[0].booking_id) {
          await conn.query("UPDATE bookings SET payment_status = 'paid' WHERE id = ?", [rows[0].booking_id]);
        }
      });
    }
    return res.json({ status: 'verified', message: 'Payment verified via gateway signature.' });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'Gateway verification failed.' });
  }
});

// Owner/Admin server-side bank/UPI settlement confirmation
router.post('/:id/confirm-settlement', requireAuth, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    let payment = null;
    if (isUsingMySQL()) {
      payment = await withTransaction(async (conn) => {
        const [rows] = await conn.query(
          'SELECT p.*, b.owner_id, b.name AS business_name FROM payments p JOIN businesses b ON b.id = p.business_id WHERE p.id = ?',
          [id]
        );
        if (!rows[0]) throw Object.assign(new Error('Payment not found.'), { statusCode: 404 });
        if (req.user.role !== 'admin' && Number(rows[0].owner_id) !== Number(req.user.id)) {
          throw Object.assign(new Error('Unauthorized.'), { statusCode: 403 });
        }
        await conn.query(
          "UPDATE payments SET status = 'verified', verified_by = ?, verified_at = CURRENT_TIMESTAMP WHERE id = ?",
          [req.user.id, id]
        );
        if (rows[0].booking_id) {
          await conn.query("UPDATE bookings SET payment_status = 'paid' WHERE id = ?", [rows[0].booking_id]);
        }
        return rows[0];
      });
    } else {
      const store = readStore();
      const p = store.payments.find((x) => Number(x.id) === id);
      if (!p) return res.status(404).json({ error: 'Payment not found.' });
      const biz = store.businesses.find((b) => Number(b.id) === Number(p.business_id));
      if (req.user.role !== 'admin' && Number(biz?.owner_id) !== Number(req.user.id)) {
        return res.status(403).json({ error: 'Unauthorized.' });
      }
      p.status = 'verified';
      p.verified_by = Number(req.user.id);
      p.verified_at = new Date().toISOString();
      if (p.booking_id) {
        const bk = store.bookings.find((b) => Number(b.id) === Number(p.booking_id));
        if (bk) bk.payment_status = 'paid';
      }
      writeStore(store);
      payment = { ...p, business_name: biz?.name || 'Business' };
    }

    await notifyUser({
      userId: payment.customer_id,
      type: 'payment_verified',
      title: `Payment Verified (${payment.payment_ref})`,
      message: `Your payment of ₹${Number(payment.amount).toFixed(2)} to ${payment.business_name} has been confirmed.`,
      link: '/customer-dashboard'
    });

    return res.json({ status: 'verified', message: 'Payment settlement verified.' });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'Unable to verify payment.' });
  }
});

router.post('/:id/mark-failed', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const nextStatus = req.body.status === 'cancelled' ? 'cancelled' : 'failed';
    const pool = getPool();
    const [rows] = await pool.query('SELECT * FROM payments WHERE id = ?', [id]);
    if (!rows[0]) return res.status(404).json({ error: 'Payment not found.' });
    if (Number(rows[0].customer_id) !== Number(req.user.id) && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Unauthorized.' });
    }
    await pool.query('UPDATE payments SET status = ? WHERE id = ?', [nextStatus, id]);
    if (rows[0].booking_id) {
      await pool.query("UPDATE bookings SET payment_status = 'failed' WHERE id = ?", [rows[0].booking_id]);
    }
    return res.json({ status: nextStatus, message: `Payment marked as ${nextStatus}.` });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to update payment status.' });
  }
});

module.exports = router;
