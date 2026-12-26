import { apiRequest, escapeHtml, getQueryParam } from './api.js';
import { initLayout, renderBusinessCard } from './components.js';

initLayout('nearby');

const DISCOVERY_CATEGORY_ORDER = [
  'Restaurants',
  'Cafes',
  'Grocery',
  'Shopping',
  'Salons',
  'Hospitals',
  'Education',
  'Automotive',
  'Home Services',
  'Fitness',
  'Technology'
];

const gpsBtn = document.getElementById('use-gps-btn');
const nearbyForm = document.getElementById('nearby-form');
const localitySelect = document.getElementById('locality-select');
const searchInput = document.getElementById('nearby-search');
const pinInput = document.getElementById('manual-pincode');
const sortSelect = document.getElementById('nearby-sort');
const resetBtn = document.getElementById('reset-nearby-btn');
const radiusPills = document.getElementById('radius-pills');
const catPills = document.getElementById('nearby-category-pills');
const statusEl = document.getElementById('nearby-status');
const gridEl = document.getElementById('nearby-grid');
const mapContainer = document.getElementById('nearby-map');

let gpsCoords = { lat: null, lng: null };
let selectedLocality = getQueryParam('locality') || 'all';
let selectedCategory = getQueryParam('category') || 'all';
let selectedRadius = getQueryParam('radiusKm') || 'all';
let selectedSort = getQueryParam('sort') || 'nearest';
let localitiesCache = [];

let mapInstance = null;
let markersLayer = null;

function initMap() {
  if (!mapContainer || typeof window.L === 'undefined') {
    if (mapContainer) {
      mapContainer.textContent = 'Interactive map tiles require internet access (OpenStreetMap). Use the locality list and Google Maps directions below.';
    }
    return;
  }
  mapContainer.textContent = '';
  mapInstance = window.L.map(mapContainer).setView([12.8712, 74.8430], 13);
  window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19
  }).addTo(mapInstance);
  markersLayer = window.L.layerGroup().addTo(mapInstance);
}

function updateMapMarkers(businesses, refPoint) {
  if (!mapInstance || !markersLayer || typeof window.L === 'undefined') return;
  markersLayer.clearLayers();
  const bounds = [];

  if (refPoint && Number.isFinite(refPoint.lat) && Number.isFinite(refPoint.lng)) {
    const label = refPoint.locality ? `Selected Locality: ${escapeHtml(refPoint.locality)}` : 'Your GPS Location';
    window.L.circleMarker([refPoint.lat, refPoint.lng], {
      radius: 8,
      color: '#14b8a6',
      fillColor: '#14b8a6',
      fillOpacity: 0.9
    })
      .bindPopup(`<strong>${label}</strong>`)
      .addTo(markersLayer);
    bounds.push([refPoint.lat, refPoint.lng]);
  }

  businesses.forEach((b) => {
    const lat = Number(b.latitude);
    const lng = Number(b.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat === 0) return;
    const distText = b.distance_km !== undefined && b.distance_km !== null ? `<br/>${b.distance_km} km away` : '';
    window.L.marker([lat, lng])
      .bindPopup(
        `<strong>${escapeHtml(b.name)}</strong><br/>${escapeHtml(b.category)} · ${escapeHtml(b.opening_status || '')}${distText}<br/><a href="/business-details?id=${b.id}">View Details</a>`
      )
      .addTo(markersLayer);
    bounds.push([lat, lng]);
  });

  if (bounds.length > 0) {
    mapInstance.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
  }
}

function renderCategoryPills() {
  if (!catPills) return;
  const pills = [
    `<button type="button" class="filter-pill ${selectedCategory === 'all' ? 'is-active' : ''}" data-cat="all">All Categories</button>`,
    ...DISCOVERY_CATEGORY_ORDER.map((cat) => {
      const active = selectedCategory.toLowerCase() === cat.toLowerCase() ? 'is-active' : '';
      return `<button type="button" class="filter-pill ${active}" data-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`;
    })
  ];
  catPills.innerHTML = pills.join('');

  catPills.querySelectorAll('[data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedCategory = btn.dataset.cat;
      catPills.querySelectorAll('[data-cat]').forEach((b) => b.classList.toggle('is-active', b === btn));
      fetchNearby();
    });
  });
}

function bindRadiusPills() {
  if (!radiusPills) return;
  radiusPills.querySelectorAll('[data-radius]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.radius === selectedRadius);
    btn.addEventListener('click', () => {
      selectedRadius = btn.dataset.radius;
      if (selectedRadius !== 'all' && gpsCoords.lat === null && selectedLocality === 'all' && localitiesCache.length > 0) {
        // Require a reference point when radius filter is chosen: default to Hampankatta only if user didn't pick GPS or locality?
        // Better: prompt clearly or keep user in control; let's select Hampankatta only if user explicitly picks a radius with no location, and notify them clearly.
        selectedLocality = 'Hampankatta';
        if (localitySelect) localitySelect.value = 'Hampankatta';
      }
      radiusPills.querySelectorAll('[data-radius]').forEach((b) => b.classList.toggle('is-active', b === btn));
      fetchNearby();
    });
  });
}

async function initNearby() {
  initMap();
  renderCategoryPills();
  bindRadiusPills();
  if (sortSelect) sortSelect.value = selectedSort;

  const locData = await apiRequest('/api/businesses/localities');
  localitiesCache = locData.localities || [];
  if (localitySelect) {
    localitySelect.innerHTML = `<option value="all">All Mangalore Localities</option>`;
    localitiesCache.forEach((l) => {
      const opt = document.createElement('option');
      opt.value = l.name;
      opt.textContent = `${l.name} (${l.pincode}) — ${l.count}`;
      localitySelect.appendChild(opt);
    });
    localitySelect.value = selectedLocality;
  }

  await fetchNearby();
}

async function fetchNearby() {
  const params = new URLSearchParams();
  params.set('city', 'Mangalore');

  if (gpsCoords.lat !== null && gpsCoords.lng !== null) {
    params.set('lat', String(gpsCoords.lat));
    params.set('lng', String(gpsCoords.lng));
  } else if (selectedLocality && selectedLocality !== 'all') {
    params.set('locality', selectedLocality);
  }

  if (searchInput && searchInput.value.trim()) params.set('q', searchInput.value.trim());
  if (pinInput && pinInput.value.trim()) params.set('pincode', pinInput.value.trim());
  if (selectedCategory && selectedCategory !== 'all') params.set('category', selectedCategory);
  if (selectedRadius && selectedRadius !== 'all') params.set('radiusKm', selectedRadius);
  if (selectedSort) params.set('sort', selectedSort);

  const data = await apiRequest(`/api/businesses/nearby?${params.toString()}`);
  const list = data.businesses || [];
  const meta = data.meta || {};

  if (meta.location_source === 'gps') {
    statusEl.textContent = `Showing ${list.length} Mangalore businesses sorted by live GPS distance`;
  } else if (meta.location_source === 'locality' && meta.reference?.locality) {
    statusEl.textContent = `Showing ${list.length} businesses near ${meta.reference.locality}, Mangalore`;
  } else if (meta.location_source === 'pincode') {
    statusEl.textContent = `Showing ${list.length} businesses near pincode ${pinInput.value.trim()}`;
  } else {
    statusEl.textContent = `Showing ${list.length} businesses in Mangalore, Karnataka (select a locality or click "Use My GPS" for distances)`;
  }

  updateMapMarkers(list, meta.reference);

  if (list.length === 0) {
    gridEl.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <h3>No matching businesses found</h3>
        <p>Try expanding your distance radius (e.g., 10 km or 25 km) or clearing the category filter.</p>
      </div>
    `;
    return;
  }

  gridEl.innerHTML = list
    .map((b) => {
      const dirUrl =
        b.latitude && b.longitude
          ? `https://www.google.com/maps/dir/?api=1&destination=${b.latitude},${b.longitude}`
          : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.address)}`;
      return `
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${renderBusinessCard(b)}
          <a href="${dirUrl}" target="_blank" rel="noopener noreferrer" class="btn btn--secondary btn--sm">
            Get Directions on Map
          </a>
        </div>
      `;
    })
    .join('');
}

if (gpsBtn) {
  gpsBtn.addEventListener('click', () => {
    if (!navigator.geolocation) {
      statusEl.textContent = 'Geolocation is not supported by your browser. Please select a Mangalore locality manually.';
      return;
    }
    statusEl.textContent = 'Requesting browser GPS permission...';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        gpsCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        selectedLocality = 'all';
        if (localitySelect) localitySelect.value = 'all';
        selectedSort = 'nearest';
        if (sortSelect) sortSelect.value = 'nearest';
        fetchNearby();
      },
      () => {
        gpsCoords = { lat: null, lng: null };
        statusEl.textContent = 'GPS permission denied. Please choose a Mangalore locality or enter a pincode manually.';
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });
}

if (localitySelect) {
  localitySelect.addEventListener('change', () => {
    gpsCoords = { lat: null, lng: null };
    selectedLocality = localitySelect.value;
    fetchNearby();
  });
}

if (sortSelect) {
  sortSelect.addEventListener('change', () => {
    selectedSort = sortSelect.value;
    fetchNearby();
  });
}

if (nearbyForm) {
  nearbyForm.addEventListener('submit', (e) => {
    e.preventDefault();
    fetchNearby();
  });
}

if (resetBtn) {
  resetBtn.addEventListener('click', () => {
    gpsCoords = { lat: null, lng: null };
    selectedLocality = 'all';
    selectedCategory = 'all';
    selectedRadius = 'all';
    selectedSort = 'nearest';
    if (localitySelect) localitySelect.value = 'all';
    if (searchInput) searchInput.value = '';
    if (pinInput) pinInput.value = '';
    if (sortSelect) sortSelect.value = 'nearest';
    radiusPills.querySelectorAll('[data-radius]').forEach((b) => b.classList.toggle('is-active', b.dataset.radius === 'all'));
    catPills.querySelectorAll('[data-cat]').forEach((b) => b.classList.toggle('is-active', b.dataset.cat === 'all'));
    fetchNearby();
  });
}

initNearby();
