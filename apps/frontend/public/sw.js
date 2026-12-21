const CACHE_VERSION = '__GREEDSTREET_SW_VERSION__';

function getScopeUrl() {
  return (self.registration && self.registration.scope) || self.location.href;
}

function scopedUrl(rel) {
  return new URL(rel, getScopeUrl()).href;
}

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './favicon.svg',
  './icon-192.png',
  './icon-512.png',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE_ASSETS.map((p) => scopedUrl(p))))
      .catch(() => undefined)
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('greedstreet-shell-') && key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const isGoogleFont =
    url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com';

  // Never intercept or cache live multiplayer/MQTT brokers, analytics, or external APIs
  if (url.origin !== self.location.origin && !isGoogleFont) return;

  // Never serve stale sw.js itself
  if (url.origin === self.location.origin && url.pathname.endsWith('/sw.js')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() =>
          caches
            .match(request)
            .then((cached) => cached || caches.match(scopedUrl('./index.html')))
        )
    );
    return;
  }

  const isImmutableHashedAsset = url.pathname.includes('/assets/') || url.origin === 'https://fonts.gstatic.com';
  const isMutablePublicAsset =
    isGoogleFont ||
    /\.(?:js|css|svg|png|jpg|jpeg|webp|woff2?|webmanifest|mp3|wav|ogg)$/i.test(url.pathname);

  // Content-hashed bundle chunks & immutable Google Font binaries: Cache-First
  if (isImmutableHashedAsset) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (
            response &&
            response.ok &&
            (response.type === 'basic' || (isGoogleFont && response.type === 'cors'))
          ) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        });
      })
    );
    return;
  }

  // Mutable unhashed public assets (icons, manifest, screenshots, stylesheets): Stale-While-Revalidate
  if (isMutablePublicAsset) {
    event.respondWith(
      caches.open(CACHE_VERSION).then((cache) =>
        cache.match(request).then((cached) => {
          const networkPromise = fetch(request)
            .then((response) => {
              if (
                response &&
                response.ok &&
                (response.type === 'basic' || (isGoogleFont && response.type === 'cors'))
              ) {
                cache.put(request, response.clone()).catch(() => {});
              }
              return response;
            })
            .catch(() => cached);
          return cached || networkPromise;
        })
      )
    );
  }
});
