/* Safeway Car Rentals v8 · offline app shell (same-origin Safeway files only) */
const CACHE_PREFIX = 'safeway-shell-';
const CACHE = CACHE_PREFIX + 'v44-premium-polish';
const BASE = new URL('./', self.location.href).href;
const PRECACHE = [
  '',
  'index.html',
  'cars.html',
  'about.html',
  'booking.html',
  'status.html',
  'admin.html',
  'edition.css?v=6',
  'edition.css?v=7',
  'edition.css?v=8',
  'edition.css?v=9',
  'edition.css?v=10',
  'edition.css?v=11',
  'edition.css?v=12',
  'car-showcase.css?v=4',
  'car-showcase.js?v=6',
  'car-showcase.js?v=7',
  'collection.js?v=3',
  'assets/bangkok-dusk.webp',
  'assets/thai.woff2',
  'assets/noto-sans-latin.woff2',
  'assets/drive-xpeng.webp',
  'assets/drive-cross.webp',
  'assets/drive-v23.webp',
  'assets/drive-yaris.webp',
  'assets/drive-jaecoo.webp',
  'assets/drive-aion.webp',
  'assets/stage-corolla-cross.webp',
  'assets/stage-v23.webp',
  'assets/stage-yaris.webp',
  'assets/stage-jaecoo.webp',
  'assets/stage-aion.webp',
  'assets/stage-xpeng.webp',
  'site.css',
  'site.css?v=showroom-1',
  'site.css?v=booking-form-1',
  'admin-studio.css?v=1',
  'admin-studio.css?v=2',
  'showroom.css?v=1',
  'showroom.css?v=2',
  'showroom.css?v=3',
  'showroom.css?v=4',
  'showroom.css?v=5',
  'showroom.css?v=8',
  'showroom.css?v=9',
  'showroom.css?v=10',
  'showroom.js?v=1',
  'showroom.js?v=2',
  'car-calendar.js?v=7',
  'site.js',
  'site.js?v=ui-2',
  'site.js?v=ui-3',
  'line-sync.js',
  'line-sync.js?v=line-booking-1',
  'line-sync.js?v=line-booking-2',
  'line-sync.js?v=line-booking-3',
  'line-sync.js?v=line-booking-4',
  'line-sync.js?v=line-booking-5',
  'line-sync.js?v=line-booking-6',
  'booking-line.js?v=3',
  'booking-line.js?v=4',
  'booking-line.js?v=5',
  'line-sync.js?v=calendar-1',
  'line-flex-fallback.js',
  'xlsx-lite.js',
  'booking.js',
  'booking.js?v=line-request-3',
  'booking.js?v=line-request-4',
  'booking.js?v=line-request-5',
  'booking.js?v=line-request-6',
  'booking.js?v=line-request-7',
  'booking.js?v=booking-trial-2',
  'booking.js?v=booking-trial-3',
  'booking.js?v=booking-trial-4',
  'status.js',
  'status.js?v=line-oa-1',
  'status.js?v=booking-form-1',
  'admin.js',
  'admin.js?v=booking-form-1',
  'admin.js?v=admin-studio-1',
  'admin.js?v=admin-studio-2',
  'admin.js?v=admin-studio-3',
  'admin.js?v=admin-studio-4',
  'admin.js?v=admin-studio-5',
  'manifest.json',
  'assets/safeway-logo.png',
  'assets/icon-180.png',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/icon-maskable-512.png',
  'assets/safeway-profile.jpg',
  'assets/safeway-car.jpg',
  'assets/safeway-yaris-ativ.jpg',
].map((file) => new URL(file, BASE).href);

function isStylesheet(url) {
  return new URL(url).pathname.endsWith('.css');
}

async function validStylesheet(response) {
  return response.ok
    && /^text\/css\b/i.test(response.headers.get('Content-Type') || '')
    && Boolean((await response.clone().text()).trim());
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const stylesheetUrls = PRECACHE.filter(isStylesheet);
    const stylesheets = await Promise.all(stylesheetUrls.map(async (url) => {
      const response = await fetch(url, { cache: 'reload' });
      if (!await validStylesheet(response)) throw new Error('Stylesheet unavailable: ' + url);
      return response;
    }));
    await cache.addAll(PRECACHE.filter((url) => !isStylesheet(url)).map((url) => new Request(url, { cache: 'reload' })));
    await Promise.all(stylesheetUrls.map((url, index) => cache.put(url, stylesheets[index])));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE)
        .map((key) => caches.delete(key)),
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const scopeUrl = new URL(self.registration.scope);
  if (!url.pathname.startsWith(scopeUrl.pathname)) return;

  // Pages: fresh when online, cached copy when offline (query params are handled by the page).
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const fresh = await fetch(request);
        if (fresh && fresh.ok && !url.search) cache.put(request, fresh.clone());
        return fresh;
      } catch (error) {
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) return cached;
        const fallback = await cache.match(new URL('index.html', BASE).href);
        if (fallback) return fallback;
        return new Response('ออฟไลน์อยู่ กรุณาเชื่อมต่ออินเทอร์เน็ตแล้วลองใหม่อีกครั้ง', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }
    })());
    return;
  }

  // Local CSS, JS, icons and images: cached copy first, then network.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const fresh = await fetch(request);
      if (request.destination === 'style' && !await validStylesheet(fresh)) {
        return new Response('', { status: 502, statusText: 'Stylesheet unavailable' });
      }
      if (fresh.ok && !url.search) await cache.put(request, fresh.clone());
      return fresh;
    } catch (error) {
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
