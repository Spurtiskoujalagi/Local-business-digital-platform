const express = require('express');
const { isUsingMySQL, getPool, readStore, writeStore } = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { notifyUser } = require('../services/notificationService');

const router = express.Router();

async function assertOwnsBusiness(user, businessId) {
  if (isUsingMySQL()) {
    const pool = getPool();
    const [rows] = await pool.query('SELECT id, name, owner_id FROM businesses WHERE id = ?', [businessId]);
    if (!rows[0]) return { error: 'Business not found.', status: 404 };
    if (user.role !== 'admin' && Number(rows[0].owner_id) !== Number(user.id)) {
      return { error: 'Unauthorized.', status: 403 };
    }
    return { business: rows[0] };
  }
  const store = readStore();
  const biz = store.businesses.find((b) => Number(b.id) === Number(businessId));
  if (!biz) return { error: 'Business not found.', status: 404 };
  if (user.role !== 'admin' && Number(biz.owner_id) !== Number(user.id)) {
    return { error: 'Unauthorized.', status: 403 };
  }
  return { business: biz };
}

// ---------------- PRODUCTS ----------------
router.get('/products', async (req, res) => {
  try {
    const businessId = req.query.business_id ? Number(req.query.business_id) : null;
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = businessId
        ? await pool.query('SELECT * FROM products WHERE business_id = ? ORDER BY id DESC', [businessId])
        : await pool.query('SELECT * FROM products ORDER BY id DESC');
      return res.json({ products: rows });
    }
    const store = readStore();
    const list = businessId
      ? store.products.filter((p) => Number(p.business_id) === businessId)
      : store.products;
    return res.json({ products: [...list].reverse() });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load products.' });
  }
});

router.post('/products', requireAuth, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const businessId = Number(req.body.business_id);
    const name = String(req.body.name || '').trim();
    const category = String(req.body.category || '').trim() || 'General';
    const description = String(req.body.description || '').trim();
    const price = Number(req.body.price || 0);
    const imageUrl = String(req.body.image_url || '').trim() || null;
    const isAvailable = req.body.is_available === false || req.body.is_available === 0 ? 0 : 1;

    if (!businessId || name.length < 2 || price < 0) {
      return res.status(400).json({ error: 'Business, product name, and valid price are required.' });
    }

    const check = await assertOwnsBusiness(req.user, businessId);
    if (check.error) return res.status(check.status).json({ error: check.error });

    if (isUsingMySQL()) {
      const pool = getPool();
      const [resInsert] = await pool.query(
        'INSERT INTO products (business_id, name, category, description, price, image_url, is_available) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [businessId, name, category, description, price, imageUrl, isAvailable]
      );
      const [rows] = await pool.query('SELECT * FROM products WHERE id = ?', [resInsert.insertId]);
      return res.status(201).json({ product: rows[0] });
    }

    const store = readStore();
    const product = {
      id: store.counters.products++,
      business_id: businessId,
      name,
      category,
      description,
      price,
      image_url: imageUrl,
      is_available: isAvailable,
      created_at: new Date().toISOString()
    };
    store.products.push(product);
    writeStore(store);
    return res.status(201).json({ product });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to create product.' });
  }
});

router.put('/products/:id', requireAuth, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query('SELECT * FROM products WHERE id = ?', [id]);
      if (!rows[0]) return res.status(404).json({ error: 'Product not found.' });
      const check = await assertOwnsBusiness(req.user, rows[0].business_id);
      if (check.error) return res.status(check.status).json({ error: check.error });

      const p = rows[0];
      await pool.query(
        'UPDATE products SET name = ?, category = ?, description = ?, price = ?, image_url = ?, is_available = ? WHERE id = ?',
        [
          String(req.body.name ?? p.name).trim(),
          String(req.body.category ?? p.category ?? 'General').trim(),
          String(req.body.description ?? p.description ?? '').trim(),
          req.body.price !== undefined ? Number(req.body.price) : p.price,
          req.body.image_url !== undefined ? req.body.image_url : p.image_url,
          req.body.is_available !== undefined ? (req.body.is_available ? 1 : 0) : p.is_available,
          id
        ]
      );
      const [updated] = await pool.query('SELECT * FROM products WHERE id = ?', [id]);
      return res.json({ product: updated[0] });
    }

    const store = readStore();
    const idx = store.products.findIndex((x) => Number(x.id) === id);
    if (idx === -1) return res.status(404).json({ error: 'Product not found.' });
    const p = store.products[idx];
    const check = await assertOwnsBusiness(req.user, p.business_id);
    if (check.error) return res.status(check.status).json({ error: check.error });

    store.products[idx] = {
      ...p,
      name: String(req.body.name ?? p.name).trim(),
      category: String(req.body.category ?? p.category ?? 'General').trim(),
      description: String(req.body.description ?? p.description ?? '').trim(),
      price: req.body.price !== undefined ? Number(req.body.price) : p.price,
      image_url: req.body.image_url !== undefined ? req.body.image_url : p.image_url,
      is_available: req.body.is_available !== undefined ? (req.body.is_available ? 1 : 0) : p.is_available
    };
    writeStore(store);
    return res.json({ product: store.products[idx] });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to update product.' });
  }
});

router.delete('/products/:id', requireAuth, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query('SELECT * FROM products WHERE id = ?', [id]);
      if (!rows[0]) return res.status(404).json({ error: 'Product not found.' });
      const check = await assertOwnsBusiness(req.user, rows[0].business_id);
      if (check.error) return res.status(check.status).json({ error: check.error });
      await pool.query('DELETE FROM products WHERE id = ?', [id]);
      return res.json({ message: 'Product deleted.' });
    }
    const store = readStore();
    const p = store.products.find((x) => Number(x.id) === id);
    if (!p) return res.status(404).json({ error: 'Product not found.' });
    const check = await assertOwnsBusiness(req.user, p.business_id);
    if (check.error) return res.status(check.status).json({ error: check.error });
    store.products = store.products.filter((x) => Number(x.id) !== id);
    writeStore(store);
    return res.json({ message: 'Product deleted.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to delete product.' });
  }
});

// ---------------- SERVICES ----------------
router.get('/services', async (req, res) => {
  try {
    const businessId = req.query.business_id ? Number(req.query.business_id) : null;
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = businessId
        ? await pool.query('SELECT * FROM services WHERE business_id = ? ORDER BY id DESC', [businessId])
        : await pool.query('SELECT * FROM services ORDER BY id DESC');
      return res.json({ services: rows });
    }
    const store = readStore();
    const list = businessId
      ? store.services.filter((s) => Number(s.business_id) === businessId)
      : store.services;
    return res.json({ services: [...list].reverse() });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load services.' });
  }
});

router.post('/services', requireAuth, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const businessId = Number(req.body.business_id);
    const name = String(req.body.name || '').trim();
    const category = String(req.body.category || '').trim() || 'Service';
    const description = String(req.body.description || '').trim();
    const price = Number(req.body.price || 0);
    const durationMinutes = Math.max(5, Number(req.body.duration_minutes || 30));
    const imageUrl = String(req.body.image_url || '').trim() || null;
    const isAvailable = req.body.is_available === false || req.body.is_available === 0 ? 0 : 1;

    if (!businessId || name.length < 2 || price < 0) {
      return res.status(400).json({ error: 'Business, service name, and valid price are required.' });
    }

    const check = await assertOwnsBusiness(req.user, businessId);
    if (check.error) return res.status(check.status).json({ error: check.error });

    if (isUsingMySQL()) {
      const pool = getPool();
      const [resInsert] = await pool.query(
        'INSERT INTO services (business_id, name, category, description, price, duration_minutes, image_url, is_available) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [businessId, name, category, description, price, durationMinutes, imageUrl, isAvailable]
      );
      const [rows] = await pool.query('SELECT * FROM services WHERE id = ?', [resInsert.insertId]);
      return res.status(201).json({ service: rows[0] });
    }

    const store = readStore();
    const service = {
      id: store.counters.services++,
      business_id: businessId,
      name,
      category,
      description,
      price,
      duration_minutes: durationMinutes,
      image_url: imageUrl,
      is_available: isAvailable,
      created_at: new Date().toISOString()
    };
    store.services.push(service);
    writeStore(store);
    return res.status(201).json({ service });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to create service.' });
  }
});

router.put('/services/:id', requireAuth, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query('SELECT * FROM services WHERE id = ?', [id]);
      if (!rows[0]) return res.status(404).json({ error: 'Service not found.' });
      const check = await assertOwnsBusiness(req.user, rows[0].business_id);
      if (check.error) return res.status(check.status).json({ error: check.error });
      const s = rows[0];
      await pool.query(
        'UPDATE services SET name = ?, category = ?, description = ?, price = ?, duration_minutes = ?, image_url = ?, is_available = ? WHERE id = ?',
        [
          String(req.body.name ?? s.name).trim(),
          String(req.body.category ?? s.category ?? 'Service').trim(),
          String(req.body.description ?? s.description ?? '').trim(),
          req.body.price !== undefined ? Number(req.body.price) : s.price,
          req.body.duration_minutes !== undefined ? Number(req.body.duration_minutes) : s.duration_minutes,
          req.body.image_url !== undefined ? req.body.image_url : s.image_url,
          req.body.is_available !== undefined ? (req.body.is_available ? 1 : 0) : s.is_available,
          id
        ]
      );
      const [updated] = await pool.query('SELECT * FROM services WHERE id = ?', [id]);
      return res.json({ service: updated[0] });
    }

    const store = readStore();
    const idx = store.services.findIndex((x) => Number(x.id) === id);
    if (idx === -1) return res.status(404).json({ error: 'Service not found.' });
    const s = store.services[idx];
    const check = await assertOwnsBusiness(req.user, s.business_id);
    if (check.error) return res.status(check.status).json({ error: check.error });

    store.services[idx] = {
      ...s,
      name: String(req.body.name ?? s.name).trim(),
      category: String(req.body.category ?? s.category ?? 'Service').trim(),
      description: String(req.body.description ?? s.description ?? '').trim(),
      price: req.body.price !== undefined ? Number(req.body.price) : s.price,
      duration_minutes: req.body.duration_minutes !== undefined ? Number(req.body.duration_minutes) : s.duration_minutes,
      image_url: req.body.image_url !== undefined ? req.body.image_url : s.image_url,
      is_available: req.body.is_available !== undefined ? (req.body.is_available ? 1 : 0) : s.is_available
    };
    writeStore(store);
    return res.json({ service: store.services[idx] });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to update service.' });
  }
});

router.delete('/services/:id', requireAuth, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query('SELECT * FROM services WHERE id = ?', [id]);
      if (!rows[0]) return res.status(404).json({ error: 'Service not found.' });
      const check = await assertOwnsBusiness(req.user, rows[0].business_id);
      if (check.error) return res.status(check.status).json({ error: check.error });
      await pool.query('DELETE FROM services WHERE id = ?', [id]);
      return res.json({ message: 'Service deleted.' });
    }
    const store = readStore();
    const s = store.services.find((x) => Number(x.id) === id);
    if (!s) return res.status(404).json({ error: 'Service not found.' });
    const check = await assertOwnsBusiness(req.user, s.business_id);
    if (check.error) return res.status(check.status).json({ error: check.error });
    store.services = store.services.filter((x) => Number(x.id) !== id);
    writeStore(store);
    return res.json({ message: 'Service deleted.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to delete service.' });
  }
});

// ---------------- OFFERS ----------------
router.get('/offers', async (req, res) => {
  try {
    const category = String(req.query.category || '').trim();
    const businessId = req.query.business_id ? Number(req.query.business_id) : null;
    const includeExpired = req.query.include_expired === 'true';

    let list = [];
    if (isUsingMySQL()) {
      const pool = getPool();
      // Automatically mark past offers inactive
      await pool.query('UPDATE offers SET is_active = 0 WHERE is_active = 1 AND end_date < CURDATE()');
      const [rows] = await pool.query(
        `SELECT o.*, (o.end_date < CURDATE()) AS is_expired, b.name AS business_name, b.category AS business_category, b.location AS business_location, b.is_verified AS business_verified
         FROM offers o JOIN businesses b ON b.id = o.business_id
         WHERE b.status = 'active'
         ORDER BY o.created_at DESC`
      );
      list = rows;
    } else {
      const store = readStore();
      list = store.offers
        .map((o) => {
          const b = store.businesses.find((x) => Number(x.id) === Number(o.business_id));
          if (!b || (b.status || 'active') !== 'active') return null;
          return {
            ...o,
            business_name: b.name,
            business_category: b.category,
            business_location: b.location,
            business_verified: b.is_verified
          };
        })
        .filter(Boolean)
        .reverse();
    }

    const today = new Date().toISOString().slice(0, 10);
    if (!includeExpired) {
      list = list.filter(
        (o) =>
          Number(o.is_active) === 1 &&
          (!o.start_date || String(o.start_date).slice(0, 10) <= today) &&
          (!o.end_date || String(o.end_date).slice(0, 10) >= today)
      );
    }
    if (businessId) {
      list = list.filter((o) => Number(o.business_id) === businessId);
    }
    if (category && category.toLowerCase() !== 'all') {
      list = list.filter((o) => String(o.business_category).toLowerCase() === category.toLowerCase());
    }

    return res.json({ offers: list });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load offers.' });
  }
});

router.post('/offers', requireAuth, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const businessId = Number(req.body.business_id);
    const title = String(req.body.title || '').trim();
    const description = String(req.body.description || '').trim();
    const discountType = req.body.discount_type === 'fixed' ? 'fixed' : 'percentage';
    const discountValue = Number(req.body.discount_value || 0);
    const promoCode = String(req.body.promo_code || '').trim().toUpperCase() || null;
    const terms = String(req.body.terms || '').trim() || null;
    const startDate = String(req.body.start_date || new Date().toISOString().slice(0, 10));
    const endDate = String(req.body.end_date || '');

    if (!businessId || title.length < 3 || !endDate || discountValue <= 0) {
      return res.status(400).json({ error: 'Business, offer title, discount value, and end date are required.' });
    }

    const check = await assertOwnsBusiness(req.user, businessId);
    if (check.error) return res.status(check.status).json({ error: check.error });

    let offer = null;
    let followers = [];
    if (isUsingMySQL()) {
      const pool = getPool();
      const [resInsert] = await pool.query(
        `INSERT INTO offers (business_id, title, description, discount_type, discount_value, promo_code, terms, start_date, end_date, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [businessId, title, description, discountType, discountValue, promoCode, terms, startDate, endDate]
      );
      const [rows] = await pool.query('SELECT * FROM offers WHERE id = ?', [resInsert.insertId]);
      offer = rows[0];
      const [favRows] = await pool.query(
        'SELECT u.id, u.email FROM favourite_businesses f JOIN users u ON u.id = f.customer_id WHERE f.business_id = ?',
        [businessId]
      );
      followers = favRows;
    } else {
      const store = readStore();
      offer = {
        id: store.counters.offers++,
        business_id: businessId,
        title,
        description,
        discount_type: discountType,
        discount_value: discountValue,
        promo_code: promoCode,
        terms,
        start_date: startDate,
        end_date: endDate,
        is_active: 1,
        is_reported: 0,
        created_at: new Date().toISOString()
      };
      store.offers.push(offer);
      writeStore(store);
      const favIds = store.favourite_businesses
        .filter((f) => Number(f.business_id) === businessId)
        .map((f) => Number(f.customer_id));
      followers = store.users.filter((u) => favIds.includes(Number(u.id)));
    }

    for (const cust of followers) {
      await notifyUser({
        userId: cust.id,
        type: 'new_offer',
        title: `New Offer from ${check.business.name}`,
        message: `${title}${promoCode ? ` (Code: ${promoCode})` : ''}`,
        link: `/business-details?id=${businessId}`,
        emailTo: cust.email
      });
    }

    return res.status(201).json({ offer });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to create offer.' });
  }
});

router.put('/offers/:id', requireAuth, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query('SELECT * FROM offers WHERE id = ?', [id]);
      if (!rows[0]) return res.status(404).json({ error: 'Offer not found.' });
      const check = await assertOwnsBusiness(req.user, rows[0].business_id);
      if (check.error) return res.status(check.status).json({ error: check.error });
      const o = rows[0];
      await pool.query(
        'UPDATE offers SET title = ?, description = ?, discount_type = ?, discount_value = ?, promo_code = ?, terms = ?, start_date = ?, end_date = ?, is_active = ? WHERE id = ?',
        [
          String(req.body.title ?? o.title).trim(),
          String(req.body.description ?? o.description).trim(),
          req.body.discount_type ?? o.discount_type,
          req.body.discount_value !== undefined ? Number(req.body.discount_value) : o.discount_value,
          req.body.promo_code !== undefined ? req.body.promo_code : o.promo_code,
          req.body.terms !== undefined ? req.body.terms : o.terms,
          req.body.start_date ?? o.start_date,
          req.body.end_date ?? o.end_date,
          req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : o.is_active,
          id
        ]
      );
      const [updated] = await pool.query('SELECT * FROM offers WHERE id = ?', [id]);
      return res.json({ offer: updated[0] });
    }

    const store = readStore();
    const idx = store.offers.findIndex((x) => Number(x.id) === id);
    if (idx === -1) return res.status(404).json({ error: 'Offer not found.' });
    const o = store.offers[idx];
    const check = await assertOwnsBusiness(req.user, o.business_id);
    if (check.error) return res.status(check.status).json({ error: check.error });
    store.offers[idx] = {
      ...o,
      title: String(req.body.title ?? o.title).trim(),
      description: String(req.body.description ?? o.description).trim(),
      discount_type: req.body.discount_type ?? o.discount_type,
      discount_value: req.body.discount_value !== undefined ? Number(req.body.discount_value) : o.discount_value,
      promo_code: req.body.promo_code !== undefined ? req.body.promo_code : o.promo_code,
      terms: req.body.terms !== undefined ? req.body.terms : o.terms,
      start_date: req.body.start_date ?? o.start_date,
      end_date: req.body.end_date ?? o.end_date,
      is_active: req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : o.is_active
    };
    writeStore(store);
    return res.json({ offer: store.offers[idx] });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to update offer.' });
  }
});

router.delete('/offers/:id', requireAuth, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query('SELECT * FROM offers WHERE id = ?', [id]);
      if (!rows[0]) return res.status(404).json({ error: 'Offer not found.' });
      const check = await assertOwnsBusiness(req.user, rows[0].business_id);
      if (check.error) return res.status(check.status).json({ error: check.error });
      await pool.query('DELETE FROM offers WHERE id = ?', [id]);
      return res.json({ message: 'Offer deleted.' });
    }
    const store = readStore();
    const o = store.offers.find((x) => Number(x.id) === id);
    if (!o) return res.status(404).json({ error: 'Offer not found.' });
    const check = await assertOwnsBusiness(req.user, o.business_id);
    if (check.error) return res.status(check.status).json({ error: check.error });
    store.offers = store.offers.filter((x) => Number(x.id) !== id);
    writeStore(store);
    return res.json({ message: 'Offer deleted.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to delete offer.' });
  }
});

router.post('/offers/:id/report', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      await pool.query('UPDATE offers SET is_reported = 1 WHERE id = ?', [id]);
      return res.json({ message: 'Offer reported to administrators.' });
    }
    const store = readStore();
    const o = store.offers.find((x) => Number(x.id) === id);
    if (o) {
      o.is_reported = 1;
      writeStore(store);
    }
    return res.json({ message: 'Offer reported to administrators.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to report offer.' });
  }
});

// ---------------- PUBLIC CATALOG BROWSING ----------------
router.get('/catalog', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    const type = String(req.query.type || 'all').trim().toLowerCase();
    const sort = String(req.query.sort || 'newest').trim().toLowerCase();

    let items = [];
    if (isUsingMySQL()) {
      const pool = getPool();
      if (type === 'all' || type === 'product') {
        const [pRows] = await pool.query(
          "SELECT p.*, 'product' AS item_type, b.name AS business_name, b.location AS business_location FROM products p JOIN businesses b ON b.id = p.business_id WHERE b.status = 'active' AND p.is_available = 1"
        );
        items.push(...pRows);
      }
      if (type === 'all' || type === 'service') {
        const [sRows] = await pool.query(
          "SELECT s.*, 'service' AS item_type, b.name AS business_name, b.location AS business_location FROM services s JOIN businesses b ON b.id = s.business_id WHERE b.status = 'active' AND s.is_available = 1"
        );
        items.push(...sRows);
      }
    } else {
      const store = readStore();
      if (type === 'all' || type === 'product') {
        items.push(
          ...store.products
            .filter((p) => Number(p.is_available) === 1)
            .map((p) => {
              const b = store.businesses.find((x) => Number(x.id) === Number(p.business_id));
              return b && (b.status || 'active') === 'active'
                ? { ...p, item_type: 'product', business_name: b.name, business_location: b.location }
                : null;
            })
            .filter(Boolean)
        );
      }
      if (type === 'all' || type === 'service') {
        items.push(
          ...store.services
            .filter((s) => Number(s.is_available) === 1)
            .map((s) => {
              const b = store.businesses.find((x) => Number(x.id) === Number(s.business_id));
              return b && (b.status || 'active') === 'active'
                ? { ...s, item_type: 'service', business_name: b.name, business_location: b.location }
                : null;
            })
            .filter(Boolean)
        );
      }
    }

    if (q) {
      items = items.filter((it) =>
        [it.name, it.category, it.description, it.business_name].filter(Boolean).some((f) => String(f).toLowerCase().includes(q))
      );
    }

    items.sort((a, b) => {
      if (sort === 'price_asc') return Number(a.price) - Number(b.price);
      if (sort === 'price_desc') return Number(b.price) - Number(a.price);
      return new Date(b.created_at) - new Date(a.created_at);
    });

    return res.json({ items });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to browse catalog.' });
  }
});

module.exports = router;
