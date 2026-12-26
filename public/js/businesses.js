import { apiRequest, escapeHtml, getQueryParam } from './api.js';
import { initLayout, renderBusinessCard } from './components.js';

initLayout('businesses');

const filterForm = document.getElementById('filter-form');
const searchInput = document.getElementById('search-input');
const locationInput = document.getElementById('location-input');
const categorySelect = document.getElementById('category-select');
const ratingSelect = document.getElementById('rating-select');
const sortSelect = document.getElementById('sort-select');
const verifiedCheckbox = document.getElementById('verified-checkbox');
const categoryPills = document.getElementById('category-pills');
const clearBtn = document.getElementById('clear-filters-btn');
const resultsCount = document.getElementById('results-count');
const businessesGrid = document.getElementById('businesses-grid');
const paginationBar = document.getElementById('pagination-bar');

let currentQuery = getQueryParam('q');
let currentCategory = getQueryParam('category') || 'all';
let currentLocation = getQueryParam('location');
let currentRating = getQueryParam('minRating') || '0';
let currentSort = getQueryParam('sort') || 'featured';
let currentVerified = getQueryParam('verified') === 'true';
let currentPage = Math.max(1, Number(getQueryParam('page') || 1));

if (searchInput) searchInput.value = currentQuery;
if (locationInput) locationInput.value = currentLocation;
if (ratingSelect) ratingSelect.value = currentRating;
if (sortSelect) sortSelect.value = currentSort;
if (verifiedCheckbox) verifiedCheckbox.checked = currentVerified;

async function initDirectory() {
  try {
    const catData = await apiRequest('/api/businesses/categories');
    const categories = catData.categories || [];
    populateCategoryControls(categories);
    await fetchAndRenderBusinesses();
  } catch (err) {
    if (businessesGrid) {
      businessesGrid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <h3>Unable to load directory</h3>
          <p>${escapeHtml(err.message)}</p>
        </div>
      `;
    }
  }
}

function populateCategoryControls(categories) {
  if (categorySelect) {
    categorySelect.innerHTML = `<option value="all">All Categories</option>`;
    categories.forEach((cat) => {
      const opt = document.createElement('option');
      opt.value = cat.name;
      opt.textContent = `${cat.name} (${cat.count})`;
      categorySelect.appendChild(opt);
    });
    categorySelect.value = currentCategory;
  }
  renderCategoryPills(categories);
}

function renderCategoryPills(categories) {
  if (!categoryPills) return;
  const allActive = currentCategory === 'all' ? 'is-active' : '';
  const pills = [
    `<button type="button" class="filter-pill ${allActive}" data-category="all">All</button>`,
    ...categories.map((cat) => {
      const active = cat.name.toLowerCase() === currentCategory.toLowerCase() ? 'is-active' : '';
      return `<button type="button" class="filter-pill ${active}" data-category="${escapeHtml(cat.name)}">${escapeHtml(cat.name)}</button>`;
    })
  ];
  categoryPills.innerHTML = pills.join('');

  categoryPills.querySelectorAll('.filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentCategory = btn.getAttribute('data-category') || 'all';
      currentPage = 1;
      if (categorySelect) categorySelect.value = currentCategory;
      syncPillActiveState();
      syncUrl();
      fetchAndRenderBusinesses();
    });
  });
}

function syncPillActiveState() {
  if (!categoryPills) return;
  categoryPills.querySelectorAll('.filter-pill').forEach((btn) => {
    const cat = btn.getAttribute('data-category') || 'all';
    btn.classList.toggle('is-active', cat.toLowerCase() === currentCategory.toLowerCase());
  });
}

function syncUrl() {
  const params = new URLSearchParams();
  if (currentQuery) params.set('q', currentQuery);
  if (currentLocation) params.set('location', currentLocation);
  if (currentCategory && currentCategory !== 'all') params.set('category', currentCategory);
  if (Number(currentRating) > 0) params.set('minRating', currentRating);
  if (currentSort && currentSort !== 'featured') params.set('sort', currentSort);
  if (currentVerified) params.set('verified', 'true');
  if (currentPage > 1) params.set('page', String(currentPage));
  const queryString = params.toString();
  const nextUrl = queryString ? `/businesses?${queryString}` : '/businesses';
  window.history.replaceState({}, '', nextUrl);
}

async function fetchAndRenderBusinesses() {
  const params = new URLSearchParams();
  if (currentQuery) params.set('q', currentQuery);
  if (currentLocation) params.set('location', currentLocation);
  if (currentCategory && currentCategory !== 'all') params.set('category', currentCategory);
  if (Number(currentRating) > 0) params.set('minRating', currentRating);
  if (currentSort) params.set('sort', currentSort);
  if (currentVerified) params.set('verified', 'true');
  params.set('page', String(currentPage));
  params.set('limit', '9');

  const data = await apiRequest(`/api/businesses?${params.toString()}`);
  const list = data.businesses || [];
  const pagination = data.pagination || { page: 1, total: list.length, totalPages: 1 };

  if (resultsCount) {
    const categoryLabel = currentCategory !== 'all' ? ` in ${currentCategory}` : '';
    resultsCount.textContent = `Showing ${list.length} of ${pagination.total} ${pagination.total === 1 ? 'business' : 'businesses'}${categoryLabel}`;
  }

  if (!businessesGrid) return;
  if (list.length === 0) {
    businessesGrid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <h3>No matching businesses found</h3>
        <p>Try adjusting your search keywords, location, rating, or category filter.</p>
        <button type="button" class="btn btn--secondary" id="empty-reset-btn">Clear Filters</button>
      </div>
    `;
    const emptyReset = document.getElementById('empty-reset-btn');
    if (emptyReset) emptyReset.addEventListener('click', resetFilters);
    if (paginationBar) paginationBar.innerHTML = '';
    return;
  }

  businessesGrid.innerHTML = list.map(renderBusinessCard).join('');
  renderPagination(pagination);
}

function renderPagination({ page, totalPages }) {
  if (!paginationBar) return;
  if (totalPages <= 1) {
    paginationBar.innerHTML = '';
    return;
  }
  let html = '';
  if (page > 1) {
    html += `<button type="button" class="btn btn--secondary btn--sm" data-page="${page - 1}">Previous</button>`;
  }
  for (let p = 1; p <= totalPages; p++) {
    html += `<button type="button" class="btn ${p === page ? 'btn--primary' : 'btn--secondary'} btn--sm" data-page="${p}">${p}</button>`;
  }
  if (page < totalPages) {
    html += `<button type="button" class="btn btn--secondary btn--sm" data-page="${page + 1}">Next</button>`;
  }
  paginationBar.innerHTML = html;
  paginationBar.querySelectorAll('[data-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentPage = Number(btn.dataset.page);
      syncUrl();
      fetchAndRenderBusinesses();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

function resetFilters() {
  currentQuery = '';
  currentLocation = '';
  currentCategory = 'all';
  currentRating = '0';
  currentSort = 'featured';
  currentVerified = false;
  currentPage = 1;
  if (searchInput) searchInput.value = '';
  if (locationInput) locationInput.value = '';
  if (categorySelect) categorySelect.value = 'all';
  if (ratingSelect) ratingSelect.value = '0';
  if (sortSelect) sortSelect.value = 'featured';
  if (verifiedCheckbox) verifiedCheckbox.checked = false;
  syncPillActiveState();
  syncUrl();
  fetchAndRenderBusinesses();
}

if (filterForm) {
  filterForm.addEventListener('submit', (e) => {
    e.preventDefault();
    currentQuery = searchInput ? searchInput.value.trim() : '';
    currentLocation = locationInput ? locationInput.value.trim() : '';
    currentCategory = categorySelect ? categorySelect.value : 'all';
    currentRating = ratingSelect ? ratingSelect.value : '0';
    currentSort = sortSelect ? sortSelect.value : 'featured';
    currentVerified = verifiedCheckbox ? verifiedCheckbox.checked : false;
    currentPage = 1;
    syncPillActiveState();
    syncUrl();
    fetchAndRenderBusinesses();
  });
}

[categorySelect, ratingSelect, sortSelect, verifiedCheckbox].forEach((el) => {
  if (!el) return;
  el.addEventListener('change', () => {
    currentCategory = categorySelect ? categorySelect.value : 'all';
    currentRating = ratingSelect ? ratingSelect.value : '0';
    currentSort = sortSelect ? sortSelect.value : 'featured';
    currentVerified = verifiedCheckbox ? verifiedCheckbox.checked : false;
    currentPage = 1;
    syncPillActiveState();
    syncUrl();
    fetchAndRenderBusinesses();
  });
});

if (clearBtn) clearBtn.addEventListener('click', resetFilters);

initDirectory();
