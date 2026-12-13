require('dotenv').config();
const express = require('express');
const path = require('path');
const { db, checkVehicleOverlap } = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function requireAdmin(req, res, next) {
  const auth = req.headers['x-admin-password'] || req.headers.authorization?.replace('Bearer ', '');
  if (auth !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Password admin salah.' });
  }
  next();
}

// 1. Cek katalog & ketersediaan armada berdasarkan tanggal/kategori
app.get('/api/vehicles', (req, res) => {
  const { start_date, end_date, category } = req.query;
  let query = 'SELECT * FROM vehicles WHERE status != ?';
  const params = ['maintenance'];

  if (category && category !== 'all' && category !== 'Semua Kategori') {
    query += ' AND category = ?';
    params.push(category);
  }

  const vehicles = db.prepare(query).all(...params);

  const result = vehicles.map((v) => {
    let is_available = v.status === 'available';
    if (is_available && start_date && end_date) {
      const conflict = checkVehicleOverlap(v.id, start_date, end_date);
      if (conflict) is_available = false;
    }
    return { ...v, is_available };
  });

  res.json(result);
});

// 2. Buat reservasi baru (Transaksi Atomik Anti-Bentrok)
app.post('/api/bookings', (req, res) => {
  const { vehicle_id, customer_name, customer_phone, start_date, end_date, with_driver } = req.body;

  if (!vehicle_id || !customer_name || !customer_phone || !start_date || !end_date) {
    return res.status(400).json({ error: 'Semua data wajib diisi.' });
  }

  const start = new Date(start_date);
  const end = new Date(end_date);
  if (end < start) {
    return res.status(400).json({ error: 'Tanggal selesai tidak boleh sebelum tanggal mulai.' });
  }

  const totalDays = Math.floor((end - start) / (1000 * 60 * 60 * 24)) + 1;

  try {
    const bookingData = db.transaction(() => {
      const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(vehicle_id);
      if (!vehicle || vehicle.status !== 'available') {
        throw new Error('Armada tidak tersedia.');
      }

      const conflict = checkVehicleOverlap(vehicle_id, start_date, end_date);
      if (conflict) {
        throw new Error(`Unit sudah dipesan pada rentang tanggal tersebut (${conflict.start_date} s/d ${conflict.end_date}).`);
      }

      const driverFee = with_driver ? vehicle.driver_fee_per_day : 0;
      const totalPrice = (vehicle.price_per_day + driverFee) * totalDays;
      const bookingCode = 'FF-' + Math.random().toString(36).substring(2, 8).toUpperCase();

      const info = db.prepare(`
        INSERT INTO bookings (booking_code, vehicle_id, customer_name, customer_phone, start_date, end_date, with_driver, total_days, total_price, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
      `).run(bookingCode, vehicle_id, customer_name, customer_phone, start_date, end_date, with_driver ? 1 : 0, totalDays, totalPrice);

      return db.prepare(`
        SELECT b.*, v.name AS vehicle_name, v.category, v.plate_number, v.transmission
        FROM bookings b
        JOIN vehicles v ON b.vehicle_id = v.id
        WHERE b.id = ?
      `).get(info.lastInsertRowid);
    })();

    res.status(201).json(bookingData);
  } catch (err) {
    res.status(409).json({ error: err.message });
  }
});

// 3. Cek detail booking berdasarkan kode
app.get('/api/bookings/:code', (req, res) => {
  const booking = db.prepare(`
    SELECT b.*, v.name AS vehicle_name, v.category, v.plate_number, v.transmission
    FROM bookings b
    JOIN vehicles v ON b.vehicle_id = v.id
    WHERE UPPER(b.booking_code) = UPPER(?)
  `).get(req.params.code.trim());

  if (!booking) {
    return res.status(404).json({ error: 'Kode booking tidak ditemukan.' });
  }
  res.json(booking);
});

// 4. Verifikasi login admin
app.post('/api/admin/login', (req, res) => {
  const { password } = req.body;
  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Password admin salah.' });
  }
  res.json({ success: true });
});

// 5. Dashboard & data admin
app.get('/api/admin/dashboard', requireAdmin, (req, res) => {
  const vehicles = db.prepare('SELECT * FROM vehicles ORDER BY id DESC').all();
  const bookings = db.prepare(`
    SELECT b.*, v.name AS vehicle_name, v.plate_number
    FROM bookings b
    JOIN vehicles v ON b.vehicle_id = v.id
    ORDER BY b.created_at DESC
  `).all();

  const totalRevenue = bookings
    .filter((b) => ['confirmed', 'completed'].includes(b.status))
    .reduce((sum, b) => sum + b.total_price, 0);

  const activeBookings = bookings.filter((b) => ['pending', 'confirmed'].includes(b.status)).length;
  const availableUnits = vehicles.filter((v) => v.status === 'available').length;

  res.json({
    stats: {
      total_revenue: totalRevenue,
      active_bookings: activeBookings,
      available_units: availableUnits,
      total_units: vehicles.length
    },
    vehicles,
    bookings
  });
});

// 6. Tambah unit armada baru
app.post('/api/admin/vehicles', requireAdmin, (req, res) => {
  const { name, category, plate_number, transmission, seats, price_per_day, driver_fee_per_day, image_url } = req.body;
  try {
    const info = db.prepare(`
      INSERT INTO vehicles (name, category, plate_number, transmission, seats, price_per_day, driver_fee_per_day, status, image_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'available', ?)
    `).run(name, category, plate_number, transmission, Number(seats), Number(price_per_day), Number(driver_fee_per_day || 150000), image_url || 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=800&q=80');
    res.status(201).json({ id: info.lastInsertRowid });
  } catch (err) {
    res.status(400).json({ error: 'Nomor polisi sudah terdaftar atau data tidak valid.' });
  }
});

// 7. Ubah status unit armada
app.patch('/api/admin/vehicles/:id/status', requireAdmin, (req, res) => {
  const { status } = req.body;
  if (!['available', 'maintenance'].includes(status)) {
    return res.status(400).json({ error: 'Status unit tidak valid.' });
  }
  db.prepare('UPDATE vehicles SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ success: true });
});

// 7a. Edit data unit armada
app.put('/api/admin/vehicles/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const { name, category, plate_number, transmission, seats, price_per_day, driver_fee_per_day, image_url } = req.body;
  try {
    db.prepare(`
      UPDATE vehicles
      SET name = ?, category = ?, plate_number = ?, transmission = ?, seats = ?, price_per_day = ?, driver_fee_per_day = ?, image_url = ?
      WHERE id = ?
    `).run(
      name,
      category,
      plate_number,
      transmission,
      Number(seats),
      Number(price_per_day),
      Number(driver_fee_per_day || 150000),
      image_url || 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=800&q=80',
      id
    );
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: 'Nomor polisi sudah digunakan unit lain atau data tidak valid.' });
  }
});

// 7b. Hapus unit armada
app.delete('/api/admin/vehicles/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const active = db.prepare("SELECT id FROM bookings WHERE vehicle_id = ? AND status IN ('pending', 'confirmed')").get(id);
  if (active) {
    return res.status(400).json({ error: 'Unit masih memiliki pesanan aktif dan tidak dapat dihapus.' });
  }
  db.prepare('DELETE FROM bookings WHERE vehicle_id = ?').run(id);
  db.prepare('DELETE FROM vehicles WHERE id = ?').run(id);
  res.json({ success: true });
});

// 8. Ubah status reservasi
app.patch('/api/admin/bookings/:id/status', requireAdmin, (req, res) => {
  const { status } = req.body;
  if (!['pending', 'confirmed', 'completed', 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Status reservasi tidak valid.' });
  }
  db.prepare('UPDATE bookings SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ success: true });
});

app.listen(PORT, () => {
  console.log(`Server berjalan di http://localhost:${PORT}`);
});