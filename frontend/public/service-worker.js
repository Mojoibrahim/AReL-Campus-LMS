const CACHE_PREFIX = 'tusometec-shell-';
const CACHE_NAME = `${CACHE_PREFIX}v2`;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);

    // Keep the app shell required so installation fails clearly if it is missing.
    await cache.add('/index.html');

    // The manifest is useful but should not prevent the app from installing.
    await cache.add('/site.webmanifest').catch(error => {
      console.warn('Could not cache the manifest.', error);
    });

    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();

    await Promise.all(
      keys
        .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map(key => caches.delete(key))
    );

    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);

  // Do not cache non-GET, cross-origin, or API requests.
  const isApiRequest = url.pathname === '/api' || url.pathname.startsWith('/api/');
  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    isApiRequest
  ) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);

        if (response.ok) {
          const responseToCache = response.clone();
          event.waitUntil(
            caches.open(CACHE_NAME)
              .then(cache => cache.put('/index.html', responseToCache))
              .catch(error => console.warn('Could not cache the app shell.', error))
          );
        }

        return response;
      } catch {
        return (await caches.match('/index.html')) || Response.error();
      }
    })());

    return;
  }

  // Network-first lets updated resources replace older cached copies.
  event.respondWith((async () => {
    try {
      const response = await fetch(request);

      if (response.ok) {
        const responseToCache = response.clone();
        event.waitUntil(
          caches.open(CACHE_NAME)
            .then(cache => cache.put(request, responseToCache))
            .catch(error => console.warn('Could not cache this resource.', error))
        );
      }

      return response;
    } catch {
      return (await caches.match(request)) || Response.error();
    }
  })());
});