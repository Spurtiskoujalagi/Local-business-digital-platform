import { apiRequest, escapeHtml, formatCurrency, formatDate } from './api.js';
import { initLayout } from './components.js';

initLayout('offers');

const pillsEl = document.getElementById('offer-category-pills');
const gridEl = document.getElementById('offers-grid');
let selectedCategory = 'all';

async function initOffers() {
  const catData = await apiRequest('/api/businesses/categories');
  const cats = catData.categories || [];
  pillsEl.innerHTML = [
    `<button type="button" class="filter-pill is-active" data-cat="all">All Categories</button>`,
    ...cats.map((c) => `<button type="button" class="filter-pill" data-cat="${escapeHtml(c.name)}">${escapeHtml(c.name)}</button>`)
  ].join('');

  pillsEl.querySelectorAll('[data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedCategory = btn.dataset.cat;
      pillsEl.querySelectorAll('[data-cat]').forEach((b) => b.classList.toggle('is-active', b === btn));
      loadOffers();
    });
  });

  await loadOffers();
}

async function loadOffers() {
  const qs = selectedCategory !== 'all' ? `?category=${encodeURIComponent(selectedCategory)}` : '';
  const data = await apiRequest(`/api/offers${qs}`);
  const list = data.offers || [];

  if (list.length === 0) {
    gridEl.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <h3>No active offers in this category</h3>
        <p>Check back soon or explore all categories.</p>
      </div>
    `;
    return;
  }

  gridEl.innerHTML = list
    .map(
      (o) => `
      <article class="business-card">
        <div class="business-card-top">
          <span class="badge badge--teal">${o.discount_type === 'fixed' ? `${formatCurrency(o.discount_value)} OFF` : `${o.discount_value}% OFF`}</span>
          <span class="badge">${escapeHtml(o.business_category)}</span>
        </div>
        <h3 class="business-card-title">${escapeHtml(o.title)}</h3>
        <p class="business-card-desc">${escapeHtml(o.description)}</p>
        <div class="business-card-meta">
          <div class="meta-row"><strong>${escapeHtml(o.business_name)}</strong> · ${escapeHtml(o.business_location)}</div>
          <div class="meta-row">Valid: ${formatDate(o.start_date)} – ${formatDate(o.end_date)}</div>
          ${o.promo_code ? `<div class="meta-row">Promo Code: <strong>${escapeHtml(o.promo_code)}</strong></div>` : ''}
          ${o.terms ? `<div class="meta-row" title="${escapeHtml(o.terms)}">Terms: ${escapeHtml(o.terms)}</div>` : ''}
        </div>
        <div class="business-card-footer">
          <a href="/business-details?id=${o.business_id}" class="link-action">View Business &rarr;</a>
        </div>
      </article>
    `
    )
    .join('');
}

initOffers();
