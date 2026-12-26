const express = require('express');
const crypto = require('crypto');
const { isUsingMySQL, getPool, readStore, writeStore } = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth');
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
          `SELECT c.*, b.name AS business_name, u.full_name AS customer_name
           FROM complaints c
           JOIN businesses b ON b.id = c.business_id
           JOIN users u ON u.id = c.customer_id
           WHERE b.owner_id = ?
           ORDER BY c.created_at DESC`,
          [uid]
        );
        return res.json({ complaints: rows });
      }
      const [rows] = await pool.query(
        `SELECT c.*, b.name AS business_name
         FROM complaints c JOIN businesses b ON b.id = c.business_id
         WHERE c.customer_id = ? ORDER BY c.created_at DESC`,
        [uid]
      );
      return res.json({ complaints: rows });
    }

    const store = readStore();
    if (scope === 'owner' && (req.user.role === 'owner' || req.user.role === 'admin')) {
      const myBizIds = new Set(store.businesses.filter((b) => Number(b.owner_id) === uid).map((b) => Number(b.id)));
      const list = store.complaints
        .filter((c) => myBizIds.has(Number(c.business_id)))
        .map((c) => {
          const b = store.businesses.find((x) => Number(x.id) === Number(c.business_id));
          const u = store.users.find((x) => Number(x.id) === Number(c.customer_id));
          return { ...c, business_name: b?.name || 'Business', customer_name: u?.full_name || 'Customer' };
        })
        .reverse();
      return res.json({ complaints: list });
    }

    const list = store.complaints
      .filter((c) => Number(c.customer_id) === uid)
      .map((c) => {
        const b = store.businesses.find((x) => Number(x.id) === Number(c.business_id));
        return { ...c, business_name: b?.name || 'Business' };
      })
      .reverse();
    return res.json({ complaints: list });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load complaints.' });
  }
});

router.post('/', requireAuth, async (req, res) => {
  try {
    const businessId = Number(req.body.business_id);
    const subject = String(req.body.subject || '').trim();
    const description = String(req.body.description || '').trim();
    const imageUrl = String(req.body.image_url || '').trim() || null;

    if (!businessId || subject.length < 3 || description.length < 10) {
      return res.status(400).json({ error: 'Business, subject, and detailed description (min 10 chars) are required.' });
    }

    const ref = `CMP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    let complaint = null;
    let business = null;

    if (isUsingMySQL()) {
      const pool = getPool();
      const [bRows] = await pool.query('SELECT id, name, owner_id FROM businesses WHERE id = ?', [businessId]);
      business = bRows[0];
      if (!business) return res.status(404).json({ error: 'Business not found.' });

      const [resInsert] = await pool.query(
        'INSERT INTO complaints (reference_number, customer_id, business_id, subject, description, image_url) VALUES (?, ?, ?, ?, ?, ?)',
        [ref, req.user.id, businessId, subject, description, imageUrl]
      );
      const [rows] = await pool.query('SELECT * FROM complaints WHERE id = ?', [resInsert.insertId]);
      complaint = rows[0];
    } else {
      const store = readStore();
      business = store.businesses.find((b) => Number(b.id) === businessId);
      if (!business) return res.status(404).json({ error: 'Business not found.' });
      complaint = {
        id: store.counters.complaints++,
        reference_number: ref,
        customer_id: Number(req.user.id),
        business_id: businessId,
        subject,
        description,
        image_url: imageUrl,
        status: 'open',
        owner_response: null,
        admin_response: null,
        assigned_to: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      store.complaints.push(complaint);
      writeStore(store);
    }

    await notifyUser({
      userId: req.user.id,
      type: 'complaint_created',
      title: `Complaint Submitted (${ref})`,
      message: `Your complaint regarding ${business.name} has been logged with reference ${ref}.`,
      link: '/customer-dashboard',
      emailTo: req.user.email
    });

    if (business.owner_id) {
      await notifyUser({
        userId: business.owner_id,
        type: 'new_complaint',
        title: `New Customer Complaint (${ref})`,
        message: `${req.user.full_name} filed a complaint for ${business.name}: ${subject}`,
        link: '/owner-dashboard'
      });
    }

    return res.status(201).json({ complaint });
  } catch (err) {
    console.error('Create complaint error:', err);
    return res.status(500).json({ error: 'Unable to submit complaint.' });
  }
});

router.post('/:id/respond', requireAuth, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const responseText = String(req.body.response || '').trim();
    if (responseText.length < 3) return res.status(400).json({ error: 'Response text is required.' });

    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query(
        'SELECT c.*, b.owner_id, b.name AS business_name FROM complaints c JOIN businesses b ON b.id = c.business_id WHERE c.id = ?',
        [id]
      );
      if (!rows[0]) return res.status(404).json({ error: 'Complaint not found.' });
      if (req.user.role !== 'admin' && Number(rows[0].owner_id) !== Number(req.user.id)) {
        return res.status(403).json({ error: 'Unauthorized.' });
      }
      await pool.query('UPDATE complaints SET owner_response = ?, status = IF(status = "open", "in_review", status) WHERE id = ?', [
        responseText,
        id
      ]);
      await notifyUser({
        userId: rows[0].customer_id,
        type: 'complaint_update',
        title: `Business Responded (${rows[0].reference_number})`,
        message: `${rows[0].business_name} replied to your complaint: ${responseText}`,
        link: '/customer-dashboard'
      });
      return res.json({ message: 'Response saved.' });
    }

    const store = readStore();
    const cmp = store.complaints.find((c) => Number(c.id) === id);
    if (!cmp) return res.status(404).json({ error: 'Complaint not found.' });
    const biz = store.businesses.find((b) => Number(b.id) === Number(cmp.business_id));
    if (req.user.role !== 'admin' && Number(biz?.owner_id) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'Unauthorized.' });
    }
    cmp.owner_response = responseText;
    if (cmp.status === 'open') cmp.status = 'in_review';
    cmp.updated_at = new Date().toISOString();
    writeStore(store);

    await notifyUser({
      userId: cmp.customer_id,
      type: 'complaint_update',
      title: `Business Responded (${cmp.reference_number})`,
      message: `${biz?.name || 'Business'} replied to your complaint: ${responseText}`,
      link: '/customer-dashboard'
    });
    return res.json({ message: 'Response saved.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to submit response.' });
  }
});

module.exports = router;
