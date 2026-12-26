import { apiRequest, escapeHtml, getCategoryIcon } from './api.js';
import { initLayout, renderBusinessCard } from './components.js';

initLayout('home');

const searchForm = document.getElementById('hero-search-form');
const searchInput = document.getElementById('hero-search-input');
const categoriesGrid = document.getElementById('categories-grid');
const featuredGrid = document.getElementById('featured-businesses-grid');

if (searchForm && searchInput) {
  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = searchInput.value.trim();
    const target = q ? `/businesses?q=${encodeURIComponent(q)}` : '/businesses';
    window.location.href = target;
  });
}

async function loadHomeContent() {
  try {
    const [catData, bizData] = await Promise.all([
      apiRequest('/api/businesses/categories'),
      apiRequest('/api/businesses?featured=true')
    ]);

    renderCategories(catData.categories || []);
    renderFeatured((bizData.businesses || []).slice(0, 6));
  } catch (err) {
    if (featuredGrid) {
      featuredGrid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <h3>Unable to load listings</h3>
          <p>${escapeHtml(err.message)}</p>
        </div>
      `;
    }
  }
}

function renderCategories(categories) {
  if (!categoriesGrid) return;
  const preferredOrder = [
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
  const ordered = [...categories].sort((a, b) => {
    const ia = preferredOrder.indexOf(a.name);
    const ib = preferredOrder.indexOf(b.name);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.name.localeCompare(b.name);
  });

  categoriesGrid.innerHTML = ordered
    .slice(0, 11)
    .map(
      (cat) => `
      <a href="/nearby?category=${encodeURIComponent(cat.name)}" class="category-card">
        <div class="category-icon" aria-hidden="true">${getCategoryIcon(cat.name)}</div>
        <div>
          <h3 class="category-name">${escapeHtml(cat.name)}</h3>
          <p class="category-count">${cat.count} ${cat.count === 1 ? 'listing' : 'listings'}</p>
        </div>
      </a>
    `
    )
    .join('');
}

function renderFeatured(businesses) {
  if (!featuredGrid) return;
  if (businesses.length === 0) {
    featuredGrid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <h3>No featured businesses yet</h3>
        <p>Be the first local business owner to add your listing.</p>
        <a href="/register-business" class="btn btn--primary">Register Business</a>
      </div>
    `;
    return;
  }

  featuredGrid.innerHTML = businesses.map(renderBusinessCard).join('');
}

loadHomeContent();
