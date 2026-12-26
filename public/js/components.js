/* Shared Navbar, Footer, Notification Centre, Card Renderers, Modals, and Theme Binding */

import { apiRequest, clearAuth, escapeHtml, getAuth, getCategoryIcon, getDashboardPath } from './api.js';
import { applyTheme, bindThemeToggles, getTheme } from './theme.js';

const NAV_ITEMS = [
  { key: 'home', label: 'Home', href: '/' },
  { key: 'businesses', label: 'Businesses', href: '/businesses' },
  { key: 'nearby', label: 'Nearby', href: '/nearby' },
  { key: 'offers', label: 'Offers', href: '/offers' },
  { key: 'services', label: 'Services', href: '/services' },
  { key: 'about', label: 'About', href: '/about' },
  { key: 'contact', label: 'Contact', href: '/contact' }
];

export function initLayout(activeKey = '') {
  applyTheme(getTheme(), { animate: false });
  renderNavbar(activeKey);
  renderFooter();
  bindThemeToggles(document);
  if (getAuth()?.token) {
    initNotificationBell();
  }
}

function renderNavbar(activeKey) {
  const header = document.getElementById('site-header');
  if (!header) return;

  const auth = getAuth();
  const user = auth && auth.user ? auth.user : null;

  const navLinksHtml = NAV_ITEMS.map(
    (item) =>
      `<li><a class="nav-link ${activeKey === item.key ? 'is-active' : ''}" href="${item.href}">${item.label}</a></li>`
  ).join('');

  const dashHref = user ? getDashboardPath(user.role) : '/login';
  const dashLabel = user?.role === 'admin' ? 'Admin Panel' : user?.role === 'owner' ? 'Owner Hub' : 'Dashboard';

  const authActionDesktop = user
    ? `
      <div class="notif-wrap">
        <button type="button" class="notif-bell-btn" id="notif-bell-btn" aria-label="Notifications" title="Notifications">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"></path><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"></path></svg>
          <span class="notif-badge" id="notif-badge" style="display: none;">0</span>
        </button>
        <div class="notif-dropdown" id="notif-dropdown">
          <div class="notif-dropdown-header">
            <span>Notifications</span>
            <button type="button" class="btn btn--ghost btn--sm" id="notif-mark-all" style="padding: 4px 8px; font-size: 0.75rem;">Mark all read</button>
          </div>
          <div class="notif-list" id="notif-list">
            <div style="padding: 16px; font-size: 0.84375rem; color: var(--text-muted);">Loading...</div>
          </div>
        </div>
      </div>
      <a href="${dashHref}" class="nav-user-pill ${activeKey === 'dashboard' ? 'is-active' : ''}" title="${escapeHtml(user.email)}">
        <span class="nav-user-dot" aria-hidden="true"></span>
        <span>${dashLabel}</span>
      </a>
      <button type="button" class="btn btn--ghost btn--sm" data-logout-btn>Logout</button>
    `
    : `
      <a href="/login" class="nav-link ${activeKey === 'login' ? 'is-active' : ''}">Login</a>
      <a href="/register-business" class="btn btn--primary btn--sm">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
        List Business
      </a>
    `;

  const authActionMobile = user
    ? `
      <a href="${dashHref}" class="btn btn--primary btn--full">${dashLabel} (${escapeHtml(user.full_name)})</a>
      <a href="${dashHref === '/customer-dashboard' ? '/customer-dashboard?tab=notifications' : dashHref}" class="btn btn--secondary btn--full">Notifications</a>
      <a href="/register-business" class="btn btn--secondary btn--full">Register Business</a>
      <button type="button" class="btn btn--secondary btn--full" data-logout-btn>Logout</button>
    `
    : `
      <a href="/login" class="btn btn--secondary btn--full">Login</a>
      <a href="/register-business" class="btn btn--primary btn--full">List Business</a>
    `;

  header.className = 'site-header';
  header.innerHTML = `
    <div class="container">
      <nav class="navbar" aria-label="Main navigation">
        <a href="/" class="brand-logo">
          <span class="brand-mark" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
              <polyline points="9 22 9 12 15 12 15 22"></polyline>
            </svg>
          </span>
          <span>LocalBiz</span>
        </a>

        <ul class="nav-links">
          ${navLinksHtml}
        </ul>

        <div class="nav-actions">
          <button type="button" class="theme-toggle" data-theme-toggle aria-label="Toggle color theme"></button>
          ${authActionDesktop}
        </div>

        <div class="nav-mobile-controls">
          <button type="button" class="theme-toggle" data-theme-toggle aria-label="Toggle color theme"></button>
          <button
            type="button"
            class="nav-toggle"
            id="nav-toggle-btn"
            aria-expanded="false"
            aria-controls="mobile-menu"
            aria-label="Toggle navigation menu"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
              <line x1="3" y1="6" x2="21" y2="6"></line>
              <line x1="3" y1="12" x2="21" y2="12"></line>
              <line x1="3" y1="18" x2="21" y2="18"></line>
            </svg>
          </button>
        </div>
      </nav>
    </div>
    <div class="mobile-menu" id="mobile-menu">
      <ul class="mobile-nav-list">
        ${navLinksHtml}
      </ul>
      <div class="mobile-nav-actions">
        ${authActionMobile}
      </div>
    </div>
  `;

  const toggleBtn = document.getElementById('nav-toggle-btn');
  const mobileMenu = document.getElementById('mobile-menu');
  if (toggleBtn && mobileMenu) {
    toggleBtn.addEventListener('click', () => {
      const open = mobileMenu.classList.toggle('is-open');
      toggleBtn.setAttribute('aria-expanded', String(open));
    });
  }

  header.querySelectorAll('[data-logout-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      clearAuth();
      window.location.href = '/';
    });
  });
}

async function initNotificationBell() {
  const bell = document.getElementById('notif-bell-btn');
  const dropdown = document.getElementById('notif-dropdown');
  const badge = document.getElementById('notif-badge');
  const listEl = document.getElementById('notif-list');
  const markAllBtn = document.getElementById('notif-mark-all');
  if (!bell || !dropdown) return;

  async function refreshNotifs() {
    try {
      const data = await apiRequest('/api/notifications');
      const unread = Number(data.unread_count || 0);
      if (badge) {
        badge.textContent = unread > 9 ? '9+' : String(unread);
        badge.style.display = unread > 0 ? 'inline-flex' : 'none';
      }
      if (listEl) {
        const items = data.notifications || [];
        if (items.length === 0) {
          listEl.innerHTML = `<div style="padding: 18px; font-size: 0.84375rem; color: var(--text-muted); text-align: center;">No notifications yet.</div>`;
        } else {
          listEl.innerHTML = items
            .slice(0, 10)
            .map(
              (n) => `
              <a href="${escapeHtml(n.link || '#')}" class="notif-item ${Number(n.is_read) === 0 ? 'is-unread' : ''}" data-notif-id="${n.id}">
                <div class="notif-item-title">${escapeHtml(n.title)}</div>
                <div class="notif-item-msg">${escapeHtml(n.message)}</div>
              </a>
            `
            )
            .join('');
          listEl.querySelectorAll('[data-notif-id]').forEach((item) => {
            item.addEventListener('click', () => {
              apiRequest(`/api/notifications/${item.dataset.notifId}/read`, { method: 'PUT' }).catch(() => {});
            });
          });
        }
      }
    } catch {
      // Ignore silent background notification errors
    }
  }

  bell.addEventListener('click', (e) => {
    e.stopPropagation();
    dropdown.classList.toggle('is-open');
    if (dropdown.classList.contains('is-open')) refreshNotifs();
  });

  document.addEventListener('click', (e) => {
    if (!dropdown.contains(e.target) && !bell.contains(e.target)) {
      dropdown.classList.remove('is-open');
    }
  });

  if (markAllBtn) {
    markAllBtn.addEventListener('click', async () => {
      await apiRequest('/api/notifications/read-all', { method: 'PUT' });
      refreshNotifs();
    });
  }

  refreshNotifs();
}

function renderFooter() {
  const footer = document.getElementById('site-footer');
  if (!footer) return;

  footer.className = 'site-footer';
  footer.innerHTML = `
    <div class="container">
      <div class="footer-grid">
        <div>
          <a href="/" class="brand-logo">
            <span class="brand-mark" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
                <polyline points="9 22 9 12 15 12 15 22"></polyline>
              </svg>
            </span>
            <span>LocalBiz</span>
          </a>
          <p class="footer-desc">
            Connecting neighborhood businesses with local customers through discovery, bookings, offers, and trusted reviews.
          </p>
        </div>

        <div>
          <h3 class="footer-heading">Explore</h3>
          <ul class="footer-links">
            <li><a href="/">Home</a></li>
            <li><a href="/businesses">Businesses</a></li>
            <li><a href="/nearby">Nearby Finder</a></li>
            <li><a href="/offers">Offers &amp; Deals</a></li>
          </ul>
        </div>

        <div>
          <h3 class="footer-heading">Platform</h3>
          <ul class="footer-links">
            <li><a href="/register-business">Register Your Business</a></li>
            <li><a href="/customer-dashboard">Customer Dashboard</a></li>
            <li><a href="/owner-dashboard">Owner Dashboard</a></li>
            <li><a href="/admin-dashboard">Admin Panel</a></li>
          </ul>
        </div>

        <div>
          <h3 class="footer-heading">Contact</h3>
          <ul class="footer-links">
            <li>hello@localbiz.in</li>
            <li>+91 824 409 2180</li>
            <li>Hampankatta, Mangalore, Karnataka 575001</li>
          </ul>
        </div>
      </div>

      <div class="footer-bottom">
        <span>&copy; ${new Date().getFullYear()} LocalBiz — Local Business Digital Platform.</span>
        <span>Built for communities &amp; independent businesses.</span>
      </div>
    </div>
  `;
}

export function renderBusinessCard(business) {
  const detailsUrl = `/business-details?id=${encodeURIComponent(business.id)}`;
  const addressText = business.address || business.location;
  const photoUrl = business.photo_url || (Array.isArray(business.photos_json) && business.photos_json[0]) || business.logo_url || null;
  const verifiedBadge =
    Number(business.is_verified) === 1
      ? `<span class="verified-badge" title="Verified Business">✓ Verified</span>`
      : '';
  const ratingHtml =
    Number(business.avg_rating || 0) > 0
      ? `<span class="rating-pill"><svg width="13" height="13" viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>${Number(business.avg_rating).toFixed(1)} <span class="rating-count">(${Number(business.review_count || 0)})</span></span>`
      : `<span class="rating-count" style="font-size: 0.78rem;">New</span>`;
  const distanceHtml =
    business.distance_km !== undefined && business.distance_km !== null
      ? `<span class="badge badge--teal">${business.distance_km} km away</span>`
      : '';
  const openStatusHtml = business.opening_status
    ? `<span class="status-pill ${business.is_open === true ? 'status-pill--success' : business.is_open === false ? 'status-pill--danger' : ''}">${escapeHtml(business.opening_status)}</span>`
    : '';

  const mediaHtml = photoUrl
    ? `<a href="${detailsUrl}" class="business-card-media"><img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(business.name)}" loading="lazy" /></a>`
    : `<a href="${detailsUrl}" class="business-card-media"><div class="business-card-media-placeholder">${getCategoryIcon(business.category)}<span>${escapeHtml(business.locality || business.city || business.category)}</span></div></a>`;

  return `
    <article class="business-card">
      ${mediaHtml}
      <div class="business-card-top">
        <span class="badge">${escapeHtml(business.category)}</span>
        <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
          ${distanceHtml}
          ${openStatusHtml}
          ${verifiedBadge}
        </div>
      </div>
      <h3 class="business-card-title">
        <a href="${detailsUrl}">${escapeHtml(business.name)}</a>
      </h3>
      <p class="business-card-desc">${escapeHtml(business.description)}</p>
      <div class="business-card-meta">
        <div class="meta-row" title="${escapeHtml(addressText)}">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
            <circle cx="12" cy="10" r="3"></circle>
          </svg>
          <span>${escapeHtml(addressText)}</span>
        </div>
        <div class="meta-row">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"></path>
          </svg>
          <span>${escapeHtml(business.contact_number)}</span>
        </div>
      </div>
      <div class="business-card-footer">
        ${ratingHtml}
        <a href="${detailsUrl}" class="link-action">
          View Details
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
            <line x1="5" y1="12" x2="19" y2="12"></line>
            <polyline points="12 5 19 12 12 19"></polyline>
          </svg>
        </a>
      </div>
    </article>
  `;
}

export function showAlert(el, message, type = 'error') {
  if (!el) return;
  el.textContent = message;
  el.className = `alert alert--${type} is-visible`;
}

export function hideAlert(el) {
  if (!el) return;
  el.textContent = '';
  el.className = 'alert';
}

export function clearFieldErrors(form) {
  if (!form) return;
  form.querySelectorAll('.is-invalid').forEach((input) => input.classList.remove('is-invalid'));
  form.querySelectorAll('.field-error').forEach((err) => {
    err.textContent = '';
  });
}

export function applyFieldErrors(form, fieldErrors = {}) {
  if (!form) return;
  Object.entries(fieldErrors).forEach(([fieldName, message]) => {
    const input = form.querySelector(`[name="${fieldName}"]`);
    const errorEl = form.querySelector(`[data-error-for="${fieldName}"]`);
    if (input) input.classList.add('is-invalid');
    if (errorEl) errorEl.textContent = message;
  });
}

export function openModal(title, bodyHtml) {
  let backdrop = document.getElementById('global-modal-backdrop');
  if (!backdrop) {
    backdrop = document.createElement('div');
    backdrop.id = 'global-modal-backdrop';
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-dialog" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h2 class="modal-title" id="global-modal-title"></h2>
          <button type="button" class="modal-close" id="global-modal-close" aria-label="Close modal">&times;</button>
        </div>
        <div id="global-modal-body"></div>
      </div>
    `;
    document.body.appendChild(backdrop);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });
    document.getElementById('global-modal-close').addEventListener('click', closeModal);
  }
  document.getElementById('global-modal-title').textContent = title;
  document.getElementById('global-modal-body').innerHTML = bodyHtml;
  backdrop.classList.add('is-open');
}

export function closeModal() {
  const backdrop = document.getElementById('global-modal-backdrop');
  if (backdrop) backdrop.classList.remove('is-open');
}
