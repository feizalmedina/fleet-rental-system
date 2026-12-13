const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'fleet.db'));
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS vehicles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    plate_number TEXT UNIQUE NOT NULL,
    transmission TEXT NOT NULL,
    seats INTEGER NOT NULL,
    price_per_day INTEGER NOT NULL,
    driver_fee_per_day INTEGER NOT NULL DEFAULT 150000,
    status TEXT NOT NULL DEFAULT 'available',
    image_url TEXT
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_code TEXT UNIQUE NOT NULL,
    vehicle_id INTEGER NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    with_driver INTEGER NOT NULL DEFAULT 0,
    total_days INTEGER NOT NULL,
    total_price INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (vehicle_id) REFERENCES vehicles(id)
  );
`);

const count = db.prepare('SELECT COUNT(*) AS total FROM vehicles').get().total;
if (count === 0) {
  const ins = db.prepare(`
    INSERT INTO vehicles (name, category, plate_number, transmission, seats, price_per_day, driver_fee_per_day, status, image_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'available', ?)
  `);

  const fleet = [
    ['Toyota Avanza Veloz', 'MPV', 'Z 1428 AB', 'Matic', 7, 350000, 150000, 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=800&q=80'],
    ['Honda Brio RS', 'City Car', 'Z 1092 CD', 'Matic', 5, 275000, 150000, 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=800&q=80'],
    ['Toyota Innova Zenix', 'MPV Premium', 'Z 1880 EF', 'Matic', 7, 650000, 200000, 'https://images.unsplash.com/photo-1619767886558-efdc259cde1a?auto=format&fit=crop&w=800&q=80'],
    ['Mitsubishi Xpander Cross', 'MPV', 'Z 1714 GH', 'Matic', 7, 420000, 150000, 'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=800&q=80'],
    ['Honda HR-V SE', 'Compact SUV', 'Z 1331 IJ', 'Matic', 5, 550000, 175000, 'https://images.unsplash.com/photo-1583121274602-3e2820c69888?auto=format&fit=crop&w=800&q=80'],
    ['Toyota Fortuner GR Sport', 'SUV', 'Z 1999 KL', 'Matic', 7, 950000, 250000, 'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=800&q=80']
  ];

  db.transaction((rows) => {
    for (const r of rows) ins.run(...r);
  })(fleet);
}

function checkVehicleOverlap(vehicleId, startDate, endDate) {
  return db.prepare(`
    SELECT id, booking_code, start_date, end_date
    FROM bookings
    WHERE vehicle_id = ?
      AND status IN ('pending', 'confirmed')
      AND start_date <= ?
      AND end_date >= ?
  `).get(vehicleId, endDate, startDate);
}

module.exports = { db, checkVehicleOverlap };