const express = require('express');
const { isUsingMySQL, getPool, withTransaction, readStore, writeStore } = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

async function recalcBusinessRating(connOrNull, businessId) {
  if (isUsingMySQL()) {
    const db = connOrNull || getPool();
    const [[agg]] = await db.query(
      "SELECT COUNT(*) AS cnt, COALESCE(AVG(rating), 0) AS avg_r FROM reviews WHERE business_id = ? AND status = 'published'",
      [businessId]
    );
    await db.query('UPDATE businesses SET avg_rating = ?, review_count = ? WHERE id = ?', [
      Number(Number(agg.avg_r || 0).toFixed(2)),
      Number(agg.cnt || 0),
      businessId
    ]);
    return;
  }

  const store = readStore();
  const biz = store.businesses.find((b) => Number(b.id) === Number(businessId));
  if (biz) {
    const active = store.reviews.filter((r) => Number(r.business_id) === Number(businessId) && r.status === 'published');
    biz.review_count = active.length;
    biz.avg_rating =
      active.length > 0 ? Number((active.reduce((s, r) => s + Number(r.rating), 0) / active.length).toFixed(2)) : 0;
    writeStore(store);
  }
}

router.get('/owner/mine', requireAuth, requireRole('owner', 'admin'), async (req, res) => {
  try {
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query(
        `SELECT r.*, b.name AS business_name, u.full_name AS customer_name
         FROM reviews r
         JOIN businesses b ON b.id = r.business_id
         JOIN users u ON u.id = r.customer_id
         WHERE b.owner_id = ? AND r.status = 'published'
         ORDER BY r.created_at DESC`,
        [req.user.id]
      );
      return res.json({ reviews: rows });
    }
    const store = readStore();
    const myBizIds = new Set(store.businesses.filter((b) => Number(b.owner_id) === Number(req.user.id)).map((b) => Number(b.id)));
    const list = store.reviews
      .filter((r) => myBizIds.has(Number(r.business_id)) && r.status === 'published')
      .map((r) => {
        const b = store.businesses.find((x) => Number(x.id) === Number(r.business_id));
        const u = store.users.find((x) => Number(x.id) === Number(r.customer_id));
        return { ...r, business_name: b?.name || 'Business', customer_name: u?.full_name || 'Customer' };
      })
      .reverse();
    return res.json({ reviews: list });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load reviews.' });
  }
});

router.post('/', requireAuth, async (req, res) => {
  try {
    const businessId = Number(req.body.business_id);
    const rating = Number(req.body.rating);
    const comment = String(req.body.comment || '').trim();

    if (!businessId || !Number.isInteger(rating) || rating < 1 || rating > 5 || comment.length < 4) {
      return res.status(400).json({ error: 'Business, rating (1-5 stars), and a short review are required.' });
    }

    if (isUsingMySQL()) {
      const review = await withTransaction(async (conn) => {
        const [bRows] = await conn.query('SELECT id FROM businesses WHERE id = ?', [businessId]);
        if (!bRows[0]) throw Object.assign(new Error('Business not found.'), { statusCode: 404 });

        const [resInsert] = await conn.query(
          'INSERT INTO reviews (business_id, customer_id, rating, comment) VALUES (?, ?, ?, ?)',
          [businessId, req.user.id, rating, comment]
        );
        await recalcBusinessRating(conn, businessId);
        const [rows] = await conn.query(
          `SELECT r.*, u.full_name AS customer_name FROM reviews r JOIN users u ON u.id = r.customer_id WHERE r.id = ?`,
          [resInsert.insertId]
        );
        return rows[0];
      });
      return res.status(201).json({ review });
    }

    const store = readStore();
    if (!store.businesses.some((b) => Number(b.id) === businessId)) {
      return res.status(404).json({ error: 'Business not found.' });
    }
    const review = {
      id: store.counters.reviews++,
      business_id: businessId,
      customer_id: Number(req.user.id),
      rating,
      comment,
      owner_reply: null,
      owner_replied_at: null,
      is_reported: 0,
      report_reason: null,
      reported_by: null,
      status: 'published',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    store.reviews.push(review);
    writeStore(store);
    await recalcBusinessRating(null, businessId);
    return res.status(201).json({ review: { ...review, customer_name: req.user.full_name } });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'Unable to submit review.' });
  }
});

router.put('/:id', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const rating = Number(req.body.rating);
    const comment = String(req.body.comment || '').trim();
    if (!Number.isInteger(rating) || rating < 1 || rating > 5 || comment.length < 4) {
      return res.status(400).json({ error: 'Valid rating (1-5) and comment are required.' });
    }

    if (isUsingMySQL()) {
      const review = await withTransaction(async (conn) => {
        const [rows] = await conn.query('SELECT * FROM reviews WHERE id = ?', [id]);
        if (!rows[0]) throw Object.assign(new Error('Review not found.'), { statusCode: 404 });
        if (Number(rows[0].customer_id) !== Number(req.user.id) && req.user.role !== 'admin') {
          throw Object.assign(new Error('Unauthorized.'), { statusCode: 403 });
        }
        await conn.query('UPDATE reviews SET rating = ?, comment = ? WHERE id = ?', [rating, comment, id]);
        await recalcBusinessRating(conn, rows[0].business_id);
        const [updated] = await conn.query('SELECT * FROM reviews WHERE id = ?', [id]);
        return updated[0];
      });
      return res.json({ review });
    }

    const store = readStore();
    const idx = store.reviews.findIndex((r) => Number(r.id) === id);
    if (idx === -1) return res.status(404).json({ error: 'Review not found.' });
    if (Number(store.reviews[idx].customer_id) !== Number(req.user.id) && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Unauthorized.' });
    }
    store.reviews[idx].rating = rating;
    store.reviews[idx].comment = comment;
    store.reviews[idx].updated_at = new Date().toISOString();
    writeStore(store);
    await recalcBusinessRating(null, store.reviews[idx].business_id);
    return res.json({ review: store.reviews[idx] });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'Unable to update review.' });
  }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isUsingMySQL()) {
      await withTransaction(async (conn) => {
        const [rows] = await conn.query('SELECT * FROM reviews WHERE id = ?', [id]);
        if (!rows[0]) throw Object.assign(new Error('Review not found.'), { statusCode: 404 });
        if (Number(rows[0].customer_id) !== Number(req.user.id) && req.user.role !== 'admin') {
          throw Object.assign(new Error('Unauthorized.'), { statusCode: 403 });
        }
        await conn.query('DELETE FROM reviews WHERE id = ?', [id]);
        await recalcBusinessRating(conn, rows[0].business_id);
      });
      return res.json({ message: 'Review deleted.' });
    }

    const store = readStore();
    const rev = store.reviews.find((r) => Number(r.id) === id);
    if (!rev) return res.status(404).json({ error: 'Review not found.' });
    if (Number(rev.customer_id) !== Number(req.user.id) && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Unauthorized.' });
    }
    store.reviews = store.reviews.filter((r) => Number(r.id) !== id);
    writeStore(store);
    await recalcBusinessRating(null, rev.business_id);
    return res.json({ message: 'Review deleted.' });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'Unable to delete review.' });
  }
});

router.post('/:id/reply', requireAuth, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const reply = String(req.body.reply || '').trim();
    if (reply.length < 2) return res.status(400).json({ error: 'Reply message is required.' });

    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query(
        'SELECT r.id, b.owner_id FROM reviews r JOIN businesses b ON b.id = r.business_id WHERE r.id = ?',
        [id]
      );
      if (!rows[0]) return res.status(404).json({ error: 'Review not found.' });
      if (req.user.role !== 'admin' && Number(rows[0].owner_id) !== Number(req.user.id)) {
        return res.status(403).json({ error: 'Unauthorized.' });
      }
      await pool.query('UPDATE reviews SET owner_reply = ?, owner_replied_at = CURRENT_TIMESTAMP WHERE id = ?', [reply, id]);
      return res.json({ message: 'Reply posted.' });
    }

    const store = readStore();
    const rev = store.reviews.find((r) => Number(r.id) === id);
    if (!rev) return res.status(404).json({ error: 'Review not found.' });
    const biz = store.businesses.find((b) => Number(b.id) === Number(rev.business_id));
    if (req.user.role !== 'admin' && Number(biz?.owner_id) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'Unauthorized.' });
    }
    rev.owner_reply = reply;
    rev.owner_replied_at = new Date().toISOString();
    writeStore(store);
    return res.json({ message: 'Reply posted.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to post reply.' });
  }
});

router.post('/:id/report', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const reason = String(req.body.reason || 'Inappropriate content').trim();
    if (isUsingMySQL()) {
      const pool = getPool();
      await pool.query('UPDATE reviews SET is_reported = 1, report_reason = ?, reported_by = ? WHERE id = ?', [
        reason,
        req.user.id,
        id
      ]);
      return res.json({ message: 'Review reported to administrators.' });
    }
    const store = readStore();
    const rev = store.reviews.find((r) => Number(r.id) === id);
    if (rev) {
      rev.is_reported = 1;
      rev.report_reason = reason;
      rev.reported_by = Number(req.user.id);
      writeStore(store);
    }
    return res.json({ message: 'Review reported to administrators.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to report review.' });
  }
});

module.exports = router;
module.exports.recalcBusinessRating = recalcBusinessRating;
