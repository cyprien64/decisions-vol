// Joue les décisions rapides (version 1) du site publié dans de vrais navigateurs, au format iPhone et ordinateur.
// Usage : node outils/publier.js && node tests/navigateur.mjs [chromium webkit]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const playwright = createRequire(import.meta.url)('playwright');
const SITE = new URL('../_site/', import.meta.url);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const serveur = createServer(async (req, res) => {
  const chemin = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/site\//, '') || 'index.html';
  try {
    const contenu = await readFile(new URL(chemin, SITE));
    res.writeHead(200, { 'content-type': TYPES[extname(chemin)] ?? 'text/plain' }).end(contenu);
  } catch { res.writeHead(404).end(); }
});
await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
const URL_SITE = `http://localhost:${serveur.address().port}/site/`;
const noms = process.argv.slice(2);

for (const nom of noms.length ? noms : ['chromium']) {
  const navigateur = await playwright[nom].launch();
  for (const [width, height, colorScheme] of [[375, 667, 'light'], [375, 667, 'dark'], [1280, 800, 'light'], [1280, 800, 'dark']]) {
    const contexte = await navigateur.newContext({ viewport: { width, height }, colorScheme });
    const page = await contexte.newPage();
    const erreurs = [];
    page.on('pageerror', (e) => erreurs.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
    const ecran = (e) => page.waitForSelector(`#app[data-ecran="${e}"] h1`);
    const large = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'défilement horizontal');
    const decider = async (i) => {
      await page.locator('#form-decision .choix').nth(i).click();
      await page.click('#form-decision .btn-principal');
    };
    const preparer = async (i) => {
      await page.locator('.vol [data-go="debut"]').nth(i).click();
      await ecran('briefing');
      for (const f of await page.locator('#form-limites fieldset').all()) await f.locator('.choix').first().click();
      await large();
      await page.click('#form-limites .btn-principal');
      await ecran('vol');
    };

    await page.goto(`${URL_SITE}decisions.html`);
    await ecran('accueil');
    await large();
    const nombre = await page.locator('.vol').count();
    assert.ok(nombre > 0, 'aucun vol à l\'accueil');
    for (let i = 0; i < nombre; i++) {
      await preparer(i);
      for (let n = 0; await page.locator('#form-decision').count(); n++) {
        assert.ok(n < 30, 'vol sans fin');
        await large();
        await decider(0);
      }
      await large();
      await page.click('[data-go="debrief"]');
      await ecran('debrief');
      await large();
      await page.locator('[data-go="accueil"]').first().click();
      await ecran('accueil');
    }
    assert.equal(await page.getByText('Déjà fait').count(), nombre);

    // Précédent, rechargement, reprise, info mémorisée, rejouer
    await preparer(0);
    const info = page.locator('details[data-info]').first();
    const avecInfo = await info.count() > 0;
    if (avecInfo) await info.locator('summary').click();
    const titre = await page.textContent('h1');
    await page.waitForFunction((n) => Object.keys(JSON.parse(localStorage.getItem('simulateur-decisions:v1')).en_cours.infos).length === n, avecInfo ? 1 : 0);
    await page.goBack();
    await ecran('accueil');
    await page.reload();
    await page.click('[data-go="vol"]');
    await ecran('vol');
    assert.equal(await page.textContent('h1'), titre);
    if (avecInfo) assert.equal(await info.getAttribute('open'), '', 'info ouverte oubliée');
    while (await page.locator('#form-decision').count()) await decider(0);
    await page.click('[data-go="debrief"]');
    await page.locator('[data-replay]').first().click();
    await ecran('vol');
    assert.equal(await page.textContent('h1'), titre);

    // Hors ligne (Playwright ne sait pas couper le réseau d'un service worker dans WebKit)
    if (nom === 'chromium') {
      await page.evaluate(() => navigator.serviceWorker.ready);
      await contexte.setOffline(true);
      await page.reload();
      await ecran('accueil');
      await page.locator('.vol [data-go="debut"]').last().click();
      await ecran('briefing');
    }
    assert.deepEqual(erreurs, []);
    console.log(`OK : ${nom}, ${width} px, ${colorScheme === 'dark' ? 'sombre' : 'clair'}, ${nombre} vols joués`);
    await contexte.close();
  }
  await navigateur.close();
}
serveur.close();
