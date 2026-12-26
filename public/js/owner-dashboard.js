import {
  apiRequest,
  escapeHtml,
  formatCurrency,
  formatDate,
  getAuth,
  getDashboardPath,
  renderStars,
  uploadFile
} from './api.js';
import { closeModal, initLayout, openModal, showAlert } from './components.js';

const auth = getAuth();
if (!auth?.token) {
  window.location.href = '/login';
} else if (auth.user.role !== 'owner' && auth.user.role !== 'admin') {
  window.location.href = getDashboardPath(auth.user.role);
}

initLayout('dashboard');

const userNameEl = document.getElementById('sidebar-user-name');
const bizSelectEl = document.getElementById('owner-biz-selector');
const navEl = document.getElementById('owner-sidebar-nav');
const contentEl = document.getElementById('owner-tab-content');
const alertEl = document.getElementById('owner-alert');

if (userNameEl && auth?.user) userNameEl.textContent = auth.user.full_name;

let ownerBusinesses = [];
let ownerStats = {};
let selectedBizId = null;
let activeTab = 'overview';

async function loadOwnerContext() {
  const data = await apiRequest('/api/businesses/owner/mine');
  ownerBusinesses = data.businesses || [];
  ownerStats = data.stats || {};

  if (ownerBusinesses.length === 0) {
    bizSelectEl.innerHTML = `<option value="">No businesses yet</option>`;
    selectedBizId = null;
  } else {
    if (!selectedBizId || !ownerBusinesses.some((b) => Number(b.id) === Number(selectedBizId))) {
      selectedBizId = ownerBusinesses[0].id;
    }
    bizSelectEl.innerHTML = ownerBusinesses
      .map((b) => `<option value="${b.id}" ${Number(b.id) === Number(selectedBizId) ? 'selected' : ''}>${escapeHtml(b.name)}</option>`)
      .join('');
  }
}

bizSelectEl.addEventListener('change', () => {
  selectedBizId = bizSelectEl.value ? Number(bizSelectEl.value) : null;
  renderTab();
});

function getSelectedBusiness() {
  return ownerBusinesses.find((b) => Number(b.id) === Number(selectedBizId)) || null;
}

navEl.querySelectorAll('[data-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeTab = btn.dataset.tab;
    navEl.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('is-active', b === btn));
    renderTab();
  });
});

async function renderTab() {
  try {
    await loadOwnerContext();
    if (!getSelectedBusiness() && activeTab !== 'overview') {
      contentEl.innerHTML = `
        <div class="empty-state">
          <h3>Register your first business</h3>
          <p>Create a business profile to manage products, services, bookings, and verification.</p>
          <a href="/register-business" class="btn btn--primary">Register Business</a>
        </div>
      `;
      return;
    }

    if (activeTab === 'overview') await renderOverview();
    else if (activeTab === 'profile') await renderProfile();
    else if (activeTab === 'products') await renderProducts();
    else if (activeTab === 'services') await renderServices();
    else if (activeTab === 'bookings') await renderBookings();
    else if (activeTab === 'enquiries') await renderEnquiries();
    else if (activeTab === 'verification') await renderVerification();
    else if (activeTab === 'offers') await renderOffers();
    else if (activeTab === 'reviews') await renderReviews();
    else if (activeTab === 'complaints') await renderComplaints();
    else if (activeTab === 'payments') await renderPayments();
  } catch (err) {
    showAlert(alertEl, err.message, 'error');
  }
}

async function renderOverview() {
  const s = ownerStats;
  const maxVal = Math.max(1, s.total_views || 0, s.total_favourites || 0, s.total_reviews || 0, s.confirmed_bookings || 0);
  const bars = [
    { label: 'Profile Views', value: s.total_views || 0 },
    { label: 'Favourite Saves', value: s.total_favourites || 0 },
    { label: 'Customer Reviews', value: s.total_reviews || 0 },
    { label: 'Confirmed Bookings', value: s.confirmed_bookings || 0 },
    { label: 'Pending Bookings', value: s.pending_bookings || 0 },
    { label: 'Active Offers', value: s.active_offers || 0 }
  ];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Business Owner Dashboard</h1>
        <p class="section-subtitle">Performance overview across your registered local businesses.</p>
      </div>
      <div style="display: flex; gap: 10px; flex-wrap: wrap;">
        <a href="/register-business" class="btn btn--primary btn--sm">+ Register Business</a>
        ${getSelectedBusiness() ? `<a href="/business-details?id=${selectedBizId}" class="btn btn--secondary btn--sm">View Public Page</a>` : ''}
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Total Profile Views</div><div class="kpi-value">${s.total_views || 0}</div></div>
      <div class="kpi-card"><div class="kpi-label">Favourite Saves</div><div class="kpi-value">${s.total_favourites || 0}</div></div>
      <div class="kpi-card"><div class="kpi-label">Reviews &amp; Avg Rating</div><div class="kpi-value">${s.avg_rating || 0} ★</div><div class="kpi-sub">${s.total_reviews || 0} total reviews</div></div>
      <div class="kpi-card"><div class="kpi-label">Products &amp; Services</div><div class="kpi-value">${s.total_catalog_items || 0}</div><div class="kpi-sub">${s.total_products || 0} products · ${s.total_services || 0} services</div></div>
      <div class="kpi-card"><div class="kpi-label">Pending Bookings</div><div class="kpi-value">${s.pending_bookings || 0}</div></div>
      <div class="kpi-card"><div class="kpi-label">Confirmed Bookings</div><div class="kpi-value">${s.confirmed_bookings || 0}</div></div>
      <div class="kpi-card"><div class="kpi-label">Active Offers</div><div class="kpi-value">${s.active_offers || 0}</div></div>
      <div class="kpi-card"><div class="kpi-label">Open Complaints</div><div class="kpi-value">${s.open_complaints || 0}</div></div>
    </div>

    <div class="surface-card">
      <h2 class="details-section-title">Engagement &amp; Operations Chart</h2>
      <div class="chart-bars">
        ${bars
          .map(
            (b) => `<div class="chart-bar-row">
              <span style="color: var(--text-secondary);">${b.label}</span>
              <div class="chart-bar-track"><div class="chart-bar-fill" style="width: ${Math.round((b.value / maxVal) * 100)}%;"></div></div>
              <strong style="text-align: right;">${b.value}</strong>
            </div>`
          )
          .join('')}
      </div>
    </div>
  `;
}

async function renderProfile() {
  const b = getSelectedBusiness();
  const [catData, locData] = await Promise.all([
    apiRequest('/api/businesses/categories'),
    apiRequest('/api/businesses/localities')
  ]);
  const categories = catData.categories || [];
  const localities = locData.localities || [];
  let photos = Array.isArray(b.photos_json) ? [...b.photos_json] : [];
  let logoUrl = b.logo_url || null;

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Business Profile &amp; Media</h1>
        <p class="section-subtitle">Status: <span class="status-pill">${escapeHtml(b.verification_status || 'not_submitted')}</span></p>
      </div>
      <a href="/business-details?id=${b.id}" class="btn btn--secondary btn--sm">Preview Public Storefront</a>
    </div>

    <div class="surface-card">
      <form id="owner-profile-form">
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">Business Logo</label>
            <input type="file" id="biz-logo-file" accept="image/*" class="form-control" />
            ${logoUrl ? `<img src="${escapeHtml(logoUrl)}" alt="Logo" style="width:56px;height:56px;border-radius:10px;margin-top:8px;object-fit:cover;" />` : ''}
          </div>
          <div class="form-group">
            <label class="form-label">Add Gallery Photo</label>
            <input type="file" id="biz-photo-file" accept="image/*" class="form-control" />
            <p class="form-hint">${photos.length} gallery photo(s) attached</p>
            ${
              photos.length > 0
                ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
                    ${photos
                      .map(
                        (pUrl, pIdx) => `<div style="position:relative;">
                          <img src="${escapeHtml(pUrl)}" alt="Photo" style="width:52px;height:52px;border-radius:8px;object-fit:cover;border:1px solid var(--border);" />
                          <button type="button" data-remove-photo="${pIdx}" style="position:absolute;top:-6px;right:-6px;width:18px;height:18px;border-radius:50%;border:none;background:var(--danger);color:#fff;font-size:11px;cursor:pointer;line-height:1;">&times;</button>
                        </div>`
                      )
                      .join('')}
                  </div>`
                : ''
            }
          </div>
        </div>

        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">Business Name *</label>
            <input type="text" name="name" class="form-control" value="${escapeHtml(b.name)}" required />
          </div>
          <div class="form-group">
            <label class="form-label">Category *</label>
            <select name="category" class="form-control" required>
              ${categories.map((c) => `<option value="${escapeHtml(c.name)}" ${c.name === b.category ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">Contact Number *</label>
            <input type="tel" name="contact_number" class="form-control" value="${escapeHtml(b.contact_number)}" required />
          </div>
          <div class="form-group">
            <label class="form-label">WhatsApp Number</label>
            <input type="tel" name="whatsapp" class="form-control" placeholder="+91 98450 12345" value="${escapeHtml(b.whatsapp || '')}" />
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Business Email</label>
          <input type="email" name="email" class="form-control" value="${escapeHtml(b.email || '')}" />
        </div>

        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">Mangalore Locality</label>
            <select name="locality" id="owner-locality-select" class="form-control">
              <option value="">Select locality...</option>
              ${localities.map((l) => `<option value="${escapeHtml(l.name)}" ${l.name === b.locality ? 'selected' : ''}>${escapeHtml(l.name)} (${escapeHtml(l.pincode)})</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Area / Location Label</label>
            <input type="text" name="location" class="form-control" value="${escapeHtml(b.location || '')}" />
          </div>
        </div>

        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">City</label>
            <input type="text" name="city" class="form-control" value="${escapeHtml(b.city || 'Mangalore')}" />
          </div>
          <div class="form-group">
            <label class="form-label">Pincode</label>
            <input type="text" name="pincode" class="form-control" value="${escapeHtml(b.pincode || '')}" />
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Full Address *</label>
          <input type="text" name="address" class="form-control" value="${escapeHtml(b.address)}" required />
        </div>

        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">Latitude (Map)</label>
            <input type="number" step="any" name="latitude" class="form-control" value="${escapeHtml(b.latitude ?? '')}" />
          </div>
          <div class="form-group">
            <label class="form-label">Longitude (Map)</label>
            <input type="number" step="any" name="longitude" class="form-control" value="${escapeHtml(b.longitude ?? '')}" />
          </div>
        </div>

        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">Operating Hours</label>
            <input type="text" name="opening_hours" class="form-control" value="${escapeHtml(b.opening_hours || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label">Website</label>
            <input type="url" name="website" class="form-control" value="${escapeHtml(b.website || '')}" />
          </div>
        </div>

        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">UPI ID (for QR Payments)</label>
            <input type="text" name="upi_id" class="form-control" placeholder="yourbiz@okaxis" value="${escapeHtml(b.upi_id || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label">Instagram / Social Link</label>
            <input type="url" name="instagram" class="form-control" value="${escapeHtml(b.social_links_json?.instagram || '')}" />
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Description *</label>
          <textarea name="description" class="form-control" required>${escapeHtml(b.description)}</textarea>
        </div>

        <button type="submit" class="btn btn--primary">Save Business Profile</button>
      </form>
    </div>
  `;

  document.getElementById('biz-logo-file').addEventListener('change', async (e) => {
    try {
      const file = e.target.files?.[0];
      if (!file) return;
      const up = await uploadFile(file, 'image');
      logoUrl = up.url;
      showAlert(alertEl, 'Logo uploaded. Save profile to apply.', 'success');
    } catch (err) {
      showAlert(alertEl, err.message, 'error');
    }
  });

  document.getElementById('biz-photo-file').addEventListener('change', async (e) => {
    try {
      const file = e.target.files?.[0];
      if (!file) return;
      const up = await uploadFile(file, 'image');
      photos.push(up.url);
      showAlert(alertEl, 'Gallery photo added. Save profile to apply.', 'success');
    } catch (err) {
      showAlert(alertEl, err.message, 'error');
    }
  });

  contentEl.querySelectorAll('[data-remove-photo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      photos.splice(Number(btn.dataset.removePhoto), 1);
      btn.parentElement.remove();
      showAlert(alertEl, 'Photo marked for removal. Click Save Business Profile to apply.', 'success');
    });
  });

  const locSel = document.getElementById('owner-locality-select');
  if (locSel) {
    locSel.addEventListener('change', () => {
      const match = localities.find((l) => l.name === locSel.value);
      const form = document.getElementById('owner-profile-form');
      if (match && form) {
        form.location.value = `${match.name}, ${match.city}`;
        form.city.value = match.city;
        form.pincode.value = match.pincode;
        form.latitude.value = match.latitude;
        form.longitude.value = match.longitude;
      }
    });
  }

  document.getElementById('owner-profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const f = e.target;
      await apiRequest(`/api/businesses/${b.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: f.name.value.trim(),
          category: f.category.value,
          contact_number: f.contact_number.value.trim(),
          whatsapp: f.whatsapp.value.trim(),
          email: f.email.value.trim(),
          locality: f.locality.value,
          location: f.location.value.trim(),
          city: f.city.value.trim(),
          pincode: f.pincode.value.trim(),
          address: f.address.value.trim(),
          latitude: f.latitude.value,
          longitude: f.longitude.value,
          opening_hours: f.opening_hours.value.trim(),
          website: f.website.value.trim(),
          upi_id: f.upi_id.value.trim(),
          social_links_json: { instagram: f.instagram.value.trim() },
          logo_url: logoUrl,
          photos_json: photos,
          description: f.description.value.trim()
        })
      });
      showAlert(alertEl, 'Business profile updated.', 'success');
      renderProfile();
    } catch (err) {
      showAlert(alertEl, err.message, 'error');
    }
  });
}

async function renderProducts() {
  const b = getSelectedBusiness();
  const data = await apiRequest(`/api/products?business_id=${b.id}`);
  const products = data.products || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Products — ${escapeHtml(b.name)}</h1>
        <p class="section-subtitle">Manage products displayed on your public business profile.</p>
      </div>
      <button type="button" class="btn btn--primary btn--sm" id="add-product-btn">+ Add Product</button>
    </div>

    ${
      products.length === 0
        ? `<div class="empty-state"><h3>No products added yet</h3><p>Add your first product so customers can browse and wishlist it.</p></div>`
        : `<div class="catalog-grid">
            ${products
              .map(
                (p) => `<div class="catalog-item">
                  ${p.image_url ? `<img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" class="catalog-thumb" />` : ''}
                  <div>
                    <div style="display:flex;justify-content:space-between;gap:8px;">
                      <strong>${escapeHtml(p.name)}</strong>
                      <span class="badge">${formatCurrency(p.price)}</span>
                    </div>
                    <div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(p.category || 'General')}</div>
                    <p style="margin:6px 0;font-size:0.875rem;color:var(--text-secondary);">${escapeHtml(p.description || '')}</p>
                  </div>
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <span class="status-pill ${Number(p.is_available) ? 'status-pill--success' : 'status-pill--danger'}">${Number(p.is_available) ? 'Available' : 'Unavailable'}</span>
                    <div style="display:flex;gap:8px;">
                      <button type="button" class="btn btn--secondary btn--sm" data-edit-prod="${p.id}">Edit</button>
                      <button type="button" class="btn btn--ghost btn--sm" data-del-prod="${p.id}">Delete</button>
                    </div>
                  </div>
                </div>`
              )
              .join('')}
          </div>`
    }
  `;

  const openProdModal = (existing = null) => {
    let imgUrl = existing?.image_url || null;
    openModal(
      existing ? 'Edit Product' : 'Add Product',
      `
      <form id="prod-modal-form">
        <div class="form-group"><label class="form-label">Product Name *</label><input type="text" name="name" class="form-control" value="${escapeHtml(existing?.name || '')}" required /></div>
        <div class="form-grid-2">
          <div class="form-group"><label class="form-label">Category</label><input type="text" name="category" class="form-control" value="${escapeHtml(existing?.category || '')}" /></div>
          <div class="form-group"><label class="form-label">Price (₹) *</label><input type="number" step="0.01" name="price" class="form-control" value="${escapeHtml(existing?.price ?? '')}" required /></div>
        </div>
        <div class="form-group"><label class="form-label">Description</label><textarea name="description" class="form-control">${escapeHtml(existing?.description || '')}</textarea></div>
        <div class="form-group"><label class="form-label">Product Image</label><input type="file" id="prod-img-file" accept="image/*" class="form-control" /></div>
        <div class="form-group">
          <label style="display:inline-flex;align-items:center;gap:8px;"><input type="checkbox" name="is_available" ${existing ? (Number(existing.is_available) ? 'checked' : '') : 'checked'} /> Available in stock</label>
        </div>
        <button type="submit" class="btn btn--primary btn--full">${existing ? 'Save Changes' : 'Add Product'}</button>
      </form>
    `
    );

    document.getElementById('prod-img-file').addEventListener('change', async (e) => {
      if (e.target.files?.[0]) {
        const up = await uploadFile(e.target.files[0], 'image');
        imgUrl = up.url;
      }
    });

    document.getElementById('prod-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      const payload = {
        business_id: b.id,
        name: f.name.value.trim(),
        category: f.category.value.trim(),
        price: Number(f.price.value),
        description: f.description.value.trim(),
        image_url: imgUrl,
        is_available: f.is_available.checked
      };
      if (existing) await apiRequest(`/api/products/${existing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
      else await apiRequest('/api/products', { method: 'POST', body: JSON.stringify(payload) });
      closeModal();
      renderProducts();
    });
  };

  document.getElementById('add-product-btn').addEventListener('click', () => openProdModal());
  contentEl.querySelectorAll('[data-edit-prod]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = products.find((x) => Number(x.id) === Number(btn.dataset.editProd));
      if (p) openProdModal(p);
    });
  });
  contentEl.querySelectorAll('[data-del-prod]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiRequest(`/api/products/${btn.dataset.delProd}`, { method: 'DELETE' });
      renderProducts();
    });
  });
}

async function renderServices() {
  const b = getSelectedBusiness();
  const [srvData, slotData] = await Promise.all([
    apiRequest(`/api/services?business_id=${b.id}`),
    apiRequest(`/api/businesses/${b.id}/slots`)
  ]);
  const services = srvData.services || [];
  const slots = slotData.slots || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Services &amp; Time Slots</h1>
        <p class="section-subtitle">Configure bookable services, pricing, durations, and available time slots.</p>
      </div>
      <button type="button" class="btn btn--primary btn--sm" id="add-srv-btn">+ Add Service</button>
    </div>

    <div class="details-layout">
      <div class="surface-card">
        <h2 class="details-section-title">Services (${services.length})</h2>
        ${
          services.length === 0
            ? `<p class="section-subtitle">No services added yet.</p>`
            : `<div style="display:flex;flex-direction:column;gap:12px;">
                ${services
                  .map(
                    (s) => `<div class="catalog-item">
                      ${s.image_url ? `<img src="${escapeHtml(s.image_url)}" alt="${escapeHtml(s.name)}" class="catalog-thumb" />` : ''}
                      <div style="display:flex;justify-content:space-between;gap:8px;">
                        <div>
                          <strong>${escapeHtml(s.name)}</strong>
                          <div style="font-size:0.78rem;color:var(--teal-fg);">${s.duration_minutes} mins · ${formatCurrency(s.price)}</div>
                        </div>
                        <span class="status-pill ${Number(s.is_available) ? 'status-pill--success' : 'status-pill--danger'}">${Number(s.is_available) ? 'Active' : 'Paused'}</span>
                      </div>
                      <p style="margin:4px 0;font-size:0.875rem;color:var(--text-secondary);">${escapeHtml(s.description || '')}</p>
                      <div style="display:flex;gap:8px;">
                        <button type="button" class="btn btn--secondary btn--sm" data-edit-srv="${s.id}">Edit</button>
                        <button type="button" class="btn btn--ghost btn--sm" data-del-srv="${s.id}">Delete</button>
                      </div>
                    </div>`
                  )
                  .join('')}
              </div>`
        }
      </div>

      <div class="surface-card">
        <h2 class="details-section-title">Booking Time Slots</h2>
        <form id="slot-form" style="margin-bottom:18px;">
          <div class="form-group"><label class="form-label">Days</label><input type="text" name="day_of_week" class="form-control" value="Mon - Sat" required /></div>
          <div class="form-grid-2">
            <div class="form-group"><label class="form-label">Start Time</label><input type="text" name="start_time" class="form-control" placeholder="10:00 AM" required /></div>
            <div class="form-group"><label class="form-label">End Time</label><input type="text" name="end_time" class="form-control" placeholder="12:00 PM" required /></div>
          </div>
          <button type="submit" class="btn btn--secondary btn--sm btn--full">+ Add Slot</button>
        </form>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${slots
            .map(
              (sl) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border:1px solid var(--border);border-radius:8px;">
                <span style="font-size:0.875rem;">${escapeHtml(sl.day_of_week)}: <strong>${escapeHtml(sl.start_time)} - ${escapeHtml(sl.end_time)}</strong></span>
                <button type="button" class="btn btn--ghost btn--sm" data-del-slot="${sl.id}">Remove</button>
              </div>`
            )
            .join('')}
        </div>
      </div>
    </div>
  `;

  const openSrvModal = (existing = null) => {
    let srvImgUrl = existing?.image_url || null;
    openModal(
      existing ? 'Edit Service' : 'Add Service',
      `
      <form id="srv-modal-form">
        <div class="form-group"><label class="form-label">Service Name *</label><input type="text" name="name" class="form-control" value="${escapeHtml(existing?.name || '')}" required /></div>
        <div class="form-grid-2">
          <div class="form-group"><label class="form-label">Price (₹) *</label><input type="number" step="0.01" name="price" class="form-control" value="${escapeHtml(existing?.price ?? '')}" required /></div>
          <div class="form-group"><label class="form-label">Duration (mins)</label><input type="number" name="duration_minutes" class="form-control" value="${escapeHtml(existing?.duration_minutes ?? 45)}" required /></div>
        </div>
        <div class="form-group"><label class="form-label">Description</label><textarea name="description" class="form-control">${escapeHtml(existing?.description || '')}</textarea></div>
        <div class="form-group"><label class="form-label">Service Image (Optional)</label><input type="file" id="srv-img-file" accept="image/*" class="form-control" /></div>
        <div class="form-group"><label style="display:inline-flex;align-items:center;gap:8px;"><input type="checkbox" name="is_available" ${existing ? (Number(existing.is_available) ? 'checked' : '') : 'checked'} /> Available for booking</label></div>
        <button type="submit" class="btn btn--primary btn--full">${existing ? 'Update Service' : 'Add Service'}</button>
      </form>
    `
    );
    document.getElementById('srv-img-file').addEventListener('change', async (e) => {
      try {
        if (e.target.files?.[0]) {
          const up = await uploadFile(e.target.files[0], 'image');
          srvImgUrl = up.url;
        }
      } catch (err) {
        showAlert(alertEl, err.message, 'error');
      }
    });
    document.getElementById('srv-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const f = e.target;
        const payload = {
          business_id: b.id,
          name: f.name.value.trim(),
          price: Number(f.price.value),
          duration_minutes: Number(f.duration_minutes.value),
          description: f.description.value.trim(),
          image_url: srvImgUrl,
          is_available: f.is_available.checked
        };
        if (existing) await apiRequest(`/api/services/${existing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        else await apiRequest('/api/services', { method: 'POST', body: JSON.stringify(payload) });
        closeModal();
        renderServices();
      } catch (err) {
        showAlert(alertEl, err.message, 'error');
      }
    });
  };

  document.getElementById('add-srv-btn').addEventListener('click', () => openSrvModal());
  contentEl.querySelectorAll('[data-edit-srv]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = services.find((x) => Number(x.id) === Number(btn.dataset.editSrv));
      if (s) openSrvModal(s);
    });
  });
  contentEl.querySelectorAll('[data-del-srv]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiRequest(`/api/services/${btn.dataset.delSrv}`, { method: 'DELETE' });
      renderServices();
    });
  });

  document.getElementById('slot-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    await apiRequest(`/api/businesses/${b.id}/slots`, {
      method: 'POST',
      body: JSON.stringify({
        day_of_week: f.day_of_week.value.trim(),
        start_time: f.start_time.value.trim(),
        end_time: f.end_time.value.trim()
      })
    });
    renderServices();
  });

  contentEl.querySelectorAll('[data-del-slot]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiRequest(`/api/businesses/${b.id}/slots/${btn.dataset.delSlot}`, { method: 'DELETE' });
      renderServices();
    });
  });
}

async function renderBookings() {
  const data = await apiRequest('/api/bookings?scope=owner');
  const bookings = data.bookings || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Customer Bookings</h1>
        <p class="section-subtitle">Accept, confirm, complete, or manage incoming service requests.</p>
      </div>
    </div>

    ${
      bookings.length === 0
        ? `<div class="empty-state"><h3>No bookings yet</h3><p>Customer service bookings will appear here.</p></div>`
        : `<div class="table-wrap"><table class="data-table">
            <thead><tr><th>Ref</th><th>Business</th><th>Customer</th><th>Service</th><th>Date &amp; Slot</th><th>Status</th><th>Payment</th><th>Actions</th></tr></thead>
            <tbody>
              ${bookings
                .map(
                  (bk) => `<tr>
                    <td><strong>${escapeHtml(bk.booking_ref)}</strong></td>
                    <td>${escapeHtml(bk.business_name)}</td>
                    <td>${escapeHtml(bk.customer_name)}<br/><span style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(bk.customer_phone || bk.customer_email)}</span></td>
                    <td>${escapeHtml(bk.service_name)}${bk.notes ? `<div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(bk.notes)}</div>` : ''}</td>
                    <td>${formatDate(bk.booking_date)}<br/><span style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(bk.time_slot)}</span></td>
                    <td><span class="status-pill">${escapeHtml(bk.status)}</span></td>
                    <td><span class="status-pill">${escapeHtml(bk.payment_status)}</span></td>
                    <td>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        ${bk.status === 'pending' ? `<button type="button" class="btn btn--primary btn--sm" data-bk-id="${bk.id}" data-bk-status="confirmed">Confirm</button><button type="button" class="btn btn--danger btn--sm" data-bk-id="${bk.id}" data-bk-status="rejected">Reject</button>` : ''}
                        ${bk.status === 'confirmed' ? `<button type="button" class="btn btn--teal btn--sm" data-bk-id="${bk.id}" data-bk-status="completed">Complete</button><button type="button" class="btn btn--secondary btn--sm" data-bk-id="${bk.id}" data-bk-status="cancelled">Cancel</button>` : ''}
                      </div>
                    </td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table></div>`
    }
  `;

  contentEl.querySelectorAll('[data-bk-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiRequest(`/api/bookings/${btn.dataset.bkId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: btn.dataset.bkStatus })
      });
      renderBookings();
    });
  });
}

async function renderEnquiries() {
  const data = await apiRequest('/api/enquiries?scope=owner');
  const enquiries = data.enquiries || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Customer Enquiries</h1>
        <p class="section-subtitle">Respond directly to customer questions and quote requests.</p>
      </div>
    </div>
    ${
      enquiries.length === 0
        ? `<div class="empty-state"><h3>No enquiries yet</h3><p>Customer questions submitted on your business pages will appear here.</p></div>`
        : `<div style="display:flex;flex-direction:column;gap:14px;">
            ${enquiries
              .map(
                (e) => `<div class="surface-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                    <strong>${escapeHtml(e.subject)} · ${escapeHtml(e.business_name)}</strong>
                    <span class="status-pill ${e.status === 'replied' ? 'status-pill--success' : 'status-pill--warning'}">${escapeHtml(e.status)}</span>
                  </div>
                  <div style="font-size:0.84rem;color:var(--text-muted);margin-bottom:8px;">From ${escapeHtml(e.customer_name)} (${escapeHtml(e.customer_email)}${e.customer_phone ? ` · ${escapeHtml(e.customer_phone)}` : ''}) · ${formatDate(e.created_at)}</div>
                  <p style="margin:0 0 10px;color:var(--text-secondary);">${escapeHtml(e.message)}</p>
                  ${
                    e.owner_reply
                      ? `<div class="owner-reply-box"><strong>Your Reply:</strong> ${escapeHtml(e.owner_reply)}</div>`
                      : `<button type="button" class="btn btn--primary btn--sm" data-reply-enq="${e.id}">Reply to Customer</button>`
                  }
                </div>`
              )
              .join('')}
          </div>`
    }
  `;

  contentEl.querySelectorAll('[data-reply-enq]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openModal(
        'Reply to Customer Enquiry',
        `<form id="enq-reply-form"><div class="form-group"><textarea name="reply" class="form-control" required></textarea></div><button type="submit" class="btn btn--primary btn--full">Send Reply</button></form>`
      );
      document.getElementById('enq-reply-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await apiRequest(`/api/enquiries/${btn.dataset.replyEnq}/reply`, {
            method: 'POST',
            body: JSON.stringify({ reply: e.target.reply.value.trim() })
          });
          closeModal();
          showAlert(alertEl, 'Reply sent to customer.', 'success');
          renderEnquiries();
        } catch (err) {
          showAlert(alertEl, err.message, 'error');
        }
      });
    });
  });
}

async function renderVerification() {
  const b = getSelectedBusiness();
  const data = await apiRequest(`/api/businesses/${b.id}/verification`);
  const history = data.history || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Business Verification</h1>
        <p class="section-subtitle">Current Status: <span class="status-pill ${data.status === 'approved' ? 'status-pill--success' : data.status === 'rejected' ? 'status-pill--danger' : 'status-pill--warning'}">${escapeHtml(data.status)}</span></p>
      </div>
    </div>

    <div class="details-layout">
      <div class="surface-card">
        <h2 class="details-section-title">Submit Verification Documents</h2>
        <form id="verif-form">
          <div class="form-group">
            <label class="form-label">Document Type *</label>
            <select name="document_type" class="form-control" required>
              <option value="GST Registration">GST Registration Certificate</option>
              <option value="Shop & Establishment License">Shop &amp; Establishment License</option>
              <option value="Udyam / MSME Certificate">Udyam / MSME Certificate</option>
              <option value="Trade License">Municipal Trade License</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Registration / Document Number</label>
            <input type="text" name="document_number" class="form-control" placeholder="e.g., 29ABCDE1234F1Z5" />
          </div>
          <div class="form-group">
            <label class="form-label">Upload Supporting Document (JPG, PNG, WEBP, PDF) *</label>
            <input type="file" id="verif-doc-file" accept=".jpg,.jpeg,.png,.webp,.pdf" class="form-control" required />
          </div>
          <div class="form-group">
            <label class="form-label">Additional Notes</label>
            <textarea name="notes" class="form-control" placeholder="Any context for the administrator..."></textarea>
          </div>
          <button type="submit" class="btn btn--primary" ${data.status === 'approved' ? 'disabled' : ''}>Submit for Verification</button>
        </form>
      </div>

      <div class="surface-card">
        <h2 class="details-section-title">Submission History</h2>
        ${
          history.length === 0
            ? `<p class="section-subtitle">No verification requests submitted yet.</p>`
            : `<div style="display:flex;flex-direction:column;gap:12px;">
                ${history
                  .map(
                    (h) => `<div class="location-box" style="margin-top:0;">
                      <div style="display:flex;justify-content:space-between;align-items:center;">
                        <strong>${escapeHtml(h.document_type)}</strong>
                        <span class="status-pill">${escapeHtml(h.status)}</span>
                      </div>
                      <div style="font-size:0.8125rem;color:var(--text-muted);margin:4px 0;">Submitted ${formatDate(h.created_at)}</div>
                      <a href="${escapeHtml(h.document_url)}" target="_blank" rel="noopener noreferrer" class="link-action" style="font-size:0.84rem;">View Document &rarr;</a>
                      ${h.admin_remarks ? `<div class="owner-reply-box"><strong>Admin Remarks:</strong> ${escapeHtml(h.admin_remarks)}</div>` : ''}
                    </div>`
                  )
                  .join('')}
              </div>`
        }
      </div>
    </div>
  `;

  document.getElementById('verif-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fileInput = document.getElementById('verif-doc-file');
    if (!fileInput?.files?.[0]) return;
    const up = await uploadFile(fileInput.files[0], 'document');
    await apiRequest(`/api/businesses/${b.id}/verification`, {
      method: 'POST',
      body: JSON.stringify({
        document_type: e.target.document_type.value,
        document_number: e.target.document_number.value.trim(),
        document_url: up.url,
        notes: e.target.notes.value.trim()
      })
    });
    showAlert(alertEl, 'Verification request submitted for admin review.', 'success');
    renderVerification();
  });
}

async function renderOffers() {
  const b = getSelectedBusiness();
  const data = await apiRequest(`/api/offers?business_id=${b.id}&include_expired=true`);
  const offers = data.offers || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Offers &amp; Discounts</h1>
        <p class="section-subtitle">Create promotions to attract neighborhood customers.</p>
      </div>
      <button type="button" class="btn btn--primary btn--sm" id="add-offer-btn">+ Create Offer</button>
    </div>

    ${
      offers.length === 0
        ? `<div class="empty-state"><h3>No offers created yet</h3><p>Launch a percentage or flat discount for your customers.</p></div>`
        : `<div class="catalog-grid">
            ${offers
              .map(
                (o) => `<div class="catalog-item">
                  <div>
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                      <span class="badge badge--teal">${o.discount_type === 'fixed' ? `${formatCurrency(o.discount_value)} OFF` : `${o.discount_value}% OFF`}</span>
                      <span class="status-pill ${Number(o.is_active) ? 'status-pill--success' : ''}">${Number(o.is_active) ? 'Active' : 'Inactive'}</span>
                    </div>
                    <h3 style="margin:10px 0 4px;font-size:1rem;">${escapeHtml(o.title)}</h3>
                    <p style="margin:0 0 8px;font-size:0.875rem;color:var(--text-secondary);">${escapeHtml(o.description)}</p>
                    <div style="font-size:0.78rem;color:var(--text-muted);">${formatDate(o.start_date)} – ${formatDate(o.end_date)} ${o.promo_code ? `· Code: <strong>${escapeHtml(o.promo_code)}</strong>` : ''}</div>
                  </div>
                  <div style="display:flex;gap:8px;">
                    <button type="button" class="btn btn--secondary btn--sm" data-edit-offer="${o.id}">Edit</button>
                    <button type="button" class="btn btn--ghost btn--sm" data-del-offer="${o.id}">Delete</button>
                  </div>
                </div>`
              )
              .join('')}
          </div>`
    }
  `;

  const openOfferModal = (existing = null) => {
    const today = new Date().toISOString().slice(0, 10);
    openModal(
      existing ? 'Edit Offer' : 'Create Promotional Offer',
      `
      <form id="offer-modal-form">
        <div class="form-group"><label class="form-label">Offer Title *</label><input type="text" name="title" class="form-control" value="${escapeHtml(existing?.title || '')}" required /></div>
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">Discount Type</label>
            <select name="discount_type" class="form-control">
              <option value="percentage" ${existing?.discount_type === 'percentage' ? 'selected' : ''}>Percentage (%)</option>
              <option value="fixed" ${existing?.discount_type === 'fixed' ? 'selected' : ''}>Fixed Amount (₹)</option>
            </select>
          </div>
          <div class="form-group"><label class="form-label">Discount Value *</label><input type="number" step="0.01" name="discount_value" class="form-control" value="${escapeHtml(existing?.discount_value ?? '15')}" required /></div>
        </div>
        <div class="form-grid-2">
          <div class="form-group"><label class="form-label">Start Date *</label><input type="date" name="start_date" class="form-control" value="${escapeHtml(String(existing?.start_date || today).slice(0, 10))}" required /></div>
          <div class="form-group"><label class="form-label">End Date *</label><input type="date" name="end_date" class="form-control" value="${escapeHtml(String(existing?.end_date || '').slice(0, 10))}" required /></div>
        </div>
        <div class="form-group"><label class="form-label">Promo Code (Optional)</label><input type="text" name="promo_code" class="form-control" value="${escapeHtml(existing?.promo_code || '')}" /></div>
        <div class="form-group"><label class="form-label">Description *</label><textarea name="description" class="form-control" required>${escapeHtml(existing?.description || '')}</textarea></div>
        <div class="form-group"><label class="form-label">Terms &amp; Conditions</label><input type="text" name="terms" class="form-control" value="${escapeHtml(existing?.terms || '')}" /></div>
        <div class="form-group"><label style="display:inline-flex;align-items:center;gap:8px;"><input type="checkbox" name="is_active" ${existing ? (Number(existing.is_active) ? 'checked' : '') : 'checked'} /> Active offer</label></div>
        <button type="submit" class="btn btn--primary btn--full">${existing ? 'Update Offer' : 'Publish Offer'}</button>
      </form>
    `
    );

    document.getElementById('offer-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const f = e.target;
        const payload = {
          business_id: b.id,
          title: f.title.value.trim(),
          discount_type: f.discount_type.value,
          discount_value: Number(f.discount_value.value),
          start_date: f.start_date.value,
          end_date: f.end_date.value,
          promo_code: f.promo_code.value.trim(),
          description: f.description.value.trim(),
          terms: f.terms.value.trim(),
          is_active: f.is_active.checked
        };
        if (existing) await apiRequest(`/api/offers/${existing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        else await apiRequest('/api/offers', { method: 'POST', body: JSON.stringify(payload) });
        closeModal();
        renderOffers();
      } catch (err) {
        showAlert(alertEl, err.message, 'error');
      }
    });
  };

  document.getElementById('add-offer-btn').addEventListener('click', () => openOfferModal());
  contentEl.querySelectorAll('[data-edit-offer]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const o = offers.find((x) => Number(x.id) === Number(btn.dataset.editOffer));
      if (o) openOfferModal(o);
    });
  });
  contentEl.querySelectorAll('[data-del-offer]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiRequest(`/api/offers/${btn.dataset.delOffer}`, { method: 'DELETE' });
      renderOffers();
    });
  });
}

async function renderReviews() {
  const data = await apiRequest('/api/reviews/owner/mine');
  const reviews = data.reviews || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Customer Reviews</h1>
        <p class="section-subtitle">Respond to customer feedback or report abusive reviews.</p>
      </div>
    </div>
    <div class="surface-card">
      ${
        reviews.length === 0
          ? `<p class="section-subtitle">No customer reviews yet.</p>`
          : reviews
              .map(
                (r) => `<div class="review-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <div><strong>${escapeHtml(r.customer_name)}</strong> on <em>${escapeHtml(r.business_name)}</em> <span style="color:#f59e0b;margin-left:8px;">${renderStars(r.rating)}</span></div>
                    <span style="font-size:0.78rem;color:var(--text-muted);">${formatDate(r.created_at)}</span>
                  </div>
                  <p style="margin:8px 0;color:var(--text-secondary);">${escapeHtml(r.comment)}</p>
                  ${r.owner_reply ? `<div class="owner-reply-box"><strong>Your Reply:</strong> ${escapeHtml(r.owner_reply)}</div>` : ''}
                  <div style="display:flex;gap:8px;margin-top:8px;">
                    ${!r.owner_reply ? `<button type="button" class="btn btn--secondary btn--sm" data-owner-reply="${r.id}">Reply</button>` : ''}
                    <button type="button" class="btn btn--ghost btn--sm" data-owner-report="${r.id}">${Number(r.is_reported) ? 'Reported' : 'Report to Admin'}</button>
                  </div>
                </div>`
              )
              .join('')
      }
    </div>
  `;

  contentEl.querySelectorAll('[data-owner-reply]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openModal(
        'Reply to Customer Review',
        `<form id="own-rep-form"><div class="form-group"><textarea name="reply" class="form-control" required></textarea></div><button type="submit" class="btn btn--primary btn--full">Post Reply</button></form>`
      );
      document.getElementById('own-rep-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        await apiRequest(`/api/reviews/${btn.dataset.ownerReply}/reply`, {
          method: 'POST',
          body: JSON.stringify({ reply: e.target.reply.value.trim() })
        });
        closeModal();
        renderReviews();
      });
    });
  });

  contentEl.querySelectorAll('[data-owner-report]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiRequest(`/api/reviews/${btn.dataset.ownerReport}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Flagged by business owner' })
      });
      renderReviews();
    });
  });
}

async function renderComplaints() {
  const data = await apiRequest('/api/complaints?scope=owner');
  const complaints = data.complaints || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Customer Complaints</h1>
        <p class="section-subtitle">Respond to customer issues and coordinate resolution with administrators.</p>
      </div>
    </div>
    ${
      complaints.length === 0
        ? `<div class="empty-state"><h3>No complaints</h3><p>You currently have zero customer complaints.</p></div>`
        : `<div style="display:flex;flex-direction:column;gap:14px;">
            ${complaints
              .map(
                (c) => `<div class="surface-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                    <strong>${escapeHtml(c.reference_number)} · ${escapeHtml(c.subject)}</strong>
                    <span class="status-pill">${escapeHtml(c.status)}</span>
                  </div>
                  <div style="font-size:0.84rem;color:var(--text-muted);margin-bottom:8px;">From ${escapeHtml(c.customer_name)} for ${escapeHtml(c.business_name)}</div>
                  <p style="margin:0 0 12px;color:var(--text-secondary);">${escapeHtml(c.description)}</p>
                  ${c.owner_response ? `<div class="owner-reply-box"><strong>Your Response:</strong> ${escapeHtml(c.owner_response)}</div>` : `<button type="button" class="btn btn--secondary btn--sm" data-cmp-resp="${c.id}">Respond</button>`}
                  ${c.admin_response ? `<div class="owner-reply-box" style="border-left-color:var(--teal);"><strong>Admin Note:</strong> ${escapeHtml(c.admin_response)}</div>` : ''}
                </div>`
              )
              .join('')}
          </div>`
    }
  `;

  contentEl.querySelectorAll('[data-cmp-resp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openModal(
        'Respond to Complaint',
        `<form id="cmp-resp-form"><div class="form-group"><textarea name="response" class="form-control" required></textarea></div><button type="submit" class="btn btn--primary btn--full">Send Response</button></form>`
      );
      document.getElementById('cmp-resp-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        await apiRequest(`/api/complaints/${btn.dataset.cmpResp}/respond`, {
          method: 'POST',
          body: JSON.stringify({ response: e.target.response.value.trim() })
        });
        closeModal();
        renderComplaints();
      });
    });
  });
}

async function renderPayments() {
  const b = getSelectedBusiness();
  const data = await apiRequest('/api/payments?scope=owner');
  const payments = data.payments || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">QR Code &amp; Payments</h1>
        <p class="section-subtitle">Manage your business UPI QR code and verify customer settlements.</p>
      </div>
    </div>

    <div class="details-layout">
      <div class="surface-card">
        <h2 class="details-section-title">Business Payment QR Generator</h2>
        <p class="section-subtitle" style="margin-bottom: 14px;">Configured UPI ID: <strong>${escapeHtml(b.upi_id || 'Not set (configure in Business Profile)')}</strong></p>
        ${
          b.upi_id
            ? `<form id="owner-qr-form">
                <div class="form-group">
                  <label class="form-label">Amount (₹)</label>
                  <input type="number" name="amount" min="1" step="0.01" class="form-control" value="500" required />
                </div>
                <button type="submit" class="btn btn--primary btn--sm">Generate Business QR</button>
              </form>
              <div id="owner-qr-preview" style="margin-top: 16px;"></div>`
            : `<button type="button" class="btn btn--secondary btn--sm" id="goto-upi-setup">Set UPI ID in Business Profile</button>`
        }
      </div>

      <div class="surface-card">
        <h2 class="details-section-title">Payment Transactions (${payments.length})</h2>
        ${
          payments.length === 0
            ? `<p class="section-subtitle">No payment records yet.</p>`
            : `<div class="table-wrap"><table class="data-table">
                <thead><tr><th>Ref</th><th>Customer</th><th>Amount</th><th>UTR Note</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  ${payments
                    .map(
                      (p) => `<tr>
                        <td><strong>${escapeHtml(p.payment_ref)}</strong></td>
                        <td>${escapeHtml(p.customer_name)}</td>
                        <td>${formatCurrency(p.amount)}</td>
                        <td>${escapeHtml(p.customer_utr_note || '—')}</td>
                        <td><span class="status-pill ${p.status === 'verified' ? 'status-pill--success' : 'status-pill--warning'}">${escapeHtml(p.status)}</span></td>
                        <td>${p.status !== 'verified' ? `<button type="button" class="btn btn--teal btn--sm" data-confirm-pay="${p.id}">Confirm Settlement</button>` : 'Verified'}</td>
                      </tr>`
                    )
                    .join('')}
                </tbody>
              </table></div>`
        }
      </div>
    </div>
  `;

  const gotoUpi = document.getElementById('goto-upi-setup');
  if (gotoUpi) {
    gotoUpi.addEventListener('click', () => {
      activeTab = 'profile';
      navEl.querySelectorAll('[data-tab]').forEach((btn) => btn.classList.toggle('is-active', btn.dataset.tab === 'profile'));
      renderTab();
    });
  }

  const qrForm = document.getElementById('owner-qr-form');
  if (qrForm) {
    qrForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await apiRequest('/api/payments/upi-qr', {
        method: 'POST',
        body: JSON.stringify({ business_id: b.id, amount: Number(qrForm.amount.value) })
      });
      document.getElementById('owner-qr-preview').innerHTML = `
        <div class="qr-preview-box">
          <img src="${res.qr_data_url}" alt="Business UPI QR" width="200" height="200" />
          <strong>${escapeHtml(res.payee_name)}</strong>
          <div style="font-size:0.84rem;color:var(--text-secondary);">UPI: ${escapeHtml(res.upi_id)}</div>
        </div>
      `;
    });
  }

  contentEl.querySelectorAll('[data-confirm-pay]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiRequest(`/api/payments/${btn.dataset.confirmPay}/confirm-settlement`, { method: 'POST' });
      showAlert(alertEl, 'Payment settlement confirmed.', 'success');
      renderPayments();
    });
  });
}

renderTab();
