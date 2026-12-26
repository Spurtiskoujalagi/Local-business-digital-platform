import { apiRequest, escapeHtml, formatCurrency } from './api.js';
import { initLayout } from './components.js';

initLayout('services');

const form = document.getElementById('catalog-filter-form');
const searchEl = document.getElementById('catalog-search');
const typeEl = document.getElementById('catalog-type');
const sortEl = document.getElementById('catalog-sort');
const gridEl = document.getElementById('public-catalog-grid');

async function loadCatalog() {
  if (!gridEl) return;
  const params = new URLSearchParams();
  if (searchEl?.value.trim()) params.set('q', searchEl.value.trim());
  if (typeEl?.value) params.set('type', typeEl.value);
  if (sortEl?.value) params.set('sort', sortEl.value);

  try {
    const data = await apiRequest(`/api/catalog?${params.toString()}`);
    const items = data.items || [];
    if (items.length === 0) {
      gridEl.innerHTML = `<div class="empty-state" style="grid-column: 1 / -1;"><h3>No matching products or services</h3><p>Try clearing your search or changing type filter.</p></div>`;
      return;
    }

    gridEl.innerHTML = items
      .map(
        (it) => `
        <article class="business-card">
          ${it.image_url ? `<a href="/business-details?id=${it.business_id}" class="business-card-media"><img src="${escapeHtml(it.image_url)}" alt="${escapeHtml(it.name)}" /></a>` : ''}
          <div class="business-card-top">
            <span class="badge ${it.item_type === 'service' ? 'badge--teal' : ''}">${escapeHtml(it.item_type)}</span>
            <span class="badge">${formatCurrency(it.price)}</span>
          </div>
          <h3 class="business-card-title"><a href="/business-details?id=${it.business_id}">${escapeHtml(it.name)}</a></h3>
          <p class="business-card-desc">${escapeHtml(it.description || '')}</p>
          <div class="business-card-meta">
            <div class="meta-row"><strong>${escapeHtml(it.business_name)}</strong></div>
            <div class="meta-row"><span>${escapeHtml(it.business_location || '')}${it.duration_minutes ? ` · ${it.duration_minutes} mins` : ''}</span></div>
          </div>
          <div class="business-card-footer">
            <a href="/business-details?id=${it.business_id}" class="link-action">View Business &rarr;</a>
          </div>
        </article>
      `
      )
      .join('');
  } catch (err) {
    gridEl.innerHTML = `<div class="empty-state" style="grid-column: 1 / -1;"><h3>Unable to load catalog</h3><p>${escapeHtml(err.message)}</p></div>`;
  }
}

if (form) {
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    loadCatalog();
  });
}
[typeEl, sortEl].forEach((el) => el && el.addEventListener('change', loadCatalog));

loadCatalog();
