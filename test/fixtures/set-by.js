// Served from the "third party". Every value holds SECRET, which must never reach the scan result.
// @ts-nocheck
/* global window, document */
window.setAll = () => {
  document.cookie = 'ext=SECRET-script; max-age=3600';
  document.cookie = 'ext=; max-age=0; path=/elsewhere'; // a deletion that misses: "ext" keeps its setter
  window.cookieStore.set('store', 'SECRET-store');
  localStorage.setItem('ls', '{"token":"SECRET-json"}');
  sessionStorage.setItem('ss', 'SECRET-session');
  localStorage.direct = 'SECRET-direct';
};
