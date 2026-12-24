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
  // Une page ouverte sur l'ancienne version la montrerait encore, puis chargerait des fichiers de la nouvelle : elle doit se recharger.
  // Depuis la 2.2, app.js le fait au message « maj », à l'écran où l'on est. Avant (cache sans variantes.js), on la rouvre d'ici.
  // Rien n'attend ce chargement : il attend lui-même la fin de l'activation.
  let [mise_a_jour, repond] = [false, true];
  const preparer = async () => {
    const anciens = (await caches.keys()).filter((k) => k.startsWith(PREFIXE) && k !== CACHE);
    mise_a_jour = anciens.length > 0;
    for (const k of anciens) {
      if (!await (await caches.open(k)).match('src/vol/variantes.js')) repond = false;
      await caches.delete(k);
    }
  };
  const rouvrir = async () => {
    if (!mise_a_jour) return; // première visite
    for (const c of await self.clients.matchAll({ type: 'window' })) {
      if (repond) { c.postMessage('maj'); continue; }
      const u = new URL(c.url);
      u.searchParams.set('maj', VERSION); // force un vrai chargement ; app.js le retire de l'adresse
      c.navigate(u.href).catch(() => {});
    }
  };
  e.waitUntil(preparer()
    .then(() => self.clients.claim()).then(() => rouvrir()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE)
    .then((c) => c.match(e.request, { ignoreSearch: true }))
    .then((r) => r || fetch(e.request)));
});
