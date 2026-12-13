cat << 'EOF' > public/js/admin.js
let adminToken = sessionStorage.getItem('fleet_admin_token') || '';

const formatRupiah = (num) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(num);

async function checkAuthAndInit() {
  if (!adminToken) return;
  const ok = await loadDashboard();
  if (ok) {
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('dashboard-screen').classList.remove('hidden');
  }
}

document.getElementById('admin-login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const pass = document.getElementById('admin-pass-input').value;
  const errEl = document.getElementById('login-error');
  errEl.classList.add('hidden');

  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: pass })
  });

  if (!res.ok) {
    errEl.textContent = 'Password admin salah.';
    errEl.classList.remove('hidden');
    return;
  }

  adminToken = pass;
  sessionStorage.setItem('fleet_admin_token', pass);
  document.getElementById('login-screen').classList.add('hidden');
  document.getElementById('dashboard-screen').classList.remove('hidden');
  loadDashboard();
});

function logoutAdmin() {
  sessionStorage.removeItem('fleet_admin_token');
  location.reload();
}

async function loadDashboard() {
  const res = await fetch('/api/admin/dashboard', {
    headers: { 'x-admin-password': adminToken }
  });
  if (!res.ok) return false;

  const data = await res.json();
  document.getElementById('stat-revenue').textContent = formatRupiah(data.stats.total_revenue);
  document.getElementById('stat-bookings').textContent = `${data.stats.active_bookings} Pesanan`;
  document.getElementById('stat-units').textContent = `${data.stats.available_units} / ${data.stats.total_units} Siap`;

  renderBookingsTable(data.bookings);
  renderVehiclesTable(data.vehicles);
  return true;
}

function renderBookingsTable(bookings) {
  const tbody = document.getElementById('bookings-table-body');
  if (bookings.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-8 text-center text-zinc-500">Belum ada transaksi reservasi.</td></tr>`;
    return;
  }

  tbody.innerHTML = bookings
    .map((b) => {
      const badgeColor =
        b.status === 'confirmed' ? 'bg-emerald-100 text-emerald-800' :
        b.status === 'completed' ? 'bg-blue-100 text-blue-800' :
        b.status === 'cancelled' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800';

      return `
        <tr>
          <td class="px-4 py-3 font-mono font-semibold text-xs">${b.booking_code}</td>
          <td class="px-4 py-3">
            <div class="font-semibold">${b.customer_name}</div>
            <div class="text-xs text-zinc-500">${b.customer_phone}</div>
          </td>
          <td class="px-4 py-3">
            <div class="font-medium">${b.vehicle_name}</div>
            <div class="text-xs text-zinc-500">${b.plate_number} • ${b.with_driver ? 'Dengan Sopir' : 'Lepas Kunci'}</div>
          </td>
          <td class="px-4 py-3 text-xs">${b.start_date} s/d ${b.end_date}<br><span class="text-zinc-500">(${b.total_days} hari)</span></td>
          <td class="px-4 py-3 font-semibold">${formatRupiah(b.total_price)}</td>
          <td class="px-4 py-3"><span class="text-xs font-bold uppercase px-2 py-0.5 rounded-full ${badgeColor}">${b.status}</span></td>
          <td class="px-4 py-3">
            <select onchange="updateBookingStatus(${b.id}, this.value)" class="border border-zinc-300 rounded-md px-2 py-1 text-xs bg-white">
              <option value="pending" ${b.status === 'pending' ? 'selected' : ''}>Pending</option>
              <option value="confirmed" ${b.status === 'confirmed' ? 'selected' : ''}>Confirmed</option>
              <option value="completed" ${b.status === 'completed' ? 'selected' : ''}>Completed</option>
              <option value="cancelled" ${b.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
            </select>
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderVehiclesTable(vehicles) {
  const tbody = document.getElementById('vehicles-table-body');
  tbody.innerHTML = vehicles
    .map((v) => {
      const isAvail = v.status === 'available';
      return `
        <tr>
          <td class="px-4 py-3">
            <div class="font-semibold">${v.name}</div>
            <div class="text-xs text-zinc-500 font-mono">${v.plate_number} • ${v.category}</div>
          </td>
          <td class="px-4 py-3 font-medium">${formatRupiah(v.price_per_day)}</td>
          <td class="px-4 py-3">
            <span class="text-xs font-bold px-2 py-0.5 rounded-full ${isAvail ? 'bg-emerald-100 text-emerald-800' : 'bg-zinc-200 text-zinc-700'}">
              ${isAvail ? 'Available' : 'Maintenance'}
            </span>
          </td>
          <td class="px-4 py-3">
            <button onclick="toggleVehicleStatus(${v.id}, '${isAvail ? 'maintenance' : 'available'}')" class="text-xs font-semibold px-2.5 py-1 rounded border border-zinc-300 hover:bg-zinc-100">
              Set ${isAvail ? 'Maintenance' : 'Available'}
            </button>
          </td>
        </tr>
      `;
    })
    .join('');
}

async function updateBookingStatus(id, status) {
  await fetch(`/api/admin/bookings/${id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-admin-password': adminToken },
    body: JSON.stringify({ status })
  });
  loadDashboard();
}

async function toggleVehicleStatus(id, newStatus) {
  await fetch(`/api/admin/vehicles/${id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-admin-password': adminToken },
    body: JSON.stringify({ status: newStatus })
  });
  loadDashboard();
}

document.getElementById('add-vehicle-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    name: document.getElementById('new-v-name').value,
    category: document.getElementById('new-v-category').value,
    plate_number: document.getElementById('new-v-plate').value,
    transmission: document.getElementById('new-v-trans').value,
    seats: document.getElementById('new-v-seats').value,
    price_per_day: document.getElementById('new-v-price').value,
    image_url: document.getElementById('new-v-img').value
  };

  const res = await fetch('/api/admin/vehicles', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-password': adminToken },
    body: JSON.stringify(payload)
  });

  if (res.ok) {
    document.getElementById('add-vehicle-form').reset();
    loadDashboard();
  } else {
    const err = await res.json();
    alert(err.error || 'Gagal menambah unit.');
  }
});

checkAuthAndInit();
EOF