/* E-EBTAQ Penguji - Service Worker */
const CACHE_NAME = 'eebtaq-penguji-v51';
const STATIC_ASSETS = [
  './',
  './index.html',
  './logo.png',
  './logo-light.png',
  './manifest.json',
  './css/style.css?v=51',
  './js/config.js?v=51',
  './js/scanner.js?v=51',
  './js/admin.js?v=51',
  './js/pesan.js?v=51',
  './js/app.js?v=51'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(STATIC_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const url = event.request.url || '';
  if (url.includes('script.google.com') || url.includes('script.googleusercontent.com') || event.request.method !== 'GET') {
    return;
  }
  event.respondWith(
    fetch(event.request, { cache: 'no-store' })
      .then(res => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
