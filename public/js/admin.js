let adminPassword = sessionStorage.getItem('ff_admin_pw') || '';
let editingVehicleId = null;
window._vehiclesById = {};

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

async function loadDashboard() {
  const res = await fetch('/api/admin/dashboard', {
    headers: { 'x-admin-password': adminPassword }
  });
  if (!res.ok) return;

  const data = await res.json();
  const stats = data.stats || {};
  const vehicles = data.vehicles || [];
  const bookings = data.bookings || [];

  window._vehiclesById = {};
  vehicles.forEach(v => { window._vehiclesById[v.id] = v; });

  const setStat = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  setStat('statRevenue', formatIDR(stats.total_revenue || 0));
  setStat('statActive', stats.active_bookings || 0);
  setStat('statAvailable', `${stats.available_units || 0} / ${stats.total_units || 0}`);

  const bookingsBody = document.getElementById('bookingsTableBody');
  if (bookingsBody) {
    bookingsBody.innerHTML = bookings.length ? bookings.map(b => `
      <tr class="border-b border-zinc-100 hover:bg-zinc-50/70">
        <td class="py-3 px-4 font-mono text-xs font-semibold">${b.booking_code}</td>
        <td class="py-3 px-4">
          <div class="font-medium text-zinc-900">${b.customer_name}</div>
          <div class="text-xs text-zinc-500">${b.customer_phone}</div>
        </td>
        <td class="py-3 px-4 text-sm">${b.vehicle_name || '-'}</td>
        <td class="py-3 px-4 text-xs text-zinc-600">${b.start_date} s/d ${b.end_date}</td>
        <td class="py-3 px-4 font-semibold text-sm">${formatIDR(b.total_price)}</td>
        <td class="py-3 px-4">
          <select onchange="updateBookingStatus(${b.id}, this.value)" class="text-xs border border-zinc-200 rounded-lg px-2 py-1 bg-white">
            ${['pending', 'confirmed', 'completed', 'cancelled'].map(st => `<option value="${st}" ${b.status === st ? 'selected' : ''}>${st}</option>`).join('')}
          </select>
        </td>
      </tr>
    `).join('') : `<tr><td colspan="6" class="py-6 text-center text-sm text-zinc-400">Belum ada reservasi masuk.</td></tr>`;
  }

  const vehiclesBody = document.getElementById('vehiclesTableBody');
  if (vehiclesBody) {
    vehiclesBody.innerHTML = vehicles.length ? vehicles.map(v => `
      <tr class="border-b border-zinc-100 hover:bg-zinc-50/70">
        <td class="py-3 px-4 font-semibold text-zinc-900">${v.name}</td>
        <td class="py-3 px-4 text-zinc-600">${v.category}</td>
        <td class="py-3 px-4 font-mono text-xs">${v.plate_number}</td>
        <td class="py-3 px-4 font-medium">${formatIDR(v.price_per_day)}</td>
        <td class="py-3 px-4">
          <button onclick="toggleVehicleStatus(${v.id}, '${v.status === 'available' ? 'maintenance' : 'available'}')"
            class="px-2.5 py-1 rounded-full text-xs font-medium ${v.status === 'available' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}">
            ${v.status === 'available' ? 'Available' : 'Maintenance'}
          </button>
        </td>
        <td class="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
          <button type="button" data-edit-id="${v.id}" class="btn-edit-vehicle px-2.5 py-1 rounded-lg text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 transition">
            Edit
          </button>
          <button type="button" onclick="deleteVehicle(${v.id}, '${v.name.replace(/'/g, "\\'")}')" class="px-2.5 py-1 rounded-lg text-xs font-medium bg-rose-50 text-rose-600 hover:bg-rose-100 transition">
            Hapus
          </button>
        </td>
      </tr>
    `).join('') : `<tr><td colspan="6" class="py-6 text-center text-sm text-zinc-400">Belum ada unit armada. Silakan tambah melalui form.</td></tr>`;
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

window.startEditVehicle = function(id) {
  const v = window._vehiclesById[id];
  if (!v) return;
  editingVehicleId = Number(id);

  const setVal = (elId, val) => { const el = document.getElementById(elId); if (el) el.value = val; };
  setVal('vName', v.name || '');
  setVal('vCategory', v.category || 'MPV');
  setVal('vPlate', v.plate_number || '');
  setVal('vTrans', v.transmission || 'Matic');
  setVal('vSeats', v.seats || 7);
  setVal('vPrice', v.price_per_day || 0);
  setVal('vDriverFee', v.driver_fee_per_day || 150000);
  setVal('vImage', v.image_url || '');

  const form = document.getElementById('addVehicleForm');
  if (!form) return;

  const card = form.closest('section, div.bg-white') || form;
  card.classList.add('ring-2', 'ring-amber-400', 'bg-amber-50/30');

  let banner = document.getElementById('editModeBanner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'editModeBanner';
    banner.className = 'mb-3 px-3 py-2 rounded-xl bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold flex items-center justify-between';
    form.prepend(banner);
  }
  banner.innerHTML = `<span>✏️ Sedang Mengedit: <strong>${v.name}</strong> (${v.plate_number})</span>`;

  const submitBtn = form.querySelector('button[type="submit"]');
  if (submitBtn) {
    submitBtn.textContent = 'Simpan Perubahan';
    submitBtn.classList.remove('bg-zinc-900', 'hover:bg-zinc-800');
    submitBtn.classList.add('bg-amber-600', 'hover:bg-amber-700');
  }

  if (!document.getElementById('cancelEditBtn')) {
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.id = 'cancelEditBtn';
    cancelBtn.textContent = 'Batal Edit';
    cancelBtn.className = 'w-full mt-2 py-2.5 rounded-xl border border-zinc-300 bg-white text-zinc-700 text-sm font-semibold hover:bg-zinc-50 transition';
    cancelBtn.onclick = resetVehicleForm;
    submitBtn?.insertAdjacentElement('afterend', cancelBtn);
  }

  form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  document.getElementById('vName')?.focus();
};

window.resetVehicleForm = function() {
  editingVehicleId = null;
  const form = document.getElementById('addVehicleForm');
  form?.reset();

  const card = form?.closest('section, div.bg-white') || form;
  card?.classList.remove('ring-2', 'ring-amber-400', 'bg-amber-50/30');
  document.getElementById('editModeBanner')?.remove();

  const submitBtn = form?.querySelector('button[type="submit"]');
  if (submitBtn) {
    submitBtn.textContent = 'Simpan Unit Armada';
    submitBtn.classList.remove('bg-amber-600', 'hover:bg-amber-700');
    submitBtn.classList.add('bg-zinc-900', 'hover:bg-zinc-800');
  }
  document.getElementById('cancelEditBtn')?.remove();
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
  if (editingVehicleId === Number(id)) resetVehicleForm();
  loadDashboard();
};

document.addEventListener('click', (e) => {
  const btn = e.target.closest('.btn-edit-vehicle');
  if (btn) {
    startEditVehicle(Number(btn.dataset.editId));
  }
});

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

  const isEdit = editingVehicleId !== null;
  const url = isEdit ? `/api/admin/vehicles/${editingVehicleId}` : '/api/admin/vehicles';
  const method = isEdit ? 'PUT' : 'POST';

  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', 'x-admin-password': adminPassword },
    body: JSON.stringify(payload)
  });

  if (res.ok) {
    resetVehicleForm();
    loadDashboard();
  } else {
    const err = await res.json().catch(() => ({}));
    alert(err.error || (isEdit ? 'Gagal memperbarui armada.' : 'Gagal menambah armada.'));
  }
});

if (adminPassword) {
  attemptLogin(adminPassword);
}

window.logoutAdmin = function() {
  sessionStorage.removeItem("ff_admin_pw");
  location.reload();
};
