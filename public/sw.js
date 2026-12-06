const CACHE_NAME = 'm2a-cache-v8';

function scopedUrl(path = '') {
  return new URL(path, self.registration.scope).toString();
}

const STATIC_ASSETS = [
  '',
  'index.html',
  'manifest.json',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'data/channels.json'
].map(scopedUrl);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(STATIC_ASSETS).catch((error) => {
        console.warn('M2A precache warning:', error);
      })
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key.startsWith('m2a-cache-') && key !== CACHE_NAME).map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Separate applications have their own HTML entry points. The root M2A
  // service worker must never replace /apps/, /firimu/, /tv/, /radio/, or
  // other sub-app navigations with the cached main homepage.
  if (request.mode === 'navigate') {
    if (url.pathname !== '/') return;

    // Only the actual homepage may use the cached app shell as an offline
    // fallback. Never cache or replay another route as the homepage.
    event.respondWith(
      fetch(request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      }).catch(async () => {
        return (await caches.match(scopedUrl(''))) ||
          (await caches.match(scopedUrl('index.html'))) ||
          Response.error();
      })
    );
    return;
  }

  const isFeedOrApi = url.pathname.includes('/feeds/') || url.pathname.includes('/api/');

  if (isFeedOrApi) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          return cached || Response.error();
        })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
