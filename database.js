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
    image_url TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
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
