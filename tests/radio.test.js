import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { agir, avancer, demarrer, pisteFace, rejouer } from '../src/vol/moteur.js';
import { echange } from '../src/vol/radio.js';
import { analyser } from '../src/vol/analyse.js';
import { choixDe, prevueA } from '../src/vol/preparation.js';

const lire = (id) => JSON.parse(readFileSync(new URL(`../missions/${id}.json`, import.meta.url)));
const TOUTES = readdirSync(new URL('../missions/', import.meta.url)).filter((f) => f !== 'index.json').map((f) => lire(f.replace('.json', '')));
const m = lire('vent-de-face');
const partir = { s: 0, type: 'partir', carburant_l: 75 };
const enRoute = (mission = m, s = 1500) => rejouer(mission, [partir], s);
const dire = (e, action, mission = m) => { const x = agir(e, mission, { type: 'radio', ...action }); return [x, echange(mission, x, x.messages.at(-1))]; };
const muet = (e) => ({ ...e, pannes: ['radio'] });

test('radio : chaque mission, chaque objet, sans trou', () => {
  for (const mission of TOUTES) {
    const e = enRoute(mission, 900);
    for (const t of mission.monde.terrains) for (const objet of ['observation', 'piste']) {
      const [, r] = dire(e, { a: t.id, objet }, mission);
      assert.doesNotMatch(JSON.stringify(r), /undefined|NaN/, `${mission.id}, ${t.id}`);
      assert.equal(r.reponse === null, !t.observations?.length, 'un terrain muet ne répond pas');
    }
    for (const objet of ['difficulte', 'urgence']) for (const intentions of ['cible', 'cap', 'demi_tour', 'campagne']) {
      assert.doesNotMatch(JSON.stringify(dire(e, { a: 'info', objet, nature: 'meteo', intentions }, mission)[1]), /undefined|NaN/);
    }
  }
});

test('radio : phrases exactes', () => {
  const e = enRoute();
  const [x, obs] = dire(e, { a: 'sableval', objet: 'observation' });
  assert.match(obs.toi, /^Sableval, École 21, demande vent, visibilité et QNH\.$/);
  assert.match(obs.reponse, /^École 21, Sableval, observation de \d\d:\d\d : PISTE \d\d, VENT \d{3} degrés, \d+ nœuds.*visibilité .*QNH \d{4}\.$/);
  assert.deepEqual(x.observations.sableval, x.messages.at(-1).observation);
  assert.match(dire(e, { a: 'info', objet: 'position' })[1].toi, /^Information de vol, École 21, \d+ milles? .*, \d\d:\d\d, \d+ pieds, vers Sableval\.$/);
  const [u, may] = dire(e, { a: 'info', objet: 'urgence', nature: 'carburant', intentions: 'cible' });
  assert.match(may.toi, /^MAYDAY, MAYDAY, MAYDAY, CARBURANT, Information de vol, École 21, vers Sableval, .* pieds, cap \d{3}\.$/);
  assert.equal(may.reponse, 'École 21, MAYDAY reçu.');
  assert.ok(u.urgence);
  assert.match(dire(e, { a: 'info', objet: 'difficulte', nature: 'perdu', intentions: 'cap' })[1].toi, /^PAN PAN, .*je suis perdu, je garde ce cap, /);
  assert.ok(!dire(e, { a: 'info', objet: 'difficulte', nature: 'perdu' })[0].urgence);
});

test('radio : piste libre, bloquée ou fermée par NOTAM', () => {
  const e = enRoute();
  const piste = (etat, mission = m) => dire(etat, { a: 'sableval', objet: 'piste' }, mission)[1].reponse;
  assert.match(piste(e), /PAS DE TRAFIC CONNU PISTE/);
  assert.match(piste({ ...e, fermes: ['sableval'] }), /BLOQUÉE\. RAPPELEZ INTENTIONS\.$/);
  assert.match(piste(e, { ...m, notams: [{ id: 'X0001/26', code_q: 'QMRLC', lieu: 'sableval', de_min: 0, a_min: null }] }), /piste \d\d fermée\.$/);
});

test('radio en panne : le message part, rien d\'autre ne change', () => {
  const e = muet(enRoute());
  for (const action of [{ a: 'sableval', objet: 'observation' }, { a: 'info', objet: 'urgence', nature: 'moteur' }]) {
    const [x, r] = dire(e, action);
    assert.ok(r.toi);
    assert.equal(r.reponse, null);
    assert.deepEqual([x.urgence, x.observations], [false, e.observations]);
  }
});

test('MAYDAY CARBURANT et réserve entamée : l\'analyse a les deux minutes', () => {
  const journal = [{ ...partir, carburant_l: 45 }, { s: 3600, type: 'radio', a: 'info', objet: 'urgence', nature: 'carburant', intentions: 'cible' }];
  const b = analyser(m, journal, 4500);
  assert.equal(b.carburant.mayday_s, 3600);
  assert.equal(b.urgence.declaree_s, 3600);
  assert.ok(b.carburant.reserve_s > 0 && b.points.find((p) => p.s === b.carburant.reserve_s).autonomie_min < m.carburant.reserve_min);
});

test('pointage : une fois par point, et l\'heure prévue tombe juste au départ', () => {
  const vere = m.points.find((p) => p.id === 'vere');
  let e = enRoute(m, 0);
  while (!agir(e, m, { type: 'pointer' }).pointages.length) e = avancer(e, m, 30);
  e = agir(e, m, { type: 'pointer' });
  assert.equal(e.pointages[0].id, 'vere');
  assert.equal(agir(e, m, { type: 'pointer' }).messages.at(-1).type, 'refus');
  const prevue = prevueA(m, { ...choixDe(m), litres: 75 }, vere);
  assert.ok(prevue < e.s && prevue > e.s - 1200, 'le vent réel est plus fort que prévu : on passe après l\'heure');
});

test('point choisi sur la carte : on y passe, puis on continue ; sans cible, on y tourne', () => {
  const jusqu = (x) => { while (x.phase === 'vol' && x.point) x = avancer(x, m, 30); return x; };
  const e = enRoute();
  const avec = jusqu(agir(e, m, { type: 'aller', x: e.x - 5, y: e.y + 8 }));
  assert.deepEqual([avec.phase, avec.cible], ['vol', 'sableval']);
  const libre = agir(e, m, { type: 'cap', cap: 90 });
  const sans = jusqu(agir(libre, m, { type: 'aller', x: e.x + 5, y: e.y }));
  assert.equal(sans.phase, 'attente');
  assert.equal(agir(sans, m, { type: 'reprendre' }).phase, 'vol');
  assert.equal(agir(e, m, { type: 'aller', x: -5, y: 3 }).messages.at(-1).type, 'refus');
});

test('arrivée : la piste choisie compte, sans choix rien ne change', () => {
  let e = enRoute(m, 0);
  while (e.phase !== 'approche') e = avancer(e, m, 60);
  const lieu = m.monde.terrains.find((t) => t.id === 'sableval');
  const fort = { ...m, monde: { ...m.monde, terrains: m.monde.terrains.map((t) => ({ ...t, observations: [{ t_min: -60, vent: { dir: 270, kt: 25 }, visi_m: 10000, plafond_ft: null }], piste: { ...t.piste, long_m: 800, qfu: '09/27' } })) } };
  const fin = (qfu) => { let x = qfu ? agir(e, fort, { type: 'piste', qfu }) : e; while (x.phase !== 'fini') x = avancer(x, fort, 60); return x.fin.code; };
  assert.equal(pisteFace({ piste: { qfu: '09/27' } }, { dir: 270, kt: 25 }), '27');
  assert.deepEqual([fin(null), fin('27'), fin('09')], ['arrivee', 'arrivee', 'sortie_de_piste']);
  assert.ok(lieu);
  const remis = agir(e, m, { type: 'remise_de_gaz' });
  assert.equal(remis.phase, 'attente');
  let x = agir(remis, m, { type: 'reprendre' });
  while (x.phase === 'vol') x = avancer(x, m, 10);
  assert.equal(x.phase, 'approche');
  assert.equal(agir(e, m, { type: 'piste', qfu: '14' }).messages.at(-1).type, 'refus');
});
