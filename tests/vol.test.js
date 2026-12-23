import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { meteoA, solA, tenirRoute, ventA, vitesseSol } from '../src/vol/monde.js';
import { REGLES, actionsPossibles, agir, avancer, demarrer, estimer, rejouer } from '../src/vol/moteur.js';
import { choixDe, prevoir } from '../src/vol/preparation.js';
import { accessible, analyser, versTerrain } from '../src/vol/analyse.js';
import { metar, taf } from '../src/vol/bulletin.js';

const vent = JSON.parse(readFileSync(new URL('../missions/vent-de-face.json', import.meta.url)));
const proche = (a, b, tolerance) => assert.ok(Math.abs(a - b) <= tolerance, `${a} au lieu de ${b} (± ${tolerance})`);

// Petit monde vide : A en (10, 50), B 60 NM à l'est, C au nord de la route.
const terrain = (id, x, y, plus = {}) => ({ id, nom: id.toUpperCase(), x, y, alt_ft: 0, piste: { long_m: 900 }, services: ['carburant'], ...plus });
const petite = (monde = {}, plus = {}) => ({
  format: 1, id: 'test', titre: 'T', theme: 'T', resume: 'T', briefing: 'T', lecons: ['T'], heure: '10:00', altitude_ft: 2500,
  depart: 'a', destination: 'b', avion: { fictif: true, tas_kt: 120, conso_l_h: 30 }, carburant: { defaut_l: 60, max_l: 90, reserve_min: 30 },
  prevision: { texte: 'T', vent: [{ t_min: 0, dir: 0, kt: 0 }], ciel: { plafond_ft: null, visi_m: 10000 } },
  monde: {
    largeur_nm: 100, hauteur_nm: 100, terrains: [terrain('a', 10, 50), terrain('b', 70, 50), terrain('c', 40, 60)],
    vent: [{ t_min: 0, dir: 0, kt: 0 }], ciel: { plafond_ft: null, visi_m: 10000 }, ...monde,
  },
  ...plus,
});
const partir = { s: 0, type: 'partir' };
const jusquAuBout = (m, journal = [partir]) => rejouer(m, journal, 50000);

test('triangle des vitesses', () => {
  proche(tenirRoute(270, 100, ventA({ vent: [{ t_min: 0, dir: 270, kt: 30 }] }, 0)).vsol_kt, 70, 1e-9);
  const w = ventA({ vent: [{ t_min: 0, dir: 0, kt: 30 }] }, 0);
  const r = tenirRoute(90, 100, w);
  proche(r.cap, 90 - 17.46, 0.01); // vent du nord : on corrige à gauche
  const v = vitesseSol(r.cap, 100, w);
  proche(v.y, 0, 1e-9);
  proche(v.kt, r.vsol_kt, 1e-9);
  assert.equal(tenirRoute(90, 20, w), null);
});

test('sans vent : 60 NM à 120 kt, 30 min de vol, carburant exact', () => {
  const m = petite();
  const e = jusquAuBout(m);
  assert.equal(e.fin.code, 'arrivee');
  proche(e.s / 60, REGLES.depart_min + 30 + REGLES.circuit_min, 0.5);
  proche(e.carburant_l, 60 - 1.5 - 15 - (22.5 * REGLES.circuit_min) / 60, 0.3);
});

test('même vol quel que soit le découpage du temps', () => {
  const vol = (morceau) => {
    let e = agir(demarrer(vent), vent, partir);
    while (e.s < 4000) e = avancer(e, vent, Math.min(morceau, 4000 - e.s));
    return e;
  };
  assert.deepEqual(vol(1), vol(997));
});

test('mission du vent : trois décisions, trois vols', () => {
  const direct = jusquAuBout(vent);
  assert.equal(direct.fin.code, 'arrivee');
  proche(direct.autonomie_min, 12, 1);
  proche(rejouer(vent, [partir], 1800).alt_ft, 2500, 1);
  const plein = analyser(vent, [{ ...partir, carburant_l: 75 }], 50000);
  assert.equal(plein.marge, 'conservee');
  const escale = [partir, { s: 3000, type: 'aller', terrain: 'roquefeuille' }];
  assert.equal(jusquAuBout(vent, escale).au_sol, 'roquefeuille');
  const pose = rejouer(vent, escale, 50000).messages.find((x) => x.code === 'pose').s;
  const suite = analyser(vent, [...escale, { s: pose, type: 'ravitailler' }, { s: pose + 1200, type: 'partir' }], 50000);
  assert.equal(suite.fin.code, 'arrivee');
  assert.equal(suite.marge, 'conservee');
});

test('débriefing : dernière occasion, réel et connu, décision séparée du résultat', () => {
  const a = analyser(vent, [partir], 50000, { reserve_min: 45 });
  assert.equal(a.fin.issue, 'bonne');
  assert.equal(a.marge, 'perdue');
  assert.equal(a.chance, true);
  const sableval = a.terrains.find((t) => t.id === 'sableval');
  assert.equal(sableval.reel.s, null); // jamais possible avec la réserve
  assert.ok(sableval.su.s > 0); // mais le pilote pouvait encore y croire
  assert.equal(a.moment_cle.alternative.terrain, 'ormes');
  // La promesse se vérifie en jouant : partir à cette minute laisse bien la réserve, une minute plus tard non.
  const s = a.terrains.find((t) => t.id === 'ormes').reel.s;
  const essai = (quand) => jusquAuBout(vent, [partir, { s: quand, type: 'aller', terrain: 'ormes' }]).autonomie_min;
  assert.ok(essai(s) >= 29.5, essai(s));
  assert.ok(essai(s + 120) < 30, essai(s + 120));
  assert.ok(a.limites[0].franchie_s > 0);
});

test('nuage : message, demi-tour possible, puis perte de contrôle si rien n\'est fait', () => {
  const m = petite({ masses: [{ type: 'plafond', x: 50, y: 50, rayon_nm: 25, plafond_ft: 800 }] });
  const e = jusquAuBout(m);
  assert.equal(e.fin.code, 'perte_de_controle');
  const entree = e.messages.find((x) => x.code === 'nuage');
  assert.equal(entree.pause, true);
  const retour = jusquAuBout(m, [partir, { s: entree.s, type: 'aller', terrain: 'a' }]);
  assert.equal(retour.au_sol, 'a');
  assert.equal(analyser(m, [partir], 50000).marge, 'perdue');
});

test('relief, orage, panne sèche et nuit', () => {
  const relief = petite({ relief: [{ x: 40, y: 50, rayon_nm: 10, sommet_ft: 4000 }] });
  const r = jusquAuBout(relief);
  assert.equal(r.fin.code, 'relief');
  assert.ok(r.messages.some((x) => x.code === 'bas'));
  assert.equal(jusquAuBout(petite({ masses: [{ type: 'orage', x: 45, y: 50, rayon_nm: 15, visi_m: 3000 }] })).fin.code, 'orage');
  const panne = jusquAuBout(petite(), [{ ...partir, carburant_l: 10 }]);
  assert.deepEqual([panne.fin.code, panne.fin.issue], ['panne_seche', 'mitigee']);
  const nuit = petite({ coucher_min: 5, nuit_min: 15 });
  assert.notEqual(jusquAuBout(nuit).fin.code, 'arrivee');
  nuit.monde.terrains[1].eclaire = true;
  assert.equal(jusquAuBout(nuit).fin.code, 'arrivee');
});

test('masses : elles se déplacent et montent en puissance', () => {
  const monde = petite({ masses: [{ type: 'visi', x: 0, y: 50, rayon_nm: 10, dx: 60, dy: 0, debut_min: 10, visi_m: 2000 }] }).monde;
  assert.equal(meteoA(monde, { x: 5, y: 50 }, 5).visi_m, 10000);
  proche(meteoA(monde, { x: 50, y: 50 }, 50).visi_m, 2000, 1);
  assert.equal(meteoA(monde, { x: 5, y: 50 }, 50).visi_m, 10000);
});

test('le sol rejoint l\'altitude du terrain', () => {
  const monde = petite({ relief: [{ x: 10, y: 50, rayon_nm: 20, sommet_ft: 3000 }] }).monde;
  assert.equal(solA(monde, { x: 10, y: 50 }), 0);
  assert.ok(solA(monde, { x: 14, y: 50 }) > 2000);
});

test('terrain fermé en route : attente, refus de se poser, déroutement', () => {
  const m = petite({}, { evenements: [{ id: 'piste', quand: [['distance:b', '<', 10]], texte: 'Piste bloquée.', effet: { fermer: 'b' } }] });
  let e = rejouer(m, [partir], 3600);
  assert.equal(e.phase, 'attente');
  e = agir(e, m, { type: 'se_poser' });
  assert.equal(e.messages.at(-1).type, 'refus');
  e = agir(e, m, { type: 'aller', terrain: 'c' });
  while (e.phase !== 'sol') e = avancer(e, m, 600);
  assert.equal(e.au_sol, 'c');
  assert.equal(agir(e, m, { type: 'renoncer' }).fin.code, 'deroute');
});

test('bord de carte : prévenu, puis demi-tour imposé', () => {
  const m = petite();
  const e = rejouer(m, [partir, { s: 300, type: 'cap', cap: 180 }], 3600);
  assert.ok(e.messages.some((x) => x.code === 'bord'));
  assert.ok(e.messages.some((x) => x.code === 'hors_carte'));
  assert.ok(e.y > -1);
});

test('chaque action reçoit une réponse, une action refusée ne change pas le vol', () => {
  const m = petite();
  let e = agir(demarrer(m), m, partir);
  const avant = e;
  e = agir(e, m, { type: 'ravitailler' });
  assert.equal(e.messages.length, avant.messages.length + 1);
  assert.deepEqual({ ...e, messages: 0 }, { ...avant, messages: 0 });
  for (const type of actionsPossibles(e, m)) {
    const n = agir(e, m, { type, terrain: 'c', cap: 10, alt_ft: 3000, puissance: 'rapide' }).messages.length;
    assert.ok(n > e.messages.length, type);
  }
  assert.throws(() => agir(e, m, { type: 'zzz' }), /inconnue/);
});

test('estimation : vitesse sol en retard sur le vent, météo par plages', () => {
  const m = petite({ vent: [{ t_min: 0, dir: 90, kt: 0 }, { t_min: 13, dir: 90, kt: 0 }, { t_min: 13.1, dir: 90, kt: 40 }], ciel: { plafond_ft: 2700, visi_m: 6000 } });
  const e = rejouer(m, [partir], 15 * 60);
  proche(e.vsol_kt, 80, 1);
  const x = estimer(e);
  assert.ok(x.vsol_kt > 90, x.vsol_kt);
  assert.deepEqual([x.plafond_ft, x.visi_m], [{ min: 2000, max: 3000 }, { min: 5000, max: 8000 }]);
  proche(estimer(rejouer(m, [partir], 20 * 60)).vsol_kt, 80, 1);
});

test('accessible : la nuit et une piste trop courte écartent un terrain', () => {
  const m = petite({ coucher_min: 10, nuit_min: 25 });
  const e = rejouer(m, [partir], 600);
  assert.equal(accessible(m, e, 'b').motif, 'nuit');
  m.monde.terrains[2].piste.long_m = 300;
  assert.equal(accessible(m, e, 'c').motif, 'piste');
});

test('METAR et TAF bruts', () => {
  const lieu = { nom: 'Les Ormes', taf: [
    { de_min: 0, a_min: 120, vent: { dir: 270, kt: 10 }, visi_m: 10000, plafond_ft: null },
    { de_min: 120, a_min: 480, vent: { dir: 0, kt: 5 }, visi_m: 4000, plafond_ft: 1200, temps: 'BR' }] };
  assert.equal(metar(vent, lieu, { t_min: -30, vent: { dir: 280, kt: 25, raf_kt: 36 }, visi_m: 10000, plafond_ft: null }), 'METAR LESORMES 150930Z 28025G36KT CAVOK=');
  assert.equal(taf(vent, lieu), 'TAF LESORMES 150920Z 1510/1518 27010KT CAVOK FM151200 36005KT 4000 BR BKN012=');
});

test('prévision au départ et estimation vers un terrain', () => {
  const p = prevoir(vent, choixDe(vent));
  proche(p.min, 3 + (110 / 90) * 60 + 5, 0.5); // 110 NM à 90 kt, roulage et circuit
  proche(p.autonomie_min, 124 - 3 - 73.3 - 3.75, 1);
  const e = rejouer(vent, [partir], 3000);
  const v = versTerrain(vent, e, 'roquefeuille');
  const pose = rejouer(vent, [partir, { s: 3000, type: 'aller', terrain: 'roquefeuille' }], 50000);
  proche(v.autonomie_min, pose.autonomie_min, 2);
});

test('descendre affaiblit le vent de face', () => {
  const vol = (alt_ft) => rejouer(vent, [partir, { s: 600, type: 'altitude', alt_ft }], 3600).vsol_kt;
  assert.ok(vol(1500) > vol(2500) + 3);
  assert.ok(vol(6500) < vol(2500) - 3);
});
