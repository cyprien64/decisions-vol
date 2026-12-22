// Images des écrans dans WebKit (moteur de Safari), formats iPhone et Mac, pour les regarder vraiment.
// Usage : node outils/publier.js && node tests/captures.mjs [dossier] [webkit|chromium]
import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { createRequire } from 'node:module';

const { devices, ...navigateurs } = createRequire(import.meta.url)('playwright');
const [dossier = 'captures', nom = 'webkit'] = process.argv.slice(2);
const RACINE = new URL('../', import.meta.url);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
mkdirSync(dossier, { recursive: true });
const serveur = createServer(async (req, res) => {
  const chemin = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1).replace(/^$|\/$/, (m) => `${m}index.html`);
  try { res.writeHead(200, { 'content-type': TYPES[extname(chemin)] ?? 'text/plain' }).end(await readFile(new URL(chemin, RACINE))); }
  catch { res.writeHead(404).end(); }
});
await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
const base = `http://localhost:${serveur.address().port}/`;

const FORMATS = {
  'iphone': devices['iPhone 15'],
  'iphone-paysage': devices['iPhone 15 landscape'],
  'mac-sombre': { viewport: { width: 1440, height: 800 }, deviceScaleFactor: 2, colorScheme: 'dark' },
};
const navigateur = await navigateurs[nom].launch();
let erreurs = 0;
await Promise.all(Object.entries(FORMATS).map(async ([format, { defaultBrowserType, ...options }]) => {
  const page = await (await navigateur.newContext(options)).newPage();
  const signaler = (m) => { erreurs++; console.error(`ERREUR ${format} : ${m}`); };
  page.on('pageerror', (e) => signaler(e.message));
  page.on('console', (m) => { if (m.type() === 'error') signaler(m.text()); });
  const photo = (n) => page.screenshot({ path: `${dossier}/${format}-${n}.png` });

  await page.goto(`${base}_site/`);
  await page.waitForSelector('#app h1');
  await photo('1-accueil');
  await page.locator('[data-go="debut"]').first().click();
  await page.waitForSelector('#form-limites');
  await photo('2-briefing');
  for (const f of await page.locator('#form-limites fieldset').all()) await f.locator('.choix').first().click();
  await page.click('#form-limites .btn-principal');
  await page.waitForSelector('#form-decision');
  await photo('3-vol');
  while (await page.locator('#form-decision').count()) {
    await page.locator('#form-decision .choix').last().click();
    await page.click('#form-decision .btn-principal');
  }
  await photo('4-fin');
  await page.click('[data-go="debrief"]');
  await photo('5-debriefing');

  await page.goto(`${base}tests/pages/carte.html?masses&mode=suivi`);
  await page.waitForSelector('[data-pret]');
  await photo('6-carte');
  const m = await page.evaluate(() => window.mesurer(3000));
  console.log(`${format} : carte, ${m.images} images en 3 s, dessin ${m.mediane.toFixed(1)} ms (95 % sous ${m.p95.toFixed(1)} ms)`);
}));
await navigateur.close();
serveur.close();
process.exitCode = erreurs ? 1 : 0;
