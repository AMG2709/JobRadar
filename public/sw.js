/* A privacy-first service worker. Cache only explicitly public brand assets. */
const CACHE = "jobradar-public-v2";
const PUBLIC_ASSETS = ["/offline.html", "/icons/icon-192.png"];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(PUBLIC_ASSETS);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("jobradar-public-") && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (PUBLIC_ASSETS.includes(url.pathname) && !url.search) {
    event.respondWith((async () => (await caches.open(CACHE)).match(url.pathname).then(cached => cached || fetch(request)))());
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try { return await fetch(request); }
      catch { return (await caches.open(CACHE)).match("/offline.html").then(cached => cached || Response.error()); }
    })());
  }
  // All API responses, authenticated routes and CV/job bytes remain network-only.
});
