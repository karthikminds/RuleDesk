/*
 * RuleDesk service worker. Deliberately small: pages always come from the
 * network (so signed-in pages, tests and answers are never served stale), and
 * only when the network fails does it show the saved offline page.
 * Nothing else is cached. Bump CACHE when offline.html changes.
 */
const CACHE = 'ruledesk-offline-v2';
// Cloudflare serves public/offline.html at /offline (it redirects the .html address),
// and a redirected response can't be used for a page, so cache the final address.
const OFFLINE_URL = '/offline';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL, '/icons/icon-192.png']))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    // Lets the page request start while the worker boots, so pages are not slowed down.
    if (self.registration.navigationPreload) {
      await self.registration.navigationPreload.enable();
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return; // everything else: browser as normal
  event.respondWith((async () => {
    try {
      const preload = await event.preloadResponse;
      if (preload) return preload;
      return await fetch(event.request);
    } catch {
      const cache = await caches.open(CACHE);
      return (await cache.match(OFFLINE_URL)) || Response.error();
    }
  })());
});
