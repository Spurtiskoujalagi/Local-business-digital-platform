const express = require('express');
const { getPool } = require('../config/db');
const { optionalAuth, requireAuth, requireRole } = require('../middleware/auth');
const { notifyUser } = require('../services/notificationService');

const router = express.Router();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.get('/', requireAuth, async (req, res) => {
  try {
    const scope = req.query.scope === 'owner' ? 'owner' : 'customer';
    const pool = getPool();

    if (scope === 'owner' && (req.user.role === 'owner' || req.user.role === 'admin')) {
      const [rows] = await pool.query(
        `SELECT e.*, b.name AS business_name
         FROM enquiries e
         JOIN businesses b ON b.id = e.business_id
         WHERE b.owner_id = ?
         ORDER BY e.created_at DESC`,
        [req.user.id]
      );
      return res.json({ enquiries: rows });
    }

    const [rows] = await pool.query(
      `SELECT e.*, b.name AS business_name, b.location AS business_location
       FROM enquiries e
       JOIN businesses b ON b.id = e.business_id
       WHERE e.customer_id = ? OR e.customer_email = ?
       ORDER BY e.created_at DESC`,
      [req.user.id, req.user.email]
    );
    return res.json({ enquiries: rows });
  } catch (err) {
    console.error('List enquiries error:', err);
    return res.status(500).json({ error: 'Unable to load enquiries.' });
  }
});

router.post('/', optionalAuth, async (req, res) => {
  try {
    const businessId = Number(req.body.business_id);
    const customerName = String(req.body.customer_name || req.user?.full_name || '').trim();
    const customerEmail = String(req.body.customer_email || req.user?.email || '').trim().toLowerCase();
    const customerPhone = String(req.body.customer_phone || req.user?.phone || '').trim() || null;
    const subject = String(req.body.subject || '').trim();
    const message = String(req.body.message || '').trim();

    if (!businessId || customerName.length < 2 || !EMAIL_REGEX.test(customerEmail) || subject.length < 3 || message.length < 5) {
      return res.status(400).json({ error: 'Please fill in your name, valid email, subject, and enquiry message.' });
    }

    const pool = getPool();
    const [bRows] = await pool.query('SELECT id, name, owner_id, email FROM businesses WHERE id = ?', [businessId]);
    const business = bRows[0];
    if (!business) return res.status(404).json({ error: 'Business not found.' });

    const [resInsert] = await pool.query(
      `INSERT INTO enquiries (business_id, customer_id, customer_name, customer_email, customer_phone, subject, message)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [businessId, req.user?.id || null, customerName, customerEmail, customerPhone, subject, message]
    );
    const [rows] = await pool.query('SELECT * FROM enquiries WHERE id = ?', [resInsert.insertId]);

    if (business.owner_id) {
      const [uRows] = await pool.query('SELECT email FROM users WHERE id = ?', [business.owner_id]);
      await notifyUser({
        userId: business.owner_id,
        type: 'new_enquiry',
        title: `New Enquiry for ${business.name}`,
        message: `${customerName} asked: "${subject}"`,
        link: '/owner-dashboard',
        emailTo: uRows[0]?.email || business.email || null
      });
    }

    return res.status(201).json({ enquiry: rows[0] });
  } catch (err) {
    console.error('Create enquiry error:', err);
    return res.status(500).json({ error: 'Unable to send enquiry.' });
  }
});

router.post('/:id/reply', requireAuth, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const reply = String(req.body.reply || '').trim();
    if (reply.length < 2) {
      return res.status(400).json({ error: 'Reply message is required.' });
    }

    const pool = getPool();
    const [rows] = await pool.query(
      'SELECT e.*, b.owner_id, b.name AS business_name FROM enquiries e JOIN businesses b ON b.id = e.business_id WHERE e.id = ?',
      [id]
    );
    const enq = rows[0];
    if (!enq) return res.status(404).json({ error: 'Enquiry not found.' });
    if (req.user.role !== 'admin' && Number(enq.owner_id) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'Unauthorized to reply to this enquiry.' });
    }

    await pool.query("UPDATE enquiries SET owner_reply = ?, replied_at = CURRENT_TIMESTAMP, status = 'replied' WHERE id = ?", [
      reply,
      id
    ]);

    if (enq.customer_id) {
      await notifyUser({
        userId: enq.customer_id,
        type: 'enquiry_reply',
        title: `${enq.business_name} replied to your enquiry`,
        message: reply,
        link: '/customer-dashboard?tab=enquiries',
        emailTo: enq.customer_email
      });
    }

    return res.json({ message: 'Reply sent successfully.' });
  } catch (err) {
    console.error('Reply enquiry error:', err);
    return res.status(500).json({ error: 'Unable to send reply.' });
  }
});

module.exports = router;
