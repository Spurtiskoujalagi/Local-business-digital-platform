const express = require('express');
const { isUsingMySQL, getPool, readStore, writeStore } = require('../config/db');

const router = express.Router();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.post('/', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim();
    const subject = String(req.body.subject || '').trim();
    const message = String(req.body.message || '').trim();

    const fieldErrors = {};
    if (name.length < 2) fieldErrors.name = 'Please enter your name.';
    if (!EMAIL_REGEX.test(email)) fieldErrors.email = 'Please enter a valid email address.';
    if (subject.length < 3) fieldErrors.subject = 'Please enter a subject.';
    if (message.length < 10) fieldErrors.message = 'Please enter a message (at least 10 characters).';

    if (Object.keys(fieldErrors).length > 0) {
      return res.status(400).json({ error: 'Please complete all required fields.', fieldErrors });
    }

    if (isUsingMySQL()) {
      const pool = getPool();
      const [result] = await pool.query(
        'INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)',
        [name, email, subject, message]
      );
      return res.status(201).json({ id: result.insertId, message: 'Thank you. Your message has been received.' });
    }

    const store = readStore();
    const entry = {
      id: store.counters.contact_messages++,
      name,
      email,
      subject,
      message,
      created_at: new Date().toISOString()
    };
    store.contact_messages.push(entry);
    writeStore(store);

    return res.status(201).json({ id: entry.id, message: 'Thank you. Your message has been received.' });
  } catch (err) {
    console.error('Contact error:', err);
    return res.status(500).json({ error: 'Unable to send your message right now.' });
  }
});

module.exports = router;
