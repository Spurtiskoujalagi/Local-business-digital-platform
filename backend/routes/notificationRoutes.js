const express = require('express');
const { isUsingMySQL, getPool, readStore, writeStore } = require('../config/db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  try {
    const uid = Number(req.user.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query(
        'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40',
        [uid]
      );
      const unread = rows.filter((n) => Number(n.is_read) === 0).length;
      return res.json({ notifications: rows, unread_count: unread });
    }
    const store = readStore();
    const list = store.notifications
      .filter((n) => Number(n.user_id) === uid)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 40);
    const unread = list.filter((n) => Number(n.is_read) === 0).length;
    return res.json({ notifications: list, unread_count: unread });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

router.put('/read-all', requireAuth, async (req, res) => {
  try {
    const uid = Number(req.user.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      await pool.query('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [uid]);
      return res.json({ message: 'All notifications marked as read.' });
    }
    const store = readStore();
    store.notifications.forEach((n) => {
      if (Number(n.user_id) === uid) n.is_read = 1;
    });
    writeStore(store);
    return res.json({ message: 'All notifications marked as read.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to update notifications.' });
  }
});

router.put('/:id/read', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const uid = Number(req.user.id);
    if (isUsingMySQL()) {
      const pool = getPool();
      await pool.query('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [id, uid]);
      return res.json({ message: 'Notification marked as read.' });
    }
    const store = readStore();
    const n = store.notifications.find((x) => Number(x.id) === id && Number(x.user_id) === uid);
    if (n) {
      n.is_read = 1;
      writeStore(store);
    }
    return res.json({ message: 'Notification marked as read.' });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to mark notification read.' });
  }
});

module.exports = router;
