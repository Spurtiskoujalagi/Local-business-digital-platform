import { apiRequest, escapeHtml, formatCurrency, formatDate, getAuth, getQueryParam, renderStars } from './api.js';
import { closeModal, initLayout, openModal } from './components.js';

initLayout('businesses');

const headerContent = document.getElementById('details-header-content');
const breadcrumbName = document.getElementById('breadcrumb-name');
const detailsContainer = document.getElementById('business-details-container');

let currentData = null;

async function loadBusinessDetails() {
  const id = getQueryParam('id');
  if (!id) {
    renderError('No business selected.', 'Choose a business from the directory to view its profile.');
    return;
  }

  try {
    const data = await apiRequest(`/api/businesses/${encodeURIComponent(id)}`);
    currentData = data;
    renderDetails(data);
  } catch (err) {
    renderError('Business not found', err.message || 'This listing may have been removed.');
  }
}

function renderDetails({ business: biz, products = [], services = [], offers = [], reviews = [], slots = [], is_favourite = false }) {
  const auth = getAuth();
  const user = auth?.user || null;

  document.title = `${biz.name} — LocalBiz`;
  if (breadcrumbName) breadcrumbName.textContent = biz.name;

  const verifiedBadge =
    Number(biz.is_verified) === 1
      ? `<span class="verified-badge">✓ Verified Business</span>`
      : '';
  const openBadge = biz.opening_status
    ? `<span class="status-pill ${biz.is_open === true ? 'status-pill--success' : biz.is_open === false ? 'status-pill--danger' : ''}">${escapeHtml(biz.opening_status)}</span>`
    : '';
  const ratingBadge =
    Number(biz.avg_rating || 0) > 0
      ? `<span class="rating-pill"><svg width="14" height="14" viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg> ${Number(biz.avg_rating).toFixed(1)} <span class="rating-count">(${biz.review_count} ${biz.review_count === 1 ? 'review' : 'reviews'})</span></span>`
      : '';

  if (headerContent) {
    headerContent.innerHTML = `
      <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 16px;">
        <div style="display: flex; align-items: center; gap: 18px;">
          ${biz.logo_url ? `<img src="${escapeHtml(biz.logo_url)}" alt="${escapeHtml(biz.name)} logo" style="width: 64px; height: 64px; border-radius: 12px; object-fit: cover; border: 1px solid var(--border);" />` : ''}
          <div>
            <div style="display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 10px;">
              <span class="badge">${escapeHtml(biz.category)}</span>
              ${openBadge}
              ${verifiedBadge}
              ${ratingBadge}
            </div>
            <h1 class="page-title" style="margin-bottom: 4px;">${escapeHtml(biz.name)}</h1>
            <p class="page-header-desc">${escapeHtml(biz.location || biz.address)}</p>
          </div>
        </div>
        <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
          <button type="button" class="btn ${is_favourite ? 'btn--primary' : 'btn--secondary'}" id="fav-toggle-btn">
            ${is_favourite ? '♥ Saved to Favourites' : '♡ Save Business'}
          </button>
          <button type="button" class="btn btn--primary" id="open-booking-btn">Book Service</button>
        </div>
      </div>
    `;
  }

  const photosHtml =
    Array.isArray(biz.photos_json) && biz.photos_json.length > 0
      ? `
      <div class="surface-card">
        <h2 class="details-section-title">Photos</h2>
        <div class="gallery-grid">
          ${biz.photos_json.map((url) => `<img src="${escapeHtml(url)}" alt="${escapeHtml(biz.name)}" class="gallery-img" />`).join('')}
        </div>
      </div>
    `
      : '';

  const productsHtml =
    products.length > 0
      ? `
      <div class="surface-card">
        <h2 class="details-section-title">Products (${products.length})</h2>
        <div class="catalog-grid">
          ${products
            .map(
              (p) => `
              <div class="catalog-item">
                ${p.image_url ? `<img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" class="catalog-thumb" />` : ''}
                <div>
                  <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
                    <strong>${escapeHtml(p.name)}</strong>
                    <span class="badge">${formatCurrency(p.price)}</span>
                  </div>
                  <p style="margin: 6px 0 8px; font-size: 0.875rem; color: var(--text-secondary);">${escapeHtml(p.description || '')}</p>
                </div>
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                  <span class="status-pill ${Number(p.is_available) ? 'status-pill--success' : 'status-pill--danger'}">
                    ${Number(p.is_available) ? 'Available' : 'Out of Stock'}
                  </span>
                  <button type="button" class="btn btn--secondary btn--sm" data-wish-type="product" data-wish-id="${p.id}">
                    + Wishlist
                  </button>
                </div>
              </div>
            `
            )
            .join('')}
        </div>
      </div>
    `
      : '';

  const servicesHtml =
    services.length > 0
      ? `
      <div class="surface-card">
        <h2 class="details-section-title">Bookable Services (${services.length})</h2>
        <div class="catalog-grid">
          ${services
            .map(
              (s) => `
              <div class="catalog-item">
                ${s.image_url ? `<img src="${escapeHtml(s.image_url)}" alt="${escapeHtml(s.name)}" class="catalog-thumb" />` : ''}
                <div>
                  <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
                    <strong>${escapeHtml(s.name)}</strong>
                    <span class="badge">${formatCurrency(s.price)}</span>
                  </div>
                  <div style="font-size: 0.78rem; color: var(--teal-fg); margin-top: 2px;">${s.duration_minutes} mins</div>
                  <p style="margin: 6px 0 10px; font-size: 0.875rem; color: var(--text-secondary);">${escapeHtml(s.description || '')}</p>
                </div>
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                  <button type="button" class="btn btn--secondary btn--sm" data-wish-type="service" data-wish-id="${s.id}">+ Wishlist</button>
                  <button type="button" class="btn btn--primary btn--sm" data-book-service-id="${s.id}" ${Number(s.is_available) ? '' : 'disabled'}>Book Now</button>
                </div>
              </div>
            `
            )
            .join('')}
        </div>
      </div>
    `
      : '';

  const offersHtml =
    offers.length > 0
      ? `
      <div class="surface-card">
        <h2 class="details-section-title">Active Offers &amp; Deals</h2>
        <div style="display: flex; flex-direction: column; gap: 12px;">
          ${offers
            .map(
              (o) => `
              <div class="location-box" style="margin-top: 0;">
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
                  <strong>${escapeHtml(o.title)}</strong>
                  <span class="badge badge--teal">${o.discount_type === 'fixed' ? `${formatCurrency(o.discount_value)} OFF` : `${o.discount_value}% OFF`}</span>
                </div>
                <p style="margin: 6px 0; font-size: 0.875rem; color: var(--text-secondary);">${escapeHtml(o.description)}</p>
                <div style="font-size: 0.78rem; color: var(--text-muted);">
                  ${o.promo_code ? `Code: <strong>${escapeHtml(o.promo_code)}</strong> · ` : ''}Valid until ${formatDate(o.end_date)}
                </div>
              </div>
            `
            )
            .join('')}
        </div>
      </div>
    `
      : '';

  const reviewsHtml = `
    <div class="surface-card">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px;">
        <h2 class="details-section-title" style="margin: 0;">Customer Reviews (${reviews.length})</h2>
        <button type="button" class="btn btn--secondary btn--sm" id="write-review-btn">Write a Review</button>
      </div>
      <div id="reviews-list">
        ${
          reviews.length === 0
            ? `<p style="color: var(--text-muted); margin: 0;">No reviews yet. Be the first to review ${escapeHtml(biz.name)}.</p>`
            : reviews
                .map((r) => {
                  const isMine = user && Number(user.id) === Number(r.customer_id);
                  const isOwner = user && Number(user.id) === Number(biz.owner_id);
                  return `
                  <div class="review-card">
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                      <div>
                        <strong>${escapeHtml(r.customer_name)}</strong>
                        <span style="color: #f59e0b; margin-left: 8px;">${renderStars(r.rating)}</span>
                      </div>
                      <span style="font-size: 0.78rem; color: var(--text-muted);">${formatDate(r.created_at)}</span>
                    </div>
                    <p style="margin: 8px 0; color: var(--text-secondary); font-size: 0.9375rem;">${escapeHtml(r.comment)}</p>
                    ${
                      r.owner_reply
                        ? `<div class="owner-reply-box"><strong>Owner Reply:</strong> ${escapeHtml(r.owner_reply)}</div>`
                        : ''
                    }
                    <div style="display: flex; gap: 10px; margin-top: 8px;">
                      ${isMine ? `<button type="button" class="btn btn--ghost btn--sm" data-edit-review="${r.id}">Edit</button>` : ''}
                      ${isMine ? `<button type="button" class="btn btn--ghost btn--sm" data-del-review="${r.id}">Delete</button>` : ''}
                      ${isOwner && !r.owner_reply ? `<button type="button" class="btn btn--ghost btn--sm" data-reply-review="${r.id}">Reply</button>` : ''}
                      ${user ? `<button type="button" class="btn btn--ghost btn--sm" data-report-review="${r.id}">Report</button>` : ''}
                    </div>
                  </div>
                `;
                })
                .join('')
        }
      </div>
    </div>
  `;

  const mapQuery = encodeURIComponent(`${biz.name}, ${biz.address}`);
  const directionsUrl =
    biz.latitude && biz.longitude
      ? `https://www.google.com/maps/dir/?api=1&destination=${biz.latitude},${biz.longitude}`
      : `https://www.google.com/maps/search/?api=1&query=${mapQuery}`;

  const servicesTagsHtml =
    biz.services_offered && services.length === 0
      ? `
      <div class="surface-card">
        <h2 class="details-section-title">Services &amp; Offerings</h2>
        <div class="services-tags">
          ${String(biz.services_offered)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .map((s) => `<span class="service-tag">${escapeHtml(s)}</span>`)
            .join('')}
        </div>
      </div>
    `
      : '';

  const websiteRow = biz.website
    ? `<div class="info-item">
        <div class="info-item-icon" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg></div>
        <div><div class="info-item-label">Website</div><div class="info-item-value"><a href="${escapeHtml(biz.website)}" target="_blank" rel="noopener noreferrer">${escapeHtml(biz.website)}</a></div></div>
      </div>`
    : '';

  const socialRow = biz.social_links_json?.instagram
    ? `<div class="info-item">
        <div class="info-item-icon" aria-hidden="true">@</div>
        <div><div class="info-item-label">Social</div><div class="info-item-value"><a href="${escapeHtml(biz.social_links_json.instagram)}" target="_blank" rel="noopener noreferrer">${escapeHtml(biz.social_links_json.instagram)}</a></div></div>
      </div>`
    : '';

  if (detailsContainer) {
    detailsContainer.innerHTML = `
      <div class="details-layout">
        <div>
          <div class="surface-card">
            <h2 class="details-section-title">About This Business</h2>
            <p style="margin: 0; color: var(--text-secondary); line-height: 1.7;">
              ${escapeHtml(biz.description)}
            </p>
          </div>
          ${photosHtml}
          ${offersHtml}
          ${productsHtml}
          ${servicesHtml}
          ${servicesTagsHtml}
          <div class="surface-card">
            <h2 class="details-section-title">Location Map</h2>
            <div id="biz-detail-map" style="width: 100%; height: 240px; border-radius: 10px; border: 1px solid var(--border); background: var(--bg-subtle); display: flex; align-items: center; justify-content: center; color: var(--text-muted); font-size: 0.875rem;">
              ${escapeHtml(biz.address)}
            </div>
          </div>
          <div class="surface-card">
            <h2 class="details-section-title">Send an Enquiry</h2>
            <div class="alert" id="enquiry-alert" role="alert"></div>
            <form id="business-enquiry-form">
              <div class="form-grid-2">
                <div class="form-group">
                  <label class="form-label">Your Name *</label>
                  <input type="text" name="customer_name" class="form-control" value="${escapeHtml(user?.full_name || '')}" required />
                </div>
                <div class="form-group">
                  <label class="form-label">Your Email *</label>
                  <input type="email" name="customer_email" class="form-control" value="${escapeHtml(user?.email || '')}" required />
                </div>
              </div>
              <div class="form-grid-2">
                <div class="form-group">
                  <label class="form-label">Phone (Optional)</label>
                  <input type="tel" name="customer_phone" class="form-control" value="${escapeHtml(user?.phone || '')}" />
                </div>
                <div class="form-group">
                  <label class="form-label">Subject *</label>
                  <input type="text" name="subject" class="form-control" placeholder="e.g., Service availability / quote" required />
                </div>
              </div>
              <div class="form-group">
                <label class="form-label">Message *</label>
                <textarea name="message" class="form-control" placeholder="Ask the business owner a question..." required></textarea>
              </div>
              <button type="submit" class="btn btn--primary">Send Enquiry</button>
            </form>
          </div>
          ${reviewsHtml}
        </div>

        <aside>
          <div class="surface-card">
            <h2 class="details-section-title">Contact &amp; Location</h2>
            <div class="info-list">
              <div class="info-item">
                <div class="info-item-icon" aria-hidden="true">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
                </div>
                <div>
                  <div class="info-item-label">Phone</div>
                  <div class="info-item-value">${escapeHtml(biz.contact_number)}</div>
                </div>
              </div>
              ${
                biz.email
                  ? `<div class="info-item">
                      <div class="info-item-icon" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg></div>
                      <div><div class="info-item-label">Email</div><div class="info-item-value"><a href="mailto:${escapeHtml(biz.email)}">${escapeHtml(biz.email)}</a></div></div>
                    </div>`
                  : ''
              }
              ${
                biz.opening_hours
                  ? `<div class="info-item">
                      <div class="info-item-icon" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg></div>
                      <div><div class="info-item-label">Business Hours</div><div class="info-item-value">${escapeHtml(biz.opening_hours)}</div></div>
                    </div>`
                  : ''
              }
              ${websiteRow}
              ${socialRow}
              <div class="info-item">
                <div class="info-item-icon" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg></div>
                <div>
                  <div class="info-item-label">Full Address</div>
                  <div class="info-item-value">${escapeHtml(biz.address)}</div>
                </div>
              </div>
              ${
                biz.upi_id
                  ? `<div class="info-item">
                      <div class="info-item-icon" aria-hidden="true">₹</div>
                      <div>
                        <div class="info-item-label">UPI Payment ID</div>
                        <div class="info-item-value">${escapeHtml(biz.upi_id)}</div>
                      </div>
                    </div>`
                  : ''
              }
            </div>

            <div style="margin-top: 22px; display: flex; flex-direction: column; gap: 10px;">
              <a href="tel:${escapeHtml(biz.contact_number)}" class="btn btn--primary btn--full">Call Business</a>
              ${biz.whatsapp ? `<a href="https://wa.me/${escapeHtml(String(biz.whatsapp).replace(/[^0-9]/g, ''))}" target="_blank" rel="noopener noreferrer" class="btn btn--teal btn--full">WhatsApp Business</a>` : ''}
              <a href="${directionsUrl}" target="_blank" rel="noopener noreferrer" class="btn btn--secondary btn--full">Get Directions</a>
              ${biz.upi_id ? `<button type="button" class="btn btn--secondary btn--full" id="open-upi-qr-btn">Pay via UPI QR / Gateway</button>` : ''}
              <a href="/customer-dashboard?tab=complaints&business=${biz.id}" class="btn btn--ghost btn--full">Report Issue / Complaint</a>
            </div>
          </div>
        </aside>
      </div>
    `;
  }

  bindInteractions(biz, services, slots, reviews, is_favourite);
  renderDetailMap(biz);
}

function renderDetailMap(biz) {
  const el = document.getElementById('biz-detail-map');
  const lat = Number(biz.latitude);
  const lng = Number(biz.longitude);
  if (!el || typeof window.L === 'undefined' || !Number.isFinite(lat) || !Number.isFinite(lng) || lat === 0) return;
  el.textContent = '';
  const map = window.L.map(el).setView([lat, lng], 15);
  window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19
  }).addTo(map);
  window.L.marker([lat, lng]).addTo(map).bindPopup(`<strong>${escapeHtml(biz.name)}</strong><br/>${escapeHtml(biz.address)}`).openPopup();
}

function bindInteractions(biz, services, slots, reviews, isFav) {
  const auth = getAuth();

  const enqForm = document.getElementById('business-enquiry-form');
  const enqAlert = document.getElementById('enquiry-alert');
  if (enqForm) {
    enqForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiRequest('/api/enquiries', {
          method: 'POST',
          body: JSON.stringify({
            business_id: biz.id,
            customer_name: enqForm.customer_name.value.trim(),
            customer_email: enqForm.customer_email.value.trim(),
            customer_phone: enqForm.customer_phone.value.trim(),
            subject: enqForm.subject.value.trim(),
            message: enqForm.message.value.trim()
          })
        });
        if (enqAlert) {
          enqAlert.className = 'alert alert--success is-visible';
          enqAlert.textContent = 'Enquiry sent to the business owner! You can track replies in your dashboard.';
        }
        enqForm.subject.value = '';
        enqForm.message.value = '';
      } catch (err) {
        if (enqAlert) {
          enqAlert.className = 'alert alert--error is-visible';
          enqAlert.textContent = err.message;
        }
      }
    });
  }

  const favBtn = document.getElementById('fav-toggle-btn');
  if (favBtn) {
    favBtn.addEventListener('click', async () => {
      if (!auth?.token) {
        window.location.href = '/login';
        return;
      }
      try {
        if (isFav) {
          await apiRequest(`/api/customer/favourites/${biz.id}`, { method: 'DELETE' });
        } else {
          await apiRequest('/api/customer/favourites', {
            method: 'POST',
            body: JSON.stringify({ business_id: biz.id })
          });
        }
        loadBusinessDetails();
      } catch (err) {
        window.alert(err.message);
      }
    });
  }

  document.querySelectorAll('[data-wish-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!auth?.token) {
        window.location.href = '/login';
        return;
      }
      try {
        await apiRequest('/api/customer/wishlist', {
          method: 'POST',
          body: JSON.stringify({
            item_type: btn.dataset.wishType,
            item_id: Number(btn.dataset.wishId),
            business_id: biz.id
          })
        });
        apiRequest('/api/customer/recently-viewed', {
          method: 'POST',
          body: JSON.stringify({
            item_type: btn.dataset.wishType,
            item_id: Number(btn.dataset.wishId),
            business_id: biz.id
          })
        }).catch(() => {});
        btn.textContent = '✓ Saved';
        btn.disabled = true;
      } catch (err) {
        window.alert(err.message);
      }
    });
  });

  const openBookModal = (preselectedServiceId = '') => {
    if (!auth?.token) {
      window.location.href = '/login';
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    const serviceOptions =
      services.length > 0
        ? services
            .map(
              (s) =>
                `<option value="${s.id}" ${Number(preselectedServiceId) === Number(s.id) ? 'selected' : ''}>${escapeHtml(s.name)} (${formatCurrency(s.price)})</option>`
            )
            .join('')
        : `<option value="">General Service Inquiry</option>`;
    const slotOptions = slots
      .map((sl) => `<option value="${escapeHtml(`${sl.start_time} - ${sl.end_time}`)}">${escapeHtml(`${sl.day_of_week}: ${sl.start_time} - ${sl.end_time}`)}</option>`)
      .join('');

    openModal(
      `Book with ${biz.name}`,
      `
      <div class="alert" id="modal-alert"></div>
      <form id="modal-booking-form">
        <div class="form-group">
          <label class="form-label">Select Service</label>
          <select name="service_id" class="form-control">${serviceOptions}</select>
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">Date</label>
            <input type="date" name="booking_date" class="form-control" min="${today}" value="${today}" required />
          </div>
          <div class="form-group">
            <label class="form-label">Time Slot</label>
            <select name="time_slot" class="form-control" required>${slotOptions}</select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Notes (Optional)</label>
          <textarea name="notes" class="form-control" placeholder="Any specific instructions or requirements..."></textarea>
        </div>
        <button type="submit" class="btn btn--primary btn--full">Confirm Booking Request</button>
      </form>
    `
    );

    const form = document.getElementById('modal-booking-form');
    const modalAlert = document.getElementById('modal-alert');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiRequest('/api/bookings', {
          method: 'POST',
          body: JSON.stringify({
            business_id: biz.id,
            service_id: form.service_id.value ? Number(form.service_id.value) : null,
            booking_date: form.booking_date.value,
            time_slot: form.time_slot.value,
            notes: form.notes.value.trim()
          })
        });
        modalAlert.className = 'alert alert--success is-visible';
        modalAlert.innerHTML = 'Booking request submitted! <a href="/customer-dashboard" style="text-decoration:underline;">View in Dashboard</a>';
        form.reset();
      } catch (err) {
        modalAlert.className = 'alert alert--error is-visible';
        modalAlert.textContent = err.message;
      }
    });
  };

  const bookBtn = document.getElementById('open-booking-btn');
  if (bookBtn) bookBtn.addEventListener('click', () => openBookModal());
  document.querySelectorAll('[data-book-service-id]').forEach((b) => {
    b.addEventListener('click', () => openBookModal(b.dataset.bookServiceId));
  });

  const upiBtn = document.getElementById('open-upi-qr-btn');
  if (upiBtn) {
    upiBtn.addEventListener('click', () => {
      if (!auth?.token) {
        window.location.href = '/login';
        return;
      }
      openModal(
        `Pay ${biz.name} via UPI`,
        `
        <div class="alert" id="qr-alert"></div>
        <form id="qr-gen-form">
          <div class="form-group">
            <label class="form-label">Amount (₹)</label>
            <input type="number" name="amount" min="1" step="0.01" class="form-control" value="500" required />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="submit" class="btn btn--primary" style="flex:1;">Generate UPI QR Code</button>
            <button type="button" id="rzp-pay-btn" class="btn btn--secondary" style="flex:1;">Pay via Razorpay (Test)</button>
          </div>
        </form>
        <div id="qr-result" style="margin-top: 16px;"></div>
      `
      );
      const qrForm = document.getElementById('qr-gen-form');
      const rzpBtn = document.getElementById('rzp-pay-btn');
      const qrRes = document.getElementById('qr-result');
      const qrAlert = document.getElementById('qr-alert');

      rzpBtn.addEventListener('click', async () => {
        try {
          const amount = Number(qrForm.amount.value);
          const orderData = await apiRequest('/api/payments/create-order', {
            method: 'POST',
            body: JSON.stringify({ business_id: biz.id, amount })
          });

          if (!window.Razorpay) {
            await new Promise((resolve, reject) => {
              const sc = document.createElement('script');
              sc.src = 'https://checkout.razorpay.com/v1/checkout.js';
              sc.onload = resolve;
              sc.onerror = () => reject(new Error('Failed to load Razorpay Checkout script.'));
              document.head.appendChild(sc);
            });
          }

          const options = {
            key: orderData.key_id,
            amount: orderData.order.amount,
            currency: orderData.order.currency,
            name: biz.name,
            description: `LocalBiz Payment (${orderData.payment.payment_ref})`,
            order_id: orderData.order.id,
            handler: async (response) => {
              try {
                const v = await apiRequest('/api/payments/verify-gateway', {
                  method: 'POST',
                  body: JSON.stringify({
                    payment_record_id: orderData.payment.id,
                    razorpay_order_id: response.razorpay_order_id,
                    razorpay_payment_id: response.razorpay_payment_id,
                    razorpay_signature: response.razorpay_signature
                  })
                });
                qrAlert.className = 'alert alert--success is-visible';
                qrAlert.textContent = v.message;
              } catch (err) {
                qrAlert.className = 'alert alert--error is-visible';
                qrAlert.textContent = err.message;
              }
            },
            modal: {
              ondismiss: async () => {
                await apiRequest(`/api/payments/${orderData.payment.id}/mark-failed`, {
                  method: 'POST',
                  body: JSON.stringify({ status: 'cancelled' })
                }).catch(() => {});
                qrAlert.className = 'alert alert--error is-visible';
                qrAlert.textContent = 'Payment was cancelled.';
              }
            }
          };
          const rzp = new window.Razorpay(options);
          rzp.on('payment.failed', async () => {
            await apiRequest(`/api/payments/${orderData.payment.id}/mark-failed`, {
              method: 'POST',
              body: JSON.stringify({ status: 'failed' })
            }).catch(() => {});
            qrAlert.className = 'alert alert--error is-visible';
            qrAlert.textContent = 'Payment failed. Please try again.';
          });
          rzp.open();
        } catch (err) {
          qrAlert.className = 'alert alert--error is-visible';
          qrAlert.textContent = err.message;
        }
      });
      qrForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const data = await apiRequest('/api/payments/upi-qr', {
            method: 'POST',
            body: JSON.stringify({ business_id: biz.id, amount: Number(qrForm.amount.value) })
          });
          qrRes.innerHTML = `
            <div class="qr-preview-box">
              <img src="${data.qr_data_url}" alt="UPI Payment QR Code" width="200" height="200" />
              <div style="font-weight: 600;">${escapeHtml(data.payee_name)}</div>
              <div style="font-size: 0.84rem; color: var(--text-secondary); margin-bottom: 10px;">UPI ID: ${escapeHtml(data.upi_id)} · Ref: ${escapeHtml(data.payment.payment_ref)}</div>
              <a href="${escapeHtml(data.payment.upi_uri)}" class="btn btn--secondary btn--sm" style="margin-bottom: 12px;">Open UPI App</a>
              <form id="utr-form" style="width: 100%; text-align: left; margin-top: 8px;">
                <label class="form-label">Submit Transaction / UTR Reference (for verification)</label>
                <div style="display: flex; gap: 8px;">
                  <input type="text" name="utr" class="form-control" placeholder="12-digit UTR number" required />
                  <button type="submit" class="btn btn--primary btn--sm">Submit</button>
                </div>
                <p class="form-hint">Payments remain pending until verified by the business settlement or configured payment gateway.</p>
              </form>
            </div>
          `;
          document.getElementById('utr-form').addEventListener('submit', async (ev) => {
            ev.preventDefault();
            try {
              const r = await apiRequest(`/api/payments/${data.payment.id}/submit-utr`, {
                method: 'POST',
                body: JSON.stringify({ utr: ev.target.utr.value.trim() })
              });
              qrAlert.className = 'alert alert--success is-visible';
              qrAlert.textContent = r.message;
            } catch (err) {
              qrAlert.className = 'alert alert--error is-visible';
              qrAlert.textContent = err.message;
            }
          });
        } catch (err) {
          qrAlert.className = 'alert alert--error is-visible';
          qrAlert.textContent = err.message;
        }
      });
    });
  }

  const writeRevBtn = document.getElementById('write-review-btn');
  if (writeRevBtn) {
    writeRevBtn.addEventListener('click', () => {
      if (!auth?.token) {
        window.location.href = '/login';
        return;
      }
      openReviewModal({ businessId: biz.id });
    });
  }

  document.querySelectorAll('[data-edit-review]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rev = reviews.find((r) => Number(r.id) === Number(btn.dataset.editReview));
      if (rev) openReviewModal({ businessId: biz.id, existing: rev });
    });
  });

  document.querySelectorAll('[data-del-review]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiRequest(`/api/reviews/${btn.dataset.delReview}`, { method: 'DELETE' });
        loadBusinessDetails();
      } catch (err) {
        window.alert(err.message);
      }
    });
  });

  document.querySelectorAll('[data-reply-review]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openModal(
        'Reply to Review',
        `
        <div class="alert" id="reply-alert"></div>
        <form id="reply-form">
          <div class="form-group">
            <label class="form-label">Your Response</label>
            <textarea name="reply" class="form-control" required></textarea>
          </div>
          <button type="submit" class="btn btn--primary btn--full">Post Reply</button>
        </form>
      `
      );
      document.getElementById('reply-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await apiRequest(`/api/reviews/${btn.dataset.replyReview}/reply`, {
            method: 'POST',
            body: JSON.stringify({ reply: e.target.reply.value.trim() })
          });
          closeModal();
          loadBusinessDetails();
        } catch (err) {
          const al = document.getElementById('reply-alert');
          if (al) {
            al.className = 'alert alert--error is-visible';
            al.textContent = err.message;
          }
        }
      });
    });
  });

  document.querySelectorAll('[data-report-review]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiRequest(`/api/reviews/${btn.dataset.reportReview}/report`, {
          method: 'POST',
          body: JSON.stringify({ reason: 'Flagged by user for inappropriate content' })
        });
        btn.textContent = 'Reported';
        btn.disabled = true;
      } catch (err) {
        window.alert(err.message);
      }
    });
  });
}

function openReviewModal({ businessId, existing = null }) {
  openModal(
    existing ? 'Edit Your Review' : 'Write a Review',
    `
    <div class="alert" id="rev-alert"></div>
    <form id="review-form">
      <div class="form-group">
        <label class="form-label">Rating</label>
        <select name="rating" class="form-control">
          <option value="5" ${existing?.rating === 5 ? 'selected' : ''}>5 Stars — Excellent</option>
          <option value="4" ${existing?.rating === 4 ? 'selected' : ''}>4 Stars — Very Good</option>
          <option value="3" ${existing?.rating === 3 ? 'selected' : ''}>3 Stars — Good</option>
          <option value="2" ${existing?.rating === 2 ? 'selected' : ''}>2 Stars — Fair</option>
          <option value="1" ${existing?.rating === 1 ? 'selected' : ''}>1 Star — Poor</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Your Review</label>
        <textarea name="comment" class="form-control" required>${escapeHtml(existing?.comment || '')}</textarea>
      </div>
      <button type="submit" class="btn btn--primary btn--full">${existing ? 'Update Review' : 'Submit Review'}</button>
    </form>
  `
  );

  const form = document.getElementById('review-form');
  const alertEl = document.getElementById('rev-alert');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      if (existing) {
        await apiRequest(`/api/reviews/${existing.id}`, {
          method: 'PUT',
          body: JSON.stringify({ rating: Number(form.rating.value), comment: form.comment.value.trim() })
        });
      } else {
        await apiRequest('/api/reviews', {
          method: 'POST',
          body: JSON.stringify({ business_id: businessId, rating: Number(form.rating.value), comment: form.comment.value.trim() })
        });
      }
      closeModal();
      loadBusinessDetails();
    } catch (err) {
      alertEl.className = 'alert alert--error is-visible';
      alertEl.textContent = err.message;
    }
  });
}

function renderError(title, message) {
  if (headerContent) headerContent.innerHTML = `<h1 class="page-title">${escapeHtml(title)}</h1>`;
  if (detailsContainer) {
    detailsContainer.innerHTML = `
      <div class="empty-state">
        <h3>${escapeHtml(title)}</h3>
        <p>${escapeHtml(message)}</p>
        <a href="/businesses" class="btn btn--primary">Browse Businesses</a>
      </div>
    `;
  }
}

loadBusinessDetails();
