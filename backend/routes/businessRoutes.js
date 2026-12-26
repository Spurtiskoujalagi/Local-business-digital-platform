const express = require('express');
const { isUsingMySQL, getPool, readStore, writeStore } = require('../config/db');
const { optionalAuth, requireAuth, requireRole } = require('../middleware/auth');
const { notifyUser } = require('../services/notificationService');
const {
  MANGALORE_LOCALITIES,
  findLocalityByName,
  computeOpeningStatus
} = require('../config/mangaloreLocations');

const router = express.Router();

const CATEGORY_ALIASES = {
  cafes: ['cafes', 'cafes & dining'],
  restaurants: ['restaurants', 'cafes & dining'],
  shopping: ['shopping', 'retail & boutiques'],
  hospitals: ['hospitals', 'health & wellness'],
  education: ['education', 'education & tutoring'],
  fitness: ['fitness', 'fitness & yoga'],
  technology: ['technology', 'technology & repair']
};

function matchesCategory(bizCategory, requestedCategory) {
  if (!requestedCategory || requestedCategory.toLowerCase() === 'all') return true;
  const bizCat = String(bizCategory || '').toLowerCase();
  const reqCat = String(requestedCategory).toLowerCase();
  if (bizCat === reqCat) return true;
  const aliases = CATEGORY_ALIASES[reqCat];
  return Array.isArray(aliases) ? aliases.includes(bizCat) : false;
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

function parseJsonField(val, fallback) {
  if (!val) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

function normalizeBusiness(b) {
  if (!b) return null;
  const photos = parseJsonField(b.photos_json, []);
  const { is_open, opening_status } = computeOpeningStatus(b.opening_hours);
  return {
    ...b,
    photos_json: photos,
    photo_url: photos[0] || b.logo_url || null,
    social_links_json: parseJsonField(b.social_links_json, {}),
    avg_rating: Number(b.avg_rating || 0),
    review_count: Number(b.review_count || 0),
    is_verified: Number(b.is_verified || 0),
    is_featured: Number(b.is_featured || 0),
    view_count: Number(b.view_count || 0),
    is_open,
    opening_status
  };
}

router.get('/localities', async (_req, res) => {
  try {
    const pool = getPool();
    const [locRows] = await pool.query('SELECT * FROM localities WHERE is_active = 1 ORDER BY name ASC');
    const [bizRows] = await pool.query("SELECT locality, location, pincode FROM businesses WHERE status = 'active'");

    const baseLocalities = locRows.length > 0 ? locRows : MANGALORE_LOCALITIES;
    const localities = baseLocalities.map((loc) => {
      const count = bizRows.filter((b) => {
        const text = `${b.locality || ''} ${b.location || ''}`.toLowerCase();
        return text.includes(loc.name.toLowerCase()) || String(b.pincode || '') === loc.pincode;
      }).length;
      return { ...loc, count };
    });

    return res.json({ city: 'Mangalore', state: 'Karnataka', localities });
  } catch (err) {
    console.error('Localities error:', err);
    return res.status(500).json({ error: 'Unable to load Mangalore localities.' });
  }
});

router.get('/categories', async (_req, res) => {
  try {
    if (isUsingMySQL()) {
      const pool = getPool();
      const [catRows] = await pool.query('SELECT id, name, slug, description FROM business_categories ORDER BY name ASC');
      const [countRows] = await pool.query(
        "SELECT category, COUNT(*) AS count FROM businesses WHERE status = 'active' GROUP BY category"
      );
      const countMap = new Map(countRows.map((r) => [r.category, Number(r.count)]));
      const categories = catRows.map((c) => ({
        ...c,
        count: countMap.get(c.name) || 0
      }));
      return res.json({ categories });
    }

    const store = readStore();
    const countMap = new Map();
    for (const biz of store.businesses) {
      if ((biz.status || 'active') === 'active') {
        countMap.set(biz.category, (countMap.get(biz.category) || 0) + 1);
      }
    }
    const categories = store.business_categories.map((c) => ({
      ...c,
      count: countMap.get(c.name) || 0
    }));
    return res.json({ categories });
  } catch (err) {
    console.error('Categories error:', err);
    return res.status(500).json({ error: 'Unable to load categories.' });
  }
});

router.get('/nearby', async (req, res) => {
  try {
    const rawLat = req.query.lat !== undefined && req.query.lat !== '' ? Number(req.query.lat) : null;
    const rawLng = req.query.lng !== undefined && req.query.lng !== '' ? Number(req.query.lng) : null;
    const localityParam = String(req.query.locality || '').trim();
    const q = String(req.query.q || '').trim().toLowerCase();
    const locationFilter = String(req.query.location || '').trim().toLowerCase();
    const pincodeFilter = String(req.query.pincode || '').trim().toLowerCase();
    const category = String(req.query.category || '').trim();
    const cityFilter = String(req.query.city || '').trim().toLowerCase();
    const sort = String(req.query.sort || 'nearest').trim().toLowerCase();
    const radiusRaw = String(req.query.radiusKm || '').trim().toLowerCase();
    const radiusKm = radiusRaw === 'all' || radiusRaw === '' ? null : Number(radiusRaw);

    let refLat = Number.isFinite(rawLat) ? rawLat : null;
    let refLng = Number.isFinite(rawLng) ? rawLng : null;
    let locationSource = refLat !== null && refLng !== null ? 'gps' : 'none';
    let resolvedLocality = null;

    if (refLat === null && refLng === null && localityParam && localityParam.toLowerCase() !== 'all') {
      const pool = getPool();
      const [locMatch] = await pool.query(
        'SELECT name, latitude, longitude FROM localities WHERE LOWER(name) = LOWER(?) OR pincode = ? LIMIT 1',
        [localityParam, localityParam]
      );
      const matchedLoc = locMatch[0] || findLocalityByName(localityParam);
      if (matchedLoc) {
        refLat = Number(matchedLoc.latitude);
        refLng = Number(matchedLoc.longitude);
        locationSource = 'locality';
        resolvedLocality = matchedLoc.name;
      }
    }

    if (refLat === null && refLng === null && pincodeFilter) {
      const pool = getPool();
      const [pinMatch] = await pool.query('SELECT name, latitude, longitude FROM localities WHERE pincode = ? LIMIT 1', [
        pincodeFilter
      ]);
      const matchedPin = pinMatch[0] || findLocalityByName(pincodeFilter);
      if (matchedPin) {
        refLat = Number(matchedPin.latitude);
        refLng = Number(matchedPin.longitude);
        locationSource = 'pincode';
        resolvedLocality = matchedPin.name;
      }
    }

    let list = [];
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query("SELECT * FROM businesses WHERE status = 'active'");
      list = rows.map(normalizeBusiness);
    } else {
      const store = readStore();
      list = store.businesses.filter((b) => (b.status || 'active') === 'active').map(normalizeBusiness);
    }

    if (cityFilter) {
      list = list.filter((b) => String(b.city || '').toLowerCase() === cityFilter);
    }

    if (category && category.toLowerCase() !== 'all') {
      list = list.filter((b) => matchesCategory(b.category, category));
    }

    if (q) {
      list = list.filter((b) =>
        [b.name, b.category, b.locality, b.location, b.city, b.pincode, b.address, b.services_offered]
          .filter(Boolean)
          .some((f) => String(f).toLowerCase().includes(q))
      );
    }

    if (locationFilter) {
      list = list.filter((b) =>
        [b.locality, b.location, b.city, b.address].filter(Boolean).some((f) => String(f).toLowerCase().includes(locationFilter))
      );
    }

    if (pincodeFilter && !resolvedLocality) {
      list = list.filter(
        (b) =>
          String(b.pincode || '').toLowerCase().includes(pincodeFilter) ||
          String(b.address || '').toLowerCase().includes(pincodeFilter)
      );
    }

    if (localityParam && localityParam.toLowerCase() !== 'all' && refLat === null) {
      const locLower = localityParam.toLowerCase();
      list = list.filter((b) =>
        [b.locality, b.location, b.address].filter(Boolean).some((f) => String(f).toLowerCase().includes(locLower))
      );
    }

    if (refLat !== null && refLng !== null) {
      list = list.map((b) => {
        const bLat = Number(b.latitude);
        const bLng = Number(b.longitude);
        const hasValidCoords = Number.isFinite(bLat) && Number.isFinite(bLng) && bLat !== 0 && bLng !== 0;
        const distance_km = hasValidCoords ? haversineKm(refLat, refLng, bLat, bLng) : null;
        return { ...b, distance_km };
      });

      if (radiusKm !== null && Number.isFinite(radiusKm) && radiusKm > 0) {
        list = list.filter((b) => b.distance_km !== null && b.distance_km <= radiusKm);
      }
    } else {
      list = list.map((b) => ({ ...b, distance_km: null }));
    }

    list.sort((a, b) => {
      if (sort === 'rating') {
        if (Number(b.avg_rating || 0) !== Number(a.avg_rating || 0)) {
          return Number(b.avg_rating || 0) - Number(a.avg_rating || 0);
        }
        return Number(b.review_count || 0) - Number(a.review_count || 0);
      }
      if (sort === 'recent') {
        return new Date(b.created_at) - new Date(a.created_at);
      }
      // nearest first (default)
      if (a.distance_km !== null && b.distance_km !== null) {
        return a.distance_km - b.distance_km;
      }
      if (a.distance_km !== null) return -1;
      if (b.distance_km !== null) return 1;
      return new Date(b.created_at) - new Date(a.created_at);
    });

    return res.json({
      businesses: list,
      meta: {
        location_source: locationSource,
        reference: refLat !== null && refLng !== null ? { lat: refLat, lng: refLng, locality: resolvedLocality } : null,
        radius_km: radiusKm,
        sort
      }
    });
  } catch (err) {
    console.error('Nearby error:', err);
    return res.status(500).json({ error: 'Unable to find nearby businesses.' });
  }
});

router.get('/owner/mine', requireAuth, requireRole('owner', 'admin'), async (req, res) => {
  try {
    let myBusinesses = [];
    let products = [];
    let services = [];
    let bookings = [];
    let offers = [];
    let reviews = [];
    let complaints = [];
    let favouritesCount = 0;

    if (isUsingMySQL()) {
      const pool = getPool();
      const [bRows] = await pool.query('SELECT * FROM businesses WHERE owner_id = ? ORDER BY created_at DESC', [req.user.id]);
      myBusinesses = bRows.map(normalizeBusiness);
      const ids = myBusinesses.map((b) => b.id);
      if (ids.length > 0) {
        const [pRows] = await pool.query('SELECT * FROM products WHERE business_id IN (?)', [ids]);
        const [sRows] = await pool.query('SELECT * FROM services WHERE business_id IN (?)', [ids]);
        const [bkRows] = await pool.query('SELECT * FROM bookings WHERE business_id IN (?)', [ids]);
        const [ofRows] = await pool.query('SELECT * FROM offers WHERE business_id IN (?)', [ids]);
        const [rvRows] = await pool.query("SELECT * FROM reviews WHERE business_id IN (?) AND status = 'published'", [ids]);
        const [cpRows] = await pool.query('SELECT * FROM complaints WHERE business_id IN (?)', [ids]);
        const [fvRows] = await pool.query('SELECT COUNT(*) AS cnt FROM favourite_businesses WHERE business_id IN (?)', [ids]);
        products = pRows;
        services = sRows;
        bookings = bkRows;
        offers = ofRows;
        reviews = rvRows;
        complaints = cpRows;
        favouritesCount = Number(fvRows[0]?.cnt || 0);
      }
    } else {
      const store = readStore();
      myBusinesses = store.businesses.filter((b) => Number(b.owner_id) === Number(req.user.id)).map(normalizeBusiness);
      const ids = new Set(myBusinesses.map((b) => Number(b.id)));
      products = store.products.filter((p) => ids.has(Number(p.business_id)));
      services = store.services.filter((s) => ids.has(Number(s.business_id)));
      bookings = store.bookings.filter((bk) => ids.has(Number(bk.business_id)));
      offers = store.offers.filter((o) => ids.has(Number(o.business_id)));
      reviews = store.reviews.filter((r) => ids.has(Number(r.business_id)) && r.status === 'published');
      complaints = store.complaints.filter((c) => ids.has(Number(c.business_id)));
      favouritesCount = store.favourite_businesses.filter((f) => ids.has(Number(f.business_id))).length;
    }

    const totalViews = myBusinesses.reduce((sum, b) => sum + Number(b.view_count || 0), 0);
    const avgRating =
      reviews.length > 0
        ? Number((reviews.reduce((sum, r) => sum + Number(r.rating), 0) / reviews.length).toFixed(2))
        : myBusinesses.length > 0
          ? Number((myBusinesses.reduce((sum, b) => sum + Number(b.avg_rating || 0), 0) / myBusinesses.length).toFixed(2))
          : 0;

    const stats = {
      total_businesses: myBusinesses.length,
      total_views: totalViews,
      total_favourites: favouritesCount,
      total_reviews: reviews.length,
      avg_rating: avgRating,
      total_products: products.length,
      total_services: services.length,
      total_catalog_items: products.length + services.length,
      pending_bookings: bookings.filter((b) => b.status === 'pending').length,
      confirmed_bookings: bookings.filter((b) => b.status === 'confirmed').length,
      active_offers: offers.filter((o) => Number(o.is_active) === 1).length,
      open_complaints: complaints.filter((c) => c.status !== 'resolved' && c.status !== 'closed').length
    };

    return res.json({ businesses: myBusinesses, stats });
  } catch (err) {
    console.error('Owner mine error:', err);
    return res.status(500).json({ error: 'Unable to load owner businesses.' });
  }
});

router.get('/', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const category = String(req.query.category || '').trim();
    const location = String(req.query.location || '').trim();
    const minRating = Number(req.query.minRating || 0);
    const verifiedOnly = req.query.verified === 'true' || req.query.verified === '1';
    const featuredOnly = req.query.featured === 'true' || req.query.featured === '1';
    const sort = String(req.query.sort || 'featured').trim().toLowerCase();
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));

    let list = [];
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query("SELECT * FROM businesses WHERE status = 'active' ORDER BY is_featured DESC, created_at DESC");
      const [prodRows] = await pool.query('SELECT business_id, name, category FROM products');
      const [srvRows] = await pool.query('SELECT business_id, name, category FROM services');
      const catalogTextByBiz = new Map();
      for (const item of [...prodRows, ...srvRows]) {
        const prev = catalogTextByBiz.get(item.business_id) || '';
        catalogTextByBiz.set(item.business_id, `${prev} ${item.name} ${item.category || ''}`);
      }
      list = rows.map((r) => ({ ...normalizeBusiness(r), _catalog: catalogTextByBiz.get(r.id) || '' }));
    } else {
      const store = readStore();
      const catalogTextByBiz = new Map();
      for (const item of [...store.products, ...store.services]) {
        const prev = catalogTextByBiz.get(item.business_id) || '';
        catalogTextByBiz.set(item.business_id, `${prev} ${item.name} ${item.category || ''}`);
      }
      list = store.businesses
        .filter((b) => (b.status || 'active') === 'active')
        .map((b) => ({ ...normalizeBusiness(b), _catalog: catalogTextByBiz.get(b.id) || '' }));
    }

    if (q) {
      const term = q.toLowerCase();
      list = list.filter((b) =>
        [b.name, b.category, b.locality, b.location, b.city, b.pincode, b.address, b.description, b.services_offered, b._catalog]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(term))
      );
    }
    if (category && category.toLowerCase() !== 'all') {
      list = list.filter((b) => matchesCategory(b.category, category));
    }
    if (location) {
      const loc = location.toLowerCase();
      list = list.filter((b) =>
        [b.locality, b.location, b.city, b.pincode, b.address].filter(Boolean).some((f) => String(f).toLowerCase().includes(loc))
      );
    }
    if (minRating > 0) {
      list = list.filter((b) => Number(b.avg_rating || 0) >= minRating);
    }
    if (verifiedOnly) {
      list = list.filter((b) => Number(b.is_verified) === 1);
    }
    if (featuredOnly) {
      list = list.filter((b) => Number(b.is_featured) === 1);
    }

    list.sort((a, b) => {
      if (sort === 'rating') {
        if (Number(b.avg_rating || 0) !== Number(a.avg_rating || 0)) {
          return Number(b.avg_rating || 0) - Number(a.avg_rating || 0);
        }
        return Number(b.review_count || 0) - Number(a.review_count || 0);
      }
      if (sort === 'views') {
        return Number(b.view_count || 0) - Number(a.view_count || 0);
      }
      if (sort === 'newest') {
        return new Date(b.created_at) - new Date(a.created_at);
      }
      if (sort === 'name') {
        return String(a.name).localeCompare(String(b.name));
      }
      if (Number(b.is_featured) !== Number(a.is_featured)) return Number(b.is_featured) - Number(a.is_featured);
      return new Date(b.created_at) - new Date(a.created_at);
    });

    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;
    const paginated = list.slice(offset, offset + limit).map(({ _catalog, ...clean }) => clean);

    return res.json({
      businesses: paginated,
      pagination: { page, limit, total, totalPages }
    });
  } catch (err) {
    console.error('List businesses error:', err);
    return res.status(500).json({ error: 'Unable to load businesses.' });
  }
});

router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid business ID.' });
    }

    let business = null;
    let products = [];
    let services = [];
    let offers = [];
    let reviews = [];
    let slots = [];
    let is_favourite = false;

    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query('SELECT * FROM businesses WHERE id = ?', [id]);
      if (!rows[0]) return res.status(404).json({ error: 'Business not found.' });

      await pool.query('UPDATE businesses SET view_count = view_count + 1 WHERE id = ?', [id]);
      business = normalizeBusiness({ ...rows[0], view_count: Number(rows[0].view_count || 0) + 1 });

      const [pRows] = await pool.query('SELECT * FROM products WHERE business_id = ? ORDER BY id DESC', [id]);
      const [sRows] = await pool.query('SELECT * FROM services WHERE business_id = ? ORDER BY id DESC', [id]);
      const [oRows] = await pool.query(
        'SELECT * FROM offers WHERE business_id = ? AND is_active = 1 AND start_date <= CURDATE() AND end_date >= CURDATE() ORDER BY id DESC',
        [id]
      );
      const [rRows] = await pool.query(
        `SELECT r.*, u.full_name AS customer_name, u.avatar_url AS customer_avatar
         FROM reviews r JOIN users u ON u.id = r.customer_id
         WHERE r.business_id = ? AND r.status = 'published' ORDER BY r.created_at DESC`,
        [id]
      );
      const [slRows] = await pool.query('SELECT * FROM booking_slots WHERE business_id = ? AND is_active = 1', [id]);
      products = pRows;
      services = sRows;
      offers = oRows;
      reviews = rRows;
      slots = slRows;

      if (req.user) {
        const [fav] = await pool.query(
          'SELECT id FROM favourite_businesses WHERE customer_id = ? AND business_id = ?',
          [req.user.id, id]
        );
        is_favourite = fav.length > 0;
        await pool.query(
          `INSERT INTO recently_viewed (customer_id, item_type, item_id, business_id)
           VALUES (?, 'business', ?, ?)
           ON DUPLICATE KEY UPDATE viewed_at = CURRENT_TIMESTAMP`,
          [req.user.id, id, id]
        );
      }
    } else {
      const store = readStore();
      const idx = store.businesses.findIndex((b) => Number(b.id) === id);
      if (idx === -1) return res.status(404).json({ error: 'Business not found.' });

      store.businesses[idx].view_count = Number(store.businesses[idx].view_count || 0) + 1;
      business = normalizeBusiness(store.businesses[idx]);

      products = store.products.filter((p) => Number(p.business_id) === id);
      services = store.services.filter((s) => Number(s.business_id) === id);
      const today = new Date().toISOString().slice(0, 10);
      offers = store.offers.filter(
        (o) => Number(o.business_id) === id && Number(o.is_active) === 1 && (!o.end_date || o.end_date >= today)
      );
      reviews = store.reviews
        .filter((r) => Number(r.business_id) === id && r.status === 'published')
        .map((r) => {
          const u = store.users.find((x) => Number(x.id) === Number(r.customer_id));
          return { ...r, customer_name: u?.full_name || 'Customer', customer_avatar: u?.avatar_url || null };
        })
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      slots = store.booking_slots.filter((sl) => Number(sl.business_id) === id && Number(sl.is_active) === 1);

      if (req.user) {
        is_favourite = store.favourite_businesses.some(
          (f) => Number(f.customer_id) === Number(req.user.id) && Number(f.business_id) === id
        );
        store.recently_viewed = store.recently_viewed.filter(
          (rv) => !(Number(rv.customer_id) === Number(req.user.id) && rv.item_type === 'business' && Number(rv.item_id) === id)
        );
        store.recently_viewed.unshift({
          id: store.counters.recently_viewed++,
          customer_id: Number(req.user.id),
          item_type: 'business',
          item_id: id,
          business_id: id,
          viewed_at: new Date().toISOString()
        });
      }
      writeStore(store);
    }

    if (slots.length === 0) {
      slots = [
        { id: 0, day_of_week: 'Mon - Sat', start_time: '10:00 AM', end_time: '12:00 PM', max_bookings: 3 },
        { id: 0, day_of_week: 'Mon - Sat', start_time: '03:00 PM', end_time: '05:00 PM', max_bookings: 3 }
      ];
    }

    return res.json({ business, products, services, offers, reviews, slots, is_favourite });
  } catch (err) {
    console.error('Business details error:', err);
    return res.status(500).json({ error: 'Unable to load business details.' });
  }
});

router.post('/', optionalAuth, async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const category = String(req.body.category || '').trim();
    const locality = String(req.body.locality || '').trim() || null;
    const matchedLocality = findLocalityByName(locality || req.body.location || req.body.pincode);
    const location = String(req.body.location || '').trim();
    const city = String(req.body.city || '').trim() || matchedLocality?.city || 'Mangalore';
    const state = String(req.body.state || '').trim() || matchedLocality?.state || 'Karnataka';
    const pincode = String(req.body.pincode || '').trim() || matchedLocality?.pincode || null;
    const address = String(req.body.address || '').trim();
    const contactNumber = String(req.body.contact_number || '').trim();
    const whatsapp = String(req.body.whatsapp || '').trim() || null;
    const email = String(req.body.email || '').trim() || null;
    const website = String(req.body.website || '').trim() || null;
    const openingHours = String(req.body.opening_hours || '').trim() || 'Mon - Sat: 9:00 AM - 7:00 PM';
    const description = String(req.body.description || '').trim();
    const servicesOffered = String(req.body.services_offered || '').trim() || null;
    const upiId = String(req.body.upi_id || '').trim() || null;
    const latitude = req.body.latitude ? Number(req.body.latitude) : matchedLocality?.latitude || 12.8712;
    const longitude = req.body.longitude ? Number(req.body.longitude) : matchedLocality?.longitude || 74.8430;

    const fieldErrors = {};
    if (name.length < 2) fieldErrors.name = 'Business name must be at least 2 characters.';
    if (!category) fieldErrors.category = 'Please select a business category.';
    if (address.length < 5) fieldErrors.address = 'Please enter a valid business address.';
    if (contactNumber.length < 7) fieldErrors.contact_number = 'Please enter a valid contact number.';
    if (description.length < 15) fieldErrors.description = 'Please enter a description (at least 15 characters).';

    if (Object.keys(fieldErrors).length > 0) {
      return res.status(400).json({ error: 'Please fix the highlighted fields.', fieldErrors });
    }

    const derivedLocation =
      location ||
      (locality ? `${locality}, ${city}` : address.split(',').slice(-2).join(',').trim()) ||
      address;
    const ownerId = req.user ? req.user.id : null;

    if (isUsingMySQL()) {
      const pool = getPool();
      const [settingRows] = await pool.query(
        "SELECT setting_value FROM platform_settings WHERE setting_key = 'auto_approve_businesses'"
      );
      const autoApprove = settingRows[0]?.setting_value !== 'false';
      const initialStatus = autoApprove ? 'active' : 'pending';

      const [result] = await pool.query(
        `INSERT INTO businesses
          (owner_id, name, category, locality, location, city, state, pincode, address, latitude, longitude, contact_number, whatsapp, email, website, opening_hours, description, services_offered, upi_id, upi_name, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          ownerId, name, category, locality || matchedLocality?.name || null, derivedLocation, city, state, pincode, address,
          latitude, longitude, contactNumber, whatsapp, email, website, openingHours,
          description, servicesOffered, upiId, name, initialStatus
        ]
      );
      const [rows] = await pool.query('SELECT * FROM businesses WHERE id = ?', [result.insertId]);
      return res.status(201).json({ business: normalizeBusiness(rows[0]) });
    }

    const store = readStore();
    const autoSetting = store.platform_settings.find((s) => s.setting_key === 'auto_approve_businesses');
    const initialStatus = autoSetting && autoSetting.setting_value === 'false' ? 'pending' : 'active';

    const newBusiness = {
      id: store.counters.businesses++,
      owner_id: ownerId,
      name,
      category,
      location: derivedLocation,
      city,
      pincode,
      address,
      latitude,
      longitude,
      contact_number: contactNumber,
      email,
      website,
      opening_hours: openingHours,
      description,
      services_offered: servicesOffered,
      logo_url: null,
      photos_json: [],
      social_links_json: {},
      upi_id: upiId,
      upi_name: name,
      is_featured: 0,
      is_verified: 0,
      verification_status: 'not_submitted',
      status: initialStatus,
      view_count: 0,
      avg_rating: 0,
      review_count: 0,
      created_at: new Date().toISOString()
    };
    store.businesses.push(newBusiness);
    writeStore(store);

    return res.status(201).json({ business: newBusiness });
  } catch (err) {
    console.error('Create business error:', err);
    return res.status(500).json({ error: 'Unable to register business right now.' });
  }
});

router.put('/:id', requireAuth, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query('SELECT * FROM businesses WHERE id = ?', [id]);
      if (!rows[0]) return res.status(404).json({ error: 'Business not found.' });
      if (req.user.role !== 'admin' && Number(rows[0].owner_id) !== Number(req.user.id)) {
        return res.status(403).json({ error: 'You do not own this business.' });
      }
      const b = rows[0];
      const nextLocality = req.body.locality !== undefined ? String(req.body.locality || '').trim() || null : b.locality;
      const matchedLoc = nextLocality ? findLocalityByName(nextLocality) : null;
      const photos = Array.isArray(req.body.photos_json) ? JSON.stringify(req.body.photos_json) : b.photos_json ? JSON.stringify(parseJsonField(b.photos_json, [])) : '[]';
      const socials = req.body.social_links_json ? JSON.stringify(req.body.social_links_json) : b.social_links_json ? JSON.stringify(parseJsonField(b.social_links_json, {})) : '{}';

      await pool.query(
        `UPDATE businesses SET
          name = ?, category = ?, locality = ?, location = ?, city = ?, state = ?, pincode = ?, address = ?,
          latitude = ?, longitude = ?, contact_number = ?, whatsapp = ?, email = ?, website = ?,
          opening_hours = ?, description = ?, services_offered = ?, logo_url = ?,
          photos_json = ?, social_links_json = ?, upi_id = ?, upi_name = ?
         WHERE id = ?`,
        [
          String(req.body.name || b.name).trim(),
          String(req.body.category || b.category).trim(),
          nextLocality,
          String(req.body.location || b.location).trim(),
          req.body.city !== undefined ? req.body.city : matchedLoc?.city || b.city,
          req.body.state !== undefined ? req.body.state : matchedLoc?.state || b.state,
          req.body.pincode !== undefined ? req.body.pincode : matchedLoc?.pincode || b.pincode,
          String(req.body.address || b.address).trim(),
          req.body.latitude !== undefined && req.body.latitude !== '' ? Number(req.body.latitude) : matchedLoc?.latitude || b.latitude,
          req.body.longitude !== undefined && req.body.longitude !== '' ? Number(req.body.longitude) : matchedLoc?.longitude || b.longitude,
          String(req.body.contact_number || b.contact_number).trim(),
          req.body.whatsapp !== undefined ? String(req.body.whatsapp || '').trim() || null : b.whatsapp,
          req.body.email !== undefined ? req.body.email : b.email,
          req.body.website !== undefined ? req.body.website : b.website,
          req.body.opening_hours !== undefined ? req.body.opening_hours : b.opening_hours,
          String(req.body.description || b.description).trim(),
          req.body.services_offered !== undefined ? req.body.services_offered : b.services_offered,
          req.body.logo_url !== undefined ? req.body.logo_url : b.logo_url,
          photos,
          socials,
          req.body.upi_id !== undefined ? req.body.upi_id : b.upi_id,
          req.body.upi_name !== undefined ? req.body.upi_name : b.upi_name,
          id
        ]
      );
      const [updated] = await pool.query('SELECT * FROM businesses WHERE id = ?', [id]);
      return res.json({ business: normalizeBusiness(updated[0]) });
    }

    const store = readStore();
    const idx = store.businesses.findIndex((b) => Number(b.id) === id);
    if (idx === -1) return res.status(404).json({ error: 'Business not found.' });
    const b = store.businesses[idx];
    if (req.user.role !== 'admin' && Number(b.owner_id) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'You do not own this business.' });
    }

    store.businesses[idx] = {
      ...b,
      name: String(req.body.name || b.name).trim(),
      category: String(req.body.category || b.category).trim(),
      location: String(req.body.location || b.location).trim(),
      city: req.body.city !== undefined ? req.body.city : b.city,
      pincode: req.body.pincode !== undefined ? req.body.pincode : b.pincode,
      address: String(req.body.address || b.address).trim(),
      latitude: req.body.latitude !== undefined && req.body.latitude !== '' ? Number(req.body.latitude) : b.latitude,
      longitude: req.body.longitude !== undefined && req.body.longitude !== '' ? Number(req.body.longitude) : b.longitude,
      contact_number: String(req.body.contact_number || b.contact_number).trim(),
      email: req.body.email !== undefined ? req.body.email : b.email,
      website: req.body.website !== undefined ? req.body.website : b.website,
      opening_hours: req.body.opening_hours !== undefined ? req.body.opening_hours : b.opening_hours,
      description: String(req.body.description || b.description).trim(),
      services_offered: req.body.services_offered !== undefined ? req.body.services_offered : b.services_offered,
      logo_url: req.body.logo_url !== undefined ? req.body.logo_url : b.logo_url,
      photos_json: Array.isArray(req.body.photos_json) ? req.body.photos_json : b.photos_json || [],
      social_links_json: req.body.social_links_json || b.social_links_json || {},
      upi_id: req.body.upi_id !== undefined ? req.body.upi_id : b.upi_id,
      upi_name: req.body.upi_name !== undefined ? req.body.upi_name : b.upi_name
    };
    writeStore(store);
    return res.json({ business: normalizeBusiness(store.businesses[idx]) });
  } catch (err) {
    console.error('Update business error:', err);
    return res.status(500).json({ error: 'Unable to update business.' });
  }
});

// Owner Booking Time Slots Management
router.get('/:id/slots', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query('SELECT * FROM booking_slots WHERE business_id = ? ORDER BY id ASC', [id]);
      return res.json({ slots: rows });
    }
    const store = readStore();
    return res.json({ slots: store.booking_slots.filter((s) => Number(s.business_id) === id) });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load booking slots.' });
  }
});

router.post('/:id/slots', requireAuth, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const dayOfWeek = String(req.body.day_of_week || 'All Days').trim();
    const startTime = String(req.body.start_time || '').trim();
    const endTime = String(req.body.end_time || '').trim();
    const maxBookings = Math.max(1, Number(req.body.max_bookings || 3));
    if (!startTime || !endTime) return res.status(400).json({ error: 'Start and end time are required.' });

    if (isUsingMySQL()) {
      const pool = getPool();
      const [bRows] = await pool.query('SELECT owner_id FROM businesses WHERE id = ?', [id]);
      if (!bRows[0]) return res.status(404).json({ error: 'Business not found.' });
      if (req.user.role !== 'admin' && Number(bRows[0].owner_id) !== Number(req.user.id)) {
        return res.status(403).json({ error: 'Unauthorized.' });
      }
      const [resInsert] = await pool.query(
        'INSERT INTO booking_slots (business_id, day_of_week, start_time, end_time, max_bookings) VALUES (?, ?, ?, ?, ?)',
        [id, dayOfWeek, startTime, endTime, maxBookings]
      );
      const [rows] = await pool.query('SELECT * FROM booking_slots WHERE id = ?', [resInsert.insertId]);
      return res.status(201).json({ slot: rows[0] });
    }

    const store = readStore();
    const biz = store.businesses.find((b) => Number(b.id) === id);
    if (!biz) return res.status(404).json({ error: 'Business not found.' });
    if (req.user.role !== 'admin' && Number(biz.owner_id) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'Unauthorized.' });
    }
    const slot = {
      id: store.counters.booking_slots++,
      business_id: id,
      day_of_week: dayOfWeek,
      start_time: startTime,
      end_time: endTime,
      max_bookings: maxBookings,
      is_active: 1
    };
    store.booking_slots.push(slot);
    writeStore(store);
    return res.status(201).json({ slot });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to create booking slot.' });
  }
});

router.delete('/:id/slots/:slotId', requireAuth, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const slotId = Number(req.params.slotId);
    if (isUsingMySQL()) {
      const pool = getPool();
      const [bRows] = await pool.query('SELECT owner_id FROM businesses WHERE id = ?', [id]);
      if (!bRows[0]) return res.status(404).json({ error: 'Business not found.' });
      if (req.user.role !== 'admin' && Number(bRows[0].owner_id) !== Number(req.user.id)) {
        return res.status(403).json({ error: 'Unauthorized.' });
      }
      await pool.query('DELETE FROM booking_slots WHERE id = ? AND business_id = ?', [slotId, id]);
      return res.json({ message: 'Slot removed.' });
    }

    const store = readStore();
    const biz = store.businesses.find((b) => Number(b.id) === id);
    if (!biz) return res.status(404).json({ error: 'Business not found.' });
    if (req.user.role !== 'admin' && Number(biz.owner_id) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'Unauthorized.' });
    }
    store.booking_slots = store.booking_slots.filter((s) => !(Number(s.id) === slotId && Number(s.business_id) === id));
    writeStore(store);
    return res.json({ message: 'Slot removed.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to delete slot.' });
  }
});

// Owner Business Verification Submission & History
router.get('/:id/verification', requireAuth, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      const [bRows] = await pool.query('SELECT owner_id, verification_status, is_verified FROM businesses WHERE id = ?', [id]);
      if (!bRows[0]) return res.status(404).json({ error: 'Business not found.' });
      if (req.user.role !== 'admin' && Number(bRows[0].owner_id) !== Number(req.user.id)) {
        return res.status(403).json({ error: 'Unauthorized.' });
      }
      const [history] = await pool.query(
        'SELECT * FROM business_verifications WHERE business_id = ? ORDER BY created_at DESC',
        [id]
      );
      return res.json({ status: bRows[0].verification_status, is_verified: bRows[0].is_verified, history });
    }

    const store = readStore();
    const biz = store.businesses.find((b) => Number(b.id) === id);
    if (!biz) return res.status(404).json({ error: 'Business not found.' });
    if (req.user.role !== 'admin' && Number(biz.owner_id) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'Unauthorized.' });
    }
    const history = store.business_verifications
      .filter((v) => Number(v.business_id) === id)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return res.json({ status: biz.verification_status || 'not_submitted', is_verified: biz.is_verified || 0, history });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load verification details.' });
  }
});

router.post('/:id/verification', requireAuth, requireRole('owner', 'admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const documentType = String(req.body.document_type || '').trim();
    const documentNumber = String(req.body.document_number || '').trim() || null;
    const documentUrl = String(req.body.document_url || '').trim();
    const notes = String(req.body.notes || '').trim() || null;

    if (!documentType || !documentUrl) {
      return res.status(400).json({ error: 'Document type and uploaded supporting document are required.' });
    }

    if (isUsingMySQL()) {
      const pool = getPool();
      const [bRows] = await pool.query('SELECT id, name, owner_id FROM businesses WHERE id = ?', [id]);
      if (!bRows[0]) return res.status(404).json({ error: 'Business not found.' });
      if (req.user.role !== 'admin' && Number(bRows[0].owner_id) !== Number(req.user.id)) {
        return res.status(403).json({ error: 'Unauthorized.' });
      }
      const [resInsert] = await pool.query(
        `INSERT INTO business_verifications (business_id, owner_id, document_type, document_number, document_url, notes, status)
         VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
        [id, req.user.id, documentType, documentNumber, documentUrl, notes]
      );
      await pool.query("UPDATE businesses SET verification_status = 'pending', is_verified = 0 WHERE id = ?", [id]);
      const [admins] = await pool.query("SELECT id, email FROM users WHERE role = 'admin'");
      for (const adm of admins) {
        await notifyUser({
          userId: adm.id,
          type: 'verification_submitted',
          title: 'New Business Verification Request',
          message: `${bRows[0].name} submitted ${documentType} for verification.`,
          link: '/admin-dashboard',
          emailTo: adm.email
        });
      }
      const [rows] = await pool.query('SELECT * FROM business_verifications WHERE id = ?', [resInsert.insertId]);
      return res.status(201).json({ verification: rows[0] });
    }

    const store = readStore();
    const biz = store.businesses.find((b) => Number(b.id) === id);
    if (!biz) return res.status(404).json({ error: 'Business not found.' });
    if (req.user.role !== 'admin' && Number(biz.owner_id) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'Unauthorized.' });
    }
    const verif = {
      id: store.counters.business_verifications++,
      business_id: id,
      owner_id: Number(req.user.id),
      document_type: documentType,
      document_number: documentNumber,
      document_url: documentUrl,
      notes,
      status: 'pending',
      admin_remarks: null,
      reviewed_by: null,
      reviewed_at: null,
      created_at: new Date().toISOString()
    };
    store.business_verifications.push(verif);
    biz.verification_status = 'pending';
    biz.is_verified = 0;
    writeStore(store);

    const admins = store.users.filter((u) => u.role === 'admin');
    for (const adm of admins) {
      await notifyUser({
        userId: adm.id,
        type: 'verification_submitted',
        title: 'New Business Verification Request',
        message: `${biz.name} submitted ${documentType} for verification.`,
        link: '/admin-dashboard',
        emailTo: adm.email
      });
    }

    return res.status(201).json({ verification: verif });
  } catch (err) {
    console.error('Submit verification error:', err);
    return res.status(500).json({ error: 'Unable to submit verification request.' });
  }
});

module.exports = router;
