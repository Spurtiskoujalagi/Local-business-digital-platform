require('dotenv').config();

const path = require('path');
const express = require('express');
const { initDatabase, isUsingMySQL } = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const businessRoutes = require('./routes/businessRoutes');
const catalogRoutes = require('./routes/catalogRoutes');
const customerRoutes = require('./routes/customerRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const complaintRoutes = require('./routes/complaintRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const adminRoutes = require('./routes/adminRoutes');
const enquiryRoutes = require('./routes/enquiryRoutes');
const uploadRoutes = require('./routes/uploadRoutes');
const contactRoutes = require('./routes/contactRoutes');

const app = express();
const PORT = Number(process.env.PORT || 3001);
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    database: isUsingMySQL() ? 'mysql' : 'json-fallback'
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/businesses', businessRoutes);
app.use('/api', catalogRoutes);
app.use('/api/customer', customerRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/enquiries', enquiryRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/contact', contactRoutes);

app.use(express.static(PUBLIC_DIR));

const pageMap = {
  '/': 'index.html',
  '/businesses': 'businesses.html',
  '/business-details': 'business-details.html',
  '/nearby': 'nearby.html',
  '/offers': 'offers.html',
  '/services': 'services.html',
  '/about': 'about.html',
  '/contact': 'contact.html',
  '/login': 'login.html',
  '/register': 'register.html',
  '/register-business': 'register-business.html',
  '/customer-dashboard': 'customer-dashboard.html',
  '/owner-dashboard': 'owner-dashboard.html',
  '/admin-dashboard': 'admin-dashboard.html'
};

Object.entries(pageMap).forEach(([routePath, fileName]) => {
  app.get(routePath, (_req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, fileName));
  });
});

app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use((_req, res) => {
  res.status(404).sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

async function startServer() {
  try {
    await initDatabase();
    app.listen(PORT, () => {
      console.log(`LocalBiz server running at http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Server startup aborted due to database error.');
    process.exit(1);
  }
}

startServer();
