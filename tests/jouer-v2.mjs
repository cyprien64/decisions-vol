// Joue la version 2 comme un pilote, dans un vrai navigateur, et prend une image de chaque écran.
// Usage : node outils/publier.js && node tests/jouer-v2.mjs [webkit|chromium] [dossier d'images] [page.html]
// FORMAT=iphone ne joue qu'un format.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { createRequire } from 'node:module';

const { devices, ...navigateurs } = createRequire(import.meta.url)('playwright');
const [nom = 'webkit', dossier = 'captures', depart = ''] = process.argv.slice(2);
const SITE = new URL('../_site/', import.meta.url);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
mkdirSync(dossier, { recursive: true });
const serveur = createServer(async (req, res) => {
  const chemin = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1) || 'index.html';
  try { const f = await readFile(new URL(chemin, SITE)); res.writeHead(200, { 'content-type': TYPES[extname(chemin)] ?? 'text/plain' }).end(f); } catch { res.writeHead(404).end(); }
});
await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
const base = `http://localhost:${serveur.address().port}/`;

const FORMATS = {
  iphone: devices['iPhone 15'],
  'iphone-sombre': { ...devices['iPhone 15'], colorScheme: 'dark' },
  'iphone-paysage': devices['iPhone 15 landscape'],
  'iphone-se': devices['iPhone SE'],
  mac: { viewport: { width: 1440, height: 800 }, deviceScaleFactor: 2 },
};
const ACCELERE = 6;
const navigateur = await navigateurs[nom].launch();
const erreurs = [];
// L'aperçu peut s'ouvrir dans une page isolée, sans adresse ni stockage : on renonce au vol et le débriefing s'affiche.
async function isole() {
  const page = await (await navigateur.newContext(devices['iPhone 15'])).newPage();
  page.on('pageerror', (e) => erreurs.push(`page isolée : ${e.message}`));
  const source = await readFile(new URL('apercu.html', SITE), 'utf8');
  await page.setContent('<iframe sandbox="allow-scripts" style="width:100%;height:700px;border:0"></iframe>');
  await page.locator('iframe').evaluate((f, s) => { f.srcdoc = s; }, source);
  const f = page.frameLocator('iframe');
  await f.locator('.barre a[href="#aide"]').click();
  await f.locator('#appli[data-ecran="aide"] h1').waitFor();
  await f.locator('.barre a[href="#voler"]').click();
  await f.locator('[data-aller-a="preparer/vent-de-face"]').click();
  await f.locator('[data-do="renoncer"]').click();
  await f.locator('.debrief h1').waitFor({ timeout: 10000 });
  console.log(`OK ${nom} : aperçu dans une page isolée`);
}
async function jouer(format, { defaultBrowserType, ...options }) {
  const page = await (await navigateur.newContext(options)).newPage();
  page.setDefaultTimeout(20000);
  await page.addInitScript((k) => { // horloge accélérée : le même vol, sans attendre deux minutes
    const [now, raf] = [performance.now.bind(performance), requestAnimationFrame.bind(window)];
    performance.now = () => now() * k;
    window.requestAnimationFrame = (f) => raf((ms) => f(ms * k));
  }, ACCELERE);
  page.on('pageerror', (e) => erreurs.push(`${format} : ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(`${format} : ${m.text()}`); });
  const photo = (n) => page.screenshot({ path: `${dossier}/v2-${format}-${n}.png` });
  const valeur = (n) => page.locator(`[data-valeur=${n}]`).innerText();
  const faire = (n) => page.click(`[data-do="${n}"]`);
  const vu = (s) => page.waitForSelector(s);
  // Laisse passer le temps, en lisant les messages, jusqu'à voir un élément.
  const volerJusqua = async (s) => {
    const limite = Date.now() + 150000;
    while (!await page.locator(s).count()) {
      assert.ok(Date.now() < limite, `${s} n'arrive pas ; heure du vol ${await valeur('heure').catch(() => '?')}`);
      await page.evaluate((voulu) => {
        if (document.querySelector(voulu)) return; // apparu entre-temps
        const lu = document.querySelector('#message:not([hidden]) [data-do="lu"]');
        if (lu) lu.click();
        document.querySelector('[data-temps="60"][aria-pressed="false"]')?.click();
      }, s);
      await page.waitForTimeout(200);
    }
  };
  // Rien ne dépasse, et tout ce qu'on touche fait au moins 44 px.
  const controler = async (ou) => {
    const r = await page.evaluate(() => ({
      large: document.documentElement.scrollWidth - innerWidth,
      petits: [...document.querySelectorAll('button,summary,input:not([type=checkbox],[type=radio]),.cases label,.barre a')].filter((b) => b.checkVisibility() && (b.offsetHeight ?? 44) < 44).map((b) => b.textContent.trim() || b.id),
      dehors: document.querySelector('.vol') ? [...document.querySelectorAll('.haut>*,.bas>*')].filter((b) => { const q = b.getBoundingClientRect(); return b.checkVisibility() && (q.top < 0 || q.bottom > innerHeight + 1 || q.right > innerWidth + 1); }).map((b) => b.className) : [],
      cache: (() => { const [h, b] = [document.querySelector('.haut'), document.querySelector('.bas')].map((x) => x?.getBoundingClientRect()); return h && b && h.right > b.left && h.bottom > b.top; })(),
    }));
    assert.deepEqual(r, { large: 0, petits: [], dehors: [], cache: r.cache === undefined ? undefined : false }, `${format}, ${ou}`);
  };

  await page.goto(base + depart);
  await vu('.missions');
  await controler('voler');
  await photo('1-voler');
  await page.click('[data-aller-a="preparer/vent-de-face"]');
  await vu('#litres');
  await controler('préparer');
  // Avion et imprévus : la fiche suit le choix, puis on revient à l'avion de la mission
  for (const [choix, dit] of [['[data-avion=voyage]', '130'], ['[data-imprevus="2"]', '130'], ['[data-avion=ecole]', '100']]) {
    await page.click(choix);
    await vu(`${choix}[aria-pressed=true]`);
    assert.match(await page.locator('.preparer').innerText(), new RegExp(`${dit}.kt, `), choix);
  }
  await photo('2-preparer');
  await page.click('[data-imprevus="0"]');
  await vu('[data-imprevus="0"][aria-pressed=true]');
  await page.locator('#litres').fill('70');
  assert.match(await page.locator('#litres-valeur').innerText(), /70/);
  await page.click('[data-reserve="30"]');
  // Le dossier : cinq volets, un choix dans chacun, et rien ne se perd en revenant
  await page.click('[data-aller-a="dossier/vent-de-face/meteo"]');
  for (const volet of ['meteo', 'notam', 'terrains', 'navigation', 'masse']) {
    await vu(`#appli[data-ecran="dossier"] .onglets [data-aller-a$="/${volet}"][aria-current]`);
    assert.notEqual(await page.evaluate(() => [...document.styleSheets].some((s) => s.href?.endsWith('dossier.css')) || !!globalThis.FICHIERS), false, 'style du dossier chargé');
    await controler(`dossier, ${volet}`);
    await photo(`2-dossier-${volet}`);
    if (volet === 'meteo') { await page.locator('.decoder summary').first().click(); await controler('décodage'); }
    if (volet === 'notam') { await page.locator('[data-notam]').first().click(); assert.equal(await page.locator('[data-notam][aria-pressed=true]').count(), 1); }
    if (volet === 'navigation') {
      const avant = await page.locator('#journal').innerText();
      await page.click('[data-choix="via"]:not([data-valeur=""])');
      await page.click('[data-choix="alt_ft"][aria-pressed=false]');
      assert.notEqual(await page.locator('#journal').innerText(), avant, 'le journal suit les choix');
    }
    if (volet === 'masse') { await page.locator('#bagages').fill('45'); assert.match(await page.locator('#bilan-masse').innerText(), /45/); }
    await page.click('.dossier .principal');
  }
  await vu('#calcul');
  assert.match(await page.locator('#litres-valeur').innerText(), /70/, 'le carburant choisi est gardé');
  assert.match(await page.locator('.missions').innerText(), /1.dans tes notes[\s\S]*Par /, 'les choix sont gardés');
  await page.locator('#litres').fill('75');
  await faire('partir');
  await vu('.vol');
  await page.click('[data-temps="60"]');
  await page.waitForSelector('#message:not([hidden])', { timeout: 90000 }) // le passager parle près de la rivière
    .catch(async (e) => { throw new Error(`aucun message, heure du vol ${await valeur('heure')}\n${e.message}`); });
  await controler('vol, message');
  await photo('3-vol-message');
  assert.equal(await page.locator('[data-temps="0"]').getAttribute('aria-pressed'), 'true', 'un message arrête le temps');
  const heure = await valeur('heure');
  await page.waitForTimeout(400);
  assert.equal(await valeur('heure'), heure, 'le temps ne passe pas en pause');

  // Rechargement en plein vol : on retrouve la même minute, en pause
  const autonomie = await valeur('autonomie');
  await page.reload();
  await vu('.vol');
  assert.deepEqual([await valeur('heure'), await valeur('autonomie')], [heure, autonomie], 'le vol reprend au même endroit');
  await faire('lu');
  await faire('plus');
  await faire('notes');
  await vu('dialog .journal');
  assert.equal(await page.locator('dialog .brut').count(), 1, 'le NOTAM gardé se relit en vol');
  await photo('4-notes');
  await faire('fermer');
  // Radio : une observation, puis un PAN PAN ; le temps reste arrêté pendant l'échange
  await faire('radio');
  await controler('radio');
  await photo('4-radio');
  await page.click('[data-radio="sableval"][data-objet="observation"]');
  assert.match(await page.locator('.echange').innerText(), /École 21, demande vent[\s\S]*PISTE \d\d, VENT/);
  await controler('échange');
  await photo('4-echange');
  await faire('lu');
  await faire('radio');
  await faire('difficulte');
  await controler('appel');
  await page.click('[data-nature="carburant"]');
  assert.match(await page.locator('.echange').innerText(), /PAN PAN reçu/);
  await faire('lu');
  // Contourner : le point se choisit sur la carte
  await faire('aller');
  await controler('aller');
  await faire('point');
  await controler('choisir un point');
  const toile = await page.locator('#carte-vol').boundingBox();
  const libre = await page.evaluate(([x, y, l, h]) => { // un endroit de la carte que rien ne couvre
    for (let b = y + 20; b < y + h; b += 25) for (let a = x + 20; a < x + l; a += 25) if (document.elementFromPoint(a, b)?.id === 'carte-vol') return [a, b];
    return null;
  }, [toile.x, toile.y, toile.width, toile.height]);
  await page.mouse.click(...libre);
  assert.match(await page.locator('#reponse').innerText(), /point choisi/);
  await faire('annuler');

  await faire('aller');
  await vu('dialog[open]');
  await photo('4-aller');
  await page.click('[data-vers="roquefeuille"]');
  assert.match(await page.locator('#reponse').innerText(), /Roquefeuille/);
  await faire('annuler');
  assert.match(await page.locator('#reponse').innerText(), /annulée/);
  await page.click('[data-terrain="roquefeuille"]');
  await vu('dialog[open]');
  await page.click('[data-vers="roquefeuille"]');
  await faire('altitude');
  await page.click('[data-alt="1500"]');
  await faire('cadrer');
  await page.waitForTimeout(300);
  const teintes = await page.evaluate(() => { // la carte est vraiment dessinée
    const c = document.querySelector('#carte-vol');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const vues = new Set();
    for (let i = 0; i < d.length; i += 4 * 997) vues.add(d[i + 3] === 255 ? `${d[i] >> 3},${d[i + 1] >> 3},${d[i + 2] >> 3}` : 'trou');
    return { nombre: vues.size, trou: vues.has('trou') };
  });
  assert.ok(teintes.nombre > 20 && !teintes.trou, `carte mal dessinée : ${JSON.stringify(teintes)}`);
  await photo('5-route');
  await page.click('[data-temps="60"]');
  await volerJusqua('[data-do="ravitailler"]');
  if (await page.locator('[data-do="lu"]').isVisible()) await faire('lu');
  await controler('escale');
  await photo('6-escale');
  await faire('ravitailler');
  await faire('repartir');
  await page.click('[data-repartir="sableval"]');
  await page.click('[data-temps="60"]');
  await volerJusqua('#arrivee:not([hidden]) [data-piste]');
  await controler('arrivée');
  await photo('6-arrivee');
  await page.click('[data-piste="27"]');
  await volerJusqua('#arrivee:not([hidden]) [data-do="remise_de_gaz"]');
  await controler('finale');
  await photo('6-finale');
  await faire('continuer');
  await volerJusqua('.debrief');
  assert.match(await page.locator('h1').innerText(), /Posé à Sableval/);
  await page.waitForTimeout(300);
  await controler('débriefing');
  await photo('7-debriefing');
  await page.screenshot({ path: `${dossier}/v2-${format}-8-debriefing-entier.png`, fullPage: true });
  await page.locator('#relire').fill('20');
  await faire('rejouer');
  await vu('.vol');
  await page.click('[data-do="plus"]');
  await page.click('dialog [data-aller-a="voler"]');
  await vu('[data-aller-a="vol"]');
  for (const r of ['debriefings', 'decisions', 'moi', 'aide']) {
    await page.click(`.barre a[href="#${r}"]`);
    await vu(`#appli[data-ecran="${r}"] h1`);
    await controler(r);
    await photo(`9-${r}`);
  }
  // Trop lourd : on ne part pas, et l'écran dit de combien
  await page.evaluate(() => { location.hash = 'preparer/passagers-presses'; });
  await vu('#appli[data-ecran="preparer"] #litres');
  await page.locator('#litres').fill('75');
  await faire('partir');
  assert.match(await page.locator('#refus').innerText(), /9.kg de plus/);
  await controler('refus');
  await photo('11-refus');
  await page.locator('#litres').fill('60');
  assert.ok(await page.locator('#refus').isHidden());
  await page.click('.preparer [data-aller-a="voler"]'); // en paysage, la barre laisse sa place à « Partir »
  // Retarder : ce qui arrive pendant l'attente se lit avant de partir
  await page.evaluate(() => { location.hash = 'preparer/deux-portes-fermees'; });
  await vu('#appli[data-ecran="preparer"] #litres');
  for (let i = 0; i < 4; i++) await faire('retarder');
  assert.match(await page.locator('#refus').innerText(), /fermée/);
  await faire('partir');
  await vu('.vol');
  await page.evaluate(() => { location.hash = 'voler'; });
  // Filtre par facteur, puis vol libre : la mission fabriquée survit à un rechargement
  await vu('[data-filtre="orage"]');
  await page.click('[data-filtre="orage"]');
  assert.ok(await page.locator('[data-facteurs]:visible').count() < await page.locator('[data-facteurs]').count(), 'le filtre cache des vols');
  await page.click('[data-aller-a="libre"]');
  await vu('#form-libre');
  await page.check('[value="vent"]');
  await controler('vol libre');
  await photo('10-libre');
  await page.click('#form-libre .principal');
  await vu('#litres');
  await faire('partir');
  await vu('.vol');
  await page.reload();
  await vu('.vol [data-do="aller"]');
  await page.evaluate(() => { location.hash = 'voler'; });
  await vu('[data-aller-a="vol"]');
  // La fluidité se mesure à part, sans horloge accélérée : tests/fluidite.mjs
  await page.click('[data-aller-a="vol"]');
  await vu('.vol [data-do="aller"]');
  console.log(`OK ${nom} ${format}`);
}
const choisis = Object.entries(FORMATS).filter(([f]) => !process.env.FORMAT || f === process.env.FORMAT);
// Deux formats à la fois : au-delà, la machine de test ne suit plus.
const file = [...choisis];
await Promise.all([0, 1].map(async () => { while (file.length) { const [format, options] = file.shift(); await jouer(format, options).catch((e) => erreurs.push(`${format} : ${e.stack}`)); } }));
if (existsSync(new URL('apercu.html', SITE))) await isole().catch((e) => erreurs.push(`page isolée : ${e.message}`));
await navigateur.close();
serveur.close();
for (const e of erreurs) console.error(`ERREUR ${e}`);
process.exitCode = erreurs.length ? 1 : 0;
