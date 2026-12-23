// Contrôle les scénarios publiés et le poids de démarrage. Usage : node tests/verifier.js [--brouillon]
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { valider } from '../src/valider.js';

const RACINE = new URL('../', import.meta.url);
const BUDGET_KO = 60; // code, styles et page compressés, hors images et scénarios
const lire = (f) => readFileSync(new URL(f, RACINE));
let echec = false;
const rater = (m) => { echec = true; console.error(`ÉCHEC : ${m}`); };

const fichiers = readdirSync(new URL('scenarios/', RACINE)).filter((f) => f.endsWith('.json') && f !== 'index.json');
for (const f of fichiers) {
  let s;
  try { s = JSON.parse(lire(`scenarios/${f}`)); } catch (e) { rater(`${f} : JSON illisible (${e.message})`); continue; }
  const { erreurs, stats } = valider(s, { publication: !process.argv.includes('--brouillon') });
  if (s?.id !== f.replace('.json', '')) erreurs.push('l\'id doit être le nom du fichier');
  erreurs.forEach((e) => rater(`${f} : ${e}`));
  if (!erreurs.length) console.log(`OK : ${f}, ${stats.etats} situations, ${stats.fins.length} fins`);
}
if (existsSync(new URL('scenarios/index.json', RACINE))) {
  const ids = JSON.parse(lire('scenarios/index.json')).map((x) => x.id).sort();
  const attendus = fichiers.map((f) => f.replace('.json', '')).sort();
  if (JSON.stringify(ids) !== JSON.stringify(attendus)) rater('scenarios/index.json ne correspond pas aux fichiers');
} else if (fichiers.length) rater('scenarios/index.json manquant');

// Poids au démarrage de chaque page : la page, sa feuille de style et tous les modules qu'elle charge.
function modules(f, vus = new Set()) {
  if (vus.has(f)) return vus;
  vus.add(f);
  for (const [, suite] of String(lire(f)).matchAll(/from '(\.[^']+)'/g)) modules(new URL(suite, new URL(f, 'http://x/')).pathname.slice(1), vus);
  return vus;
}
for (const [page, style, entree] of [['index.html', 'v2.css', 'src/vol/app.js'], ['decisions.html', 'style.css', 'src/app.js']]) {
  const ko = [page, style, ...modules(entree)].reduce((t, f) => t + gzipSync(lire(f)).length, 0) / 1024;
  if (ko > BUDGET_KO) rater(`${page} : démarrage ${ko.toFixed(1)} Ko > budget ${BUDGET_KO} Ko`);
  else console.log(`OK : ${page}, démarrage ${ko.toFixed(1)} Ko compressés (budget ${BUDGET_KO} Ko)`);
}
// Le menu des missions ne propose que ce qui existe, avec le même titre.
for (const m of JSON.parse(lire('missions/index.json'))) {
  const fiche = JSON.parse(lire(`missions/${m.id}.json`));
  if (fiche.titre !== m.titre || String(fiche.facteurs) !== String(m.facteurs)) rater(`missions/index.json : titre ou facteurs différents pour ${m.id}`);
}
process.exitCode = echec ? 1 : 0;
