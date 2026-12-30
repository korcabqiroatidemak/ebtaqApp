/* E-EBTAQ Penguji - Service Worker */
const CACHE_NAME = 'eebtaq-penguji-v59';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css?v=56',
  './js/config.js?v=56',
  './js/scanner.js?v=56',
  './js/admin.js?v=56',
  './js/pesan.js?v=56',
  './js/app.js?v=56'
];
const ICON_ASSETS = [
  './logo.png',
  './logo-light.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(CORE_ASSETS.map(url => cache.add(url)));
    await Promise.allSettled(ICON_ASSETS.map(url => cache.add(url)));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)));
    self.clients.claim();
  })());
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
