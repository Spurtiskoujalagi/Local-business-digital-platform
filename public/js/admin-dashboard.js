import { apiRequest, escapeHtml, formatCurrency, formatDate, getAuth, getDashboardPath, renderStars } from './api.js';
import { closeModal, initLayout, openModal, showAlert } from './components.js';

const auth = getAuth();
if (!auth?.token) {
  window.location.href = '/login';
} else if (auth.user.role !== 'admin') {
  window.location.href = getDashboardPath(auth.user.role);
}

initLayout('dashboard');

const userNameEl = document.getElementById('sidebar-user-name');
const navEl = document.getElementById('admin-sidebar-nav');
const contentEl = document.getElementById('admin-tab-content');
const alertEl = document.getElementById('admin-alert');

if (userNameEl && auth?.user) userNameEl.textContent = auth.user.full_name;

let activeTab = 'overview';

navEl.querySelectorAll('[data-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeTab = btn.dataset.tab;
    navEl.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('is-active', b === btn));
    renderTab();
  });
});

async function renderTab() {
  try {
    if (activeTab === 'overview') await renderOverview();
    else if (activeTab === 'verifications') await renderVerifications();
    else if (activeTab === 'businesses') await renderBusinesses();
    else if (activeTab === 'owners') await renderOwners();
    else if (activeTab === 'customers') await renderCustomers();
    else if (activeTab === 'catalog') await renderCatalogModeration();
    else if (activeTab === 'bookings') await renderAdminBookings();
    else if (activeTab === 'complaints') await renderComplaints();
    else if (activeTab === 'moderation') await renderModeration();
    else if (activeTab === 'payments') await renderPaymentsMonitor();
    else if (activeTab === 'categories') await renderCategories();
    else if (activeTab === 'localities') await renderLocalities();
    else if (activeTab === 'reports') await renderReports();
    else if (activeTab === 'settings') await renderSettings();
  } catch (err) {
    showAlert(alertEl, err.message, 'error');
  }
}

async function renderOverview() {
  const data = await apiRequest('/api/admin/overview');
  const s = data.stats;
  const cats = data.category_breakdown || [];
  const logs = data.recent_logs || [];
  const maxCat = Math.max(1, ...cats.map((c) => Number(c.count || 0)));

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Admin Control Center</h1>
        <p class="section-subtitle">Platform-wide oversight of businesses, customers, verifications, and moderation.</p>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Registered Customers</div><div class="kpi-value">${s.total_customers}</div></div>
      <div class="kpi-card"><div class="kpi-label">Registered Businesses</div><div class="kpi-value">${s.total_businesses}</div></div>
      <div class="kpi-card"><div class="kpi-label">Verified Businesses</div><div class="kpi-value">${s.verified_businesses}</div></div>
      <div class="kpi-card"><div class="kpi-label">Pending Verifications</div><div class="kpi-value">${s.pending_verifications}</div></div>
      <div class="kpi-card"><div class="kpi-label">Rejected Businesses</div><div class="kpi-value">${s.rejected_businesses}</div></div>
      <div class="kpi-card"><div class="kpi-label">Products &amp; Services</div><div class="kpi-value">${s.total_products_services}</div></div>
      <div class="kpi-card"><div class="kpi-label">Total Bookings</div><div class="kpi-value">${s.total_bookings}</div></div>
      <div class="kpi-card"><div class="kpi-label">Total Complaints</div><div class="kpi-value">${s.total_complaints}</div></div>
      <div class="kpi-card"><div class="kpi-label">Active Offers</div><div class="kpi-value">${s.active_offers}</div></div>
    </div>

    <div class="two-col-grid">
      <div class="surface-card">
        <h2 class="details-section-title">Businesses by Category</h2>
        <div class="chart-bars">
          ${cats
            .map(
              (c) => `<div class="chart-bar-row">
                <span style="color:var(--text-secondary);">${escapeHtml(c.category)}</span>
                <div class="chart-bar-track"><div class="chart-bar-fill" style="width:${Math.round((Number(c.count) / maxCat) * 100)}%;"></div></div>
                <strong style="text-align:right;">${c.count}</strong>
              </div>`
            )
            .join('')}
        </div>
      </div>

      <div class="surface-card">
        <h2 class="details-section-title">Recent Platform Activity</h2>
        ${
          logs.length === 0
            ? `<p class="section-subtitle">No admin activity logged yet.</p>`
            : `<div style="display:flex;flex-direction:column;gap:10px;">
                ${logs
                  .slice(0, 8)
                  .map(
                    (l) => `<div style="display:flex;justify-content:space-between;gap:12px;font-size:0.84rem;border-bottom:1px solid var(--border);padding-bottom:8px;">
                      <div><strong>${escapeHtml(l.action)}</strong> — <span style="color:var(--text-secondary);">${escapeHtml(l.details || '')}</span></div>
                      <span style="color:var(--text-muted);white-space:nowrap;">${formatDate(l.created_at)}</span>
                    </div>`
                  )
                  .join('')}
              </div>`
        }
      </div>
    </div>
  `;
}

async function renderVerifications() {
  const data = await apiRequest('/api/admin/verifications');
  const list = data.verifications || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Business Verification Queue</h1>
        <p class="section-subtitle">Inspect submitted documents and approve, reject, or request resubmission.</p>
      </div>
    </div>

    ${
      list.length === 0
        ? `<div class="empty-state"><h3>No verification requests yet</h3><p>Owner verification submissions will appear here.</p></div>`
        : `<div class="table-wrap"><table class="data-table">
            <thead><tr><th>Business</th><th>Owner</th><th>Document</th><th>Status</th><th>Submitted</th><th>Actions</th></tr></thead>
            <tbody>
              ${list
                .map(
                  (v) => `<tr>
                    <td><strong>${escapeHtml(v.business_name)}</strong><br/><span style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(v.business_category)}</span></td>
                    <td>${escapeHtml(v.owner_name)}<br/><span style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(v.owner_email)}</span></td>
                    <td>
                      ${escapeHtml(v.document_type)}${v.document_number ? ` (${escapeHtml(v.document_number)})` : ''}<br/>
                      <a href="${escapeHtml(v.document_url)}" target="_blank" rel="noopener noreferrer" class="link-action" style="font-size:0.81rem;">Inspect Document &rarr;</a>
                    </td>
                    <td><span class="status-pill ${v.status === 'approved' ? 'status-pill--success' : v.status === 'rejected' ? 'status-pill--danger' : 'status-pill--warning'}">${escapeHtml(v.status)}</span></td>
                    <td>${formatDate(v.created_at)}</td>
                    <td>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        <button type="button" class="btn btn--teal btn--sm" data-verif-act="approved" data-verif-id="${v.id}">Approve</button>
                        <button type="button" class="btn btn--secondary btn--sm" data-verif-act="resubmission_required" data-verif-id="${v.id}">Resubmit</button>
                        <button type="button" class="btn btn--danger btn--sm" data-verif-act="rejected" data-verif-id="${v.id}">Reject</button>
                      </div>
                    </td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table></div>`
    }
  `;

  contentEl.querySelectorAll('[data-verif-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const decision = btn.dataset.verifAct;
      const vid = btn.dataset.verifId;
      openModal(
        `Confirm Verification Decision (${decision.replace('_', ' ')})`,
        `
        <form id="verif-review-form">
          <div class="form-group">
            <label class="form-label">Admin Remarks ${decision !== 'approved' ? '*' : '(Optional)'}</label>
            <textarea name="admin_remarks" class="form-control" ${decision !== 'approved' ? 'required' : ''} placeholder="Provide clear reasoning or feedback for the owner..."></textarea>
          </div>
          <button type="submit" class="btn btn--primary btn--full">Submit Decision</button>
        </form>
      `
      );
      document.getElementById('verif-review-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        await apiRequest(`/api/admin/verifications/${vid}/review`, {
          method: 'PUT',
          body: JSON.stringify({ status: decision, admin_remarks: e.target.admin_remarks.value.trim() })
        });
        closeModal();
        showAlert(alertEl, `Verification marked as ${decision}.`, 'success');
        renderVerifications();
      });
    });
  });
}

async function renderBusinesses(query = '', statusFilter = 'all') {
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (statusFilter && statusFilter !== 'all') params.set('status', statusFilter);
  const qs = params.toString() ? `?${params.toString()}` : '';
  const data = await apiRequest(`/api/admin/businesses${qs}`);
  const list = data.businesses || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Business Management</h1>
        <p class="section-subtitle">Search, filter, approve, reject, suspend, or reactivate registered businesses.</p>
      </div>
      <form id="adm-biz-filter-form" style="display:flex;gap:8px;flex-wrap:wrap;">
        <input type="search" id="adm-biz-q" class="form-control" style="width:200px;" placeholder="Search business..." value="${escapeHtml(query)}" />
        <select id="adm-biz-st" class="form-control" style="width:140px;">
          <option value="all" ${statusFilter === 'all' ? 'selected' : ''}>All Statuses</option>
          <option value="active" ${statusFilter === 'active' ? 'selected' : ''}>Active</option>
          <option value="pending" ${statusFilter === 'pending' ? 'selected' : ''}>Pending</option>
          <option value="suspended" ${statusFilter === 'suspended' ? 'selected' : ''}>Suspended</option>
          <option value="rejected" ${statusFilter === 'rejected' ? 'selected' : ''}>Rejected</option>
        </select>
        <button type="submit" class="btn btn--secondary btn--sm">Filter</button>
      </form>
    </div>

    <div class="table-wrap"><table class="data-table">
      <thead><tr><th>Business</th><th>Category</th><th>Location</th><th>Verified</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>
        ${
          list.length === 0
            ? `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);">No matching businesses found.</td></tr>`
            : list
                .map(
                  (b) => `<tr>
                    <td><a href="/business-details?id=${b.id}" class="link-action"><strong>${escapeHtml(b.name)}</strong></a></td>
                    <td>${escapeHtml(b.category)}</td>
                    <td>${escapeHtml(b.location)}</td>
                    <td>${Number(b.is_verified) ? '<span class="verified-badge">✓ Verified</span>' : escapeHtml(b.verification_status || 'No')}</td>
                    <td><span class="status-pill ${b.status === 'active' ? 'status-pill--success' : b.status === 'suspended' || b.status === 'rejected' ? 'status-pill--danger' : 'status-pill--warning'}">${escapeHtml(b.status || 'active')}</span></td>
                    <td>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        ${b.status !== 'active' ? `<button type="button" class="btn btn--teal btn--sm" data-biz-st="active" data-biz-id="${b.id}">Activate</button>` : ''}
                        ${b.status !== 'suspended' ? `<button type="button" class="btn btn--secondary btn--sm" data-biz-st="suspended" data-biz-id="${b.id}">Suspend</button>` : ''}
                        ${b.status === 'pending' ? `<button type="button" class="btn btn--danger btn--sm" data-biz-st="rejected" data-biz-id="${b.id}">Reject</button>` : ''}
                      </div>
                    </td>
                  </tr>`
                )
                .join('')
        }
      </tbody>
    </table></div>
  `;

  document.getElementById('adm-biz-filter-form').addEventListener('submit', (e) => {
    e.preventDefault();
    renderBusinesses(
      document.getElementById('adm-biz-q').value.trim(),
      document.getElementById('adm-biz-st').value
    );
  });

  contentEl.querySelectorAll('[data-biz-st]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiRequest(`/api/admin/businesses/${btn.dataset.bizId}/status`, {
          method: 'PUT',
          body: JSON.stringify({ status: btn.dataset.bizSt })
        });
        showAlert(alertEl, `Business updated to ${btn.dataset.bizSt}.`, 'success');
        renderBusinesses(query, statusFilter);
      } catch (err) {
        showAlert(alertEl, err.message, 'error');
      }
    });
  });
}

async function renderCustomers(query = '') {
  const qs = query ? `?q=${encodeURIComponent(query)}` : '';
  const data = await apiRequest(`/api/admin/customers${qs}`);
  const list = data.customers || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Customer Management</h1>
        <p class="section-subtitle">Search customer accounts, inspect activity, and suspend or reactivate access.</p>
      </div>
      <form id="cust-search-form" style="display:flex;gap:8px;">
        <input type="search" id="cust-search-input" class="form-control" style="width:240px;" placeholder="Search name or email..." value="${escapeHtml(query)}" />
        <button type="submit" class="btn btn--secondary btn--sm">Search</button>
      </form>
    </div>

    <div class="table-wrap"><table class="data-table">
      <thead><tr><th>Name</th><th>Email</th><th>City</th><th>Status</th><th>Joined</th><th>Actions</th></tr></thead>
      <tbody>
        ${list
          .map(
            (u) => `<tr>
              <td><strong>${escapeHtml(u.full_name)}</strong></td>
              <td>${escapeHtml(u.email)}</td>
              <td>${escapeHtml(u.city || '—')}</td>
              <td><span class="status-pill ${u.status === 'suspended' ? 'status-pill--danger' : 'status-pill--success'}">${escapeHtml(u.status || 'active')}</span></td>
              <td>${formatDate(u.created_at)}</td>
              <td>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button type="button" class="btn btn--secondary btn--sm" data-cust-view="${u.id}">View Activity</button>
                  <button type="button" class="btn ${u.status === 'suspended' ? 'btn--teal' : 'btn--danger'} btn--sm" data-cust-st="${u.status === 'suspended' ? 'active' : 'suspended'}" data-cust-id="${u.id}">
                    ${u.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                  </button>
                </div>
              </td>
            </tr>`
          )
          .join('')}
      </tbody>
    </table></div>
  `;

  document.getElementById('cust-search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    renderCustomers(document.getElementById('cust-search-input').value.trim());
  });

  contentEl.querySelectorAll('[data-cust-view]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const res = await apiRequest(`/api/admin/customers/${btn.dataset.custView}/activity`);
        const c = res.customer;
        const cnt = res.counts;
        openModal(
          `Customer Activity — ${c.full_name}`,
          `
          <div style="font-size:0.9rem;color:var(--text-secondary);margin-bottom:16px;">
            <div><strong>Email:</strong> ${escapeHtml(c.email)}</div>
            <div><strong>Phone:</strong> ${escapeHtml(c.phone || '—')}</div>
            <div><strong>Location:</strong> ${escapeHtml([c.address, c.city, c.pincode].filter(Boolean).join(', ') || '—')}</div>
          </div>
          <div class="kpi-grid" style="grid-template-columns: repeat(2, minmax(0, 1fr)); margin-bottom: 16px;">
            <div class="kpi-card"><div class="kpi-label">Bookings</div><div class="kpi-value">${cnt.bookings}</div></div>
            <div class="kpi-card"><div class="kpi-label">Favourites</div><div class="kpi-value">${cnt.favourites}</div></div>
            <div class="kpi-card"><div class="kpi-label">Reviews</div><div class="kpi-value">${cnt.reviews}</div></div>
            <div class="kpi-card"><div class="kpi-label">Complaints</div><div class="kpi-value">${cnt.complaints}</div></div>
          </div>
          ${
            res.recentBookings.length > 0
              ? `<div style="font-weight:600;margin-bottom:8px;">Recent Bookings</div>
                 ${res.recentBookings.map((b) => `<div style="font-size:0.84rem;padding:6px 0;border-bottom:1px solid var(--border);">${escapeHtml(b.booking_ref)} — ${escapeHtml(b.business_name)} (${escapeHtml(b.status)})</div>`).join('')}`
              : `<div style="font-size:0.84rem;color:var(--text-muted);">No recent bookings.</div>`
          }
        `
        );
      } catch (err) {
        showAlert(alertEl, err.message, 'error');
      }
    });
  });

  contentEl.querySelectorAll('[data-cust-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiRequest(`/api/admin/customers/${btn.dataset.custId}/status`, {
          method: 'PUT',
          body: JSON.stringify({ status: btn.dataset.custSt })
        });
        renderCustomers(query);
      } catch (err) {
        showAlert(alertEl, err.message, 'error');
      }
    });
  });
}

async function renderComplaints() {
  const data = await apiRequest('/api/admin/complaints');
  const list = data.complaints || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Complaint Moderation</h1>
        <p class="section-subtitle">Review customer complaints, respond, and resolve issues.</p>
      </div>
    </div>
    ${
      list.length === 0
        ? `<div class="empty-state"><h3>No complaints</h3><p>All clear across the platform.</p></div>`
        : `<div style="display:flex;flex-direction:column;gap:14px;">
            ${list
              .map(
                (c) => `<div class="surface-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                    <strong>${escapeHtml(c.reference_number)} · ${escapeHtml(c.subject)}</strong>
                    <span class="status-pill">${escapeHtml(c.status)}</span>
                  </div>
                  <div style="font-size:0.84rem;color:var(--text-muted);margin-bottom:8px;">Customer: ${escapeHtml(c.customer_name)} · Business: ${escapeHtml(c.business_name)}</div>
                  <p style="margin:0 0 10px;color:var(--text-secondary);">${escapeHtml(c.description)}</p>
                  ${c.owner_response ? `<div class="owner-reply-box"><strong>Owner Reply:</strong> ${escapeHtml(c.owner_response)}</div>` : ''}
                  ${c.admin_response ? `<div class="owner-reply-box" style="border-left-color:var(--teal);"><strong>Admin Response:</strong> ${escapeHtml(c.admin_response)}</div>` : ''}
                  <div style="margin-top:12px;">
                    <button type="button" class="btn btn--secondary btn--sm" data-adm-cmp="${c.id}">Update / Resolve</button>
                  </div>
                </div>`
              )
              .join('')}
          </div>`
    }
  `;

  contentEl.querySelectorAll('[data-adm-cmp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const c = list.find((x) => Number(x.id) === Number(btn.dataset.admCmp));
      openModal(
        `Manage ${c.reference_number}`,
        `
        <form id="adm-cmp-form">
          <div class="form-group">
            <label class="form-label">Status</label>
            <select name="status" class="form-control">
              <option value="open" ${c.status === 'open' ? 'selected' : ''}>Open</option>
              <option value="in_review" ${c.status === 'in_review' ? 'selected' : ''}>In Review</option>
              <option value="resolved" ${c.status === 'resolved' ? 'selected' : ''}>Resolved</option>
              <option value="closed" ${c.status === 'closed' ? 'selected' : ''}>Closed</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Admin Response / Resolution Notes</label>
            <textarea name="admin_response" class="form-control">${escapeHtml(c.admin_response || '')}</textarea>
          </div>
          <button type="submit" class="btn btn--primary btn--full">Save Update</button>
        </form>
      `
      );
      document.getElementById('adm-cmp-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        await apiRequest(`/api/admin/complaints/${c.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            status: e.target.status.value,
            admin_response: e.target.admin_response.value.trim()
          })
        });
        closeModal();
        renderComplaints();
      });
    });
  });
}

async function renderModeration() {
  const [revData, offData] = await Promise.all([
    apiRequest('/api/admin/reviews'),
    apiRequest('/api/admin/offers')
  ]);
  const reviews = revData.reviews || [];
  const offers = offData.offers || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Reviews &amp; Offers Moderation</h1>
        <p class="section-subtitle">Monitor reported reviews and promotional offers.</p>
      </div>
    </div>

    <div class="surface-card">
      <h2 class="details-section-title">Customer Reviews (${reviews.length})</h2>
      ${reviews
        .map(
          (r) => `<div class="review-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <div><strong>${escapeHtml(r.customer_name)}</strong> on <em>${escapeHtml(r.business_name)}</em> <span style="color:#f59e0b;margin-left:6px;">${renderStars(r.rating)}</span></div>
              <div style="display:flex;gap:6px;">
                ${Number(r.is_reported) ? `<span class="status-pill status-pill--danger">Reported</span>` : ''}
                <span class="status-pill">${escapeHtml(r.status)}</span>
              </div>
            </div>
            <p style="margin:6px 0;color:var(--text-secondary);">${escapeHtml(r.comment)}</p>
            <div style="display:flex;gap:8px;">
              ${r.status === 'published' ? `<button type="button" class="btn btn--danger btn--sm" data-mod-rev="remove" data-rev-id="${r.id}">Remove</button>` : `<button type="button" class="btn btn--teal btn--sm" data-mod-rev="restore" data-rev-id="${r.id}">Restore</button>`}
              ${Number(r.is_reported) ? `<button type="button" class="btn btn--secondary btn--sm" data-mod-rev="dismiss_report" data-rev-id="${r.id}">Dismiss Report</button>` : ''}
            </div>
          </div>`
        )
        .join('')}
    </div>

    <div class="surface-card">
      <h2 class="details-section-title">Promotional Offers (${offers.length})</h2>
      <div class="table-wrap"><table class="data-table">
        <thead><tr><th>Business</th><th>Title</th><th>Code</th><th>Reported</th><th>Action</th></tr></thead>
        <tbody>
          ${offers
            .map(
              (o) => `<tr>
                <td>${escapeHtml(o.business_name)}</td>
                <td>${escapeHtml(o.title)}</td>
                <td>${escapeHtml(o.promo_code || '—')}</td>
                <td>${Number(o.is_reported) ? '<span class="status-pill status-pill--danger">Reported</span>' : 'No'}</td>
                <td><button type="button" class="btn btn--danger btn--sm" data-del-adm-offer="${o.id}">Remove Offer</button></td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table></div>
    </div>
  `;

  contentEl.querySelectorAll('[data-mod-rev]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiRequest(`/api/admin/reviews/${btn.dataset.revId}/moderate`, {
        method: 'PUT',
        body: JSON.stringify({ action: btn.dataset.modRev })
      });
      renderModeration();
    });
  });

  contentEl.querySelectorAll('[data-del-adm-offer]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiRequest(`/api/admin/offers/${btn.dataset.delAdmOffer}`, { method: 'DELETE' });
      renderModeration();
    });
  });
}

async function renderCategories() {
  const data = await apiRequest('/api/businesses/categories');
  const cats = data.categories || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Category Management</h1>
        <p class="section-subtitle">Add, rename, or delete unused business categories.</p>
      </div>
    </div>

    <div class="details-layout">
      <div class="surface-card">
        <h2 class="details-section-title">All Categories (${cats.length})</h2>
        <div class="table-wrap"><table class="data-table">
          <thead><tr><th>Name</th><th>Listings</th><th>Actions</th></tr></thead>
          <tbody>
            ${cats
              .map(
                (c) => `<tr>
                  <td><strong>${escapeHtml(c.name)}</strong><div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(c.description || '')}</div></td>
                  <td>${c.count}</td>
                  <td>
                    <div style="display:flex;gap:6px;">
                      <button type="button" class="btn btn--secondary btn--sm" data-edit-cat="${c.id}">Edit</button>
                      <button type="button" class="btn btn--danger btn--sm" data-del-cat="${c.id}" ${c.count > 0 ? 'disabled title="Category in use"' : ''}>Delete</button>
                    </div>
                  </td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table></div>
      </div>

      <div class="surface-card">
        <h2 class="details-section-title">Add Category</h2>
        <form id="add-cat-form">
          <div class="form-group"><label class="form-label">Category Name *</label><input type="text" name="name" class="form-control" required /></div>
          <div class="form-group"><label class="form-label">Description</label><textarea name="description" class="form-control"></textarea></div>
          <button type="submit" class="btn btn--primary btn--full">Create Category</button>
        </form>
      </div>
    </div>
  `;

  document.getElementById('add-cat-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    await apiRequest('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({ name: e.target.name.value.trim(), description: e.target.description.value.trim() })
    });
    renderCategories();
  });

  contentEl.querySelectorAll('[data-edit-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = cats.find((x) => Number(x.id) === Number(btn.dataset.editCat));
      openModal(
        'Edit Category',
        `<form id="edit-cat-form">
          <div class="form-group"><label class="form-label">Name</label><input type="text" name="name" class="form-control" value="${escapeHtml(cat.name)}" required /></div>
          <div class="form-group"><label class="form-label">Description</label><textarea name="description" class="form-control">${escapeHtml(cat.description || '')}</textarea></div>
          <button type="submit" class="btn btn--primary btn--full">Save</button>
        </form>`
      );
      document.getElementById('edit-cat-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        await apiRequest(`/api/admin/categories/${cat.id}`, {
          method: 'PUT',
          body: JSON.stringify({ name: e.target.name.value.trim(), description: e.target.description.value.trim() })
        });
        closeModal();
        renderCategories();
      });
    });
  });

  contentEl.querySelectorAll('[data-del-cat]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiRequest(`/api/admin/categories/${btn.dataset.delCat}`, { method: 'DELETE' });
      renderCategories();
    });
  });
}

async function renderAdminBookings(statusFilter = 'all') {
  const qs = statusFilter && statusFilter !== 'all' ? `?status=${encodeURIComponent(statusFilter)}` : '';
  const data = await apiRequest(`/api/admin/bookings${qs}`);
  const bookings = data.bookings || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Platform Bookings</h1>
        <p class="section-subtitle">Monitor customer booking requests across all Mangalore businesses.</p>
      </div>
      <select id="adm-bk-filter" class="form-control" style="width: 180px;">
        <option value="all" ${statusFilter === 'all' ? 'selected' : ''}>All Statuses</option>
        <option value="pending" ${statusFilter === 'pending' ? 'selected' : ''}>Pending</option>
        <option value="confirmed" ${statusFilter === 'confirmed' ? 'selected' : ''}>Confirmed</option>
        <option value="completed" ${statusFilter === 'completed' ? 'selected' : ''}>Completed</option>
        <option value="cancelled" ${statusFilter === 'cancelled' ? 'selected' : ''}>Cancelled</option>
        <option value="rejected" ${statusFilter === 'rejected' ? 'selected' : ''}>Rejected</option>
      </select>
    </div>

    <div class="table-wrap"><table class="data-table">
      <thead><tr><th>Ref</th><th>Business</th><th>Customer</th><th>Service</th><th>Date &amp; Slot</th><th>Status</th><th>Payment</th></tr></thead>
      <tbody>
        ${
          bookings.length === 0
            ? `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);">No bookings found.</td></tr>`
            : bookings
                .map(
                  (b) => `<tr>
                    <td><strong>${escapeHtml(b.booking_ref)}</strong></td>
                    <td>${escapeHtml(b.business_name)}</td>
                    <td>${escapeHtml(b.customer_name)}</td>
                    <td>${escapeHtml(b.service_name)}</td>
                    <td>${formatDate(b.booking_date)} · ${escapeHtml(b.time_slot)}</td>
                    <td><span class="status-pill">${escapeHtml(b.status)}</span></td>
                    <td><span class="status-pill">${escapeHtml(b.payment_status)}</span></td>
                  </tr>`
                )
                .join('')
        }
      </tbody>
    </table></div>
  `;

  document.getElementById('adm-bk-filter').addEventListener('change', (e) => renderAdminBookings(e.target.value));
}

async function renderLocalities() {
  const data = await apiRequest('/api/admin/localities');
  const localities = data.localities || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Mangalore Localities</h1>
        <p class="section-subtitle">Manage Mangalore service areas, pincodes, and GPS reference coordinates.</p>
      </div>
    </div>

    <div class="details-layout">
      <div class="surface-card">
        <h2 class="details-section-title">Active Localities (${localities.length})</h2>
        <div class="table-wrap"><table class="data-table">
          <thead><tr><th>Locality</th><th>Pincode</th><th>Coordinates</th><th>Actions</th></tr></thead>
          <tbody>
            ${localities
              .map(
                (l) => `<tr>
                  <td><strong>${escapeHtml(l.name)}</strong></td>
                  <td>${escapeHtml(l.pincode)}</td>
                  <td style="font-size:0.81rem;color:var(--text-muted);">${l.latitude}, ${l.longitude}</td>
                  <td>
                    <div style="display:flex;gap:6px;">
                      <button type="button" class="btn btn--secondary btn--sm" data-edit-loc="${l.id}">Edit</button>
                      <button type="button" class="btn btn--danger btn--sm" data-del-loc="${l.id}">Delete</button>
                    </div>
                  </td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table></div>
      </div>

      <div class="surface-card">
        <h2 class="details-section-title">Add Locality</h2>
        <form id="add-loc-form">
          <div class="form-group"><label class="form-label">Locality Name *</label><input type="text" name="name" class="form-control" placeholder="e.g., Jeppu" required /></div>
          <div class="form-group"><label class="form-label">Pincode *</label><input type="text" name="pincode" class="form-control" placeholder="575001" required /></div>
          <div class="form-grid-2">
            <div class="form-group"><label class="form-label">Latitude *</label><input type="number" step="any" name="latitude" class="form-control" placeholder="12.8520" required /></div>
            <div class="form-group"><label class="form-label">Longitude *</label><input type="number" step="any" name="longitude" class="form-control" placeholder="74.8470" required /></div>
          </div>
          <button type="submit" class="btn btn--primary btn--full">Add Locality</button>
        </form>
      </div>
    </div>
  `;

  document.getElementById('add-loc-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    await apiRequest('/api/admin/localities', {
      method: 'POST',
      body: JSON.stringify({
        name: f.name.value.trim(),
        pincode: f.pincode.value.trim(),
        latitude: Number(f.latitude.value),
        longitude: Number(f.longitude.value)
      })
    });
    showAlert(alertEl, 'Locality added.', 'success');
    renderLocalities();
  });

  contentEl.querySelectorAll('[data-edit-loc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const l = localities.find((x) => Number(x.id) === Number(btn.dataset.editLoc));
      openModal(
        `Edit Locality — ${l.name}`,
        `<form id="edit-loc-form">
          <div class="form-group"><label class="form-label">Name</label><input type="text" name="name" class="form-control" value="${escapeHtml(l.name)}" required /></div>
          <div class="form-group"><label class="form-label">Pincode</label><input type="text" name="pincode" class="form-control" value="${escapeHtml(l.pincode)}" required /></div>
          <div class="form-grid-2">
            <div class="form-group"><label class="form-label">Latitude</label><input type="number" step="any" name="latitude" class="form-control" value="${l.latitude}" required /></div>
            <div class="form-group"><label class="form-label">Longitude</label><input type="number" step="any" name="longitude" class="form-control" value="${l.longitude}" required /></div>
          </div>
          <button type="submit" class="btn btn--primary btn--full">Save Changes</button>
        </form>`
      );
      document.getElementById('edit-loc-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        await apiRequest(`/api/admin/localities/${l.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: f.name.value.trim(),
            pincode: f.pincode.value.trim(),
            latitude: Number(f.latitude.value),
            longitude: Number(f.longitude.value)
          })
        });
        closeModal();
        renderLocalities();
      });
    });
  });

  contentEl.querySelectorAll('[data-del-loc]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiRequest(`/api/admin/localities/${btn.dataset.delLoc}`, { method: 'DELETE' });
      renderLocalities();
    });
  });
}

async function renderReports() {
  const data = await apiRequest('/api/admin/reports');
  const renderBreakdown = (title, rows) => `
    <div class="surface-card">
      <h2 class="details-section-title">${title}</h2>
      ${
        rows.length === 0
          ? `<p class="section-subtitle">No data recorded yet.</p>`
          : `<div class="chart-bars">
              ${rows
                .map(
                  (r) => `<div class="chart-bar-row">
                    <span style="text-transform:capitalize;color:var(--text-secondary);">${escapeHtml(String(r.status).replace('_', ' '))}</span>
                    <div class="chart-bar-track"><div class="chart-bar-fill" style="width:${Math.min(100, Number(r.count) * 15)}%;"></div></div>
                    <strong style="text-align:right;">${r.count}</strong>
                  </div>`
                )
                .join('')}
            </div>`
      }
    </div>
  `;

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Reports &amp; Analytics</h1>
        <p class="section-subtitle">Platform insights across bookings, verifications, complaints, and top businesses.</p>
      </div>
    </div>
    <div class="two-col-grid">
      ${renderBreakdown('Verifications Breakdown', data.verificationsByStatus || [])}
      ${renderBreakdown('Bookings by Status', data.bookingsByStatus || [])}
      ${renderBreakdown('Complaints by Status', data.complaintsByStatus || [])}
      <div class="surface-card">
        <h2 class="details-section-title">Top Rated Businesses</h2>
        <div class="table-wrap"><table class="data-table">
          <thead><tr><th>Business</th><th>Rating</th><th>Views</th></tr></thead>
          <tbody>
            ${(data.topRated || [])
              .map((b) => `<tr><td>${escapeHtml(b.name)}</td><td>${b.avg_rating} ★ (${b.review_count})</td><td>${b.view_count}</td></tr>`)
              .join('')}
          </tbody>
        </table></div>
      </div>
    </div>
  `;
}

async function renderOwners(query = '') {
  const qs = query ? `?q=${encodeURIComponent(query)}` : '';
  const data = await apiRequest(`/api/admin/owners${qs}`);
  const list = data.owners || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Business Owner Management</h1>
        <p class="section-subtitle">Monitor business owner accounts, listing counts, and account status.</p>
      </div>
      <form id="owner-search-form" style="display:flex;gap:8px;">
        <input type="search" id="owner-search-input" class="form-control" style="width:240px;" placeholder="Search owner..." value="${escapeHtml(query)}" />
        <button type="submit" class="btn btn--secondary btn--sm">Search</button>
      </form>
    </div>

    <div class="table-wrap"><table class="data-table">
      <thead><tr><th>Owner</th><th>Email</th><th>Businesses</th><th>Verified</th><th>Status</th><th>Action</th></tr></thead>
      <tbody>
        ${
          list.length === 0
            ? `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);">No business owners found.</td></tr>`
            : list
                .map(
                  (o) => `<tr>
                    <td><strong>${escapeHtml(o.full_name)}</strong></td>
                    <td>${escapeHtml(o.email)}</td>
                    <td>${Number(o.business_count || 0)}</td>
                    <td>${Number(o.verified_count || 0)}</td>
                    <td><span class="status-pill ${o.status === 'suspended' ? 'status-pill--danger' : 'status-pill--success'}">${escapeHtml(o.status || 'active')}</span></td>
                    <td>
                      <button type="button" class="btn ${o.status === 'suspended' ? 'btn--teal' : 'btn--danger'} btn--sm" data-owner-st="${o.status === 'suspended' ? 'active' : 'suspended'}" data-owner-id="${o.id}">
                        ${o.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                      </button>
                    </td>
                  </tr>`
                )
                .join('')
        }
      </tbody>
    </table></div>
  `;

  document.getElementById('owner-search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    renderOwners(document.getElementById('owner-search-input').value.trim());
  });

  contentEl.querySelectorAll('[data-owner-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiRequest(`/api/admin/owners/${btn.dataset.ownerId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: btn.dataset.ownerSt })
      });
      renderOwners(query);
    });
  });
}

async function renderCatalogModeration(query = '') {
  const qs = query ? `?q=${encodeURIComponent(query)}` : '';
  const data = await apiRequest(`/api/admin/catalog${qs}`);
  const products = data.products || [];
  const services = data.services || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Products &amp; Services Moderation</h1>
        <p class="section-subtitle">Pause or remove policy-violating products and services across businesses.</p>
      </div>
      <form id="cat-mod-form" style="display:flex;gap:8px;">
        <input type="search" id="cat-mod-q" class="form-control" style="width:240px;" placeholder="Filter items..." value="${escapeHtml(query)}" />
        <button type="submit" class="btn btn--secondary btn--sm">Search</button>
      </form>
    </div>

    <div class="surface-card">
      <h2 class="details-section-title">Products (${products.length})</h2>
      <div class="table-wrap"><table class="data-table">
        <thead><tr><th>Product</th><th>Business</th><th>Price</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          ${products
            .map(
              (p) => `<tr>
                <td><strong>${escapeHtml(p.name)}</strong></td>
                <td>${escapeHtml(p.business_name)}</td>
                <td>${formatCurrency(p.price)}</td>
                <td><span class="status-pill ${Number(p.is_available) ? 'status-pill--success' : 'status-pill--danger'}">${Number(p.is_available) ? 'Active' : 'Paused'}</span></td>
                <td>
                  <div style="display:flex;gap:6px;">
                    <button type="button" class="btn btn--secondary btn--sm" data-tog-prod="${p.id}">Toggle</button>
                    <button type="button" class="btn btn--danger btn--sm" data-rem-prod="${p.id}">Remove</button>
                  </div>
                </td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table></div>
    </div>

    <div class="surface-card">
      <h2 class="details-section-title">Services (${services.length})</h2>
      <div class="table-wrap"><table class="data-table">
        <thead><tr><th>Service</th><th>Business</th><th>Price</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          ${services
            .map(
              (s) => `<tr>
                <td><strong>${escapeHtml(s.name)}</strong></td>
                <td>${escapeHtml(s.business_name)}</td>
                <td>${formatCurrency(s.price)}</td>
                <td><span class="status-pill ${Number(s.is_available) ? 'status-pill--success' : 'status-pill--danger'}">${Number(s.is_available) ? 'Active' : 'Paused'}</span></td>
                <td>
                  <div style="display:flex;gap:6px;">
                    <button type="button" class="btn btn--secondary btn--sm" data-tog-srv="${s.id}">Toggle</button>
                    <button type="button" class="btn btn--danger btn--sm" data-rem-srv="${s.id}">Remove</button>
                  </div>
                </td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table></div>
    </div>
  `;

  document.getElementById('cat-mod-form').addEventListener('submit', (e) => {
    e.preventDefault();
    renderCatalogModeration(document.getElementById('cat-mod-q').value.trim());
  });

  contentEl.querySelectorAll('[data-tog-prod]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiRequest(`/api/admin/products/${btn.dataset.togProd}/toggle`, { method: 'PUT' });
      renderCatalogModeration(query);
    });
  });
  contentEl.querySelectorAll('[data-rem-prod]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiRequest(`/api/admin/products/${btn.dataset.remProd}`, { method: 'DELETE' });
      renderCatalogModeration(query);
    });
  });
  contentEl.querySelectorAll('[data-tog-srv]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiRequest(`/api/admin/services/${btn.dataset.togSrv}/toggle`, { method: 'PUT' });
      renderCatalogModeration(query);
    });
  });
  contentEl.querySelectorAll('[data-rem-srv]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiRequest(`/api/admin/services/${btn.dataset.remSrv}`, { method: 'DELETE' });
      renderCatalogModeration(query);
    });
  });
}

async function renderPaymentsMonitor(statusFilter = 'all') {
  const qs = statusFilter && statusFilter !== 'all' ? `?status=${encodeURIComponent(statusFilter)}` : '';
  const data = await apiRequest(`/api/admin/payments${qs}`);
  const payments = data.payments || [];
  const summary = data.summary || {};

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Payment Monitoring</h1>
        <p class="section-subtitle">Audit platform-wide UPI QR &amp; gateway payment records.</p>
      </div>
      <select id="adm-pay-filter" class="form-control" style="width:200px;">
        <option value="all" ${statusFilter === 'all' ? 'selected' : ''}>All Statuses</option>
        <option value="created" ${statusFilter === 'created' ? 'selected' : ''}>Created</option>
        <option value="pending_provider_verification" ${statusFilter === 'pending_provider_verification' ? 'selected' : ''}>Pending Verification</option>
        <option value="verified" ${statusFilter === 'verified' ? 'selected' : ''}>Verified</option>
        <option value="failed" ${statusFilter === 'failed' ? 'selected' : ''}>Failed</option>
      </select>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-label">Total Transactions</div><div class="kpi-value">${summary.total_transactions || 0}</div></div>
      <div class="kpi-card"><div class="kpi-label">Verified Payments</div><div class="kpi-value">${summary.verified_count || 0}</div></div>
      <div class="kpi-card"><div class="kpi-label">Pending Verification</div><div class="kpi-value">${summary.pending_count || 0}</div></div>
      <div class="kpi-card"><div class="kpi-label">Verified Volume</div><div class="kpi-value">${formatCurrency(summary.verified_volume || 0)}</div></div>
    </div>

    <div class="table-wrap"><table class="data-table">
      <thead><tr><th>Ref</th><th>Customer</th><th>Business</th><th>Amount</th><th>Provider / UTR</th><th>Status</th><th>Date</th></tr></thead>
      <tbody>
        ${
          payments.length === 0
            ? `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);">No payment transactions recorded yet.</td></tr>`
            : payments
                .map(
                  (p) => `<tr>
                    <td><strong>${escapeHtml(p.payment_ref)}</strong></td>
                    <td>${escapeHtml(p.customer_name)}</td>
                    <td>${escapeHtml(p.business_name)}</td>
                    <td>${formatCurrency(p.amount)}</td>
                    <td>${escapeHtml(p.gateway_provider)} ${p.customer_utr_note ? `(${escapeHtml(p.customer_utr_note)})` : ''}</td>
                    <td><span class="status-pill ${p.status === 'verified' ? 'status-pill--success' : 'status-pill--warning'}">${escapeHtml(p.status)}</span></td>
                    <td>${formatDate(p.created_at)}</td>
                  </tr>`
                )
                .join('')
        }
      </tbody>
    </table></div>
  `;

  document.getElementById('adm-pay-filter').addEventListener('change', (e) => {
    renderPaymentsMonitor(e.target.value);
  });
}

async function renderSettings() {
  const data = await apiRequest('/api/admin/settings');
  const settingsMap = new Map((data.settings || []).map((s) => [s.setting_key, s.setting_value]));
  const admins = data.admins || [];
  const logs = data.logs || [];

  contentEl.innerHTML = `
    <div class="dashboard-header">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px;">Platform Settings &amp; Audit Logs</h1>
        <p class="section-subtitle">Configure global behavior, add administrators, and inspect audit history.</p>
      </div>
    </div>

    <div class="two-col-grid">
      <div class="surface-card">
        <h2 class="details-section-title">Platform Configuration</h2>
        <form id="settings-form">
          <div class="form-group">
            <label class="form-label">Platform Name</label>
            <input type="text" name="platform_name" class="form-control" value="${escapeHtml(settingsMap.get('platform_name') || 'LocalBiz')}" />
          </div>
          <div class="form-group">
            <label style="display:inline-flex;align-items:center;gap:8px;"><input type="checkbox" name="auto_approve_businesses" ${settingsMap.get('auto_approve_businesses') !== 'false' ? 'checked' : ''} /> Auto-approve new business listings</label>
          </div>
          <div class="form-group">
            <label style="display:inline-flex;align-items:center;gap:8px;"><input type="checkbox" name="email_notifications_enabled" ${settingsMap.get('email_notifications_enabled') !== 'false' ? 'checked' : ''} /> Enable SMTP email notifications (when configured in .env)</label>
          </div>
          <button type="submit" class="btn btn--primary">Save Settings</button>
        </form>
      </div>

      <div class="surface-card">
        <h2 class="details-section-title">Create Administrator Account</h2>
        <form id="new-admin-form">
          <div class="form-group"><label class="form-label">Full Name *</label><input type="text" name="full_name" class="form-control" required /></div>
          <div class="form-group"><label class="form-label">Email *</label><input type="email" name="email" class="form-control" required /></div>
          <div class="form-group"><label class="form-label">Password *</label><input type="password" name="password" class="form-control" minlength="6" required /></div>
          <button type="submit" class="btn btn--secondary">Add Admin</button>
        </form>
        <div style="margin-top: 16px; font-size: 0.84rem; color: var(--text-muted);">
          Active Admins: ${admins.map((a) => escapeHtml(a.email)).join(', ')}
        </div>
      </div>
    </div>

    <div class="surface-card" style="margin-top: 24px;">
      <h2 class="details-section-title">Audit Logs</h2>
      <div class="table-wrap"><table class="data-table">
        <thead><tr><th>Action</th><th>Target</th><th>Details</th><th>Timestamp</th></tr></thead>
        <tbody>
          ${logs
            .map(
              (l) => `<tr><td><strong>${escapeHtml(l.action)}</strong></td><td>${escapeHtml(l.target_type || '')} #${escapeHtml(l.target_id || '')}</td><td>${escapeHtml(l.details || '')}</td><td>${formatDate(l.created_at)}</td></tr>`
            )
            .join('')}
        </tbody>
      </table></div>
    </div>
  `;

  document.getElementById('settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    await apiRequest('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({
        settings: {
          platform_name: f.platform_name.value.trim(),
          auto_approve_businesses: f.auto_approve_businesses.checked ? 'true' : 'false',
          email_notifications_enabled: f.email_notifications_enabled.checked ? 'true' : 'false'
        }
      })
    });
    showAlert(alertEl, 'Platform settings saved.', 'success');
  });

  document.getElementById('new-admin-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    await apiRequest('/api/admin/admins', {
      method: 'POST',
      body: JSON.stringify({
        full_name: f.full_name.value.trim(),
        email: f.email.value.trim(),
        password: f.password.value
      })
    });
    showAlert(alertEl, 'Administrator account created.', 'success');
    renderSettings();
  });
}

renderTab();
