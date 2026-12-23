// Mesure le temps entre deux images pendant un vol à ×60, puis en retirant une partie du dessin à chaque fois : on voit ce qui coûte.
// Usage : node outils/publier.js && node tests/fluidite.mjs [webkit|chromium]
// Une machine sans carte graphique dessine bien plus lentement qu'un iPhone : comparer les lignes entre elles, pas à un vrai appareil.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { createRequire } from 'node:module';

const { devices, ...navigateurs } = createRequire(import.meta.url)('playwright');
const nom = process.argv[2] ?? 'webkit';
const SITE = new URL('../_site/', import.meta.url);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const serveur = createServer(async (req, res) => {
  const chemin = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1) || 'index.html';
  try { const f = await readFile(new URL(chemin, SITE)); res.writeHead(200, { 'content-type': TYPES[extname(chemin)] ?? 'text/plain' }).end(f); } catch { res.writeHead(404).end(); }
});
await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));

const SANS = {
  'rien (échauffement)': [], rien: [], images: ['drawImage'], textes: ['strokeText', 'fillText', 'measureText'], traits: ['stroke', 'strokeRect'], remplissages: ['fill', 'fillRect'],
  dessin: ['drawImage', 'strokeText', 'fillText', 'measureText', 'stroke', 'strokeRect', 'fill', 'fillRect'],
};
const navigateur = await navigateurs[nom].launch();
for (const [format, options] of Object.entries({ iphone: devices['iPhone 15'], mac: { viewport: { width: 1440, height: 800 }, deviceScaleFactor: 2 } })) {
  const { defaultBrowserType, ...o } = options;
  const page = await (await navigateur.newContext({ ...o, serviceWorkers: 'block' })).newPage();
  await page.goto(`http://localhost:${serveur.address().port}/#preparer/vent-de-face`);
  await page.click('[data-do="partir"]');
  await page.waitForSelector('.vol');
  for (const [sans, methodes] of Object.entries(SANS)) {
    const r = await page.evaluate(async (liste) => {
      const proto = CanvasRenderingContext2D.prototype;
      const vraies = Object.fromEntries(liste.map((m) => [m, proto[m]]));
      for (const m of liste) proto[m] = m === 'measureText' ? () => ({ width: 60 }) : () => {};
      const ecarts = []; let pauses = 0; let avant = performance.now();
      while (ecarts.length < 60) {
        document.querySelector('#message:not([hidden]) [data-do="lu"]')?.click();
        const b = document.querySelector('[data-temps="60"]');
        const pause = b.getAttribute('aria-pressed') === 'false';
        if (pause) { b.click(); pauses++; }
        const t = await new Promise(requestAnimationFrame);
        if (!pause) ecarts.push(t - avant); // en pause, rien n'est dessiné : ne pas compter
        avant = t;
      }
      Object.assign(proto, vraies);
      ecarts.sort((a, b) => a - b);
      return { median: Math.round(ecarts[30]), p95: Math.round(ecarts[57]), pauses };
    }, methodes);
    console.log(`${nom} ${format}, sans ${sans} : ${r.median} ms, 95 % sous ${r.p95} ms (${r.pauses} pauses)`);
  }
}
await navigateur.close();
serveur.close();
