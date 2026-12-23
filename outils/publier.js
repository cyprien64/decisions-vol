// Prépare le dossier publié : copie le site et remplit la version et la liste de fichiers de sw.js.
// Usage : node outils/publier.js [dossier de sortie]
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const SORTIE = process.argv[2] ?? join(RACINE, '_site');
const SITE = ['index.html', 'decisions.html', 'style.css', 'v2.css', 'dossier.css', 'app.webmanifest', 'sw.js', 'src', 'scenarios', 'missions', 'icons', 'fonts', 'scenes', 'icones.svg'];

if (!existsSync(join(RACINE, 'index.html'))) throw new Error('index.html manquant : rien à publier');
rmSync(SORTIE, { recursive: true, force: true });
mkdirSync(SORTIE, { recursive: true });
for (const f of SITE) if (existsSync(join(RACINE, f))) cpSync(join(RACINE, f), join(SORTIE, f), { recursive: true });

const fichiers = readdirSync(SORTIE, { recursive: true }).map((f) => f.replaceAll('\\', '/'))
  .filter((f) => statSync(join(SORTIE, f)).isFile() && f !== 'sw.js' && !f.split('/').some((p) => p.startsWith('.'))).sort();
const empreinte = createHash('sha256').update(readFileSync(join(SORTIE, 'sw.js')));
for (const f of fichiers) empreinte.update(f).update(readFileSync(join(SORTIE, f)));
const version = empreinte.digest('hex').slice(0, 12);

const sw = readFileSync(join(SORTIE, 'sw.js'), 'utf8')
  .replace("const VERSION = 'local';", `const VERSION = '${version}';`)
  .replace('const FICHIERS = [];', `const FICHIERS = ${JSON.stringify(['./', ...fichiers])};`);
if (!sw.includes(version) || sw.includes('const FICHIERS = [];')) throw new Error('sw.js : version ou liste de fichiers non remplie');
writeFileSync(join(SORTIE, 'sw.js'), sw);
console.log(`OK : ${fichiers.length} fichiers, version ${version}`);
