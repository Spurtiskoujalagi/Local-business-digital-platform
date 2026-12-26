const jwt = require('jsonwebtoken');
const { isUsingMySQL, getPool, readStore } = require('../config/db');

const JWT_SECRET = process.env.JWT_SECRET || 'localbiz_dev_secret_change_in_production';

function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      role: user.role
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function extractPayload(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

async function fetchActiveUser(userId) {
  if (isUsingMySQL()) {
    const pool = getPool();
    const [rows] = await pool.query(
      'SELECT id, full_name, email, role, phone, address, city, pincode, avatar_url, status, created_at FROM users WHERE id = ?',
      [userId]
    );
    return rows[0] || null;
  }
  const store = readStore();
  const u = store.users.find((x) => Number(x.id) === Number(userId));
  if (!u) return null;
  const { password_hash, ...safe } = u;
  return safe;
}

async function optionalAuth(req, _res, next) {
  const payload = extractPayload(req);
  if (!payload) {
    req.user = null;
    return next();
  }
  try {
    const user = await fetchActiveUser(payload.id);
    req.user = user && user.status !== 'suspended' ? user : null;
  } catch {
    req.user = null;
  }
  next();
}

async function requireAuth(req, res, next) {
  const payload = extractPayload(req);
  if (!payload) {
    return res.status(401).json({ error: 'Authentication required. Please log in to continue.' });
  }
  try {
    const user = await fetchActiveUser(payload.id);
    if (!user) {
      return res.status(401).json({ error: 'Account not found. Please log in again.' });
    }
    if (user.status === 'suspended') {
      return res.status(403).json({ error: 'Your account has been suspended. Please contact support.' });
    }
    req.user = user;
    next();
  } catch (err) {
    console.error('Auth lookup error:', err);
    return res.status(500).json({ error: 'Unable to verify authentication.' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action.' });
    }
    next();
  };
}

module.exports = {
  signToken,
  optionalAuth,
  requireAuth,
  requireRole
};
