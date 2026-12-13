const fleetGrid = document.getElementById('fleetGrid');
const unitCount = document.getElementById('unitCount');
const searchForm = document.getElementById('searchForm');
const bookingModal = document.getElementById('bookingModal');
const receiptModal = document.getElementById('receiptModal');
const lookupModal = document.getElementById('lookupModal');

let currentVehicles = [];
let selectedVehicle = null;

function formatIDR(num) {
  return 'Rp ' + Number(num).toLocaleString('id-ID');
}

async function loadVehicles() {
  const startDate = document.getElementById('startDate')?.value || '';
  const endDate = document.getElementById('endDate')?.value || '';
  const category = document.getElementById('categoryFilter')?.value || 'all';

  const params = new URLSearchParams();
  if (startDate) params.append('start_date', startDate);
  if (endDate) params.append('end_date', endDate);
  if (category && category !== 'all') params.append('category', category);

  try {
    const res = await fetch(`/api/vehicles?${params.toString()}`);
    const data = await res.json();
    currentVehicles = Array.isArray(data) ? data : [];
    renderFleet(currentVehicles);
  } catch (err) {
    console.error('Gagal memuat armada:', err);
  }
}

function renderFleet(vehicles) {
  if (unitCount) unitCount.textContent = `${vehicles.length} Unit`;
  if (!fleetGrid) return;

  if (vehicles.length === 0) {
    fleetGrid.innerHTML = `<div class="col-span-full text-center py-12 text-zinc-500">Tidak ada armada yang sesuai filter.</div>`;
    return;
  }

  fleetGrid.innerHTML = vehicles.map(v => `
    <div class="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition flex flex-col">
      <div class="relative h-48 bg-zinc-100">
        <img src="${v.image_url}" alt="${v.name}" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=800&q=80';" class="w-full h-full object-cover">
        <span class="absolute top-3 left-3 bg-zinc-900/85 text-white text-xs font-medium px-2.5 py-1 rounded-full">${v.category}</span>
        <span class="absolute top-3 right-3 ${v.is_available ? 'bg-emerald-600' : 'bg-rose-600'} text-white text-xs font-medium px-2.5 py-1 rounded-full">
          ${v.is_available ? 'Tersedia' : 'Terpesan'}
        </span>
      </div>
      <div class="p-5 flex-1 flex flex-col justify-between">
        <div>
          <div class="flex justify-between items-start gap-2">
            <h3 class="font-bold text-lg text-zinc-900">${v.name}</h3>
            <span class="text-xs font-mono bg-zinc-100 text-zinc-600 px-2 py-1 rounded">${v.plate_number}</span>
          </div>
          <p class="text-sm text-zinc-500 mt-1">${v.transmission} • ${v.seats} Kursi</p>
        </div>
        <div class="mt-5 pt-4 border-t border-zinc-100 flex items-center justify-between">
          <div>
            <span class="text-xs text-zinc-400 block">Mulai dari</span>
            <span class="font-bold text-zinc-900">${formatIDR(v.price_per_day)}</span><span class="text-xs text-zinc-500">/hari</span>
          </div>
          <button onclick="openBookingModal(${v.id})" ${!v.is_available ? 'disabled' : ''} class="px-4 py-2 rounded-xl text-sm font-semibold transition ${v.is_available ? 'bg-zinc-900 text-white hover:bg-zinc-800' : 'bg-zinc-200 text-zinc-400 cursor-not-allowed'}">
            ${v.is_available ? 'Pesan Unit' : 'Penuh'}
          </button>
        </div>
      </div>
    </div>
  `).join('');
}

window.openBookingModal = function(vehicleId) {
  selectedVehicle = currentVehicles.find(v => v.id === vehicleId);
  if (!selectedVehicle || !bookingModal) return;

  document.getElementById('modalVehicleName').textContent = selectedVehicle.name;
  document.getElementById('modalVehicleInfo').textContent = `${selectedVehicle.category} • ${selectedVehicle.plate_number} • ${formatIDR(selectedVehicle.price_per_day)}/hari`;

  const mainStart = document.getElementById('startDate')?.value;
  const mainEnd = document.getElementById('endDate')?.value;
  if (mainStart) document.getElementById('bookStartDate').value = mainStart;
  if (mainEnd) document.getElementById('bookEndDate').value = mainEnd;

  updatePriceEstimate();
  bookingModal.classList.remove('hidden');
  bookingModal.classList.add('flex');
};

window.closeBookingModal = function() {
  if (!bookingModal) return;
  bookingModal.classList.add('hidden');
  bookingModal.classList.remove('flex');
};

function updatePriceEstimate() {
  if (!selectedVehicle) return;
  const s = document.getElementById('bookStartDate')?.value;
  const e = document.getElementById('bookEndDate')?.value;
  const withDriver = document.getElementById('withDriver')?.checked || false;
  const summaryEl = document.getElementById('priceSummary');

  if (!s || !e || new Date(e) < new Date(s)) {
    if (summaryEl) summaryEl.textContent = 'Pilih tanggal valid';
    return;
  }

  const days = Math.floor((new Date(e) - new Date(s)) / (1000 * 60 * 60 * 24)) + 1;
  const daily = selectedVehicle.price_per_day + (withDriver ? selectedVehicle.driver_fee_per_day : 0);
  if (summaryEl) summaryEl.textContent = `${days} Hari × ${formatIDR(daily)} = ${formatIDR(days * daily)}`;
}

['bookStartDate', 'bookEndDate', 'withDriver'].forEach(id => {
  document.getElementById(id)?.addEventListener('change', updatePriceEstimate);
});

document.getElementById('bookingForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!selectedVehicle) return;

  const payload = {
    vehicle_id: selectedVehicle.id,
    customer_name: document.getElementById('customerName').value,
    customer_phone: document.getElementById('customerPhone').value,
    start_date: document.getElementById('bookStartDate').value,
    end_date: document.getElementById('bookEndDate').value,
    with_driver: document.getElementById('withDriver').checked
  };

  const res = await fetch('/api/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await res.json();
  if (!res.ok) {
    alert(data.error || 'Gagal membuat reservasi.');
    return;
  }

  closeBookingModal();
  showReceipt(data);
  loadVehicles();
});

function showReceipt(b) {
  if (!receiptModal) return;
  document.getElementById('receiptContent').innerHTML = `
    <div class="space-y-2 text-sm">
      <div class="flex justify-between"><span class="text-zinc-500">Kode Booking</span><span class="font-mono font-bold text-zinc-900">${b.booking_code}</span></div>
      <div class="flex justify-between"><span class="text-zinc-500">Penyewa</span><span class="font-medium">${b.customer_name} (${b.customer_phone})</span></div>
      <div class="flex justify-between"><span class="text-zinc-500">Armada</span><span class="font-medium">${b.vehicle_name} (${b.plate_number})</span></div>
      <div class="flex justify-between"><span class="text-zinc-500">Jadwal</span><span class="font-medium">${b.start_date} s/d ${b.end_date} (${b.total_days} hari)</span></div>
      <div class="flex justify-between"><span class="text-zinc-500">Layanan</span><span class="font-medium">${b.with_driver ? 'Dengan Sopir' : 'Lepas Kunci'}</span></div>
      <div class="flex justify-between pt-2 border-t border-zinc-200 text-base font-bold"><span>Total Biaya</span><span>${formatIDR(b.total_price)}</span></div>
    </div>
  `;
  receiptModal.classList.remove('hidden');
  receiptModal.classList.add('flex');
}

window.closeReceiptModal = function() {
  receiptModal?.classList.add('hidden');
  receiptModal?.classList.remove('flex');
};

window.openLookupModal = function() {
  lookupModal?.classList.remove('hidden');
  lookupModal?.classList.add('flex');
};

window.closeLookupModal = function() {
  lookupModal?.classList.add('hidden');
  lookupModal?.classList.remove('flex');
};

document.getElementById('lookupForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = document.getElementById('lookupCode').value.trim();
  const resEl = document.getElementById('lookupResult');
  const res = await fetch(`/api/bookings/${encodeURIComponent(code)}`);
  const data = await res.json();

  if (!res.ok) {
    resEl.innerHTML = `<p class="text-sm text-rose-600 mt-3">${data.error}</p>`;
    return;
  }

  resEl.innerHTML = `
    <div class="mt-4 p-4 bg-zinc-50 rounded-xl border border-zinc-200 text-sm space-y-1.5">
      <div class="flex justify-between"><span class="text-zinc-500">Status</span><span class="font-bold uppercase">${data.status}</span></div>
      <div class="flex justify-between"><span class="text-zinc-500">Armada</span><span class="font-medium">${data.vehicle_name}</span></div>
      <div class="flex justify-between"><span class="text-zinc-500">Jadwal</span><span>${data.start_date} s/d ${data.end_date}</span></div>
      <div class="flex justify-between"><span class="text-zinc-500">Total</span><span class="font-bold">${formatIDR(data.total_price)}</span></div>
    </div>
  `;
});

searchForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  loadVehicles();
});

document.addEventListener('DOMContentLoaded', loadVehicles);