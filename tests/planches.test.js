import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { barbules, carteTemps, circuit, couchesA, dansZone, festons, planTerrain, sensPiste } from '../src/vol/planches.js';

const mission = (id) => JSON.parse(readFileSync(new URL(`../missions/${id}.json`, import.meta.url), 'utf8'));
const { missions = [] } = { missions: JSON.parse(readFileSync(new URL('../missions/index.json', import.meta.url), 'utf8')) };
const ids = (Array.isArray(missions) ? missions : missions.missions).map((m) => m.id ?? m);
const couche = (plus) => ({ t_min: 0, zone: [[30, 20], [60, 20], [60, 50], [30, 50]], base_ft: 2500, sommet_ft: 6000, quantite: 'BKN', ...plus });

test('piste : les deux sens, même quand un seul est écrit', () => {
  assert.deepEqual(sensPiste('09/27').map((s) => [s.nom, s.cap]), [['09', 90], ['27', 270]]);
  assert.deepEqual(sensPiste('36').map((s) => s.nom), ['36', '18']);
  assert.deepEqual(sensPiste('01').map((s) => s.nom), ['01', '19']);
});

test('circuit : à gauche ou à droite dans le sens du décollage', () => {
  assert.ok(circuit(50, 'gauche')[2][1] < 0);
  assert.ok(circuit(50, 'droite')[2][1] > 0);
});

test('plan : fictif, texte échappé, rien d’inventé sans circuit', () => {
  const t = { nom: '<b>', piste: { long_m: 900, revetement: 'herbe', qfu: '08/26' } };
  const svg = planTerrain(t);
  assert.ok(svg.includes('Terrain fictif') && svg.includes('>08<') && svg.includes('>26<') && !svg.includes('<b>') && !svg.includes('Circuit'));
  assert.match(planTerrain({ ...t, circuit: { cote: 'droite', hauteur_ft: 1000 } }), /Circuit à droite/);
});

test('barbules : 5, 10 et 50 kt', () => {
  const compte = (kt) => { const b = barbules(kt); return [b.triangles.split('z').length - 1, b.traits.split('l11').length - 1, b.traits.split('l6').length - 1]; };
  assert.deepEqual([compte(2), compte(5), compte(14), compte(25), compte(65)], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 2, 1], [1, 1, 1]]);
});

test('festons : bombés vers l’extérieur dans les deux sens de tracé', () => {
  const carre = [[0, 0], [22, 0], [22, 22], [0, 22]];
  assert.match(festons(carre), / 0 0 1 /);
  assert.match(festons([...carre].reverse()), / 0 0 0 /);
});

test('carte du temps : une seule heure à la fois, jamais le vrai monde', () => {
  const m = mission('vent-de-face');
  delete m.prevision.couches;
  assert.equal(carteTemps(m), '');
  m.prevision.couches = [couche(), couche({ t_min: 60, quantite: 'OVC', temps: 'RA' })];
  assert.deepEqual([0, 59, 60].map((t) => couchesA(m, t).map((c) => c.quantite).join()), ['BKN', 'BKN', 'OVC']);
  const avant = carteTemps(m, 60);
  m.monde.vent = [{ t_min: 0, dir: 90, kt: 60 }];
  m.monde.masses = [{ type: 'orage', x: 50, y: 40, rayon_nm: 20 }];
  assert.equal(carteTemps(m, 60), avant);
  assert.ok(avant.includes('fictive') && avant.includes('11\u00a0h\u00a000') && avant.includes('270°'));
  m.prevision.couches = [];
  assert.match(carteTemps(m), /Aucune couche/);
});

test('toutes les missions : aucun nombre impossible dans les dessins', () => {
  assert.ok(ids.length > 0);
  for (const id of ids) {
    const m = mission(id);
    m.prevision.couches = [couche()];
    for (const d of [carteTemps(m), ...m.monde.terrains.map((t) => planTerrain({ ...t, circuit: { cote: 'gauche', hauteur_ft: 1000 } }))]) assert.doesNotMatch(d, /NaN|undefined|Infinity/, id);
  }
});

test('zone : dedans, dehors', () => {
  const l = [[0, 0], [20, 0], [20, 10], [10, 10], [10, 20], [0, 20]];
  assert.deepEqual([[5, 15], [15, 15], [15, 5], [-1, 5]].map((p) => dansZone(p, l)), [true, false, true, false]);
});
