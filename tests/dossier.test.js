import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { valider } from '../src/vol/valider.js';

const base = JSON.parse(readFileSync(new URL('../missions/vent-de-face.json', import.meta.url)));
const avec = (f) => { const m = structuredClone(base); f(m, m.monde.terrains[0]); return valider(m); };
const NOTAM = { id: 'A0123/26', code_q: 'QMRLC', portee: 'A', lieu: base.destination, de_min: -60, a_min: 240, texte: 'RWY CLSD', decode: 'La piste est fermée.' };
const complet = (m, t) => {
  m.region = 'XFIR';
  m.prevision.couches = [{ t_min: 0, zone: [[0, 0], [20, 0], [20, 20]], base_ft: 2000, sommet_ft: 5000, quantite: 'BKN' }];
  m.points = [{ id: 'pont', nom: 'Pont', x: 10, y: 10 }];
  m.notams = [structuredClone(NOTAM), { ...NOTAM, id: 'A0124/26', lieu: 'region', a_min: null, x: 10, y: 10, rayon_nm: 5, bas: 0, haut: 3000 }];
  Object.assign(m.avion, { masse_vide_kg: 600, masse_max_kg: 1000 });
  m.charge = { max_kg: 300, passagers: [{ nom: 'Toi', kg: 75 }], bagages_kg: 10, bagages_max_kg: 40 };
  Object.assign(t, { code: 'XABC', circuit: { cote: 'gauche', hauteur_ft: 1000 }, consignes: ['Évite le village.'] });
  t.observations = [{ t_min: 0, vent: { dir: 90, kt: 8 }, visi_m: 8000, plafond_ft: 1850, temp_c: 12, rosee_c: 9, qnh: 1013, couches: [{ quantite: 'FEW', base_ft: 1200 }, { quantite: 'BKN', base_ft: 1800 }] }];
};

test('dossier : une mission complète passe, une ancienne aussi', () => {
  assert.deepEqual(valider(base), []);
  assert.deepEqual(avec(complet), []);
});

test('dossier : chaque erreur est signalée', () => {
  const o = (t) => t.observations[0];
  const cas = [
    [(m, t) => { t.code = 'LFBZ'; }, /réels interdits|code/],
    [(m, t) => { m.monde.terrains[1].code = t.code; }, /code/],
    [(m, t) => { t.circuit.cote = 'nord'; }, /circuit/],
    [(m, t) => { o(t).couches[1].base_ft = 2500; }, /plafond_ft/],
    [(m, t) => { o(t).plafond_ft = null; }, /plafond_ft/],
    [(m, t) => { o(t).couches.reverse(); }, /de bas en haut/],
    [(m, t) => { o(t).rosee_c = 15; }, /rosee_c/],
    [(m, t) => { delete o(t).temp_c; }, /temp_c/],
    [(m, t) => { o(t).qnh = 29.92; }, /qnh/],
    [(m, t) => { o(t).temps = 'FG'; }, /FG/],
    [(m) => { m.notams[0].id = 'A0124/26'; }, /doublon/],
    [(m) => { m.notams[0].lieu = 'ailleurs'; }, /lieu/],
    [(m) => { m.notams[0].a_min = -90; }, /a_min/],
    [(m) => { m.notams[0].code_q = 'MRLC'; }, /code_q/],
    [(m) => { delete m.notams[1].rayon_nm; }, /rayon_nm/],
    [(m) => { m.points[0].id = m.depart; }, /points/],
    [(m) => { m.prevision.couches[0].sommet_ft = 1000; }, /couches/],
    [(m) => { delete m.avion.masse_max_kg; }, /masse/],
    [(m) => { m.charge.bagages_kg = 90; }, /bagages/],
    [(m) => { m.carburant.densite_kg_l = 7; }, /densite/],
  ];
  for (const [f, attendu] of cas) {
    const erreurs = avec((m, t) => { complet(m, t); f(m, t); });
    assert.match(erreurs.join('\n'), attendu, String(f));
  }
});
