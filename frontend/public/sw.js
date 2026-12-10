// Keeps the app opening without a connection. Only the app's own files are
// stored: nothing about the chain is ever answered from here, because a stale
// balance or gate would be worse than an error.
const CACHE = "vested-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  const ours = url.origin === self.location.origin;
  // The app may live under a folder, as on GitHub Pages.
  const root = new URL(self.registration.scope).pathname;
  const file = url.pathname === root || url.pathname.startsWith(`${root}assets/`) || /\.(png|svg|webmanifest)$/.test(url.pathname);
  if (request.method !== "GET" || !ours || !file) return;

  // The network first, so a new version is picked up; the copy only if it fails.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
        }
        return response;
      })
      .catch(async () => (await caches.match(request)) ?? Response.error()),
  );
});
