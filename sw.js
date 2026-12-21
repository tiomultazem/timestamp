const CACHE_NAME = 'timestamp-helper-v1';

const CORE_ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  './logo.ico',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png'
];

const EXIFR_CDN = 'https://cdn.jsdelivr.net/npm/exifr/dist/full.umd.js';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(
      CORE_ASSETS.map(async (asset) => {
        const res = await fetch(new Request(asset, { cache: 'reload' }));
        if (!res.ok) throw new Error(`Gagal precache: ${asset}`);
        await cache.put(asset, res);
      })
    );

    try {
      const exifrRes = await fetch(new Request(EXIFR_CDN, { mode: 'cors', cache: 'reload' }));
      if (exifrRes.ok) {
        await cache.put(EXIFR_CDN, exifrRes);
      }
    } catch (err) {
      console.warn('[SW] Gagal precache exifr:', err);
    }

    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  const isNavigation =
    event.request.mode === 'navigate' ||
    Boolean(event.request.headers.get('accept')?.includes('text/html'));

  if (isNavigation) {
    event.respondWith((async () => {
      try {
        const networkRes = await fetch(event.request);
        if (networkRes && networkRes.ok) {
          const cache = await caches.open(CACHE_NAME);
          cache.put(event.request, networkRes.clone());
        }
        return networkRes;
      } catch {
        const exact = await caches.match(event.request, { ignoreSearch: true });
        if (exact) return exact;
        const fallback = (await caches.match('./index.html')) || (await caches.match('./'));
        return fallback || new Response('Offline', { status: 503, statusText: 'Offline' });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(event.request);

    if (cached) {
      fetch(event.request)
        .then((networkRes) => {
          if (networkRes && networkRes.ok) {
            cache.put(event.request, networkRes);
          }
        })
        .catch(() => {});
      return cached;
    }

    const networkRes = await fetch(event.request);
    if (networkRes && networkRes.ok) {
      cache.put(event.request, networkRes.clone());
    }
    return networkRes;
  })());
});
