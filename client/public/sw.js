// KaamSetu service worker. Hand-written and small on purpose (no extra library, R1.4).
//
// - API calls, the socket and uploaded files are never cached: bookings, slots and
//   payments must always come from the server.
// - Built files under /assets/ have a content hash in their name, so a cached copy
//   is never stale: cache first.
// - Pages: network first. With no network the last app shell is shown, and the
//   app's own offline banner (EC-45) tells the user why nothing loads.
const VERSION = 'ks-v1';
const SHELL = ['/', '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png'];
const NEVER_CACHE = ['/api/', '/socket.io/', '/uploads/'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const save = (key, res) => {
  if (res.ok && res.type === 'basic') {
    const copy = res.clone();
    caches.open(VERSION).then((cache) => cache.put(key, copy));
  }
  return res;
};

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // map tiles and the payment script: browser default
  if (NEVER_CACHE.some((p) => url.pathname.startsWith(p))) return;

  if (req.mode === 'navigate') {
    // Every route serves the same index.html, so one cached copy covers them all.
    event.respondWith(fetch(req).then((res) => save('/', res)).catch(() => caches.match('/')));
    return;
  }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(caches.match(req).then((hit) => hit ?? fetch(req).then((res) => save(req, res))));
  }
});
