const nodemailer = require('nodemailer');
const { isUsingMySQL, getPool, readStore, writeStore } = require('../config/db');

function isEmailConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

let cachedTransporter = null;
function getTransporter() {
  if (!isEmailConfigured()) return null;
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
  }
  return cachedTransporter;
}

async function sendEmailIfConfigured({ to, subject, text }) {
  if (!to || !isEmailConfigured()) {
    return { sent: false, configured: false };
  }
  try {
    const transporter = getTransporter();
    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject,
      text
    });
    return { sent: true, configured: true };
  } catch (err) {
    console.warn('Email delivery failed:', err.message);
    return { sent: false, configured: true, error: err.message };
  }
}

async function notifyUser({ userId, type, title, message, link = null, emailTo = null }) {
  if (!userId) return { notificationId: null, email: { sent: false, configured: isEmailConfigured() } };

  let notificationId = null;
  if (isUsingMySQL()) {
    const pool = getPool();
    const [result] = await pool.query(
      'INSERT INTO notifications (user_id, type, title, message, link) VALUES (?, ?, ?, ?, ?)',
      [userId, type, title, message, link]
    );
    notificationId = result.insertId;
  } else {
    const store = readStore();
    const id = store.counters.notifications++;
    store.notifications.push({
      id,
      user_id: Number(userId),
      type,
      title,
      message,
      link,
      is_read: 0,
      created_at: new Date().toISOString()
    });
    writeStore(store);
    notificationId = id;
  }

  let emailResult = { sent: false, configured: isEmailConfigured() };
  if (emailTo) {
    emailResult = await sendEmailIfConfigured({
      to: emailTo,
      subject: `[LocalBiz] ${title}`,
      text: `${message}${link ? `\n\nView details: ${link}` : ''}`
    });
  }

  return { notificationId, email: emailResult };
}

module.exports = {
  isEmailConfigured,
  notifyUser,
  sendEmailIfConfigured
};
