import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { valider } from '../src/vol/valider.js';
import { agir, avancer, demarrer } from '../src/vol/moteur.js';
import { analyser } from '../src/vol/analyse.js';
import { actionPartir, choixDe, choixDuVol, masse, prevueA, prevoir } from '../src/vol/preparation.js';
import { debriefer } from '../src/vol/debriefing.js';
import { AVIONS, avecAvion, blocs, imprevus, missionJouee, resumeVariantes } from '../src/vol/variantes.js';

const dossier = new URL('../missions/', import.meta.url);
const TOUTES = readdirSync(dossier).filter((f) => f !== 'index.json').map((f) => JSON.parse(readFileSync(new URL(f, dossier))));

test('chaque mission avec chaque avion : valide, dans la masse, départ possible', () => {
  for (const base of TOUTES) for (const { id } of AVIONS) {
    const m = avecAvion(base, id);
    assert.deepEqual(valider(m), [], `${base.id}, ${id}`);
    const c = { ...choixDe(m), avion: id };
    const bilan = masse(m, c);
    assert.ok(!bilan || bilan.total_kg <= bilan.max_kg, `${base.id}, ${id} : ${bilan?.total_kg} kg`);
    assert.equal(agir(demarrer(m), m, actionPartir(m, c)).phase, 'vol', `${base.id}, ${id}`);
    assert.doesNotMatch(blocs(m, c) + JSON.stringify(prevoir(m, c)), /undefined|NaN/);
  }
  assert.equal(avecAvion(TOUTES[0], 'ecole'), TOUTES[0]);
  assert.equal(avecAvion(TOUTES[0], 'inconnu'), TOUTES[0]);
});

test('imprévus : même graine, même vol ; sinon ils changent', () => {
  const vus = new Set();
  for (const m of TOUTES) for (let graine = 0; graine < 40; graine += 1) {
    const partir = { s: 1800, type: 'partir', imprevus: 2, graine, passagers: [0, 1] };
    const liste = imprevus(m, partir);
    assert.deepEqual(liste, imprevus(m, partir));
    assert.deepEqual(valider({ ...m, evenements: [...(m.evenements ?? []), ...liste] }), [], `${m.id}, ${graine}`);
    for (const x of liste) { vus.add(x.id); assert.ok(x.quand[0][2] > 30, 'après le décollage'); }
    for (const x of liste) if (x.effet?.fermer) assert.ok(!m.evenements.some((ev) => ev.effet?.fermer));
  }
  assert.equal(vus.size, 9);
  const m = TOUTES[0];
  assert.deepEqual(imprevus(m, { s: 0, type: 'partir' }), []);
  assert.deepEqual(imprevus(m, { s: 0, type: 'partir', imprevus: 99, graine: 'x' }), []);
  assert.equal(missionJouee(m, [{ s: 0, type: 'partir' }]), m, 'un ancien vol ne change pas');
  if (m.charge) assert.ok(!Array.from({ length: 40 }, (_, graine) => imprevus(m, { s: 0, imprevus: 2, graine, passagers: [0] })).flat().some((x) => x.type === 'passager'), 'seul à bord : aucun passager ne parle');
});

test('un vol avec avion et imprévus va au bout, et se débriefe sans trou', () => {
  let arrives = 0;
  TOUTES.forEach((base, i) => {
    const choix = { ...choixDe(base), avion: AVIONS[i % 3].id, imprevus: 2, graine: i * 7 };
    const action = actionPartir(base, choix);
    const m = missionJouee(base, [{ ...action, s: 0 }]);
    let e = agir(demarrer(m), m, action);
    while (!e.fin && e.phase !== 'sol' && e.s < 8 * 3600) e = avancer(e, m, 60);
    if (!e.fin) e = agir(e, m, { type: 'renoncer' });
    if (!e.fin) return;
    const rejoue = missionJouee(base, e.journal);
    const b = analyser(rejoue, e.journal, e.s, { reserve_min: 45 });
    assert.deepEqual(b.fin, e.fin, base.id);
    const variantes = resumeVariantes(rejoue, e.journal, b.messages);
    assert.ok(variantes.length >= 1);
    const t = debriefer({ mission: rejoue, b, hA: () => '10:00', nomDe: (id) => id ?? '', reserve_min: 30, limite_min: 45, journal: e.journal, prevue: (p) => (prevueA(rejoue, choixDuVol(rejoue, e.journal), p), '10:00'), variantes });
    assert.doesNotMatch(t, /undefined|NaN|\bnull\b/, base.id);
    arrives += 1;
  });
  assert.ok(arrives >= 10, `${arrives} vols finis`);
});
