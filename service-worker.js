// TypingSkillZone service worker
// Versioned cache strategy: never serve a cached typing test or simulator module.

const CACHE_NAME = 'typing-skill-zone-v3';
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/src/styles/global.css',
  '/src/styles/homepage.css',
  '/src/homepage.js',
  '/login.html',
  '/register.html',
  '/dashboard.html'
];

function isNetworkOnly(url) {
  const path = url.pathname;
  return path === '/test' ||
    path.startsWith('/test/') ||
    path === '/test.html' ||
    path.startsWith('/api/') ||
    path === '/src/components/typing-test-engine.js' ||
    path === '/src/typing-evaluator.js' ||
    path === '/src/components/typing-analysis-view.js';
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (isNetworkOnly(url)) {
    event.respondWith(fetch(request));
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    try {
      const response = await fetch(request);
      // Cache only unversioned, successful non-HTML assets. Navigations always use network.
      const isHtml = (response.headers.get('content-type') || '').includes('text/html');
      if (response.ok && !isHtml && request.mode !== 'navigate' && !url.search) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    } catch (error) {
      if (cached) return cached;
      if (request.mode === 'navigate') {
        const fallback = await caches.match('/index.html');
        if (fallback) return fallback;
      }
      throw error;
    }
  })());
});

self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : {};
  const title = data.title || 'Typing Skill Zone';
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || '',
    icon: '/icons/icon-192x192.png',
    badge: '/icons/badge-72x72.png',
    data: { dateOfArrival: Date.now(), primaryKey: 'typing-skill-zone-notification' }
  }));
});
