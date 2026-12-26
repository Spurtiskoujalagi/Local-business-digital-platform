import {
  apiRequest,
  clearAuth,
  escapeHtml,
  formatCurrency,
  formatDate,
  getAuth,
  getDashboardPath,
  getQueryParam,
  setAuth,
  uploadFile
} from './api.js';
import { closeModal, initLayout, openModal, renderBusinessCard, showAlert } from './components.js';

const auth = getAuth();
if (!auth?.token) {
  window.location.href = '/login';
} else if (auth.user.role === 'admin' || auth.user.role === 'owner') {
  // Allow owners/admins only if explicitly visiting, or redirect cleanly? Keep accessible or route by role:
}

initLayout('dashboard');

const userNameEl = document.getElementById('sidebar-user-name');
const navEl = document.getElementById('customer-sidebar-nav');
const contentEl = document.getElementById('customer-tab-content');
const alertEl = document.getElementById('dashboard-alert');

if (userNameEl && auth?.user) userNameEl.textContent = auth.user.full_name;

let activeTab = getQueryParam('tab') || 'overview';
const preselectedBizId = getQueryParam('business') || '';

function setActiveTab(tab) {
  activeTab = tab;
  navEl.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.tab === tab);
  });
  renderTab();
}

navEl.querySelectorAll('[data-tab]').forEach((btn) => {
  btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
});

async function renderTab() {
  try {
    if (activeTab === 'overview') await renderOverview();
    else if (activeTab === 'favourites') await renderFavourites();
    else if (activeTab === 'wishlist') await renderWishlist();
    else if (activeTab === 'bookings') await renderBookings();
    else if (activeTab === 'enquiries') await renderEnquiries();
    else if (activeTab === 'payments') await renderPayments();
    else if (activeTab === 'history') await renderHistory();
    else if (activeTab === 'complaints') await renderComplaints();
    else if (activeTab === 'notifications') await renderNotifications();
    else if (activeTab === 'profile') await renderProfile();
  } catch (err) {
    showAlert(alertEl, err.message, 'error');
  }
}

async function renderOverview() {
  const [{ stats }, bkData, favData] = await Promise.all([
    apiRequest('/api/customer/dashboard'),
    apiRequest('/api/bookings'),
    apiRequest('/api/customer/favourites')
  ]);
  const bookings = (bkData.bookings || []).slice(0, 4);
  const favs = (favData.favourites || []).slice(0, 3);

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Customer Dashboard</h1>
        <p class="section-subtitle">Manage your saved businesses, bookings, complaints, and profile.</p>
      </div>
      <div style="display: flex; gap: 10px; flex-wrap: wrap;">
        <a href="/businesses" class="btn btn--primary btn--sm">Discover Businesses</a>
        <a href="/nearby" class="btn btn--secondary btn--sm">Find Nearby</a>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Favourite Businesses</div>
        <div class="kpi-value">${stats.favourites}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Saved Wishlist Items</div>
        <div class="kpi-value">${stats.wishlist}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Total Bookings</div>
        <div class="kpi-value">${stats.bookings}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Unread Notifications</div>
        <div class="kpi-value">${stats.unread_notifications}</div>
      </div>
    </div>

    <div class="surface-card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px;">
        <h2 class="details-section-title" style="margin: 0;">Recent Bookings</h2>
        <button type="button" class="link-action" style="background:none;border:none;cursor:pointer;" id="goto-bookings">View all &rarr;</button>
      </div>
      ${
        bookings.length === 0
          ? `<p class="section-subtitle">No bookings yet. Explore services on any business profile to book a slot.</p>`
          : `<div class="table-wrap"><table class="data-table">
              <thead><tr><th>Ref</th><th>Business</th><th>Service</th><th>Date &amp; Slot</th><th>Status</th></tr></thead>
              <tbody>
                ${bookings
                  .map(
                    (b) => `<tr>
                      <td><strong>${escapeHtml(b.booking_ref)}</strong></td>
                      <td>${escapeHtml(b.business_name)}</td>
                      <td>${escapeHtml(b.service_name)}</td>
                      <td>${formatDate(b.booking_date)} · ${escapeHtml(b.time_slot)}</td>
                      <td><span class="status-pill">${escapeHtml(b.status)}</span></td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table></div>`
      }
    </div>

    ${
      favs.length > 0
        ? `<div style="margin-top: 28px;">
            <h2 class="details-section-title">Saved Favourite Businesses</h2>
            <div class="businesses-grid">${favs.map(renderBusinessCard).join('')}</div>
          </div>`
        : ''
    }
  `;

  const gotoBk = document.getElementById('goto-bookings');
  if (gotoBk) gotoBk.addEventListener('click', () => setActiveTab('bookings'));
}

async function renderFavourites() {
  const data = await apiRequest('/api/customer/favourites');
  const list = data.favourites || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Favourite Businesses</h1>
        <p class="section-subtitle">Quick access to local businesses you trust.</p>
      </div>
      <a href="/businesses" class="btn btn--secondary btn--sm">Browse Directory</a>
    </div>
    ${
      list.length === 0
        ? `<div class="empty-state"><h3>No favourite businesses yet</h3><p>Click "Save Business" on any business profile to add it here.</p><a href="/businesses" class="btn btn--primary">Explore Businesses</a></div>`
        : `<div class="businesses-grid">
            ${list
              .map(
                (b) => `
                <div style="display: flex; flex-direction: column; gap: 8px;">
                  ${renderBusinessCard(b)}
                  <button type="button" class="btn btn--secondary btn--sm" data-remove-fav="${b.id}">Remove from Favourites</button>
                </div>
              `
              )
              .join('')}
          </div>`
    }
  `;

  contentEl.querySelectorAll('[data-remove-fav]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiRequest(`/api/customer/favourites/${btn.dataset.removeFav}`, { method: 'DELETE' });
      renderFavourites();
    });
  });
}

async function renderWishlist() {
  const data = await apiRequest('/api/customer/wishlist');
  const list = data.wishlist || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Saved Wishlist</h1>
        <p class="section-subtitle">Products and services saved from local businesses.</p>
      </div>
    </div>
    ${
      list.length === 0
        ? `<div class="empty-state"><h3>Your wishlist is empty</h3><p>Save products or services from any business profile.</p><a href="/businesses" class="btn btn--primary">Browse Businesses</a></div>`
        : `<div class="catalog-grid">
            ${list
              .map(
                (w) => `
                <div class="catalog-item">
                  <div>
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                      <span class="badge">${escapeHtml(w.item_type)}</span>
                      <span class="badge badge--teal">${formatCurrency(w.item_price)}</span>
                    </div>
                    <h3 style="margin: 10px 0 4px; font-size: 1rem;">${escapeHtml(w.item_name)}</h3>
                    <div style="font-size: 0.84rem; color: var(--text-muted); margin-bottom: 8px;">${escapeHtml(w.business_name)}</div>
                    <p style="margin: 0; font-size: 0.875rem; color: var(--text-secondary);">${escapeHtml(w.item_description || '')}</p>
                  </div>
                  <div style="display: flex; justify-content: space-between; gap: 8px; margin-top: 8px;">
                    <a href="/business-details?id=${w.business_id}" class="btn btn--secondary btn--sm">View Business</a>
                    <button type="button" class="btn btn--ghost btn--sm" data-del-wish="${w.item_type}:${w.item_id}">Remove</button>
                  </div>
                </div>
              `
              )
              .join('')}
          </div>`
    }
  `;

  contentEl.querySelectorAll('[data-del-wish]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const [type, id] = btn.dataset.delWish.split(':');
      await apiRequest(`/api/customer/wishlist/${type}/${id}`, { method: 'DELETE' });
      renderWishlist();
    });
  });
}

async function renderBookings() {
  const data = await apiRequest('/api/bookings');
  const list = data.bookings || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">My Bookings</h1>
        <p class="section-subtitle">Track upcoming and past service bookings.</p>
      </div>
      <a href="/businesses" class="btn btn--primary btn--sm">New Booking</a>
    </div>
    ${
      list.length === 0
        ? `<div class="empty-state"><h3>No bookings yet</h3><p>Book a service directly from any local business page.</p></div>`
        : `<div class="table-wrap"><table class="data-table">
            <thead><tr><th>Reference</th><th>Business</th><th>Service</th><th>Date &amp; Slot</th><th>Amount</th><th>Status</th><th>Payment</th><th>Actions</th></tr></thead>
            <tbody>
              ${list
                .map((b) => {
                  const canCancel = b.status === 'pending' || b.status === 'confirmed';
                  const canPay = b.business_upi_id && b.payment_status !== 'paid' && b.status !== 'cancelled' && b.status !== 'rejected' && Number(b.amount) > 0;
                  return `<tr>
                    <td><strong>${escapeHtml(b.booking_ref)}</strong></td>
                    <td><a href="/business-details?id=${b.business_id}" class="link-action">${escapeHtml(b.business_name)}</a></td>
                    <td>${escapeHtml(b.service_name)}</td>
                    <td>${formatDate(b.booking_date)}<br/><span style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(b.time_slot)}</span></td>
                    <td>${formatCurrency(b.amount)}</td>
                    <td><span class="status-pill ${b.status === 'confirmed' || b.status === 'completed' ? 'status-pill--success' : b.status === 'cancelled' || b.status === 'rejected' ? 'status-pill--danger' : 'status-pill--warning'}">${escapeHtml(b.status)}</span></td>
                    <td><span class="status-pill">${escapeHtml(b.payment_status)}</span></td>
                    <td>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        ${canPay ? `<button type="button" class="btn btn--primary btn--sm" data-pay-booking="${b.id}">Pay UPI</button>` : ''}
                        ${canCancel ? `<button type="button" class="btn btn--secondary btn--sm" data-cancel-booking="${b.id}">Cancel</button>` : ''}
                      </div>
                    </td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table></div>`
    }
  `;

  contentEl.querySelectorAll('[data-cancel-booking]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiRequest(`/api/bookings/${btn.dataset.cancelBooking}/status`, {
          method: 'PUT',
          body: JSON.stringify({ status: 'cancelled' })
        });
        showAlert(alertEl, 'Booking cancelled.', 'success');
        renderBookings();
      } catch (err) {
        showAlert(alertEl, err.message, 'error');
      }
    });
  });

  contentEl.querySelectorAll('[data-pay-booking]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const b = list.find((x) => Number(x.id) === Number(btn.dataset.payBooking));
        if (!b) return;
        const qr = await apiRequest('/api/payments/upi-qr', {
          method: 'POST',
          body: JSON.stringify({ business_id: b.business_id, booking_id: b.id, amount: Number(b.amount) })
        });
        openModal(
          `Pay for ${b.booking_ref}`,
          `
          <div class="alert" id="bk-qr-alert"></div>
          <div class="qr-preview-box">
            <img src="${qr.qr_data_url}" alt="UPI QR" width="200" height="200" />
            <strong>${escapeHtml(qr.payee_name)} — ${formatCurrency(b.amount)}</strong>
            <p style="font-size:0.84rem;color:var(--text-secondary);">UPI ID: ${escapeHtml(qr.upi_id)}</p>
            <form id="bk-utr-form" style="width:100%;text-align:left;margin-top:8px;">
              <label class="form-label">Submit UTR / Transaction ID</label>
              <div style="display:flex;gap:8px;">
                <input type="text" name="utr" class="form-control" placeholder="Enter UTR reference" required />
                <button type="submit" class="btn btn--primary btn--sm">Submit</button>
              </div>
              <p class="form-hint">Payment stays pending until confirmed by settlement/gateway verification.</p>
            </form>
          </div>
        `
        );
        document.getElementById('bk-utr-form').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const modalAlert = document.getElementById('bk-qr-alert');
          try {
            await apiRequest(`/api/payments/${qr.payment.id}/submit-utr`, {
              method: 'POST',
              body: JSON.stringify({ utr: ev.target.utr.value.trim() })
            });
            closeModal();
            showAlert(alertEl, 'Payment reference submitted for verification.', 'success');
            renderBookings();
          } catch (err) {
            showAlert(modalAlert, err.message, 'error');
          }
        });
      } catch (err) {
        showAlert(alertEl, err.message, 'error');
      }
    });
  });
}

async function renderEnquiries() {
  const data = await apiRequest('/api/enquiries');
  const list = data.enquiries || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">My Enquiries</h1>
        <p class="section-subtitle">Questions sent to local businesses and replies from owners.</p>
      </div>
      <a href="/businesses" class="btn btn--secondary btn--sm">Browse Businesses</a>
    </div>
    ${
      list.length === 0
        ? `<div class="empty-state"><h3>No enquiries sent yet</h3><p>Open any business profile to ask a question or request a quote.</p></div>`
        : `<div style="display:flex;flex-direction:column;gap:14px;">
            ${list
              .map(
                (e) => `<div class="surface-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                    <strong>${escapeHtml(e.subject)} — ${escapeHtml(e.business_name)}</strong>
                    <span class="status-pill ${e.status === 'replied' ? 'status-pill--success' : 'status-pill--warning'}">${escapeHtml(e.status)}</span>
                  </div>
                  <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:8px;">Sent ${formatDate(e.created_at)}</div>
                  <p style="margin:0 0 8px;color:var(--text-secondary);">${escapeHtml(e.message)}</p>
                  ${e.owner_reply ? `<div class="owner-reply-box"><strong>Owner Reply:</strong> ${escapeHtml(e.owner_reply)}</div>` : `<div style="font-size:0.84rem;color:var(--text-muted);">Awaiting owner reply...</div>`}
                </div>`
              )
              .join('')}
          </div>`
    }
  `;
}

async function renderPayments() {
  const data = await apiRequest('/api/payments');
  const list = data.payments || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Payment History</h1>
        <p class="section-subtitle">Track UPI QR transactions and server-side verification statuses.</p>
      </div>
    </div>
    ${
      list.length === 0
        ? `<div class="empty-state"><h3>No payments yet</h3><p>Your UPI QR and booking payment records will appear here.</p></div>`
        : `<div class="table-wrap"><table class="data-table">
            <thead><tr><th>Payment Ref</th><th>Business</th><th>Amount</th><th>UTR / Gateway</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>
              ${list
                .map(
                  (p) => `<tr>
                    <td><strong>${escapeHtml(p.payment_ref)}</strong></td>
                    <td>${escapeHtml(p.business_name)}</td>
                    <td>${formatCurrency(p.amount)}</td>
                    <td>${escapeHtml(p.customer_utr_note || p.gateway_payment_id || '—')}</td>
                    <td><span class="status-pill ${p.status === 'verified' ? 'status-pill--success' : p.status === 'failed' ? 'status-pill--danger' : 'status-pill--warning'}">${escapeHtml(p.status)}</span></td>
                    <td>${formatDate(p.created_at)}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table></div>`
    }
  `;
}

async function renderHistory() {
  const data = await apiRequest('/api/customer/recently-viewed');
  const list = data.history || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Recently Viewed</h1>
        <p class="section-subtitle">Businesses, products, and services you recently explored.</p>
      </div>
      ${list.length > 0 ? `<button type="button" class="btn btn--secondary btn--sm" id="clear-history-btn">Clear History</button>` : ''}
    </div>
    ${
      list.length === 0
        ? `<div class="empty-state"><h3>No viewing history</h3><p>Businesses you inspect will appear here.</p></div>`
        : `<div class="table-wrap"><table class="data-table">
            <thead><tr><th>Type</th><th>Name</th><th>Location / Business</th><th>Viewed On</th><th></th></tr></thead>
            <tbody>
              ${list
                .map(
                  (h) => `<tr>
                    <td><span class="badge">${escapeHtml(h.item_type)}</span></td>
                    <td><strong>${escapeHtml(h.product_name || h.service_name || h.business_name || 'Item')}</strong></td>
                    <td>${escapeHtml(h.business_location || h.business_name || '—')}</td>
                    <td>${formatDate(h.viewed_at)}</td>
                    <td><a href="/business-details?id=${h.business_id || h.item_id}" class="link-action">View &rarr;</a></td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table></div>`
    }
  `;

  const clearBtn = document.getElementById('clear-history-btn');
  if (clearBtn) {
    clearBtn.addEventListener('click', async () => {
      await apiRequest('/api/customer/recently-viewed', { method: 'DELETE' });
      renderHistory();
    });
  }
}

async function renderComplaints() {
  const [cmpData, bizData] = await Promise.all([
    apiRequest('/api/complaints'),
    apiRequest('/api/businesses?limit=100')
  ]);
  const complaints = cmpData.complaints || [];
  const businesses = bizData.businesses || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Complaint Management</h1>
        <p class="section-subtitle">Submit an issue regarding a local business and track admin resolution.</p>
      </div>
    </div>

    <div class="details-layout">
      <div class="surface-card">
        <h2 class="details-section-title">Submit a New Complaint</h2>
        <form id="complaint-form">
          <div class="form-group">
            <label class="form-label">Select Business *</label>
            <select name="business_id" class="form-control" required>
              <option value="">Choose a business...</option>
              ${businesses
                .map(
                  (b) => `<option value="${b.id}" ${Number(preselectedBizId) === Number(b.id) ? 'selected' : ''}>${escapeHtml(b.name)} (${escapeHtml(b.location)})</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Subject *</label>
            <input type="text" name="subject" class="form-control" placeholder="Brief summary of the issue" required />
          </div>
          <div class="form-group">
            <label class="form-label">Description *</label>
            <textarea name="description" class="form-control" placeholder="Describe what happened..." required></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">Supporting Image (Optional)</label>
            <input type="file" id="complaint-image-file" accept="image/*" class="form-control" />
          </div>
          <button type="submit" class="btn btn--primary">Submit Complaint</button>
        </form>
      </div>

      <div class="surface-card">
        <h2 class="details-section-title">Your Submitted Complaints (${complaints.length})</h2>
        ${
          complaints.length === 0
            ? `<p class="section-subtitle">No complaints submitted.</p>`
            : `<div style="display:flex;flex-direction:column;gap:14px;">
                ${complaints
                  .map(
                    (c) => `<div class="location-box" style="margin-top:0;">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                        <strong>${escapeHtml(c.reference_number)}</strong>
                        <span class="status-pill ${c.status === 'resolved' ? 'status-pill--success' : 'status-pill--warning'}">${escapeHtml(c.status)}</span>
                      </div>
                      <div style="font-weight:600;margin-bottom:4px;">${escapeHtml(c.subject)} — ${escapeHtml(c.business_name)}</div>
                      <p style="margin:0 0 8px;font-size:0.875rem;color:var(--text-secondary);">${escapeHtml(c.description)}</p>
                      ${c.owner_response ? `<div class="owner-reply-box"><strong>Business Response:</strong> ${escapeHtml(c.owner_response)}</div>` : ''}
                      ${c.admin_response ? `<div class="owner-reply-box" style="border-left-color:var(--teal);"><strong>Admin Update:</strong> ${escapeHtml(c.admin_response)}</div>` : ''}
                    </div>`
                  )
                  .join('')}
              </div>`
        }
      </div>
    </div>
  `;

  document.getElementById('complaint-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const f = e.target;
      let imageUrl = null;
      const fileInput = document.getElementById('complaint-image-file');
      if (fileInput?.files?.[0]) {
        const up = await uploadFile(fileInput.files[0], 'image');
        imageUrl = up.url;
      }
      const res = await apiRequest('/api/complaints', {
        method: 'POST',
        body: JSON.stringify({
          business_id: Number(f.business_id.value),
          subject: f.subject.value.trim(),
          description: f.description.value.trim(),
          image_url: imageUrl
        })
      });
      showAlert(alertEl, `Complaint submitted with reference ${res.complaint.reference_number}.`, 'success');
      renderComplaints();
    } catch (err) {
      showAlert(alertEl, err.message, 'error');
    }
  });
}

async function renderNotifications() {
  const data = await apiRequest('/api/notifications');
  const list = data.notifications || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Notification Centre</h1>
        <p class="section-subtitle">Booking confirmations, offer alerts, and complaint updates.</p>
      </div>
      ${list.length > 0 ? `<button type="button" class="btn btn--secondary btn--sm" id="mark-all-read-btn">Mark All Read</button>` : ''}
    </div>
    <div class="surface-card" style="padding: 0; overflow: hidden;">
      ${
        list.length === 0
          ? `<div style="padding: 36px; text-align:center; color: var(--text-muted);">No notifications yet.</div>`
          : list
              .map(
                (n) => `<div class="notif-item ${Number(n.is_read) === 0 ? 'is-unread' : ''}">
                  <div style="display:flex;justify-content:space-between;gap:12px;">
                    <div class="notif-item-title">${escapeHtml(n.title)}</div>
                    <span style="font-size:0.75rem;color:var(--text-muted);">${formatDate(n.created_at)}</span>
                  </div>
                  <div class="notif-item-msg">${escapeHtml(n.message)}</div>
                </div>`
              )
              .join('')
      }
    </div>
  `;

  const btn = document.getElementById('mark-all-read-btn');
  if (btn) {
    btn.addEventListener('click', async () => {
      await apiRequest('/api/notifications/read-all', { method: 'PUT' });
      renderNotifications();
    });
  }
}

async function renderProfile() {
  const me = await apiRequest('/api/auth/me');
  const u = me.user;

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Profile &amp; Account Security</h1>
        <p class="section-subtitle">Update your personal information, avatar, and password.</p>
      </div>
    </div>

    <div class="two-col-grid">
      <div class="surface-card">
        <h2 class="details-section-title">Personal Details</h2>
        <form id="profile-form">
          <div style="display:flex;align-items:center;gap:16px;margin-bottom:18px;">
            ${u.avatar_url ? `<img src="${escapeHtml(u.avatar_url)}" alt="Avatar" style="width:56px;height:56px;border-radius:50%;object-fit:cover;border:1px solid var(--border);" />` : `<div class="info-item-icon" style="width:56px;height:56px;border-radius:50%;font-size:1.25rem;">${escapeHtml(u.full_name.charAt(0))}</div>`}
            <div>
              <label class="form-label" style="margin-bottom:4px;">Profile Photo</label>
              <input type="file" id="avatar-upload" accept="image/*" style="font-size:0.84rem;" />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Full Name</label>
            <input type="text" name="full_name" class="form-control" value="${escapeHtml(u.full_name)}" required />
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label">Phone</label>
              <input type="tel" name="phone" class="form-control" value="${escapeHtml(u.phone || '')}" />
            </div>
            <div class="form-group">
              <label class="form-label">Pincode</label>
              <input type="text" name="pincode" class="form-control" value="${escapeHtml(u.pincode || '')}" />
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label">City</label>
              <input type="text" name="city" class="form-control" value="${escapeHtml(u.city || '')}" />
            </div>
            <div class="form-group">
              <label class="form-label">Address</label>
              <input type="text" name="address" class="form-control" value="${escapeHtml(u.address || '')}" />
            </div>
          </div>
          <button type="submit" class="btn btn--primary">Save Profile</button>
        </form>
      </div>

      <div>
        <div class="surface-card">
          <h2 class="details-section-title">Change Password</h2>
          <form id="password-form">
            <div class="form-group">
              <label class="form-label">Current Password</label>
              <input type="password" name="current_password" class="form-control" required />
            </div>
            <div class="form-group">
              <label class="form-label">New Password</label>
              <input type="password" name="new_password" class="form-control" minlength="6" required />
            </div>
            <button type="submit" class="btn btn--secondary">Update Password</button>
          </form>
        </div>

        <div class="surface-card">
          <h2 class="details-section-title">Account Management</h2>
          <p class="section-subtitle" style="margin-bottom:14px;">Permanently remove your account and personal saved items.</p>
          <button type="button" class="btn btn--danger btn--sm" id="delete-account-btn">Delete Account</button>
        </div>
      </div>
    </div>
  `;

  let uploadedAvatarUrl = u.avatar_url || null;
  document.getElementById('avatar-upload').addEventListener('change', async (e) => {
    try {
      const file = e.target.files?.[0];
      if (!file) return;
      const up = await uploadFile(file, 'image');
      uploadedAvatarUrl = up.url;
      showAlert(alertEl, 'Photo uploaded. Click "Save Profile" to apply.', 'success');
    } catch (err) {
      showAlert(alertEl, err.message, 'error');
    }
  });

  document.getElementById('profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const f = e.target;
      const updated = await apiRequest('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          full_name: f.full_name.value.trim(),
          phone: f.phone.value.trim(),
          city: f.city.value.trim(),
          pincode: f.pincode.value.trim(),
          address: f.address.value.trim(),
          avatar_url: uploadedAvatarUrl
        })
      });
      setAuth({ ...getAuth(), user: updated.user });
      if (userNameEl) userNameEl.textContent = updated.user.full_name;
      showAlert(alertEl, 'Profile updated successfully.', 'success');
      renderProfile();
    } catch (err) {
      showAlert(alertEl, err.message, 'error');
    }
  });

  document.getElementById('password-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const f = e.target;
      const res = await apiRequest('/api/auth/password', {
        method: 'PUT',
        body: JSON.stringify({
          current_password: f.current_password.value,
          new_password: f.new_password.value
        })
      });
      showAlert(alertEl, res.message, 'success');
      f.reset();
    } catch (err) {
      showAlert(alertEl, err.message, 'error');
    }
  });

  document.getElementById('delete-account-btn').addEventListener('click', async () => {
    if (!window.confirm('Are you sure you want to delete your account? This cannot be undone.')) return;
    try {
      await apiRequest('/api/auth/account', { method: 'DELETE' });
      clearAuth();
      window.location.href = '/';
    } catch (err) {
      showAlert(alertEl, err.message, 'error');
    }
  });
}

setActiveTab(activeTab);
