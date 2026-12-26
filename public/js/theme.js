/* Centralized Theme Management for LocalBiz */

export const THEME_STORAGE_KEY = 'localbiz_theme';

const SUN_ICON = `
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="4"></circle>
    <path d="M12 2v2"></path>
    <path d="M12 20v2"></path>
    <path d="m4.93 4.93 1.41 1.41"></path>
    <path d="m17.66 17.66 1.41 1.41"></path>
    <path d="M2 12h2"></path>
    <path d="M20 12h2"></path>
    <path d="m6.34 17.66-1.41 1.41"></path>
    <path d="m19.07 4.93-1.41 1.41"></path>
  </svg>
`;

const MOON_ICON = `
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path>
  </svg>
`;

let transitionTimer = null;

export function getTheme() {
  try {
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'dark' || attr === 'light') return attr;
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' || saved === 'light' ? saved : 'light';
  } catch {
    return 'light';
  }
}

export function applyTheme(theme, { animate = false } = {}) {
  const nextTheme = theme === 'dark' ? 'dark' : 'light';

  if (animate) {
    document.documentElement.classList.add('theme-transition');
    if (transitionTimer) clearTimeout(transitionTimer);
    transitionTimer = setTimeout(() => {
      document.documentElement.classList.remove('theme-transition');
    }, 240);
  }

  document.documentElement.setAttribute('data-theme', nextTheme);

  try {
    localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
  } catch {
    // Ignore storage quota / privacy mode errors
  }

  syncThemeToggleButtons(nextTheme);
  window.dispatchEvent(new CustomEvent('localbiz:themechange', { detail: { theme: nextTheme } }));
  return nextTheme;
}

export function toggleTheme() {
  const current = getTheme();
  return applyTheme(current === 'dark' ? 'light' : 'dark', { animate: true });
}

export function syncThemeToggleButtons(theme = getTheme()) {
  const isDark = theme === 'dark';
  const currentLabel = isDark ? 'Dark Mode' : 'Light Mode';
  const nextLabel = isDark ? 'Light Mode' : 'Dark Mode';
  const tooltip = `Theme: ${currentLabel}`;
  const ariaLabel = `Current theme: ${currentLabel}. Switch to ${nextLabel}`;

  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.innerHTML = isDark ? MOON_ICON : SUN_ICON;
    btn.setAttribute('data-tooltip', tooltip);
    btn.setAttribute('title', tooltip);
    btn.setAttribute('aria-label', ariaLabel);
    btn.setAttribute('aria-pressed', String(isDark));
  });
}

export function bindThemeToggles(root = document) {
  syncThemeToggleButtons(getTheme());
  root.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    if (btn.dataset.themeBound === 'true') return;
    btn.dataset.themeBound = 'true';
    btn.addEventListener('click', () => {
      toggleTheme();
    });
  });
}

// Keep multiple tabs synchronized if theme changes in another tab
window.addEventListener('storage', (event) => {
  if (event.key === THEME_STORAGE_KEY && (event.newValue === 'light' || event.newValue === 'dark')) {
    applyTheme(event.newValue, { animate: true });
  }
});
