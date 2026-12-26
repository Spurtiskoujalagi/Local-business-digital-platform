const express = require('express');
const crypto = require('crypto');
const { isUsingMySQL, getPool, readStore, writeStore } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { notifyUser } = require('../services/notificationService');

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  try {
    const scope = req.query.scope === 'owner' ? 'owner' : 'customer';
    const uid = Number(req.user.id);

    if (isUsingMySQL()) {
      const pool = getPool();
      if (scope === 'owner' && (req.user.role === 'owner' || req.user.role === 'admin')) {
        const [rows] = await pool.query(
          `SELECT bk.*, b.name AS business_name, u.full_name AS customer_name, u.email AS customer_email, u.phone AS customer_phone
           FROM bookings bk
           JOIN businesses b ON b.id = bk.business_id
           JOIN users u ON u.id = bk.customer_id
           WHERE b.owner_id = ?
           ORDER BY bk.created_at DESC`,
          [uid]
        );
        return res.json({ bookings: rows });
      }
      const [rows] = await pool.query(
        `SELECT bk.*, b.name AS business_name, b.location AS business_location, b.upi_id AS business_upi_id
         FROM bookings bk
         JOIN businesses b ON b.id = bk.business_id
         WHERE bk.customer_id = ?
         ORDER BY bk.created_at DESC`,
        [uid]
      );
      return res.json({ bookings: rows });
    }

    const store = readStore();
    if (scope === 'owner' && (req.user.role === 'owner' || req.user.role === 'admin')) {
      const myBizIds = new Set(
        store.businesses.filter((b) => Number(b.owner_id) === uid).map((b) => Number(b.id))
      );
      const list = store.bookings
        .filter((bk) => myBizIds.has(Number(bk.business_id)))
        .map((bk) => {
          const b = store.businesses.find((x) => Number(x.id) === Number(bk.business_id));
          const u = store.users.find((x) => Number(x.id) === Number(bk.customer_id));
          return {
            ...bk,
            business_name: b?.name || 'Business',
            customer_name: u?.full_name || 'Customer',
            customer_email: u?.email || '',
            customer_phone: u?.phone || ''
          };
        })
        .reverse();
      return res.json({ bookings: list });
    }

    const list = store.bookings
      .filter((bk) => Number(bk.customer_id) === uid)
      .map((bk) => {
        const b = store.businesses.find((x) => Number(x.id) === Number(bk.business_id));
        return {
          ...bk,
          business_name: b?.name || 'Business',
          business_location: b?.location || '',
          business_upi_id: b?.upi_id || null
        };
      })
      .reverse();
    return res.json({ bookings: list });
  } catch (err) {
    console.error('List bookings error:', err);
    return res.status(500).json({ error: 'Unable to load bookings.' });
  }
});

router.post('/', requireAuth, async (req, res) => {
  try {
    const businessId = Number(req.body.business_id);
    const serviceId = req.body.service_id ? Number(req.body.service_id) : null;
    const bookingDate = String(req.body.booking_date || '').trim();
    const timeSlot = String(req.body.time_slot || '').trim();
    const notes = String(req.body.notes || '').trim() || null;

    if (!businessId || !bookingDate || !timeSlot) {
      return res.status(400).json({ error: 'Business, booking date, and time slot are required.' });
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    if (bookingDate < todayStr) {
      return res.status(400).json({ error: 'Please select today or a future date for your booking.' });
    }

    const bookingRef = `BK-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    let booking = null;
    let business = null;
    let ownerEmail = null;

    if (isUsingMySQL()) {
      const pool = getPool();
      const [bRows] = await pool.query('SELECT * FROM businesses WHERE id = ?', [businessId]);
      business = bRows[0];
      if (!business) return res.status(404).json({ error: 'Business not found.' });

      let serviceName = String(req.body.service_name || 'General Consultation').trim();
      let amount = Number(req.body.amount || 0);
      if (serviceId) {
        const [sRows] = await pool.query('SELECT * FROM services WHERE id = ? AND business_id = ?', [serviceId, businessId]);
        if (sRows[0]) {
          serviceName = sRows[0].name;
          amount = Number(sRows[0].price || 0);
        }
      }

      const [resInsert] = await pool.query(
        `INSERT INTO bookings (booking_ref, business_id, customer_id, service_id, service_name, booking_date, time_slot, notes, amount, status, payment_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'unpaid')`,
        [bookingRef, businessId, req.user.id, serviceId, serviceName, bookingDate, timeSlot, notes, amount]
      );
      const [rows] = await pool.query('SELECT * FROM bookings WHERE id = ?', [resInsert.insertId]);
      booking = rows[0];

      if (business.owner_id) {
        const [uRows] = await pool.query('SELECT email FROM users WHERE id = ?', [business.owner_id]);
        ownerEmail = uRows[0]?.email || null;
      }
    } else {
      const store = readStore();
      business = store.businesses.find((b) => Number(b.id) === businessId);
      if (!business) return res.status(404).json({ error: 'Business not found.' });

      let serviceName = String(req.body.service_name || 'General Consultation').trim();
      let amount = Number(req.body.amount || 0);
      if (serviceId) {
        const srv = store.services.find((s) => Number(s.id) === serviceId && Number(s.business_id) === businessId);
        if (srv) {
          serviceName = srv.name;
          amount = Number(srv.price || 0);
        }
      }

      booking = {
        id: store.counters.bookings++,
        booking_ref: bookingRef,
        business_id: businessId,
        customer_id: Number(req.user.id),
        service_id: serviceId,
        service_name: serviceName,
        booking_date: bookingDate,
        time_slot: timeSlot,
        notes,
        amount,
        status: 'pending',
        payment_status: 'unpaid',
        created_at: new Date().toISOString()
      };
      store.bookings.push(booking);
      writeStore(store);

      if (business.owner_id) {
        const owner = store.users.find((u) => Number(u.id) === Number(business.owner_id));
        ownerEmail = owner?.email || null;
      }
    }

    await notifyUser({
      userId: req.user.id,
      type: 'booking_created',
      title: `Booking Request Sent (${bookingRef})`,
      message: `Your booking for ${booking.service_name} at ${business.name} on ${bookingDate} (${timeSlot}) is pending confirmation.`,
      link: '/customer-dashboard',
      emailTo: req.user.email
    });

    if (business.owner_id) {
      await notifyUser({
        userId: business.owner_id,
        type: 'new_booking',
        title: `New Booking Request (${bookingRef})`,
        message: `${req.user.full_name} requested ${booking.service_name} on ${bookingDate} (${timeSlot}).`,
        link: '/owner-dashboard',
        emailTo: ownerEmail
      });
    }

    return res.status(201).json({ booking });
  } catch (err) {
    console.error('Create booking error:', err);
    return res.status(500).json({ error: 'Unable to create booking.' });
  }
});

router.put('/:id/status', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const nextStatus = String(req.body.status || '').trim();
    const validStatuses = ['pending', 'confirmed', 'rejected', 'cancelled', 'completed'];
    if (!validStatuses.includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid booking status.' });
    }

    let booking = null;
    let business = null;
    let customerEmail = null;

    if (isUsingMySQL()) {
      const pool = getPool();
      const [rows] = await pool.query('SELECT * FROM bookings WHERE id = ?', [id]);
      booking = rows[0];
      if (!booking) return res.status(404).json({ error: 'Booking not found.' });

      const [bRows] = await pool.query('SELECT * FROM businesses WHERE id = ?', [booking.business_id]);
      business = bRows[0];

      const isCustomer = Number(booking.customer_id) === Number(req.user.id);
      const isOwner = business && Number(business.owner_id) === Number(req.user.id);
      const isAdmin = req.user.role === 'admin';

      if (isCustomer && !isOwner && !isAdmin) {
        if (nextStatus !== 'cancelled') {
          return res.status(403).json({ error: 'Customers can only cancel their own bookings.' });
        }
        if (booking.status === 'completed' || booking.status === 'rejected') {
          return res.status(400).json({ error: 'This booking can no longer be cancelled.' });
        }
      } else if (!isOwner && !isAdmin) {
        return res.status(403).json({ error: 'Unauthorized to update this booking.' });
      }

      await pool.query('UPDATE bookings SET status = ? WHERE id = ?', [nextStatus, id]);
      const [updated] = await pool.query('SELECT * FROM bookings WHERE id = ?', [id]);
      booking = updated[0];
      const [cRows] = await pool.query('SELECT email FROM users WHERE id = ?', [booking.customer_id]);
      customerEmail = cRows[0]?.email || null;
    } else {
      const store = readStore();
      const idx = store.bookings.findIndex((bk) => Number(bk.id) === id);
      if (idx === -1) return res.status(404).json({ error: 'Booking not found.' });
      booking = store.bookings[idx];
      business = store.businesses.find((b) => Number(b.id) === Number(booking.business_id));

      const isCustomer = Number(booking.customer_id) === Number(req.user.id);
      const isOwner = business && Number(business.owner_id) === Number(req.user.id);
      const isAdmin = req.user.role === 'admin';

      if (isCustomer && !isOwner && !isAdmin) {
        if (nextStatus !== 'cancelled') {
          return res.status(403).json({ error: 'Customers can only cancel their own bookings.' });
        }
        if (booking.status === 'completed' || booking.status === 'rejected') {
          return res.status(400).json({ error: 'This booking can no longer be cancelled.' });
        }
      } else if (!isOwner && !isAdmin) {
        return res.status(403).json({ error: 'Unauthorized to update this booking.' });
      }

      store.bookings[idx].status = nextStatus;
      store.bookings[idx].updated_at = new Date().toISOString();
      booking = store.bookings[idx];
      writeStore(store);

      const cust = store.users.find((u) => Number(u.id) === Number(booking.customer_id));
      customerEmail = cust?.email || null;
    }

    await notifyUser({
      userId: booking.customer_id,
      type: 'booking_status',
      title: `Booking ${nextStatus.toUpperCase()} (${booking.booking_ref})`,
      message: `Your booking at ${business?.name || 'LocalBiz'} for ${booking.service_name} is now ${nextStatus}.`,
      link: '/customer-dashboard',
      emailTo: customerEmail
    });

    return res.json({ booking });
  } catch (err) {
    console.error('Update booking status error:', err);
    return res.status(500).json({ error: 'Unable to update booking status.' });
  }
});

module.exports = router;
