// Runs before the app so the page never flashes the wrong theme. Kept in sync by src/lib/theme.js.
(function () {
  var pref = null;
  try { pref = localStorage.getItem('kc_theme'); } catch (e) { /* private mode */ }
  var dark = pref === 'dark' || (pref !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  if (dark) document.querySelector('meta[name="theme-color"]').setAttribute('content', '#0e100f');
})();
