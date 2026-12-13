cat << 'EOF' > public/js/app.js
let currentVehicles = [];
let selectedVehicle = null;

const formatRupiah = (num) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(num);

// Set default tanggal hari ini & besok
function initDefaultDates() {
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  const toISO = (d) => d.toISOString().split('T')[0];
  document.getElementById('filter-start').value = toISO(today);
  document.getElementById('filter-end').value = toISO(tomorrow);
  document.getElementById('filter-start').min = toISO(today);
  document.getElementById('filter-end').min = toISO(today);
}

async function loadVehicles() {
  const start = document.getElementById('filter-start').value;
  const end = document.getElementById('filter-end').value;
  const category = document.getElementById('filter-category').value;

  const params = new URLSearchParams();
  if (start) params.append('start_date', start);
  if (end) params.append('end_date', end);
  if (category) params.append('category', category);

  const res = await fetch(`/api/vehicles?${params.toString()}`);
  currentVehicles = await res.json();

  document.getElementById('unit-counter').textContent = `${currentVehicles.length} Unit`;
  document.getElementById('date-summary').textContent =
    start && end ? `Status ketersediaan untuk jadwal ${start} s/d ${end}` : 'Menampilkan semua unit dalam sistem';

  renderVehicles(currentVehicles);
}

function renderVehicles(vehicles) {
  const grid = document.getElementById('vehicles-grid');
  if (vehicles.length === 0) {
    grid.innerHTML = `<div class="col-span-full text-center py-12 text-zinc-500">Tidak ada armada pada kategori ini.</div>`;
    return;
  }

  grid.innerHTML = vehicles
    .map((v) => {
      let badgeHTML = '';
      let buttonHTML = '';

      if (v.status === 'maintenance') {
        badgeHTML = `<span class="bg-zinc-800 text-white text-xs font-semibold px-2.5 py-1 rounded-full">Maintenance</span>`;
        buttonHTML = `<button disabled class="w-full py-2.5 rounded-lg bg-zinc-200 text-zinc-500 text-sm font-semibold cursor-not-allowed">Unit Dalam Perawatan</button>`;
      } else if (!v.is_available_for_dates) {
        badgeHTML = `<span class="bg-red-100 text-red-700 text-xs font-semibold px-2.5 py-1 rounded-full">Terbooking (${v.conflict_info.start_date})</span>`;
        buttonHTML = `<button disabled class="w-full py-2.5 rounded-lg bg-red-50 text-red-400 border border-red-200 text-sm font-semibold cursor-not-allowed">Tidak Tersedia di Tanggal Ini</button>`;
      } else {
        badgeHTML = `<span class="bg-emerald-100 text-emerald-800 text-xs font-semibold px-2.5 py-1 rounded-full">Tersedia</span>`;
        buttonHTML = `<button onclick="openBookingModal(${v.id})" class="w-full py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold transition">Pesan Unit Ini</button>`;
      }

      return `
        <div class="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition flex flex-col">
          <div class="relative h-48 bg-zinc-100">
            <img src="${v.image_url}" alt="${v.name}" class="w-full h-full object-cover" />
            <div class="absolute top-3 left-3">${badgeHTML}</div>
            <span class="absolute bottom-3 right-3 bg-black/75 text-white text-xs font-mono px-2.5 py-1 rounded-md">${v.plate_number}</span>
          </div>
          <div class="p-5 flex-1 flex flex-col justify-between">
            <div>
              <div class="flex items-center justify-between text-xs text-zinc-500 mb-1">
                <span>${v.category}</span>
                <span>${v.transmission} • ${v.seats} Kursi</span>
              </div>
              <h4 class="font-bold text-lg text-zinc-900 mb-3">${v.name}</h4>
            </div>
            <div>
              <div class="flex items-baseline justify-between border-t border-zinc-100 pt-3 mb-4">
                <span class="text-xs text-zinc-500">Mulai dari</span>
                <div>
                  <span class="text-lg font-bold text-zinc-900">${formatRupiah(v.price_per_day)}</span>
                  <span class="text-xs text-zinc-500">/hari</span>
                </div>
              </div>
              ${buttonHTML}
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

function openBookingModal(vehicleId) {
  selectedVehicle = currentVehicles.find((v) => v.id === vehicleId);
  if (!selectedVehicle) return;

  document.getElementById('book-vehicle-id').value = selectedVehicle.id;
  document.getElementById('modal-vehicle-name').textContent = selectedVehicle.name;
  document.getElementById('modal-vehicle-meta').textContent = `${selectedVehicle.plate_number} • ${selectedVehicle.category} • ${selectedVehicle.transmission}`;
  document.getElementById('modal-driver-fee-label').textContent = `+${formatRupiah(selectedVehicle.driver_fee_per_day)} / hari`;

  document.getElementById('book-start').value = document.getElementById('filter-start').value;
  document.getElementById('book-end').value = document.getElementById('filter-end').value;
  document.getElementById('book-driver').checked = false;
  document.getElementById('booking-error').classList.add('hidden');

  recalculateTotal();
  const modal = document.getElementById('booking-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeBookingModal() {
  const modal = document.getElementById('booking-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function recalculateTotal() {
  if (!selectedVehicle) return;
  const startStr = document.getElementById('book-start').value;
  const endStr = document.getElementById('book-end').value;
  const withDriver = document.getElementById('book-driver').checked;

  const start = new Date(startStr + 'T00:00:00');
  const end = new Date(endStr + 'T00:00:00');
  const days = !isNaN(start) && !isNaN(end) && end >= start ? Math.floor((end - start) / 86400000) + 1 : 0;

  const daily = selectedVehicle.price_per_day + (withDriver ? selectedVehicle.driver_fee_per_day : 0);
  const total = days * daily;

  document.getElementById('calc-days').textContent = days > 0 ? `${days} Hari` : 'Tanggal tidak valid';
  document.getElementById('calc-daily').textContent = formatRupiah(daily);
  document.getElementById('calc-total').textContent = formatRupiah(total);
}

document.getElementById('booking-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errEl = document.getElementById('booking-error');
  errEl.classList.add('hidden');

  const payload = {
    vehicle_id: Number(document.getElementById('book-vehicle-id').value),
    customer_name: document.getElementById('book-name').value,
    customer_phone: document.getElementById('book-phone').value,
    start_date: document.getElementById('book-start').value,
    end_date: document.getElementById('book-end').value,
    with_driver: document.getElementById('book-driver').checked
  };

  const res = await fetch('/api/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await res.json();
  if (!res.ok) {
    errEl.textContent = data.error || 'Gagal membuat reservasi.';
    errEl.classList.remove('hidden');
    return;
  }

  closeBookingModal();
  document.getElementById('booking-form').reset();
  showReceipt(data.booking);
  loadVehicles();
});

function showReceipt(b) {
  document.getElementById('rec-code').textContent = b.booking_code;
  const statusEl = document.getElementById('rec-status');
  statusEl.textContent = b.status.toUpperCase();
  statusEl.className = 'text-xs font-bold uppercase px-2.5 py-1 rounded-full ' +
    (b.status === 'confirmed' ? 'bg-emerald-100 text-emerald-800' :
     b.status === 'completed' ? 'bg-blue-100 text-blue-800' :
     b.status === 'cancelled' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800');

  document.getElementById('rec-vehicle').textContent = b.vehicle_name;
  document.getElementById('rec-plate').textContent = b.plate_number;
  document.getElementById('rec-customer').textContent = b.customer_name;
  document.getElementById('rec-phone').textContent = b.customer_phone;
  document.getElementById('rec-dates').textContent = `${b.start_date} s/d ${b.end_date} (${b.total_days} hari)`;
  document.getElementById('rec-driver').textContent = b.with_driver ? 'Dengan Sopir' : 'Lepas Kunci';
  document.getElementById('rec-total').textContent = formatRupiah(b.total_price);

  const modal = document.getElementById('receipt-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeReceiptModal() {
  const modal = document.getElementById('receipt-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function openTrackModal() {
  document.getElementById('track-error').classList.add('hidden');
  const modal = document.getElementById('track-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeTrackModal() {
  const modal = document.getElementById('track-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

document.getElementById('track-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = document.getElementById('track-code-input').value.trim();
  const errEl = document.getElementById('track-error');
  errEl.classList.add('hidden');

  const res = await fetch(`/api/bookings/${encodeURIComponent(code)}`);
  const data = await res.json();
  if (!res.ok) {
    errEl.textContent = data.error;
    errEl.classList.remove('hidden');
    return;
  }

  closeTrackModal();
  showReceipt(data);
});

initDefaultDates();
loadVehicles();
EOF