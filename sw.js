const CACHE_NAME = 'dainik-brief-v6';
const NETWORK_FIRST_SUFFIXES = ['/data.js', '/index.html', '/style.css', '/app.js', '/'];
const CACHE_FIRST_SUFFIXES = ['/icon.svg', '/icon-192.png', '/icon-512.png', '/manifest.json'];
const CORE_ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './data.js',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './fonts/noto-sans-bengali-bengali.woff2',
  './fonts/noto-sans-bengali-latin.woff2',
  './manifest.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (NETWORK_FIRST_SUFFIXES.some((suffix) => url.pathname.endsWith(suffix)) || url.pathname.includes('/data/briefs/')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }))  // shared links add ?fbclid etc.
    );
    return;
  }

  if (CACHE_FIRST_SUFFIXES.some((suffix) => url.pathname.endsWith(suffix)) || url.pathname.includes('/fonts/')) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return res;
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
