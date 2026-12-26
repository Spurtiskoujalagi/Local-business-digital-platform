const express = require('express');
const { isUsingMySQL, getPool, readStore, writeStore } = require('../config/db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/dashboard', requireAuth, async (req, res) => {
  try {
    const uid = Number(req.user.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      const [[favCnt]] = await pool.query('SELECT COUNT(*) AS cnt FROM favourite_businesses WHERE customer_id = ?', [uid]);
      const [[wishCnt]] = await pool.query('SELECT COUNT(*) AS cnt FROM wishlist_items WHERE customer_id = ?', [uid]);
      const [[bkCnt]] = await pool.query('SELECT COUNT(*) AS cnt FROM bookings WHERE customer_id = ?', [uid]);
      const [[cmpCnt]] = await pool.query('SELECT COUNT(*) AS cnt FROM complaints WHERE customer_id = ?', [uid]);
      const [[notifCnt]] = await pool.query('SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0', [uid]);
      return res.json({
        stats: {
          favourites: Number(favCnt.cnt),
          wishlist: Number(wishCnt.cnt),
          bookings: Number(bkCnt.cnt),
          complaints: Number(cmpCnt.cnt),
          unread_notifications: Number(notifCnt.cnt)
        }
      });
    }

    const store = readStore();
    return res.json({
      stats: {
        favourites: store.favourite_businesses.filter((f) => Number(f.customer_id) === uid).length,
        wishlist: store.wishlist_items.filter((w) => Number(w.customer_id) === uid).length,
        bookings: store.bookings.filter((b) => Number(b.customer_id) === uid).length,
        complaints: store.complaints.filter((c) => Number(c.customer_id) === uid).length,
        unread_notifications: store.notifications.filter((n) => Number(n.user_id) === uid && Number(n.is_read) === 0).length
      }
    });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load customer dashboard.' });
  }
});

// Favourite Businesses
router.get('/favourites', requireAuth, async (req, res) => {
  try {
    const uid = Number(req.user.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query(
        `SELECT f.id AS fav_id, f.created_at AS saved_at, b.*
         FROM favourite_businesses f JOIN businesses b ON b.id = f.business_id
         WHERE f.customer_id = ? ORDER BY f.created_at DESC`,
        [uid]
      );
      return res.json({ favourites: rows });
    }
    const store = readStore();
    const favs = store.favourite_businesses
      .filter((f) => Number(f.customer_id) === uid)
      .map((f) => {
        const b = store.businesses.find((x) => Number(x.id) === Number(f.business_id));
        return b ? { ...b, fav_id: f.id, saved_at: f.created_at } : null;
      })
      .filter(Boolean)
      .reverse();
    return res.json({ favourites: favs });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load favourite businesses.' });
  }
});

router.post('/favourites', requireAuth, async (req, res) => {
  try {
    const uid = Number(req.user.id);
    const businessId = Number(req.body.business_id);
    if (!businessId) return res.status(400).json({ error: 'Business ID is required.' });

    if (isUsingMySQL()) {
      const pool = getPool();
      const [biz] = await pool.query('SELECT id FROM businesses WHERE id = ?', [businessId]);
      if (!biz[0]) return res.status(404).json({ error: 'Business not found.' });
      await pool.query(
        'INSERT IGNORE INTO favourite_businesses (customer_id, business_id) VALUES (?, ?)',
        [uid, businessId]
      );
      return res.status(201).json({ message: 'Saved to favourites.', business_id: businessId });
    }

    const store = readStore();
    if (!store.businesses.some((b) => Number(b.id) === businessId)) {
      return res.status(404).json({ error: 'Business not found.' });
    }
    const exists = store.favourite_businesses.some(
      (f) => Number(f.customer_id) === uid && Number(f.business_id) === businessId
    );
    if (!exists) {
      store.favourite_businesses.push({
        id: store.counters.favourite_businesses++,
        customer_id: uid,
        business_id: businessId,
        created_at: new Date().toISOString()
      });
      writeStore(store);
    }
    return res.status(201).json({ message: 'Saved to favourites.', business_id: businessId });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to save favourite business.' });
  }
});

router.delete('/favourites/:businessId', requireAuth, async (req, res) => {
  try {
    const uid = Number(req.user.id);
    const businessId = Number(req.params.businessId);
    if (isUsingMySQL()) {
      const pool = getPool();
      await pool.query('DELETE FROM favourite_businesses WHERE customer_id = ? AND business_id = ?', [uid, businessId]);
      return res.json({ message: 'Removed from favourites.' });
    }
    const store = readStore();
    store.favourite_businesses = store.favourite_businesses.filter(
      (f) => !(Number(f.customer_id) === uid && Number(f.business_id) === businessId)
    );
    writeStore(store);
    return res.json({ message: 'Removed from favourites.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to remove favourite.' });
  }
});

// Wishlist (Products & Services)
router.get('/wishlist', requireAuth, async (req, res) => {
  try {
    const uid = Number(req.user.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query(
        `SELECT w.*, b.name AS business_name,
          COALESCE(p.name, s.name) AS item_name,
          COALESCE(p.price, s.price) AS item_price,
          COALESCE(p.description, s.description) AS item_description
         FROM wishlist_items w
         JOIN businesses b ON b.id = w.business_id
         LEFT JOIN products p ON w.item_type = 'product' AND p.id = w.item_id
         LEFT JOIN services s ON w.item_type = 'service' AND s.id = w.item_id
         WHERE w.customer_id = ? ORDER BY w.created_at DESC`,
        [uid]
      );
      return res.json({ wishlist: rows.filter((r) => r.item_name) });
    }

    const store = readStore();
    const list = store.wishlist_items
      .filter((w) => Number(w.customer_id) === uid)
      .map((w) => {
        const b = store.businesses.find((x) => Number(x.id) === Number(w.business_id));
        const target =
          w.item_type === 'product'
            ? store.products.find((p) => Number(p.id) === Number(w.item_id))
            : store.services.find((s) => Number(s.id) === Number(w.item_id));
        if (!target) return null;
        return {
          ...w,
          business_name: b?.name || 'Local Business',
          item_name: target.name,
          item_price: target.price,
          item_description: target.description
        };
      })
      .filter(Boolean)
      .reverse();
    return res.json({ wishlist: list });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load wishlist.' });
  }
});

router.post('/wishlist', requireAuth, async (req, res) => {
  try {
    const uid = Number(req.user.id);
    const itemType = req.body.item_type === 'service' ? 'service' : 'product';
    const itemId = Number(req.body.item_id);
    const businessId = Number(req.body.business_id);
    if (!itemId || !businessId) return res.status(400).json({ error: 'Item and business IDs are required.' });

    if (isUsingMySQL()) {
      const pool = getPool();
      await pool.query(
        'INSERT IGNORE INTO wishlist_items (customer_id, item_type, item_id, business_id) VALUES (?, ?, ?, ?)',
        [uid, itemType, itemId, businessId]
      );
      return res.status(201).json({ message: 'Added to wishlist.' });
    }

    const store = readStore();
    const exists = store.wishlist_items.some(
      (w) => Number(w.customer_id) === uid && w.item_type === itemType && Number(w.item_id) === itemId
    );
    if (!exists) {
      store.wishlist_items.push({
        id: store.counters.wishlist_items++,
        customer_id: uid,
        item_type: itemType,
        item_id: itemId,
        business_id: businessId,
        created_at: new Date().toISOString()
      });
      writeStore(store);
    }
    return res.status(201).json({ message: 'Added to wishlist.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to update wishlist.' });
  }
});

router.delete('/wishlist/:itemType/:itemId', requireAuth, async (req, res) => {
  try {
    const uid = Number(req.user.id);
    const itemType = req.params.itemType === 'service' ? 'service' : 'product';
    const itemId = Number(req.params.itemId);
    if (isUsingMySQL()) {
      const pool = getPool();
      await pool.query(
        'DELETE FROM wishlist_items WHERE customer_id = ? AND item_type = ? AND item_id = ?',
        [uid, itemType, itemId]
      );
      return res.json({ message: 'Removed from wishlist.' });
    }
    const store = readStore();
    store.wishlist_items = store.wishlist_items.filter(
      (w) => !(Number(w.customer_id) === uid && w.item_type === itemType && Number(w.item_id) === itemId)
    );
    writeStore(store);
    return res.json({ message: 'Removed from wishlist.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to remove wishlist item.' });
  }
});

// Recently Viewed History
router.get('/recently-viewed', requireAuth, async (req, res) => {
  try {
    const uid = Number(req.user.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query(
        `SELECT rv.*, b.name AS business_name, b.category AS business_category, b.location AS business_location,
          p.name AS product_name, p.price AS product_price,
          s.name AS service_name, s.price AS service_price
         FROM recently_viewed rv
         LEFT JOIN businesses b ON b.id = COALESCE(rv.business_id, IF(rv.item_type='business', rv.item_id, NULL))
         LEFT JOIN products p ON rv.item_type = 'product' AND p.id = rv.item_id
         LEFT JOIN services s ON rv.item_type = 'service' AND s.id = rv.item_id
         WHERE rv.customer_id = ? ORDER BY rv.viewed_at DESC LIMIT 24`,
        [uid]
      );
      return res.json({ history: rows });
    }

    const store = readStore();
    const history = store.recently_viewed
      .filter((rv) => Number(rv.customer_id) === uid)
      .slice(0, 24)
      .map((rv) => {
        const bId = rv.business_id || (rv.item_type === 'business' ? rv.item_id : null);
        const b = store.businesses.find((x) => Number(x.id) === Number(bId));
        const p = rv.item_type === 'product' ? store.products.find((x) => Number(x.id) === Number(rv.item_id)) : null;
        const s = rv.item_type === 'service' ? store.services.find((x) => Number(x.id) === Number(rv.item_id)) : null;
        return {
          ...rv,
          business_name: b?.name || null,
          business_category: b?.category || null,
          business_location: b?.location || null,
          product_name: p?.name || null,
          product_price: p?.price ?? null,
          service_name: s?.name || null,
          service_price: s?.price ?? null
        };
      });
    return res.json({ history });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load viewing history.' });
  }
});

router.post('/recently-viewed', requireAuth, async (req, res) => {
  try {
    const uid = Number(req.user.id);
    const itemType = ['business', 'product', 'service'].includes(req.body.item_type) ? req.body.item_type : 'business';
    const itemId = Number(req.body.item_id);
    const businessId = req.body.business_id ? Number(req.body.business_id) : itemType === 'business' ? itemId : null;
    if (!itemId) return res.status(400).json({ error: 'Item ID required.' });

    if (isUsingMySQL()) {
      const pool = getPool();
      await pool.query(
        `INSERT INTO recently_viewed (customer_id, item_type, item_id, business_id)
         VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE viewed_at = CURRENT_TIMESTAMP`,
        [uid, itemType, itemId, businessId]
      );
      return res.status(201).json({ ok: true });
    }

    const store = readStore();
    store.recently_viewed = store.recently_viewed.filter(
      (rv) => !(Number(rv.customer_id) === uid && rv.item_type === itemType && Number(rv.item_id) === itemId)
    );
    store.recently_viewed.unshift({
      id: store.counters.recently_viewed++,
      customer_id: uid,
      item_type: itemType,
      item_id: itemId,
      business_id: businessId,
      viewed_at: new Date().toISOString()
    });
    writeStore(store);
    return res.status(201).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to record history.' });
  }
});

router.delete('/recently-viewed', requireAuth, async (req, res) => {
  try {
    const uid = Number(req.user.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      await pool.query('DELETE FROM recently_viewed WHERE customer_id = ?', [uid]);
      return res.json({ message: 'Viewing history cleared.' });
    }
    const store = readStore();
    store.recently_viewed = store.recently_viewed.filter((rv) => Number(rv.customer_id) !== uid);
    writeStore(store);
    return res.json({ message: 'Viewing history cleared.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to clear viewing history.' });
  }
});

module.exports = router;
