// Service Worker for Typing Skill Zone
// Auto-generated: 2026-12-04

const CACHE_NAME = 'typing-skill-zone-v2';
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/src/styles/global.css',
  '/src/styles/homepage.css',
  '/src/homepage.js',
  '/login.html',
  '/register.html',
  '/dashboard.html',
  '/test.html'
];

// Install event - cache precached files
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

// Activate event - remove old caches
self.addEventListener('activate', (event) => {
  const cacheWhitelist = [CACHE_NAME];
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheWhitelist.indexOf(cacheName) === -1) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
});

// Fetch event - network first with fallback
self.addEventListener('fetch', (event) => {
  const requestUrl = new URL(event.request.url);

  // Don't cache API routes or static assets with query strings
  if (requestUrl.pathname.startsWith('/api/') || requestUrl.searchParams.toString()) {
    event.respondWith(fetch(event.request));
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(event.request).then((fetchResponse) => {
        // Cache successful responses
        if (fetchResponse && fetchResponse.status === 200) {
          const responseToCache = fetchResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }

        return fetchResponse;
      }).catch(() => {
        // Fallback to offline page for navigation requests
        if (event.request.mode === 'navigate') {
          return caches.match('/index.html');
        }
      });
    })
  );
});

// Background sync for practice sessions
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-practice-data') {
    event.waitUntil(
      // retry failed practice sessions
      console.log('Syncing practice data...')
    )
  }
});

// Push notification handling
self.addEventListener('push', (event) => {
  const data = event.data.json();
  const title = data.title || 'Typing Skill Zone';
  const options = {
    body: data.body || '',
    icon: '/icons/icon-192x192.png',
    badge: '/icons/badge-72x72.png',
    vibrate: [100, 50, 100],
    data: {
      dateOfArrival: Date.now(),
      primaryKey: 'typing-skill-zone-notification'
    }
  };

  self.registration.showNotification(title, options);
});