const CACHE_NAME = 'tusometec-shell-v1';
const APP_SHELL = ['/', '/index.html', '/site.webmanifest'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('tusometec-shell-') && key !== CACHE_NAME).map(key => caches.delete(key))
  )));
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cachedResponse = response.clone();
          event.waitUntil(caches.open(CACHE_NAME)
            .then(cache => cache.put('/index.html', cachedResponse))
            .catch(error => console.warn('Could not cache the app shell.', error)));
        }
        return response;
      } catch {
        return (await caches.match('/index.html')) || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cachedResponse = await caches.match(request);
    if (cachedResponse) return cachedResponse;

    try {
      const response = await fetch(request);
      if (response.ok) {
        const responseToCache = response.clone();
        event.waitUntil(caches.open(CACHE_NAME)
          .then(cache => cache.put(request, responseToCache))
          .catch(error => console.warn('Could not cache this resource.', error)));
      }
      return response;
    } catch {
      return (await caches.match(request)) || Response.error();
    }
  })());
});
