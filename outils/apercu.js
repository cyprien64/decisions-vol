// Tout le site en un seul fichier HTML, sans aucune requête réseau : pour l'essayer avant de publier.
// Usage : npm i --no-save esbuild@0.28.2 && node outils/apercu.js [fichier de sortie]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { buildSync } = createRequire(import.meta.url)('esbuild');
const RACINE = new URL('../', import.meta.url);
const lire = (f) => readFileSync(new URL(f, RACINE), 'utf8');
const sortie = process.argv[2] ?? 'apercu.html';

const fichiers = Object.fromEntries(readdirSync(new URL('missions/', RACINE)).map((f) => [`missions/${f}`, JSON.parse(lire(`missions/${f}`))]));
fichiers['scenarios/index.json'] = JSON.parse(lire('scenarios/index.json'));
const css = (lire('v2.css') + lire('dossier.css')).replace('fonts/hanken-grotesk.woff2', `data:font/woff2;base64,${readFileSync(new URL('fonts/hanken-grotesk.woff2', RACINE)).toString('base64')}`);
const js = buildSync({ entryPoints: [new URL('src/vol/app.js', RACINE).pathname], bundle: true, format: 'esm', target: 'safari16.4', minifySyntax: true, minifyWhitespace: true, charset: 'utf8', write: false })
  .outputFiles[0].text.replaceAll('icones.svg#', '#');
const dansScript = (t) => t.replaceAll('</', '<\\/'); // une balise fermante couperait le script
const sprite = lire('icones.svg').replace(/<\?xml[^>]*>/, '').replace('<svg', '<svg style="position:absolute;width:0;height:0" aria-hidden="true"');

const page = lire('index.html')
  .replace(/<link rel="(manifest|icon|apple-touch-icon|preload)"[^>]*>\n/g, '')
  .replace('<link rel="stylesheet" href="v2.css">', () => `<style>${css}</style>`)
  .replace('<body>', () => `<body>\n${sprite}`)
  .replace('<script type="module" src="src/vol/app.js"></script>', () => `<script>globalThis.FICHIERS=${dansScript(JSON.stringify(fichiers))}</script>\n<script type="module">${dansScript(js)}</script>`);
const reste = page.match(/(?:src|href)="(?!#|https:|data:)[^"$]*\.(?:js|css|json|svg|png|woff2|webmanifest)[^"]*"/g);
if (reste) throw new Error(`fichiers non intégrés : ${reste.join(', ')}`);
writeFileSync(sortie, page);
console.log(`OK : ${sortie}, ${(page.length / 1024).toFixed(0)} Ko`);
