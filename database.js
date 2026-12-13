const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'fleet.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// 1. Inisialisasi Tabel Relasional
db.exec(`
  CREATE TABLE IF NOT EXISTS vehicles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    plate_number TEXT NOT NULL UNIQUE,
    transmission TEXT NOT NULL,
    seats INTEGER NOT NULL,
    price_per_day INTEGER NOT NULL,
    driver_fee_per_day INTEGER NOT NULL DEFAULT 150000,
    status TEXT NOT NULL DEFAULT 'available' CHECK(status IN ('available', 'maintenance')),
    image_url TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_code TEXT NOT NULL UNIQUE,
    vehicle_id INTEGER NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    with_driver INTEGER NOT NULL DEFAULT 0,
    total_days INTEGER NOT NULL,
    total_price INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'confirmed', 'completed', 'cancelled')),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
  );
`);

// 2. Seed Data Armada Awal (Jika Tabel Masih Kosong)
const count = db.prepare('SELECT COUNT(*) AS total FROM vehicles').get().total;
if (count === 0) {
  const insertVehicle = db.prepare(`
    INSERT INTO vehicles (name, category, plate_number, transmission, seats, price_per_day, driver_fee_per_day, status, image_url)
    VALUES (@name, @category, @plate_number, @transmission, @seats, @price_per_day, @driver_fee_per_day, @status, @image_url)
  `);

  const seedVehicles = [
    {
      name: 'Toyota Avanza Veloz 1.5 Q',
      category: 'MPV',
      plate_number: 'Z 1421 TA',
      transmission: 'Matic',
      seats: 7,
      price_per_day: 375000,
      driver_fee_per_day: 150000,
      status: 'available',
      image_url: 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=800&q=80'
    },
    {
      name: 'Honda Brio RS Urbanite',
      category: 'City Car',
      plate_number: 'Z 1889 HB',
      transmission: 'Matic',
      seats: 5,
      price_per_day: 300000,
      driver_fee_per_day: 150000,
      status: 'available',
      image_url: 'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=800&q=80'
    },
    {
      name: 'Mitsubishi Xpander Ultimate',
      category: 'MPV',
      plate_number: 'Z 1904 MX',
      transmission: 'Matic',
      seats: 7,
      price_per_day: 425000,
      driver_fee_per_day: 150000,
      status: 'available',
      image_url: 'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=800&q=80'
    },
    {
      name: 'Toyota Innova Reborn 2.4 V',
      category: 'MPV Premium',
      plate_number: 'Z 1102 IR',
      transmission: 'Matic',
      seats: 7,
      price_per_day: 550000,
      driver_fee_per_day: 175000,
      status: 'available',
      image_url: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=800&q=80'
    },
    {
      name: 'Daihatsu Rocky 1.0 R Turbo',
      category: 'Compact SUV',
      plate_number: 'Z 1673 DR',
      transmission: 'Matic',
      seats: 5,
      price_per_day: 350000,
      driver_fee_per_day: 150000,
      status: 'available',
      image_url: 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=800&q=80'
    },
    {
      name: 'Toyota Fortuner 2.8 GR Sport',
      category: 'SUV',
      plate_number: 'Z 1998 FR',
      transmission: 'Matic',
      seats: 7,
      price_per_day: 950000,
      driver_fee_per_day: 200000,
      status: 'maintenance',
      image_url: 'https://images.unsplash.com/photo-1511919884226-fd3cad34687c?auto=format&fit=crop&w=800&q=80'
    }
  ];

  const insertMany = db.transaction((items) => {
    for (const item of items) insertVehicle.run(item);
  });
  insertMany(seedVehicles);
}

// 3. Helper Validasi Overlap Tanggal (Mencegah Double Booking)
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
