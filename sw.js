// sw.js — offline shell cache.
//
// Strategy: cache-first for the app shell (it only changes when CACHE bumps),
// cross-origin requests are never cached.
// Bump CACHE on every release or clients keep the old files forever.

const CACHE = 'fitcoach-v3';

const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/app.js',
  './js/store.js',
  './js/exercises.js',
  './js/program.js',
  './js/nutrition.js',
  './js/charts.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // addAll is atomic — one bad path fails the whole install, so add
      // individually and let optional assets fail quietly.
      .then((cache) => Promise.all(SHELL.map((url) =>
        // cache:'reload' 跳過瀏覽器 HTTP 快取，否則新版 SW 可能把舊檔存進新快取
        cache.add(new Request(url, { cache: 'reload' })).catch((err) => console.warn('略過快取', url, err)))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // API calls go straight to the network

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        // Refresh in the background so the next load gets the newer file.
        event.waitUntil(
          fetch(request, { cache: 'no-cache' })
            .then((res) => res.ok && caches.open(CACHE).then((c) => c.put(request, res.clone())))
            .catch(() => {})
        );
        return cached;
      }
      return fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            event.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy)));
          }
          return res;
        })
        .catch(() => caches.match('./index.html')); // offline navigation fallback
    })
  );
});
