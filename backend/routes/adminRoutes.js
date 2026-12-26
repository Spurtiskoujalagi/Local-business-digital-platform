const express = require('express');
const bcrypt = require('bcryptjs');
const { isUsingMySQL, getPool, withTransaction, readStore, writeStore } = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { notifyUser } = require('../services/notificationService');
const { recalcBusinessRating } = require('./reviewRoutes');

const router = express.Router();

router.use(requireAuth, requireRole('admin'));

async function logAdminAction(adminId, action, targetType, targetId, details) {
  if (isUsingMySQL()) {
    const pool = getPool();
    await pool.query(
      'INSERT INTO admin_logs (admin_id, action, target_type, target_id, details) VALUES (?, ?, ?, ?, ?)',
      [adminId, action, targetType, targetId, details]
    );
    return;
  }
  const store = readStore();
  store.admin_logs.unshift({
    id: store.counters.admin_logs++,
    admin_id: Number(adminId),
    action,
    target_type: targetType,
    target_id: targetId,
    details,
    created_at: new Date().toISOString()
  });
  writeStore(store);
}

router.get('/overview', async (_req, res) => {
  try {
    if (isUsingMySQL()) {
      const pool = getPool();
      const [[cust]] = await pool.query("SELECT COUNT(*) AS cnt FROM users WHERE role = 'customer'");
      const [[bizAll]] = await pool.query('SELECT COUNT(*) AS cnt FROM businesses');
      const [[bizVer]] = await pool.query('SELECT COUNT(*) AS cnt FROM businesses WHERE is_verified = 1');
      const [[verPend]] = await pool.query("SELECT COUNT(*) AS cnt FROM businesses WHERE verification_status = 'pending'");
      const [[bizRej]] = await pool.query("SELECT COUNT(*) AS cnt FROM businesses WHERE status = 'rejected' OR verification_status = 'rejected'");
      const [[prod]] = await pool.query('SELECT COUNT(*) AS cnt FROM products');
      const [[srv]] = await pool.query('SELECT COUNT(*) AS cnt FROM services');
      const [[bk]] = await pool.query('SELECT COUNT(*) AS cnt FROM bookings');
      const [[cmp]] = await pool.query('SELECT COUNT(*) AS cnt FROM complaints');
      const [[off]] = await pool.query('SELECT COUNT(*) AS cnt FROM offers WHERE is_active = 1');
      const [logs] = await pool.query('SELECT * FROM admin_logs ORDER BY created_at DESC LIMIT 12');
      const [catStats] = await pool.query('SELECT category, COUNT(*) AS count FROM businesses GROUP BY category');
      return res.json({
        stats: {
          total_customers: Number(cust.cnt),
          total_businesses: Number(bizAll.cnt),
          verified_businesses: Number(bizVer.cnt),
          pending_verifications: Number(verPend.cnt),
          rejected_businesses: Number(bizRej.cnt),
          total_products_services: Number(prod.cnt) + Number(srv.cnt),
          total_bookings: Number(bk.cnt),
          total_complaints: Number(cmp.cnt),
          active_offers: Number(off.cnt)
        },
        category_breakdown: catStats,
        recent_logs: logs
      });
    }

    const store = readStore();
    const catMap = new Map();
    for (const b of store.businesses) {
      catMap.set(b.category, (catMap.get(b.category) || 0) + 1);
    }
    return res.json({
      stats: {
        total_customers: store.users.filter((u) => u.role === 'customer').length,
        total_businesses: store.businesses.length,
        verified_businesses: store.businesses.filter((b) => Number(b.is_verified) === 1).length,
        pending_verifications: store.businesses.filter((b) => b.verification_status === 'pending').length,
        rejected_businesses: store.businesses.filter((b) => b.status === 'rejected' || b.verification_status === 'rejected').length,
        total_products_services: store.products.length + store.services.length,
        total_bookings: store.bookings.length,
        total_complaints: store.complaints.length,
        active_offers: store.offers.filter((o) => Number(o.is_active) === 1).length
      },
      category_breakdown: Array.from(catMap.entries()).map(([category, count]) => ({ category, count })),
      recent_logs: store.admin_logs.slice(0, 12)
    });
  } catch (err) {
    console.error('Admin overview error:', err);
    return res.status(500).json({ error: 'Unable to load admin overview.' });
  }
});

// Customers
router.get('/customers', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query(
        "SELECT id, full_name, email, role, phone, city, pincode, status, created_at FROM users WHERE role = 'customer' ORDER BY created_at DESC"
      );
      const filtered = q
        ? rows.filter((u) => [u.full_name, u.email, u.city].filter(Boolean).some((f) => f.toLowerCase().includes(q)))
        : rows;
      return res.json({ customers: filtered });
    }
    const store = readStore();
    let list = store.users
      .filter((u) => u.role === 'customer')
      .map(({ password_hash, ...safe }) => safe)
      .reverse();
    if (q) {
      list = list.filter((u) => [u.full_name, u.email, u.city].filter(Boolean).some((f) => f.toLowerCase().includes(q)));
    }
    return res.json({ customers: list });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load customers.' });
  }
});

router.get('/customers/:id/activity', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      const [uRows] = await pool.query(
        'SELECT id, full_name, email, phone, address, city, pincode, status, created_at FROM users WHERE id = ?',
        [id]
      );
      if (!uRows[0]) return res.status(404).json({ error: 'Customer not found.' });
      const [[bkCnt]] = await pool.query('SELECT COUNT(*) AS cnt FROM bookings WHERE customer_id = ?', [id]);
      const [[rvCnt]] = await pool.query('SELECT COUNT(*) AS cnt FROM reviews WHERE customer_id = ?', [id]);
      const [[cpCnt]] = await pool.query('SELECT COUNT(*) AS cnt FROM complaints WHERE customer_id = ?', [id]);
      const [[fvCnt]] = await pool.query('SELECT COUNT(*) AS cnt FROM favourite_businesses WHERE customer_id = ?', [id]);
      const [recentBookings] = await pool.query(
        'SELECT bk.*, b.name AS business_name FROM bookings bk JOIN businesses b ON b.id = bk.business_id WHERE bk.customer_id = ? ORDER BY bk.created_at DESC LIMIT 5',
        [id]
      );
      return res.json({
        customer: uRows[0],
        counts: {
          bookings: Number(bkCnt.cnt),
          reviews: Number(rvCnt.cnt),
          complaints: Number(cpCnt.cnt),
          favourites: Number(fvCnt.cnt)
        },
        recentBookings
      });
    }
    const store = readStore();
    const u = store.users.find((x) => Number(x.id) === id);
    if (!u) return res.status(404).json({ error: 'Customer not found.' });
    const { password_hash, ...safe } = u;
    const recentBookings = store.bookings
      .filter((bk) => Number(bk.customer_id) === id)
      .slice(-5)
      .reverse()
      .map((bk) => ({
        ...bk,
        business_name: store.businesses.find((b) => Number(b.id) === Number(bk.business_id))?.name || 'Business'
      }));
    return res.json({
      customer: safe,
      counts: {
        bookings: store.bookings.filter((bk) => Number(bk.customer_id) === id).length,
        reviews: store.reviews.filter((r) => Number(r.customer_id) === id).length,
        complaints: store.complaints.filter((c) => Number(c.customer_id) === id).length,
        favourites: store.favourite_businesses.filter((f) => Number(f.customer_id) === id).length
      },
      recentBookings
    });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load customer activity.' });
  }
});

router.put('/customers/:id/status', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const status = req.body.status === 'suspended' ? 'suspended' : 'active';
    if (isUsingMySQL()) {
      const pool = getPool();
      await pool.query("UPDATE users SET status = ? WHERE id = ? AND role != 'admin'", [status, id]);
    } else {
      const store = readStore();
      const u = store.users.find((x) => Number(x.id) === id && x.role !== 'admin');
      if (u) {
        u.status = status;
        writeStore(store);
      }
    }
    await logAdminAction(req.user.id, `customer_${status}`, 'user', id, `Customer account ${status}`);
    return res.json({ message: `Customer account ${status}.` });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to update customer status.' });
  }
});

// Businesses
router.get('/businesses', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    const status = String(req.query.status || '').trim().toLowerCase();
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query('SELECT * FROM businesses ORDER BY created_at DESC');
      let list = rows;
      if (q) list = list.filter((b) => [b.name, b.category, b.location].filter(Boolean).some((f) => f.toLowerCase().includes(q)));
      if (status && status !== 'all') list = list.filter((b) => (b.status || 'active') === status);
      return res.json({ businesses: list });
    }
    const store = readStore();
    let list = [...store.businesses].reverse();
    if (q) list = list.filter((b) => [b.name, b.category, b.location].filter(Boolean).some((f) => f.toLowerCase().includes(q)));
    if (status && status !== 'all') list = list.filter((b) => (b.status || 'active') === status);
    return res.json({ businesses: list });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load businesses.' });
  }
});

router.put('/businesses/:id/status', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const status = ['active', 'pending', 'rejected', 'suspended'].includes(req.body.status) ? req.body.status : 'active';
    let ownerId = null;
    let bizName = '';

    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query('SELECT owner_id, name FROM businesses WHERE id = ?', [id]);
      if (!rows[0]) return res.status(404).json({ error: 'Business not found.' });
      ownerId = rows[0].owner_id;
      bizName = rows[0].name;
      await pool.query('UPDATE businesses SET status = ? WHERE id = ?', [status, id]);
    } else {
      const store = readStore();
      const b = store.businesses.find((x) => Number(x.id) === id);
      if (!b) return res.status(404).json({ error: 'Business not found.' });
      ownerId = b.owner_id;
      bizName = b.name;
      b.status = status;
      writeStore(store);
    }

    await logAdminAction(req.user.id, `business_${status}`, 'business', id, `${bizName} status set to ${status}`);
    if (ownerId) {
      await notifyUser({
        userId: ownerId,
        type: 'business_status',
        title: `Business Status: ${status.toUpperCase()}`,
        message: `Your business "${bizName}" is now ${status}.`,
        link: '/owner-dashboard'
      });
    }
    return res.json({ message: `Business status updated to ${status}.` });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to update business status.' });
  }
});

// Verifications
router.get('/verifications', async (_req, res) => {
  try {
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query(
        `SELECT v.*, b.name AS business_name, b.category AS business_category, u.full_name AS owner_name, u.email AS owner_email
         FROM business_verifications v
         JOIN businesses b ON b.id = v.business_id
         JOIN users u ON u.id = v.owner_id
         ORDER BY v.created_at DESC`
      );
      return res.json({ verifications: rows });
    }
    const store = readStore();
    const list = store.business_verifications
      .map((v) => {
        const b = store.businesses.find((x) => Number(x.id) === Number(v.business_id));
        const u = store.users.find((x) => Number(x.id) === Number(v.owner_id));
        return {
          ...v,
          business_name: b?.name || 'Business',
          business_category: b?.category || '',
          owner_name: u?.full_name || 'Owner',
          owner_email: u?.email || ''
        };
      })
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return res.json({ verifications: list });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load verifications.' });
  }
});

router.put('/verifications/:id/review', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const decision = ['approved', 'rejected', 'resubmission_required'].includes(req.body.status)
      ? req.body.status
      : 'approved';
    const remarks = String(req.body.admin_remarks || '').trim() || null;

    let verif = null;
    let ownerEmail = null;
    let bizName = '';

    if (isUsingMySQL()) {
      await withTransaction(async (conn) => {
        const [rows] = await conn.query('SELECT * FROM business_verifications WHERE id = ?', [id]);
        if (!rows[0]) throw Object.assign(new Error('Verification request not found.'), { statusCode: 404 });
        verif = rows[0];
        await conn.query(
          'UPDATE business_verifications SET status = ?, admin_remarks = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP WHERE id = ?',
          [decision, remarks, req.user.id, id]
        );
        const isVerified = decision === 'approved' ? 1 : 0;
        await conn.query('UPDATE businesses SET verification_status = ?, is_verified = ? WHERE id = ?', [
          decision,
          isVerified,
          verif.business_id
        ]);
        const [bRows] = await conn.query('SELECT name FROM businesses WHERE id = ?', [verif.business_id]);
        const [uRows] = await conn.query('SELECT email FROM users WHERE id = ?', [verif.owner_id]);
        bizName = bRows[0]?.name || 'Business';
        ownerEmail = uRows[0]?.email || null;
      });
    } else {
      const store = readStore();
      verif = store.business_verifications.find((v) => Number(v.id) === id);
      if (!verif) return res.status(404).json({ error: 'Verification request not found.' });
      verif.status = decision;
      verif.admin_remarks = remarks;
      verif.reviewed_by = Number(req.user.id);
      verif.reviewed_at = new Date().toISOString();
      const biz = store.businesses.find((b) => Number(b.id) === Number(verif.business_id));
      if (biz) {
        biz.verification_status = decision;
        biz.is_verified = decision === 'approved' ? 1 : 0;
        bizName = biz.name;
      }
      const owner = store.users.find((u) => Number(u.id) === Number(verif.owner_id));
      ownerEmail = owner?.email || null;
      writeStore(store);
    }

    await logAdminAction(req.user.id, `verification_${decision}`, 'business_verification', id, `${bizName}: ${remarks || decision}`);
    await notifyUser({
      userId: verif.owner_id,
      type: 'verification_update',
      title: `Verification ${decision.replace('_', ' ').toUpperCase()}`,
      message: `${bizName} verification status: ${decision.replace('_', ' ')}.${remarks ? ` Remarks: ${remarks}` : ''}`,
      link: '/owner-dashboard',
      emailTo: ownerEmail
    });

    return res.json({ message: `Verification marked as ${decision}.` });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'Unable to review verification.' });
  }
});

// Complaints
router.get('/complaints', async (_req, res) => {
  try {
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query(
        `SELECT c.*, b.name AS business_name, u.full_name AS customer_name, u.email AS customer_email
         FROM complaints c
         JOIN businesses b ON b.id = c.business_id
         JOIN users u ON u.id = c.customer_id
         ORDER BY c.created_at DESC`
      );
      return res.json({ complaints: rows });
    }
    const store = readStore();
    const list = store.complaints
      .map((c) => {
        const b = store.businesses.find((x) => Number(x.id) === Number(c.business_id));
        const u = store.users.find((x) => Number(x.id) === Number(c.customer_id));
        return {
          ...c,
          business_name: b?.name || 'Business',
          customer_name: u?.full_name || 'Customer',
          customer_email: u?.email || ''
        };
      })
      .reverse();
    return res.json({ complaints: list });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load complaints.' });
  }
});

router.put('/complaints/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const status = ['open', 'in_review', 'resolved', 'closed'].includes(req.body.status) ? req.body.status : 'in_review';
    const adminResponse = String(req.body.admin_response || '').trim() || null;

    let complaint = null;
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query('SELECT * FROM complaints WHERE id = ?', [id]);
      if (!rows[0]) return res.status(404).json({ error: 'Complaint not found.' });
      complaint = rows[0];
      await pool.query('UPDATE complaints SET status = ?, admin_response = ?, assigned_to = ? WHERE id = ?', [
        status,
        adminResponse || complaint.admin_response,
        req.user.id,
        id
      ]);
    } else {
      const store = readStore();
      complaint = store.complaints.find((c) => Number(c.id) === id);
      if (!complaint) return res.status(404).json({ error: 'Complaint not found.' });
      complaint.status = status;
      if (adminResponse) complaint.admin_response = adminResponse;
      complaint.assigned_to = Number(req.user.id);
      complaint.updated_at = new Date().toISOString();
      writeStore(store);
    }

    await logAdminAction(req.user.id, `complaint_${status}`, 'complaint', id, `Ref ${complaint.reference_number}`);
    await notifyUser({
      userId: complaint.customer_id,
      type: 'complaint_update',
      title: `Complaint ${status.replace('_', ' ').toUpperCase()} (${complaint.reference_number})`,
      message: adminResponse || `Your complaint ${complaint.reference_number} status is now ${status}.`,
      link: '/customer-dashboard'
    });

    return res.json({ message: 'Complaint updated.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to update complaint.' });
  }
});

// Reviews Moderation
router.get('/reviews', async (_req, res) => {
  try {
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query(
        `SELECT r.*, b.name AS business_name, u.full_name AS customer_name
         FROM reviews r
         JOIN businesses b ON b.id = r.business_id
         JOIN users u ON u.id = r.customer_id
         ORDER BY r.is_reported DESC, r.created_at DESC`
      );
      return res.json({ reviews: rows });
    }
    const store = readStore();
    const list = store.reviews
      .map((r) => {
        const b = store.businesses.find((x) => Number(x.id) === Number(r.business_id));
        const u = store.users.find((x) => Number(x.id) === Number(r.customer_id));
        return { ...r, business_name: b?.name || 'Business', customer_name: u?.full_name || 'Customer' };
      })
      .sort((a, b) => Number(b.is_reported) - Number(a.is_reported));
    return res.json({ reviews: list });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load reviews.' });
  }
});

router.put('/reviews/:id/moderate', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const action = req.body.action; // 'remove' | 'restore' | 'dismiss_report'
    if (isUsingMySQL()) {
      await withTransaction(async (conn) => {
        const [rows] = await conn.query('SELECT * FROM reviews WHERE id = ?', [id]);
        if (!rows[0]) throw Object.assign(new Error('Review not found.'), { statusCode: 404 });
        if (action === 'remove') {
          await conn.query("UPDATE reviews SET status = 'removed', is_reported = 0 WHERE id = ?", [id]);
        } else if (action === 'restore') {
          await conn.query("UPDATE reviews SET status = 'published', is_reported = 0 WHERE id = ?", [id]);
        } else {
          await conn.query('UPDATE reviews SET is_reported = 0, report_reason = NULL WHERE id = ?', [id]);
        }
        await recalcBusinessRating(conn, rows[0].business_id);
      });
    } else {
      const store = readStore();
      const rev = store.reviews.find((r) => Number(r.id) === id);
      if (!rev) return res.status(404).json({ error: 'Review not found.' });
      if (action === 'remove') {
        rev.status = 'removed';
        rev.is_reported = 0;
      } else if (action === 'restore') {
        rev.status = 'published';
        rev.is_reported = 0;
      } else {
        rev.is_reported = 0;
        rev.report_reason = null;
      }
      writeStore(store);
      await recalcBusinessRating(null, rev.business_id);
    }

    await logAdminAction(req.user.id, `review_${action}`, 'review', id, `Moderated review #${id}`);
    return res.json({ message: 'Review moderation applied.' });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'Unable to moderate review.' });
  }
});

// Offers Moderation
router.get('/offers', async (_req, res) => {
  try {
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query(
        'SELECT o.*, b.name AS business_name FROM offers o JOIN businesses b ON b.id = o.business_id ORDER BY o.is_reported DESC, o.created_at DESC'
      );
      return res.json({ offers: rows });
    }
    const store = readStore();
    const list = store.offers
      .map((o) => ({
        ...o,
        business_name: store.businesses.find((b) => Number(b.id) === Number(o.business_id))?.name || 'Business'
      }))
      .sort((a, b) => Number(b.is_reported || 0) - Number(a.is_reported || 0));
    return res.json({ offers: list });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load offers.' });
  }
});

router.delete('/offers/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      await pool.query('DELETE FROM offers WHERE id = ?', [id]);
    } else {
      const store = readStore();
      store.offers = store.offers.filter((o) => Number(o.id) !== id);
      writeStore(store);
    }
    await logAdminAction(req.user.id, 'offer_removed', 'offer', id, `Removed offer #${id}`);
    return res.json({ message: 'Offer removed.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to remove offer.' });
  }
});

// Categories CRUD
router.post('/categories', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const description = String(req.body.description || '').trim() || null;
    if (name.length < 2) return res.status(400).json({ error: 'Category name is required.' });
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

    if (isUsingMySQL()) {
      const pool = getPool();
      const [resInsert] = await pool.query(
        'INSERT INTO business_categories (name, slug, description) VALUES (?, ?, ?)',
        [name, slug, description]
      );
      const [rows] = await pool.query('SELECT * FROM business_categories WHERE id = ?', [resInsert.insertId]);
      await logAdminAction(req.user.id, 'category_created', 'category', resInsert.insertId, name);
      return res.status(201).json({ category: rows[0] });
    }

    const store = readStore();
    if (store.business_categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      return res.status(409).json({ error: 'Category already exists.' });
    }
    const cat = { id: store.counters.business_categories++, name, slug, description, created_at: new Date().toISOString() };
    store.business_categories.push(cat);
    writeStore(store);
    await logAdminAction(req.user.id, 'category_created', 'category', cat.id, name);
    return res.status(201).json({ category: cat });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to create category.' });
  }
});

router.put('/categories/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const name = String(req.body.name || '').trim();
    const description = String(req.body.description || '').trim() || null;
    if (name.length < 2) return res.status(400).json({ error: 'Category name is required.' });
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

    if (isUsingMySQL()) {
      const pool = getPool();
      const [old] = await pool.query('SELECT name FROM business_categories WHERE id = ?', [id]);
      if (!old[0]) return res.status(404).json({ error: 'Category not found.' });
      await pool.query('UPDATE business_categories SET name = ?, slug = ?, description = ? WHERE id = ?', [
        name,
        slug,
        description,
        id
      ]);
      await pool.query('UPDATE businesses SET category = ? WHERE category = ?', [name, old[0].name]);
      return res.json({ message: 'Category updated.' });
    }

    const store = readStore();
    const cat = store.business_categories.find((c) => Number(c.id) === id);
    if (!cat) return res.status(404).json({ error: 'Category not found.' });
    const oldName = cat.name;
    cat.name = name;
    cat.slug = slug;
    cat.description = description;
    store.businesses.forEach((b) => {
      if (b.category === oldName) b.category = name;
    });
    writeStore(store);
    return res.json({ message: 'Category updated.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to update category.' });
  }
});

router.delete('/categories/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      const [catRows] = await pool.query('SELECT name FROM business_categories WHERE id = ?', [id]);
      if (!catRows[0]) return res.status(404).json({ error: 'Category not found.' });
      const [[used]] = await pool.query('SELECT COUNT(*) AS cnt FROM businesses WHERE category = ?', [catRows[0].name]);
      if (Number(used.cnt) > 0) {
        return res.status(400).json({ error: 'Cannot delete a category currently used by businesses.' });
      }
      await pool.query('DELETE FROM business_categories WHERE id = ?', [id]);
      return res.json({ message: 'Category deleted.' });
    }

    const store = readStore();
    const cat = store.business_categories.find((c) => Number(c.id) === id);
    if (!cat) return res.status(404).json({ error: 'Category not found.' });
    if (store.businesses.some((b) => b.category === cat.name)) {
      return res.status(400).json({ error: 'Cannot delete a category currently used by businesses.' });
    }
    store.business_categories = store.business_categories.filter((c) => Number(c.id) !== id);
    writeStore(store);
    return res.json({ message: 'Category deleted.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to delete category.' });
  }
});

// Reports & Settings & Admins
router.get('/reports', async (_req, res) => {
  try {
    if (isUsingMySQL()) {
      const pool = getPool();
      const [bookingsByStatus] = await pool.query('SELECT status, COUNT(*) AS count FROM bookings GROUP BY status');
      const [complaintsByStatus] = await pool.query('SELECT status, COUNT(*) AS count FROM complaints GROUP BY status');
      const [verificationsByStatus] = await pool.query(
        'SELECT verification_status AS status, COUNT(*) AS count FROM businesses GROUP BY verification_status'
      );
      const [topRated] = await pool.query(
        'SELECT id, name, category, avg_rating, review_count, view_count FROM businesses ORDER BY avg_rating DESC, review_count DESC LIMIT 5'
      );
      return res.json({ bookingsByStatus, complaintsByStatus, verificationsByStatus, topRated });
    }
    const store = readStore();
    const countBy = (arr, key) => {
      const m = new Map();
      for (const item of arr) m.set(item[key] || 'unknown', (m.get(item[key] || 'unknown') || 0) + 1);
      return Array.from(m.entries()).map(([status, count]) => ({ status, count }));
    };
    const topRated = [...store.businesses]
      .sort((a, b) => Number(b.avg_rating || 0) - Number(a.avg_rating || 0))
      .slice(0, 5)
      .map((b) => ({ id: b.id, name: b.name, category: b.category, avg_rating: b.avg_rating, review_count: b.review_count, view_count: b.view_count }));

    return res.json({
      bookingsByStatus: countBy(store.bookings, 'status'),
      complaintsByStatus: countBy(store.complaints, 'status'),
      verificationsByStatus: countBy(store.businesses, 'verification_status'),
      topRated
    });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to generate reports.' });
  }
});

router.get('/settings', async (_req, res) => {
  try {
    if (isUsingMySQL()) {
      const pool = getPool();
      const [settings] = await pool.query('SELECT * FROM platform_settings');
      const [admins] = await pool.query("SELECT id, full_name, email, status, created_at FROM users WHERE role = 'admin'");
      const [logs] = await pool.query('SELECT * FROM admin_logs ORDER BY created_at DESC LIMIT 30');
      return res.json({ settings, admins, logs });
    }
    const store = readStore();
    const admins = store.users.filter((u) => u.role === 'admin').map(({ password_hash, ...safe }) => safe);
    return res.json({ settings: store.platform_settings, admins, logs: store.admin_logs.slice(0, 30) });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load settings.' });
  }
});

router.put('/settings', async (req, res) => {
  try {
    const updates = req.body.settings || {};
    if (isUsingMySQL()) {
      const pool = getPool();
      for (const [k, v] of Object.entries(updates)) {
        await pool.query(
          'INSERT INTO platform_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)',
          [String(k), String(v)]
        );
      }
    } else {
      const store = readStore();
      for (const [k, v] of Object.entries(updates)) {
        const idx = store.platform_settings.findIndex((s) => s.setting_key === k);
        if (idx >= 0) store.platform_settings[idx].setting_value = String(v);
        else store.platform_settings.push({ setting_key: String(k), setting_value: String(v), updated_at: new Date().toISOString() });
      }
      writeStore(store);
    }
    await logAdminAction(req.user.id, 'settings_updated', 'platform_settings', null, JSON.stringify(updates));
    return res.json({ message: 'Platform settings saved.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to update settings.' });
  }
});

router.post('/admins', async (req, res) => {
  try {
    const fullName = String(req.body.full_name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (fullName.length < 2 || !email.includes('@') || password.length < 6) {
      return res.status(400).json({ error: 'Valid name, email, and password (min 6 chars) are required.' });
    }
    const hash = await bcrypt.hash(password, 10);

    if (isUsingMySQL()) {
      const pool = getPool();
      const [exists] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
      if (exists.length > 0) return res.status(409).json({ error: 'Email already exists.' });
      await pool.query("INSERT INTO users (full_name, email, password_hash, role, status) VALUES (?, ?, ?, 'admin', 'active')", [
        fullName,
        email,
        hash
      ]);
    } else {
      const store = readStore();
      if (store.users.some((u) => u.email === email)) return res.status(409).json({ error: 'Email already exists.' });
      store.users.push({
        id: store.counters.users++,
        full_name: fullName,
        email,
        password_hash: hash,
        role: 'admin',
        status: 'active',
        created_at: new Date().toISOString()
      });
      writeStore(store);
    }
    await logAdminAction(req.user.id, 'admin_created', 'user', null, email);
    return res.status(201).json({ message: 'Administrator account created.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to create administrator.' });
  }
});

// Business Owners Management
router.get('/owners', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query(
        `SELECT u.id, u.full_name, u.email, u.phone, u.city, u.status, u.created_at,
          COUNT(b.id) AS business_count,
          SUM(CASE WHEN b.is_verified = 1 THEN 1 ELSE 0 END) AS verified_count
         FROM users u
         LEFT JOIN businesses b ON b.owner_id = u.id
         WHERE u.role = 'owner'
         GROUP BY u.id
         ORDER BY u.created_at DESC`
      );
      const filtered = q
        ? rows.filter((o) => [o.full_name, o.email, o.city].filter(Boolean).some((f) => f.toLowerCase().includes(q)))
        : rows;
      return res.json({ owners: filtered });
    }
    const store = readStore();
    let list = store.users
      .filter((u) => u.role === 'owner')
      .map(({ password_hash, ...safe }) => {
        const owned = store.businesses.filter((b) => Number(b.owner_id) === Number(safe.id));
        return {
          ...safe,
          business_count: owned.length,
          verified_count: owned.filter((b) => Number(b.is_verified) === 1).length
        };
      })
      .reverse();
    if (q) list = list.filter((o) => [o.full_name, o.email, o.city].filter(Boolean).some((f) => f.toLowerCase().includes(q)));
    return res.json({ owners: list });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load business owners.' });
  }
});

router.put('/owners/:id/status', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const status = req.body.status === 'suspended' ? 'suspended' : 'active';
    if (isUsingMySQL()) {
      const pool = getPool();
      await pool.query("UPDATE users SET status = ? WHERE id = ? AND role = 'owner'", [status, id]);
    } else {
      const store = readStore();
      const u = store.users.find((x) => Number(x.id) === id && x.role === 'owner');
      if (u) {
        u.status = status;
        writeStore(store);
      }
    }
    await logAdminAction(req.user.id, `owner_${status}`, 'user', id, `Business owner account ${status}`);
    return res.json({ message: `Owner account ${status}.` });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to update owner status.' });
  }
});

// Product & Service Moderation
router.get('/catalog', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    if (isUsingMySQL()) {
      const pool = getPool();
      const [products] = await pool.query(
        'SELECT p.*, b.name AS business_name FROM products p JOIN businesses b ON b.id = p.business_id ORDER BY p.created_at DESC'
      );
      const [services] = await pool.query(
        'SELECT s.*, b.name AS business_name FROM services s JOIN businesses b ON b.id = s.business_id ORDER BY s.created_at DESC'
      );
      const filterFn = (item) =>
        !q || [item.name, item.category, item.business_name].filter(Boolean).some((f) => f.toLowerCase().includes(q));
      return res.json({ products: products.filter(filterFn), services: services.filter(filterFn) });
    }
    const store = readStore();
    const withBiz = (arr) =>
      arr
        .map((x) => ({
          ...x,
          business_name: store.businesses.find((b) => Number(b.id) === Number(x.business_id))?.name || 'Business'
        }))
        .filter((x) => !q || [x.name, x.category, x.business_name].filter(Boolean).some((f) => f.toLowerCase().includes(q)))
        .reverse();
    return res.json({ products: withBiz(store.products), services: withBiz(store.services) });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load catalog items.' });
  }
});

router.put('/products/:id/toggle', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      await pool.query('UPDATE products SET is_available = IF(is_available = 1, 0, 1) WHERE id = ?', [id]);
    } else {
      const store = readStore();
      const p = store.products.find((x) => Number(x.id) === id);
      if (p) {
        p.is_available = Number(p.is_available) === 1 ? 0 : 1;
        writeStore(store);
      }
    }
    await logAdminAction(req.user.id, 'product_toggled', 'product', id, `Toggled availability for product #${id}`);
    return res.json({ message: 'Product availability updated.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to update product.' });
  }
});

router.delete('/products/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      await pool.query('DELETE FROM products WHERE id = ?', [id]);
    } else {
      const store = readStore();
      store.products = store.products.filter((x) => Number(x.id) !== id);
      writeStore(store);
    }
    await logAdminAction(req.user.id, 'product_removed', 'product', id, `Removed product #${id}`);
    return res.json({ message: 'Product removed.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to delete product.' });
  }
});

router.put('/services/:id/toggle', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      await pool.query('UPDATE services SET is_available = IF(is_available = 1, 0, 1) WHERE id = ?', [id]);
    } else {
      const store = readStore();
      const s = store.services.find((x) => Number(x.id) === id);
      if (s) {
        s.is_available = Number(s.is_available) === 1 ? 0 : 1;
        writeStore(store);
      }
    }
    await logAdminAction(req.user.id, 'service_toggled', 'service', id, `Toggled availability for service #${id}`);
    return res.json({ message: 'Service availability updated.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to update service.' });
  }
});

router.delete('/services/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      await pool.query('DELETE FROM services WHERE id = ?', [id]);
    } else {
      const store = readStore();
      store.services = store.services.filter((x) => Number(x.id) !== id);
      writeStore(store);
    }
    await logAdminAction(req.user.id, 'service_removed', 'service', id, `Removed service #${id}`);
    return res.json({ message: 'Service removed.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to delete service.' });
  }
});

// Payment Monitoring
router.get('/payments', async (req, res) => {
  try {
    const status = String(req.query.status || '').trim();
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query(
        `SELECT p.*, b.name AS business_name, u.full_name AS customer_name, u.email AS customer_email
         FROM payments p
         JOIN businesses b ON b.id = p.business_id
         JOIN users u ON u.id = p.customer_id
         ORDER BY p.created_at DESC`
      );
      const filtered = status && status !== 'all' ? rows.filter((p) => p.status === status) : rows;
      const verifiedTotal = rows
        .filter((p) => p.status === 'verified')
        .reduce((sum, p) => sum + Number(p.amount || 0), 0);
      return res.json({
        payments: filtered,
        summary: {
          total_transactions: rows.length,
          verified_count: rows.filter((p) => p.status === 'verified').length,
          pending_count: rows.filter((p) => p.status === 'pending_provider_verification' || p.status === 'created').length,
          verified_volume: Number(verifiedTotal.toFixed(2))
        }
      });
    }
    const store = readStore();
    const all = store.payments
      .map((p) => ({
        ...p,
        business_name: store.businesses.find((b) => Number(b.id) === Number(p.business_id))?.name || 'Business',
        customer_name: store.users.find((u) => Number(u.id) === Number(p.customer_id))?.full_name || 'Customer'
      }))
      .reverse();
    const filtered = status && status !== 'all' ? all.filter((p) => p.status === status) : all;
    const verifiedTotal = all.filter((p) => p.status === 'verified').reduce((sum, p) => sum + Number(p.amount || 0), 0);
    return res.json({
      payments: filtered,
      summary: {
        total_transactions: all.length,
        verified_count: all.filter((p) => p.status === 'verified').length,
        pending_count: all.filter((p) => p.status === 'pending_provider_verification' || p.status === 'created').length,
        verified_volume: Number(verifiedTotal.toFixed(2))
      }
    });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load payment records.' });
  }
});

// Admin Localities CRUD
router.get('/localities', async (_req, res) => {
  try {
    const pool = getPool();
    const [rows] = await pool.query('SELECT * FROM localities ORDER BY name ASC');
    return res.json({ localities: rows });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load localities.' });
  }
});

router.post('/localities', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const pincode = String(req.body.pincode || '').trim();
    const latitude = Number(req.body.latitude);
    const longitude = Number(req.body.longitude);
    if (name.length < 2 || !pincode || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return res.status(400).json({ error: 'Locality name, pincode, latitude, and longitude are required.' });
    }
    const pool = getPool();
    const [resInsert] = await pool.query(
      "INSERT INTO localities (name, city, state, pincode, latitude, longitude) VALUES (?, 'Mangalore', 'Karnataka', ?, ?, ?)",
      [name, pincode, latitude, longitude]
    );
    const [rows] = await pool.query('SELECT * FROM localities WHERE id = ?', [resInsert.insertId]);
    await logAdminAction(req.user.id, 'locality_created', 'locality', resInsert.insertId, `${name} (${pincode})`);
    return res.status(201).json({ locality: rows[0] });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Locality already exists.' });
    return res.status(500).json({ error: 'Unable to create locality.' });
  }
});

router.put('/localities/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const pool = getPool();
    const [existing] = await pool.query('SELECT * FROM localities WHERE id = ?', [id]);
    if (!existing[0]) return res.status(404).json({ error: 'Locality not found.' });
    const l = existing[0];
    await pool.query(
      'UPDATE localities SET name = ?, pincode = ?, latitude = ?, longitude = ?, is_active = ? WHERE id = ?',
      [
        String(req.body.name || l.name).trim(),
        String(req.body.pincode || l.pincode).trim(),
        req.body.latitude !== undefined ? Number(req.body.latitude) : l.latitude,
        req.body.longitude !== undefined ? Number(req.body.longitude) : l.longitude,
        req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : l.is_active,
        id
      ]
    );
    await logAdminAction(req.user.id, 'locality_updated', 'locality', id, req.body.name || l.name);
    return res.json({ message: 'Locality updated.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to update locality.' });
  }
});

router.delete('/localities/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const pool = getPool();
    await pool.query('DELETE FROM localities WHERE id = ?', [id]);
    await logAdminAction(req.user.id, 'locality_deleted', 'locality', id, `Deleted locality #${id}`);
    return res.json({ message: 'Locality deleted.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to delete locality.' });
  }
});

// Admin Bookings Monitoring
router.get('/bookings', async (req, res) => {
  try {
    const status = String(req.query.status || '').trim();
    const pool = getPool();
    const [rows] = await pool.query(
      `SELECT bk.*, b.name AS business_name, u.full_name AS customer_name, u.email AS customer_email
       FROM bookings bk
       JOIN businesses b ON b.id = bk.business_id
       JOIN users u ON u.id = bk.customer_id
       ORDER BY bk.created_at DESC`
    );
    const filtered = status && status !== 'all' ? rows.filter((b) => b.status === status) : rows;
    return res.json({ bookings: filtered });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load bookings.' });
  }
});

module.exports = router;
