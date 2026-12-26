const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const {
  DEFAULT_CATEGORIES,
  SEED_BUSINESSES,
  buildSeedUsers,
  SEED_PRODUCTS,
  SEED_SERVICES,
  SEED_OFFERS,
  SEED_SLOTS,
  SEED_REVIEWS,
  SEED_SETTINGS
} = require('./seedData');
const { DISCOVERY_CATEGORIES, MANGALORE_BUSINESSES, MANGALORE_LOCALITIES } = require('./mangaloreLocations');

const STORE_PATH = path.join(__dirname, '..', 'data', 'runtime-store.json');

let pool = null;
let useFallback = false;

function nextId(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return 1;
  return Math.max(...rows.map((r) => Number(r.id) || 0)) + 1;
}

function ensureStoreShape(raw) {
  const store = raw && typeof raw === 'object' ? raw : {};
  if (!Array.isArray(store.users) || store.users.length === 0) {
    store.users = buildSeedUsers();
  }
  if (!Array.isArray(store.business_categories) || store.business_categories.length === 0) {
    store.business_categories = DEFAULT_CATEGORIES.map((c, idx) => ({
      id: idx + 1,
      ...c,
      created_at: '2026-01-01T00:00:00.000Z'
    }));
  }
  if (!Array.isArray(store.businesses) || store.businesses.length === 0) {
    store.businesses = SEED_BUSINESSES.map((b) => ({ ...b }));
  } else {
    store.businesses = store.businesses.map((b) => {
      const seedMatch = SEED_BUSINESSES.find((sb) => Number(sb.id) === Number(b.id));
      return {
        city: seedMatch?.city || 'Bengaluru',
        pincode: seedMatch?.pincode || '560001',
        latitude: seedMatch?.latitude ?? 12.9716,
        longitude: seedMatch?.longitude ?? 77.5946,
        logo_url: null,
        photos_json: [],
        social_links_json: {},
        upi_id: seedMatch?.upi_id || null,
        upi_name: b.name,
        is_verified: seedMatch?.is_verified ?? 0,
        verification_status: seedMatch?.verification_status || 'not_submitted',
        status: 'active',
        view_count: seedMatch?.view_count ?? 0,
        avg_rating: seedMatch?.avg_rating ?? 0,
        review_count: seedMatch?.review_count ?? 0,
        ...b,
        owner_id: b.owner_id ?? seedMatch?.owner_id ?? null
      };
    });
  }

  if (!Array.isArray(store.business_verifications)) store.business_verifications = [];
  if (!Array.isArray(store.products)) store.products = SEED_PRODUCTS.map((p) => ({ ...p }));
  if (!Array.isArray(store.services)) store.services = SEED_SERVICES.map((s) => ({ ...s }));
  if (!Array.isArray(store.booking_slots)) store.booking_slots = SEED_SLOTS.map((s) => ({ ...s }));
  if (!Array.isArray(store.bookings)) store.bookings = [];
  if (!Array.isArray(store.favourite_businesses)) store.favourite_businesses = [];
  if (!Array.isArray(store.wishlist_items)) store.wishlist_items = [];
  if (!Array.isArray(store.reviews)) store.reviews = SEED_REVIEWS.map((r) => ({ ...r }));
  if (!Array.isArray(store.recently_viewed)) store.recently_viewed = [];
  if (!Array.isArray(store.offers)) store.offers = SEED_OFFERS.map((o) => ({ ...o }));
  if (!Array.isArray(store.complaints)) store.complaints = [];
  if (!Array.isArray(store.notifications)) store.notifications = [];
  if (!Array.isArray(store.payments)) store.payments = [];
  if (!Array.isArray(store.admin_logs)) store.admin_logs = [];
  if (!Array.isArray(store.contact_messages)) store.contact_messages = [];
  if (!Array.isArray(store.platform_settings)) {
    store.platform_settings = SEED_SETTINGS.map((s) => ({ ...s, updated_at: new Date().toISOString() }));
  }

  const prevCounters = store.counters || {};
  store.counters = {
    users: Math.max(prevCounters.users || 1, nextId(store.users)),
    business_categories: Math.max(prevCounters.business_categories || 1, nextId(store.business_categories)),
    businesses: Math.max(prevCounters.businesses || 1, nextId(store.businesses)),
    business_verifications: Math.max(prevCounters.business_verifications || 1, nextId(store.business_verifications)),
    products: Math.max(prevCounters.products || 1, nextId(store.products)),
    services: Math.max(prevCounters.services || 1, nextId(store.services)),
    booking_slots: Math.max(prevCounters.booking_slots || 1, nextId(store.booking_slots)),
    bookings: Math.max(prevCounters.bookings || 1, nextId(store.bookings)),
    favourite_businesses: Math.max(prevCounters.favourite_businesses || 1, nextId(store.favourite_businesses)),
    wishlist_items: Math.max(prevCounters.wishlist_items || 1, nextId(store.wishlist_items)),
    reviews: Math.max(prevCounters.reviews || 1, nextId(store.reviews)),
    recently_viewed: Math.max(prevCounters.recently_viewed || 1, nextId(store.recently_viewed)),
    offers: Math.max(prevCounters.offers || 1, nextId(store.offers)),
    complaints: Math.max(prevCounters.complaints || 1, nextId(store.complaints)),
    notifications: Math.max(prevCounters.notifications || 1, nextId(store.notifications)),
    payments: Math.max(prevCounters.payments || 1, nextId(store.payments)),
    admin_logs: Math.max(prevCounters.admin_logs || 1, nextId(store.admin_logs)),
    contact_messages: Math.max(prevCounters.contact_messages || 1, nextId(store.contact_messages))
  };

  return store;
}

function readStore() {
  const dir = path.dirname(STORE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial = ensureStoreShape({});
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
  const upgraded = ensureStoreShape(parsed);
  return upgraded;
}

function writeStore(data) {
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
}

async function ensureColumn(activePool, dbName, tableName, columnName, definitionSql) {
  const [rows] = await activePool.query(
    `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [dbName, tableName, columnName]
  );
  if (Number(rows[0]?.cnt || 0) === 0) {
    await activePool.query(`ALTER TABLE \`${tableName}\` ADD COLUMN ${definitionSql}`);
  }
}

async function ensureMySQLSchema(activePool, dbName) {
  await activePool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      full_name VARCHAR(120) NOT NULL,
      email VARCHAR(160) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      role ENUM('customer', 'owner', 'admin') NOT NULL DEFAULT 'customer',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await activePool.query(`ALTER TABLE users MODIFY COLUMN role ENUM('customer', 'owner', 'admin') NOT NULL DEFAULT 'customer'`);
  await ensureColumn(activePool, dbName, 'users', 'phone', 'phone VARCHAR(40) NULL');
  await ensureColumn(activePool, dbName, 'users', 'address', 'address VARCHAR(255) NULL');
  await ensureColumn(activePool, dbName, 'users', 'city', 'city VARCHAR(120) NULL');
  await ensureColumn(activePool, dbName, 'users', 'pincode', 'pincode VARCHAR(20) NULL');
  await ensureColumn(activePool, dbName, 'users', 'avatar_url', 'avatar_url VARCHAR(255) NULL');
  await ensureColumn(activePool, dbName, 'users', 'status', "status ENUM('active','suspended') NOT NULL DEFAULT 'active'");

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS business_categories (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(80) NOT NULL UNIQUE,
      slug VARCHAR(100) NOT NULL UNIQUE,
      description VARCHAR(255) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS businesses (
      id INT AUTO_INCREMENT PRIMARY KEY,
      owner_id INT NULL,
      name VARCHAR(160) NOT NULL,
      category VARCHAR(80) NOT NULL,
      location VARCHAR(120) NOT NULL,
      address VARCHAR(255) NOT NULL,
      contact_number VARCHAR(40) NOT NULL,
      email VARCHAR(160) NULL,
      website VARCHAR(255) NULL,
      opening_hours VARCHAR(120) NULL,
      description TEXT NOT NULL,
      services_offered TEXT NULL,
      is_featured TINYINT(1) NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_business_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE SET NULL
    )
  `);

  await ensureColumn(activePool, dbName, 'businesses', 'locality', 'locality VARCHAR(100) NULL');
  await ensureColumn(activePool, dbName, 'businesses', 'city', 'city VARCHAR(100) NULL');
  await ensureColumn(activePool, dbName, 'businesses', 'state', 'state VARCHAR(80) NULL');
  await ensureColumn(activePool, dbName, 'businesses', 'pincode', 'pincode VARCHAR(20) NULL');
  await ensureColumn(activePool, dbName, 'businesses', 'whatsapp', 'whatsapp VARCHAR(40) NULL');
  await ensureColumn(activePool, dbName, 'businesses', 'latitude', 'latitude DECIMAL(10,7) NULL');
  await ensureColumn(activePool, dbName, 'businesses', 'longitude', 'longitude DECIMAL(10,7) NULL');
  await ensureColumn(activePool, dbName, 'businesses', 'logo_url', 'logo_url VARCHAR(255) NULL');
  await ensureColumn(activePool, dbName, 'businesses', 'photos_json', 'photos_json JSON NULL');
  await ensureColumn(activePool, dbName, 'businesses', 'social_links_json', 'social_links_json JSON NULL');
  await ensureColumn(activePool, dbName, 'businesses', 'upi_id', 'upi_id VARCHAR(120) NULL');
  await ensureColumn(activePool, dbName, 'businesses', 'upi_name', 'upi_name VARCHAR(120) NULL');
  await ensureColumn(activePool, dbName, 'businesses', 'is_verified', 'is_verified TINYINT(1) NOT NULL DEFAULT 0');
  await ensureColumn(
    activePool,
    dbName,
    'businesses',
    'verification_status',
    "verification_status ENUM('not_submitted','pending','approved','rejected','resubmission_required') NOT NULL DEFAULT 'not_submitted'"
  );
  await ensureColumn(
    activePool,
    dbName,
    'businesses',
    'status',
    "status ENUM('active','pending','rejected','suspended') NOT NULL DEFAULT 'active'"
  );
  await ensureColumn(activePool, dbName, 'businesses', 'view_count', 'view_count INT NOT NULL DEFAULT 0');
  await ensureColumn(activePool, dbName, 'businesses', 'avg_rating', 'avg_rating DECIMAL(3,2) NOT NULL DEFAULT 0.00');
  await ensureColumn(activePool, dbName, 'businesses', 'review_count', 'review_count INT NOT NULL DEFAULT 0');

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS business_verifications (
      id INT AUTO_INCREMENT PRIMARY KEY,
      business_id INT NOT NULL,
      owner_id INT NOT NULL,
      document_type VARCHAR(80) NOT NULL,
      document_number VARCHAR(120) NULL,
      document_url VARCHAR(255) NOT NULL,
      notes TEXT NULL,
      status ENUM('pending','approved','rejected','resubmission_required') NOT NULL DEFAULT 'pending',
      admin_remarks TEXT NULL,
      reviewed_by INT NULL,
      reviewed_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_verif_business FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      CONSTRAINT fk_verif_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS products (
      id INT AUTO_INCREMENT PRIMARY KEY,
      business_id INT NOT NULL,
      name VARCHAR(160) NOT NULL,
      category VARCHAR(80) NULL,
      description TEXT NULL,
      price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
      image_url VARCHAR(255) NULL,
      is_available TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_product_business FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    )
  `);

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS services (
      id INT AUTO_INCREMENT PRIMARY KEY,
      business_id INT NOT NULL,
      name VARCHAR(160) NOT NULL,
      category VARCHAR(80) NULL,
      description TEXT NULL,
      price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
      duration_minutes INT NOT NULL DEFAULT 30,
      image_url VARCHAR(255) NULL,
      is_available TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_service_business FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    )
  `);
  await ensureColumn(activePool, dbName, 'services', 'image_url', 'image_url VARCHAR(255) NULL');

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS booking_slots (
      id INT AUTO_INCREMENT PRIMARY KEY,
      business_id INT NOT NULL,
      day_of_week VARCHAR(20) NOT NULL DEFAULT 'All Days',
      start_time VARCHAR(20) NOT NULL,
      end_time VARCHAR(20) NOT NULL,
      max_bookings INT NOT NULL DEFAULT 3,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      CONSTRAINT fk_slot_business FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    )
  `);

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS bookings (
      id INT AUTO_INCREMENT PRIMARY KEY,
      booking_ref VARCHAR(40) NOT NULL UNIQUE,
      business_id INT NOT NULL,
      customer_id INT NOT NULL,
      service_id INT NULL,
      service_name VARCHAR(160) NOT NULL,
      booking_date DATE NOT NULL,
      time_slot VARCHAR(40) NOT NULL,
      notes TEXT NULL,
      amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
      status ENUM('pending','confirmed','rejected','cancelled','completed') NOT NULL DEFAULT 'pending',
      payment_status ENUM('unpaid','pending_verification','paid','failed') NOT NULL DEFAULT 'unpaid',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_booking_business FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      CONSTRAINT fk_booking_customer FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_booking_service FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE SET NULL
    )
  `);

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS favourite_businesses (
      id INT AUTO_INCREMENT PRIMARY KEY,
      customer_id INT NOT NULL,
      business_id INT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uniq_fav_business (customer_id, business_id),
      CONSTRAINT fk_fav_customer FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_fav_business FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    )
  `);

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS wishlist_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      customer_id INT NOT NULL,
      item_type ENUM('product','service') NOT NULL,
      item_id INT NOT NULL,
      business_id INT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uniq_wishlist_item (customer_id, item_type, item_id),
      CONSTRAINT fk_wish_customer FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_wish_business FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    )
  `);

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS reviews (
      id INT AUTO_INCREMENT PRIMARY KEY,
      business_id INT NOT NULL,
      customer_id INT NOT NULL,
      rating TINYINT NOT NULL,
      comment TEXT NOT NULL,
      owner_reply TEXT NULL,
      owner_replied_at TIMESTAMP NULL,
      is_reported TINYINT(1) NOT NULL DEFAULT 0,
      report_reason VARCHAR(255) NULL,
      reported_by INT NULL,
      status ENUM('published','removed') NOT NULL DEFAULT 'published',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_review_business FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      CONSTRAINT fk_review_customer FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS recently_viewed (
      id INT AUTO_INCREMENT PRIMARY KEY,
      customer_id INT NOT NULL,
      item_type ENUM('business','product','service') NOT NULL,
      item_id INT NOT NULL,
      business_id INT NULL,
      viewed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uniq_recent_view (customer_id, item_type, item_id),
      CONSTRAINT fk_recent_customer FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS offers (
      id INT AUTO_INCREMENT PRIMARY KEY,
      business_id INT NOT NULL,
      title VARCHAR(160) NOT NULL,
      description TEXT NOT NULL,
      discount_type ENUM('percentage','fixed') NOT NULL DEFAULT 'percentage',
      discount_value DECIMAL(10,2) NOT NULL DEFAULT 10.00,
      promo_code VARCHAR(40) NULL,
      terms TEXT NULL,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      is_reported TINYINT(1) NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_offer_business FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    )
  `);

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS complaints (
      id INT AUTO_INCREMENT PRIMARY KEY,
      reference_number VARCHAR(40) NOT NULL UNIQUE,
      customer_id INT NOT NULL,
      business_id INT NOT NULL,
      subject VARCHAR(180) NOT NULL,
      description TEXT NOT NULL,
      image_url VARCHAR(255) NULL,
      status ENUM('open','in_review','resolved','closed') NOT NULL DEFAULT 'open',
      owner_response TEXT NULL,
      admin_response TEXT NULL,
      assigned_to INT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_complaint_customer FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_complaint_business FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    )
  `);

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      type VARCHAR(60) NOT NULL,
      title VARCHAR(160) NOT NULL,
      message TEXT NOT NULL,
      link VARCHAR(255) NULL,
      is_read TINYINT(1) NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS payments (
      id INT AUTO_INCREMENT PRIMARY KEY,
      payment_ref VARCHAR(60) NOT NULL UNIQUE,
      booking_id INT NULL,
      business_id INT NOT NULL,
      customer_id INT NOT NULL,
      amount DECIMAL(10,2) NOT NULL,
      upi_uri TEXT NULL,
      gateway_provider VARCHAR(40) NOT NULL DEFAULT 'upi_qr',
      gateway_order_id VARCHAR(120) NULL,
      gateway_payment_id VARCHAR(120) NULL,
      customer_utr_note VARCHAR(120) NULL,
      status ENUM('created','pending_provider_verification','verified','failed','cancelled') NOT NULL DEFAULT 'created',
      verified_by INT NULL,
      verified_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_payment_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE SET NULL,
      CONSTRAINT fk_payment_business FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      CONSTRAINT fk_payment_customer FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  await activePool.query(
    "ALTER TABLE payments MODIFY COLUMN status ENUM('created','pending_provider_verification','verified','failed','cancelled') NOT NULL DEFAULT 'created'"
  );

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS localities (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL UNIQUE,
      city VARCHAR(100) NOT NULL DEFAULT 'Mangalore',
      state VARCHAR(80) NOT NULL DEFAULT 'Karnataka',
      pincode VARCHAR(20) NOT NULL,
      latitude DECIMAL(10,7) NOT NULL,
      longitude DECIMAL(10,7) NOT NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS enquiries (
      id INT AUTO_INCREMENT PRIMARY KEY,
      business_id INT NOT NULL,
      customer_id INT NULL,
      customer_name VARCHAR(120) NOT NULL,
      customer_email VARCHAR(160) NOT NULL,
      customer_phone VARCHAR(40) NULL,
      subject VARCHAR(180) NOT NULL,
      message TEXT NOT NULL,
      owner_reply TEXT NULL,
      replied_at TIMESTAMP NULL,
      status ENUM('open','replied','closed') NOT NULL DEFAULT 'open',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_enquiry_business FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      CONSTRAINT fk_enquiry_customer FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE SET NULL
    )
  `);

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS password_resets (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      email VARCHAR(160) NOT NULL,
      token_hash VARCHAR(128) NOT NULL,
      expires_at DATETIME NOT NULL,
      used_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_reset_token (token_hash),
      CONSTRAINT fk_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS admin_logs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      admin_id INT NULL,
      action VARCHAR(120) NOT NULL,
      target_type VARCHAR(60) NULL,
      target_id INT NULL,
      details TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS platform_settings (
      setting_key VARCHAR(80) PRIMARY KEY,
      setting_value TEXT NOT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS contact_messages (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      email VARCHAR(160) NOT NULL,
      subject VARCHAR(180) NOT NULL,
      message TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Seed categories safely (preserve existing + ensure all discovery categories exist)
  const allCats = [...DEFAULT_CATEGORIES, ...DISCOVERY_CATEGORIES];
  for (const c of allCats) {
    await activePool.query(
      'INSERT IGNORE INTO business_categories (name, slug, description) VALUES (?, ?, ?)',
      [c.name, c.slug, c.description]
    );
  }

  // Seed demo users if no admin exists
  const [adminCheck] = await activePool.query("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
  if (adminCheck.length === 0) {
    const seedUsers = buildSeedUsers();
    for (const u of seedUsers) {
      const [exists] = await activePool.query('SELECT id FROM users WHERE email = ?', [u.email]);
      if (exists.length === 0) {
        await activePool.query(
          'INSERT INTO users (full_name, email, password_hash, role, phone, address, city, pincode, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [u.full_name, u.email, u.password_hash, u.role, u.phone, u.address, u.city, u.pincode, u.status]
        );
      }
    }
  }

  // Seed all 15 Mangalore localities safely
  for (const loc of MANGALORE_LOCALITIES) {
    await activePool.query(
      'INSERT IGNORE INTO localities (name, city, state, pincode, latitude, longitude) VALUES (?, ?, ?, ?, ?, ?)',
      [loc.name, loc.city, loc.state, loc.pincode, loc.latitude, loc.longitude]
    );
  }

  // Seed Mangalore, Karnataka businesses safely if none exist yet, and ensure new localities have businesses too
  const [ownerRows] = await activePool.query("SELECT id FROM users WHERE email = 'owner@localbiz.in' LIMIT 1");
  const ownerId = ownerRows[0]?.id || null;
  for (const b of MANGALORE_BUSINESSES) {
    const [exists] = await activePool.query('SELECT id FROM businesses WHERE name = ? LIMIT 1', [b.name]);
    if (exists.length === 0) {
      await activePool.query(
        `INSERT INTO businesses
          (owner_id, name, category, locality, location, city, state, pincode, address, latitude, longitude, contact_number, email, website, opening_hours, description, services_offered, upi_id, upi_name, is_featured, is_verified, verification_status, status, view_count, avg_rating, review_count)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
        [
          ownerId,
          b.name,
          b.category,
          b.locality,
          b.location,
          b.city,
          b.state,
          b.pincode,
          b.address,
          b.latitude,
          b.longitude,
          b.contact_number,
          b.email || null,
          b.website || null,
          b.opening_hours,
          b.description,
          b.services_offered || null,
          b.upi_id || null,
          b.name,
          b.is_featured || 0,
          b.is_verified || 0,
          b.verification_status || 'not_submitted',
          b.view_count || 0,
          b.avg_rating || 0,
          b.review_count || 0
        ]
      );
    }
  }

  // Seed businesses if empty
  const [bizCount] = await activePool.query('SELECT COUNT(*) AS cnt FROM businesses');
  if (Number(bizCount[0]?.cnt || 0) === 0) {
    const [ownerRows] = await activePool.query("SELECT id FROM users WHERE email = 'owner@localbiz.in' LIMIT 1");
    const ownerId = ownerRows[0]?.id || null;
    for (const b of SEED_BUSINESSES) {
      await activePool.query(
        `INSERT INTO businesses
          (owner_id, name, category, location, city, pincode, address, latitude, longitude, contact_number, email, website, opening_hours, description, services_offered, upi_id, upi_name, is_featured, is_verified, verification_status, status, view_count, avg_rating, review_count)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          b.owner_id ? ownerId : null,
          b.name,
          b.category,
          b.location,
          b.city,
          b.pincode,
          b.address,
          b.latitude,
          b.longitude,
          b.contact_number,
          b.email,
          b.website,
          b.opening_hours,
          b.description,
          b.services_offered,
          b.upi_id,
          b.upi_name,
          b.is_featured,
          b.is_verified,
          b.verification_status,
          b.status,
          b.view_count,
          b.avg_rating,
          b.review_count
        ]
      );
    }
  }

  // Seed products, services, offers, slots if empty
  const [prodCount] = await activePool.query('SELECT COUNT(*) AS cnt FROM products');
  if (Number(prodCount[0]?.cnt || 0) === 0) {
    const [bizRows] = await activePool.query('SELECT id FROM businesses ORDER BY id ASC LIMIT 5');
    if (bizRows.length > 0) {
      for (const p of SEED_PRODUCTS) {
        const targetBiz = bizRows[Math.min(p.business_id - 1, bizRows.length - 1)]?.id || bizRows[0].id;
        await activePool.query(
          'INSERT INTO products (business_id, name, category, description, price, is_available) VALUES (?, ?, ?, ?, ?, ?)',
          [targetBiz, p.name, p.category, p.description, p.price, p.is_available]
        );
      }
    }
  }

  const [srvCount] = await activePool.query('SELECT COUNT(*) AS cnt FROM services');
  if (Number(srvCount[0]?.cnt || 0) === 0) {
    const [bizRows] = await activePool.query('SELECT id FROM businesses ORDER BY id ASC LIMIT 5');
    if (bizRows.length > 0) {
      for (const s of SEED_SERVICES) {
        const targetBiz = bizRows[Math.min(s.business_id - 1, bizRows.length - 1)]?.id || bizRows[0].id;
        await activePool.query(
          'INSERT INTO services (business_id, name, category, description, price, duration_minutes, is_available) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [targetBiz, s.name, s.category, s.description, s.price, s.duration_minutes, s.is_available]
        );
      }
    }
  }

  const [offerCount] = await activePool.query('SELECT COUNT(*) AS cnt FROM offers');
  if (Number(offerCount[0]?.cnt || 0) === 0) {
    const [bizRows] = await activePool.query('SELECT id FROM businesses ORDER BY id ASC LIMIT 5');
    if (bizRows.length > 0) {
      for (const o of SEED_OFFERS) {
        const targetBiz = bizRows[Math.min(o.business_id - 1, bizRows.length - 1)]?.id || bizRows[0].id;
        await activePool.query(
          'INSERT INTO offers (business_id, title, description, discount_type, discount_value, promo_code, terms, start_date, end_date, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [targetBiz, o.title, o.description, o.discount_type, o.discount_value, o.promo_code, o.terms, o.start_date, o.end_date, o.is_active]
        );
      }
    }
  }

  const [slotCount] = await activePool.query('SELECT COUNT(*) AS cnt FROM booking_slots');
  if (Number(slotCount[0]?.cnt || 0) === 0) {
    const [bizRows] = await activePool.query('SELECT id FROM businesses ORDER BY id ASC LIMIT 5');
    if (bizRows.length > 0) {
      for (const sl of SEED_SLOTS) {
        const targetBiz = bizRows[Math.min(sl.business_id - 1, bizRows.length - 1)]?.id || bizRows[0].id;
        await activePool.query(
          'INSERT INTO booking_slots (business_id, day_of_week, start_time, end_time, max_bookings, is_active) VALUES (?, ?, ?, ?, ?, ?)',
          [targetBiz, sl.day_of_week, sl.start_time, sl.end_time, sl.max_bookings, sl.is_active]
        );
      }
    }
  }

  for (const st of SEED_SETTINGS) {
    await activePool.query(
      'INSERT IGNORE INTO platform_settings (setting_key, setting_value) VALUES (?, ?)',
      [st.setting_key, st.setting_value]
    );
  }
}

async function initDatabase() {
  if (process.env.ALLOW_JSON_FALLBACK === 'true') {
    pool = null;
    useFallback = true;
    const upgraded = readStore();
    writeStore(upgraded);
    console.warn(
      'ALLOW_JSON_FALLBACK=true is set. Running with local JSON store at backend/data/runtime-store.json.'
    );
    return;
  }

  const dbHost = process.env.DB_HOST || 'localhost';
  const dbName = process.env.DB_NAME || 'localbiz_db';
  const isLocalHost = dbHost === 'localhost' || dbHost === '127.0.0.1' || dbHost === '::1';
  const isProduction = process.env.NODE_ENV === 'production';

  const connConfig = {
    host: dbHost,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    dateStrings: true,
    // Restrict allowPublicKeyRetrieval to trusted local development only.
    // For production/remote hosts, configure TLS (ssl) or a pinned serverPublicKey.
    ...(!isProduction && isLocalHost ? { allowPublicKeyRetrieval: true } : {})
  };

  const poolConfig = {
    ...connConfig,
    database: dbName,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
  };

  try {
    const setupConn = await mysql.createConnection(connConfig);
    await setupConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName.replace(/`/g, '')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await setupConn.end();

    pool = mysql.createPool(poolConfig);
    await pool.query('SELECT 1');
    await ensureMySQLSchema(pool, dbName);
    useFallback = false;
    console.log(`Connected to MySQL database "${dbName}" on ${connConfig.host}:${connConfig.port}`);
  } catch (err) {
    pool = null;
    useFallback = false;
    if (err.code === 'ER_ACCESS_DENIED_ERROR') {
      console.error(
        `MySQL authentication failed for "${connConfig.user}@${connConfig.host}:${connConfig.port}". Set valid DB_USER and DB_PASSWORD in .env.`
      );
    } else {
      console.error(`MySQL connection/migration failed (${err.code || err.message}).`);
    }
    throw err;
  }
}

async function withTransaction(fn) {
  if (!isUsingMySQL()) {
    return fn(null);
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

function isUsingMySQL() {
  return !useFallback && pool !== null;
}

function getPool() {
  return pool;
}

module.exports = {
  initDatabase,
  isUsingMySQL,
  getPool,
  withTransaction,
  readStore,
  writeStore
};
