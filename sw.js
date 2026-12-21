// Hors ligne : tout le site est gardé dès la première visite. VERSION et FICHIERS sont remplis par outils/publier.js
// D'autres sites partagent la même origine (cyprien64.github.io) : ne toucher qu'aux caches de ce préfixe.
const PREFIXE = 'decisions-vol-';
const VERSION = 'local';
const FICHIERS = [];
const CACHE = PREFIXE + VERSION;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((cles) => Promise.all(cles.filter((k) => k.startsWith(PREFIXE) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE)
    .then((c) => c.match(e.request, { ignoreSearch: true }))
    .then((r) => r || fetch(e.request)));
});
