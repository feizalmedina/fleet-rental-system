let editingVehicleId = null;
let cachedVehicles = [];

let adminPassword = sessionStorage.getItem('ff_admin_pw') || '';

const loginSection = document.getElementById('loginSection');
const dashboardSection = document.getElementById('dashboardSection');

function formatIDR(num) {
  return 'Rp ' + Number(num).toLocaleString('id-ID');
}

async function attemptLogin(pw) {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: pw })
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    alert(err.error || 'Password admin salah.');
    sessionStorage.removeItem('ff_admin_pw');
    return false;
  }

  adminPassword = pw;
  sessionStorage.setItem('ff_admin_pw', pw);
  loginSection?.classList.add('hidden');
  dashboardSection?.classList.remove('hidden');
  loadDashboard();
  return true;
}

document.getElementById('loginForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const pw = document.getElementById('adminPasswordInput').value;
  await attemptLogin(pw);
});

window.logoutAdmin = function() {
  sessionStorage.removeItem('ff_admin_pw');
  location.reload();
};

async function loadDashboard() {
  const res = await fetch('/api/admin/dashboard', {
    headers: { 'x-admin-password': adminPassword }
  });
  if (!res.ok) return;

  const { stats, vehicles, bookings } = await res.json();

  document.getElementById('statRevenue').textContent = formatIDR(stats.total_revenue);
  document.getElementById('statActive').textContent = stats.active_bookings;
  document.getElementById('statAvailable').textContent = `${stats.available_units} / ${stats.total_units}`;

  const bookingBody = document.getElementById('bookingsTableBody');
  if (bookingBody) {
    bookingBody.innerHTML = bookings.map(b => `
      <tr class="border-b border-zinc-100 text-sm">
        <td class="py-3 px-4 font-mono font-semibold">${b.booking_code}</td>
        <td class="py-3 px-4">${b.customer_name}<br><span class="text-xs text-zinc-400">${b.customer_phone}</span></td>
        <td class="py-3 px-4">${b.vehicle_name}<br><span class="text-xs text-zinc-400">${b.plate_number}</span></td>
        <td class="py-3 px-4">${b.start_date} s/d ${b.end_date}</td>
        <td class="py-3 px-4 font-semibold">${formatIDR(b.total_price)}</td>
        <td class="py-3 px-4">
          <select onchange="updateBookingStatus(${b.id}, this.value)" class="border border-zinc-200 rounded-lg px-2 py-1 text-xs font-medium">
            ${['pending', 'confirmed', 'completed', 'cancelled'].map(st => `<option value="${st}" ${b.status === st ? 'selected' : ''}>${st.toUpperCase()}</option>`).join('')}
          </select>
        </td>
      </tr>
    `).join('');
  }

  const fleetBody = document.getElementById('vehiclesTableBody');
  if (fleetBody) {
    fleetBody.innerHTML = vehicles.map(v => `
      <tr class="border-b border-zinc-100 text-sm">
        <td class="py-3 px-4 font-semibold">${v.name}</td>
        <td class="py-3 px-4">${v.category}</td>
        <td class="py-3 px-4 font-mono">${v.plate_number}</td>
        <td class="py-3 px-4">${formatIDR(v.price_per_day)}</td>
        <td class="py-3 px-4">
          <button onclick="toggleVehicleStatus(${v.id}, '${v.status === 'available' ? 'maintenance' : 'available'}')" class="px-2.5 py-1 rounded-full text-xs font-semibold ${v.status === 'available' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}">
            ${v.status === 'available' ? 'Available' : 'Maintenance'}
          </button>
        </td>
        <td class="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
          <button onclick="window._fleetMap = window._fleetMap || {}; window._fleetMap[${v.id}] = ${JSON.stringify(v).replace(/"/g, "&quot;")}; startEditVehicle(${v.id})" class="px-2.5 py-1 rounded-lg text-xs font-medium bg-zinc-100 text-zinc-700 hover:bg-zinc-200 transition">
            Edit
          </button>
          <button onclick="deleteVehicle(${v.id}, '${v.name.replace(/'/g, "\\'")}')" class="px-2.5 py-1 rounded-lg text-xs font-medium bg-rose-50 text-rose-600 hover:bg-rose-100 transition">
            Hapus
          </button>
        </td>
      </tr>
    `).join('');
  }
}

window.updateBookingStatus = async function(id, status) {
  await fetch(`/api/admin/bookings/${id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-admin-password': adminPassword },
    body: JSON.stringify({ status })
  });
  loadDashboard();
};

window.toggleVehicleStatus = async function(id, status) {
  await fetch(`/api/admin/vehicles/${id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-admin-password': adminPassword },
    body: JSON.stringify({ status })
  });
  loadDashboard();
};

window.deleteVehicle = async function(id, name) {
  if (!confirm(`Yakin ingin menghapus unit "${name}" secara permanen dari katalog?`)) return;
  const res = await fetch(`/api/admin/vehicles/${id}`, {
    method: 'DELETE',
    headers: { 'x-admin-password': adminPassword }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    alert(data.error || 'Gagal menghapus unit.');
    return;
  }
  loadDashboard();
};

document.getElementById('addVehicleForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    name: document.getElementById('vName').value,
    category: document.getElementById('vCategory').value,
    plate_number: document.getElementById('vPlate').value,
    transmission: document.getElementById('vTrans').value,
    seats: document.getElementById('vSeats').value,
    price_per_day: document.getElementById('vPrice').value,
    driver_fee_per_day: document.getElementById('vDriverFee').value,
    image_url: document.getElementById('vImage').value
  };

  const res = await fetch('/api/admin/vehicles', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-password': adminPassword },
    body: JSON.stringify(payload)
  });

  if (res.ok) {
    e.target.reset();
    loadDashboard();
  } else {
    alert('Gagal menambah armada.');
  }
});

if (adminPassword) {
  attemptLogin(adminPassword);
}