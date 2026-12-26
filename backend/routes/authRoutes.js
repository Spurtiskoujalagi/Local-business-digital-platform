const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { isUsingMySQL, getPool, readStore, writeStore } = require('../config/db');
const { signToken, requireAuth } = require('../middleware/auth');
const { isEmailConfigured, sendEmailIfConfigured } = require('../services/notificationService');

const router = express.Router();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.post('/register', async (req, res) => {
  try {
    const fullName = String(req.body.full_name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const role = req.body.role === 'owner' ? 'owner' : 'customer';
    const phone = String(req.body.phone || '').trim() || null;
    const city = String(req.body.city || '').trim() || null;
    const pincode = String(req.body.pincode || '').trim() || null;

    const fieldErrors = {};
    if (fullName.length < 2) fieldErrors.full_name = 'Please enter your full name (at least 2 characters).';
    if (!EMAIL_REGEX.test(email)) fieldErrors.email = 'Please enter a valid email address.';
    if (password.length < 6) fieldErrors.password = 'Password must be at least 6 characters long.';

    if (Object.keys(fieldErrors).length > 0) {
      return res.status(400).json({ error: 'Please fix the highlighted fields.', fieldErrors });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    if (isUsingMySQL()) {
      const pool = getPool();
      const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
      if (existing.length > 0) {
        return res.status(409).json({
          error: 'An account with this email already exists.',
          fieldErrors: { email: 'This email is already registered.' }
        });
      }

      const [result] = await pool.query(
        'INSERT INTO users (full_name, email, password_hash, role, phone, city, pincode) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [fullName, email, passwordHash, role, phone, city, pincode]
      );

      const user = { id: result.insertId, full_name: fullName, email, role, phone, city, pincode, status: 'active' };
      const token = signToken(user);
      return res.status(201).json({ user, token });
    }

    const store = readStore();
    if (store.users.some((u) => u.email === email)) {
      return res.status(409).json({
        error: 'An account with this email already exists.',
        fieldErrors: { email: 'This email is already registered.' }
      });
    }

    const newUser = {
      id: store.counters.users++,
      full_name: fullName,
      email,
      password_hash: passwordHash,
      role,
      phone,
      address: null,
      city,
      pincode,
      avatar_url: null,
      status: 'active',
      created_at: new Date().toISOString()
    };
    store.users.push(newUser);
    writeStore(store);

    const { password_hash, ...safeUser } = newUser;
    const token = signToken(safeUser);
    return res.status(201).json({ user: safeUser, token });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Unable to create account right now. Please try again.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    const fieldErrors = {};
    if (!EMAIL_REGEX.test(email)) fieldErrors.email = 'Please enter a valid email address.';
    if (!password) fieldErrors.password = 'Please enter your password.';
    if (Object.keys(fieldErrors).length > 0) {
      return res.status(400).json({ error: 'Please fix the highlighted fields.', fieldErrors });
    }

    let foundUser = null;
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query(
        'SELECT id, full_name, email, password_hash, role, phone, address, city, pincode, avatar_url, status FROM users WHERE email = ?',
        [email]
      );
      foundUser = rows[0] || null;
    } else {
      const store = readStore();
      foundUser = store.users.find((u) => u.email === email) || null;
    }

    if (!foundUser) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (foundUser.status === 'suspended') {
      return res.status(403).json({ error: 'This account is currently suspended. Contact support for help.' });
    }

    const valid = await bcrypt.compare(password, foundUser.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const { password_hash, ...safeUser } = foundUser;
    const token = signToken(safeUser);
    return res.json({ user: safeUser, token });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Unable to sign in right now. Please try again.' });
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.put('/profile', requireAuth, async (req, res) => {
  try {
    const fullName = String(req.body.full_name || '').trim();
    const phone = String(req.body.phone || '').trim() || null;
    const address = String(req.body.address || '').trim() || null;
    const city = String(req.body.city || '').trim() || null;
    const pincode = String(req.body.pincode || '').trim() || null;
    const avatarUrl = String(req.body.avatar_url || '').trim() || req.user.avatar_url || null;

    if (fullName.length < 2) {
      return res.status(400).json({
        error: 'Please enter a valid name.',
        fieldErrors: { full_name: 'Name must be at least 2 characters.' }
      });
    }

    if (isUsingMySQL()) {
      const pool = getPool();
      await pool.query(
        'UPDATE users SET full_name = ?, phone = ?, address = ?, city = ?, pincode = ?, avatar_url = ? WHERE id = ?',
        [fullName, phone, address, city, pincode, avatarUrl, req.user.id]
      );
      const [rows] = await pool.query(
        'SELECT id, full_name, email, role, phone, address, city, pincode, avatar_url, status, created_at FROM users WHERE id = ?',
        [req.user.id]
      );
      return res.json({ user: rows[0] });
    }

    const store = readStore();
    const idx = store.users.findIndex((u) => Number(u.id) === Number(req.user.id));
    if (idx === -1) return res.status(404).json({ error: 'User not found.' });
    store.users[idx] = {
      ...store.users[idx],
      full_name: fullName,
      phone,
      address,
      city,
      pincode,
      avatar_url: avatarUrl
    };
    writeStore(store);
    const { password_hash, ...safeUser } = store.users[idx];
    return res.json({ user: safeUser });
  } catch (err) {
    console.error('Update profile error:', err);
    return res.status(500).json({ error: 'Unable to update profile.' });
  }
});

router.put('/password', requireAuth, async (req, res) => {
  try {
    const currentPassword = String(req.body.current_password || '');
    const newPassword = String(req.body.new_password || '');

    if (!currentPassword || newPassword.length < 6) {
      return res.status(400).json({ error: 'Current password and a new password (min 6 chars) are required.' });
    }

    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
      if (!rows[0] || !(await bcrypt.compare(currentPassword, rows[0].password_hash))) {
        return res.status(400).json({ error: 'Current password is incorrect.' });
      }
      const nextHash = await bcrypt.hash(newPassword, 10);
      await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [nextHash, req.user.id]);
      return res.json({ message: 'Password updated successfully.' });
    }

    const store = readStore();
    const user = store.users.find((u) => Number(u.id) === Number(req.user.id));
    if (!user || !(await bcrypt.compare(currentPassword, user.password_hash))) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }
    user.password_hash = await bcrypt.hash(newPassword, 10);
    writeStore(store);
    return res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    console.error('Password update error:', err);
    return res.status(500).json({ error: 'Unable to update password.' });
  }
});

router.delete('/account', requireAuth, async (req, res) => {
  try {
    if (req.user.role === 'admin') {
      return res.status(400).json({ error: 'Administrator accounts cannot be self-deleted.' });
    }
    if (isUsingMySQL()) {
      const pool = getPool();
      await pool.query('DELETE FROM users WHERE id = ?', [req.user.id]);
      return res.json({ message: 'Account deleted successfully.' });
    }
    const store = readStore();
    store.users = store.users.filter((u) => Number(u.id) !== Number(req.user.id));
    writeStore(store);
    return res.json({ message: 'Account deleted successfully.' });
  } catch (err) {
    console.error('Delete account error:', err);
    return res.status(500).json({ error: 'Unable to delete account.' });
  }
});

router.post('/forgot-password', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const pool = getPool();
    const [users] = await pool.query('SELECT id, full_name, email, status FROM users WHERE email = ?', [email]);
    const user = users[0];

    if (!user || user.status === 'suspended') {
      return res.json({
        message: 'If an active account exists for this email, a password reset link has been prepared.',
        email_configured: isEmailConfigured()
      });
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    await pool.query(
      'INSERT INTO password_resets (user_id, email, token_hash, expires_at) VALUES (?, ?, ?, ?)',
      [user.id, user.email, tokenHash, expiresAt]
    );

    const origin = `${req.protocol}://${req.get('host')}`;
    const resetLink = `${origin}/login?resetToken=${rawToken}`;
    const mailResult = await sendEmailIfConfigured({
      to: user.email,
      subject: '[LocalBiz] Password Reset Request',
      text: `Hello ${user.full_name},\n\nUse the following link to reset your LocalBiz password (valid for 30 minutes):\n${resetLink}\n\nReset Token: ${rawToken}`
    });

    return res.json({
      message: mailResult.sent
        ? 'Password reset instructions have been sent to your email address.'
        : 'Password reset token generated in database. Email delivery is not configured (SMTP_* missing in .env).',
      email_configured: mailResult.configured,
      email_sent: mailResult.sent
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    return res.status(500).json({ error: 'Unable to process password reset request.' });
  }
});

router.post('/reset-password', async (req, res) => {
  try {
    const token = String(req.body.token || '').trim();
    const newPassword = String(req.body.new_password || '');
    if (!token || newPassword.length < 6) {
      return res.status(400).json({ error: 'Valid reset token and a new password (min 6 characters) are required.' });
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const pool = getPool();
    const [rows] = await pool.query(
      'SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW() ORDER BY id DESC LIMIT 1',
      [tokenHash]
    );
    const resetRow = rows[0];
    if (!resetRow) {
      return res.status(400).json({ error: 'Invalid or expired reset token.' });
    }

    const nextHash = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [nextHash, resetRow.user_id]);
    await pool.query('UPDATE password_resets SET used_at = CURRENT_TIMESTAMP WHERE id = ?', [resetRow.id]);

    const [uRows] = await pool.query('SELECT full_name, email FROM users WHERE id = ?', [resetRow.user_id]);
    if (uRows[0]) {
      await sendEmailIfConfigured({
        to: uRows[0].email,
        subject: '[LocalBiz] Password Changed Successfully',
        text: `Hello ${uRows[0].full_name},\n\nYour LocalBiz account password has been reset successfully.`
      });
    }

    return res.json({ message: 'Your password has been reset. You can now sign in.' });
  } catch (err) {
    console.error('Reset password error:', err);
    return res.status(500).json({ error: 'Unable to reset password.' });
  }
});

module.exports = router;
