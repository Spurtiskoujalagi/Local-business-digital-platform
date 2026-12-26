/* Early synchronous theme bootstrap to prevent FOUC on page load/refresh */
(function () {
  try {
    var saved = localStorage.getItem('localbiz_theme');
    var theme = saved === 'dark' || saved === 'light' ? saved : 'light';
    document.documentElement.setAttribute('data-theme', theme);
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'light');
  }
})();
