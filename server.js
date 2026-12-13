require('dotenv').config();
const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { db, checkVehicleOverlap } = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function requireAdmin(req, res, next) {
  const token = req.headers['x-admin-password'];
  if (!token || token !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Akses ditolak. Password admin salah.' });
  }
  next();
}

function calculateDays(startStr, endStr) {
  const start = new Date(startStr + 'T00:00:00');
  const end = new Date(endStr + 'T00:00:00');
  if (isNaN(start) || isNaN(end) || end < start) return null;
  return Math.floor((end - start) / (1000 * 60 * 60 * 24)) + 1;
}

app.get('/api/vehicles', (req, res) => {
  const { start_date, end_date, category } = req.query;
  let query = 'SELECT * FROM vehicles';
  const params = [];

  if (category && category !== 'ALL') {
    query += ' WHERE category = ?';
    params.push(category);
  }
  query += ' ORDER BY id ASC';

  const vehicles = db.prepare(query).all(...params);
  const enriched = vehicles.map((v) => {
    let isAvailableForDates = v.status === 'available';
    let conflictInfo = null;

    if (v.status === 'available' && start_date && end_date) {
      const conflict = checkVehicleOverlap(v.id, start_date, end_date);
      if (conflict) {
        isAvailableForDates = false;
        conflictInfo = { start_date: conflict.start_date, end_date: conflict.end_date };
      }
    }
    return { ...v, is_available_for_dates: isAvailableForDates, conflict_info: conflictInfo };
  });

  res.json(enriched);
});

app.post('/api/bookings', (req, res) => {
  const { vehicle_id, customer_name, customer_phone, start_date, end_date, with_driver } = req.body;
  if (!vehicle_id || !customer_name || !customer_phone || !start_date || !end_date) {
    return res.status(400).json({ error: 'Semua kolom wajib diisi.' });
  }

  const totalDays = calculateDays(start_date, end_date);
  if (!totalDays) {
    return res.status(400).json({ error: 'Rentang tanggal tidak valid.' });
  }

  try {
    const createAtomicBooking = db.transaction(() => {
      const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(vehicle_id);
      if (!vehicle) {
        const err = new Error('Armada tidak ditemukan.');
        err.status = 404;
        throw err;
      }
      if (vehicle.status !== 'available') {
        const err = new Error('Unit sedang dalam perawatan (maintenance).');
        err.status = 409;
        throw err;
      }

      const overlap = checkVehicleOverlap(vehicle_id, start_date, end_date);
      if (overlap) {
        const err = new Error(`Unit sudah dipesan pada tanggal ${overlap.start_date} s/d ${overlap.end_date}.`);
        err.status = 409;
        throw err;
      }

      const driverFlag = with_driver ? 1 : 0;
      const dailyRate = vehicle.price_per_day + (driverFlag ? vehicle.driver_fee_per_day : 0);
      const totalPrice = dailyRate * totalDays;

      const datePrefix = start_date.replace(/-/g, '').slice(0, 6);
      const randomHex = crypto.randomBytes(2).toString('hex').toUpperCase();
      const bookingCode = `RNT-${datePrefix}-${randomHex}`;

      const info = db.prepare(`
        INSERT INTO bookings (booking_code, vehicle_id, customer_name, customer_phone, start_date, end_date, with_driver, total_days, total_price, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
      `).run(bookingCode, vehicle_id, customer_name.trim(), customer_phone.trim(), start_date, end_date, driverFlag, totalDays, totalPrice);

      return db.prepare(`
        SELECT b.*, v.name AS vehicle_name, v.plate_number, v.category, v.transmission
        FROM bookings b
        JOIN vehicles v ON b.vehicle_id = v.id
        WHERE b.id = ?
      `).get(info.lastInsertRowid);
    });

    const newBooking = createAtomicBooking();
    res.status(201).json({ message: 'Reservasi berhasil dibuat!', booking: newBooking });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Terjadi kesalahan pada server.' });
  }
});

app.get('/api/bookings/:code', (req, res) => {
  const code = req.params.code.trim().toUpperCase();
  const booking = db.prepare(`
    SELECT b.*, v.name AS vehicle_name, v.plate_number, v.category, v.transmission, v.image_url
    FROM bookings b
    JOIN vehicles v ON b.vehicle_id = v.id
    WHERE b.booking_code = ?
  `).get(code);

  if (!booking) {
    return res.status(404).json({ error: 'Kode booking tidak ditemukan.' });
  }
  res.json(booking);
});

app.post('/api/admin/login', (req, res) => {
  if (req.body.password === ADMIN_PASSWORD) return res.json({ success: true });
  res.status(401).json({ error: 'Password admin salah.' });
});

app.get('/api/admin/dashboard', requireAdmin, (req, res) => {
  const vehicles = db.prepare('SELECT * FROM vehicles ORDER BY id ASC').all();
  const bookings = db.prepare(`
    SELECT b.*, v.name AS vehicle_name, v.plate_number
    FROM bookings b
    JOIN vehicles v ON b.vehicle_id = v.id
    ORDER BY b.created_at DESC
  `).all();

  const totalRevenue = bookings
    .filter((b) => b.status === 'confirmed' || b.status === 'completed')
    .reduce((sum, b) => sum + b.total_price, 0);

  res.json({
    stats: {
      total_revenue: totalRevenue,
      active_bookings: bookings.filter((b) => b.status === 'pending' || b.status === 'confirmed').length,
      available_units: vehicles.filter((v) => v.status === 'available').length,
      total_units: vehicles.length
    },
    vehicles,
    bookings
  });
});

app.post('/api/admin/vehicles', requireAdmin, (req, res) => {
  const { name, category, plate_number, transmission, seats, price_per_day, driver_fee_per_day, image_url } = req.body;
  if (!name || !category || !plate_number || !price_per_day) {
    return res.status(400).json({ error: 'Nama, kategori, plat nomor, dan harga wajib diisi.' });
  }

  try {
    const info = db.prepare(`
      INSERT INTO vehicles (name, category, plate_number, transmission, seats, price_per_day, driver_fee_per_day, status, image_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'available', ?)
    `).run(
      name.trim(),
      category.trim(),
      plate_number.trim().toUpperCase(),
      transmission || 'Matic',
      Number(seats) || 5,
      Number(price_per_day),
      Number(driver_fee_per_day) || 150000,
      image_url?.trim() || 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=800&q=80'
    );
    res.status(201).json(db.prepare('SELECT * FROM vehicles WHERE id = ?').get(info.lastInsertRowid));
  } catch (err) {
    if (err.message.includes('UNIQUE')) return res.status(409).json({ error: 'Nomor plat sudah terdaftar.' });
    res.status(500).json({ error: 'Gagal menambahkan armada.' });
  }
});

app.patch('/api/admin/vehicles/:id/status', requireAdmin, (req, res) => {
  const { status } = req.body;
  if (!['available', 'maintenance'].includes(status)) return res.status(400).json({ error: 'Status tidak valid.' });
  db.prepare('UPDATE vehicles SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ success: true });
});

app.patch('/api/admin/bookings/:id/status', requireAdmin, (req, res) => {
  const { status } = req.body;
  if (!['pending', 'confirmed', 'completed', 'cancelled'].includes(status)) return res.status(400).json({ error: 'Status tidak valid.' });
  db.prepare('UPDATE bookings SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ success: true });
});

app.listen(PORT, () => {
  console.log(`Server berjalan di http://localhost:${PORT}`);
});
