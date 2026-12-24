import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { actionPartir, choixDe, choixDuVol, dossierDe, masse, naviguer, prevoir } from '../src/vol/preparation.js';
import { dossier, feuilleNotes, volets } from '../src/vol/dossier.js';
import { missionDuVol } from '../src/vol/notam.js';
import { analyser } from '../src/vol/analyse.js';
import { agir, avancer, demarrer, enVol, estFerme, rejouer } from '../src/vol/moteur.js';
import { distance, prevue } from '../src/vol/monde.js';
import { creerVolLibre } from '../src/vol/libre.js';
import { fusionner } from '../src/vol/carnet.js';

const lire = (id) => JSON.parse(readFileSync(new URL(`../missions/${id}.json`, import.meta.url)));
const TOUTES = readdirSync(new URL('../missions/', import.meta.url)).filter((f) => f !== 'index.json').map((f) => lire(f.replace('.json', '')));
const proche = (a, b, marge, quoi) => assert.ok(Math.abs(a - b) <= marge, `${quoi} : ${a}, attendu ${b} à ${marge} près`);
const sain = (t, quoi) => assert.doesNotMatch(t, /undefined|NaN|null|\[object|Infinity/, quoi);

test('chaque mission : dossier complet et sans trou, départ possible avec les choix par défaut', () => {
  for (const m of [...TOUTES, creerVolLibre(lire('vent-de-face'), { facteurs: ['vent'] })]) {
    for (const retard of [0, 120]) {
      const c = { ...choixDe(m), retard };
      const d = dossierDe(m, c);
      for (const volet of volets(d)) sain(dossier({ id: m.id, volet, d, depart: 'A', destination: 'B' }), `${m.id}, ${volet}`);
      sain(feuilleNotes({ heures: [], navigation: d.navigation, notams: d.notams }), m.id);
    }
    const e = agir(demarrer(m), m, actionPartir(m, choixDe(m)));
    assert.equal(e.phase, 'vol', `${m.id} : ${e.messages.at(-1).texte}`);
  }
});

test('journal : le calcul tombe juste quand le temps suit la prévision', () => {
  const vu = lire('vent-de-face');
  const m = { ...prevue(vu), evenements: [], notams: [] };
  for (const plus of [{}, { via: m.points[0].id, alt_ft: 3500 }]) {
    const c = { ...choixDe(m), ...plus };
    let e = agir(demarrer(m), m, actionPartir(m, c));
    while (e.phase !== 'fini') e = avancer(e, m, 60);
    assert.equal(e.fin.code, 'arrivee');
    const p = prevoir(m, c);
    proche(e.s / 60, p.min, 3, 'durée');
    proche(e.autonomie_min, p.autonomie_min, 3, 'reste');
  }
});

test('point tournant : l\'avion y passe, puis va à destination ; un ordre l\'annule', () => {
  const m = lire('vent-de-face');
  const point = m.points[1];
  const debut = agir(demarrer(m), m, { type: 'partir', carburant_l: 75, via: point.id });
  let e = debut;
  let mini = Infinity;
  while (e.point) { e = avancer(e, m, 10); mini = Math.min(mini, distance(e, point)); }
  assert.ok(mini < 0.5);
  assert.equal(e.cible, m.destination);
  assert.ok(e.messages.some((x) => x.code === 'point' && !x.pause));
  assert.equal(agir(debut, m, { type: 'aller', terrain: m.depart }).point, null);
  assert.equal(agir(demarrer(m), m, { type: 'partir', via: 'ailleurs' }).phase, 'sol');
});

test('masse : le chiffre du refus, au départ comme au plein', () => {
  const m = lire('passagers-presses');
  const c = choixDe(m);
  assert.equal(agir(demarrer(m), m, actionPartir(m, { ...c, litres: 75 })).messages.at(-1).texte, 'L\'avion est trop lourd de 9 kg pour partir.');
  proche(masse(m, { ...c, litres: 75 }).total_kg, 954, 0.01, 'masse');
  const seul = agir(demarrer(m), m, actionPartir(m, { ...c, litres: 75, passagers: [0, 1] }));
  assert.equal(seul.phase, 'vol');
  const pose = { ...agir(demarrer(m), m, actionPartir(m, c)), phase: 'sol', au_sol: m.monde.terrains.find((t) => t.services?.includes('carburant') && !estFerme({ fermes: [], s: 0 }, m, t.id)).id };
  const plein = agir(pose, { ...m, notams: [] }, { type: 'ravitailler' });
  assert.equal(plein.carburant_l, 62); // 945 - 620 - 280 = 45 kg, à 0,72 kg/l
  assert.equal(agir(pose, { ...m, notams: [] }, { type: 'ravitailler', carburant_l: 75 }).messages.at(-1).type, 'refus');
});

test('seul à bord, personne ne parle', () => {
  const m = lire('vent-de-face');
  const paroles = (passagers) => {
    let e = agir(demarrer(m), m, actionPartir(m, { ...choixDe(m), passagers }));
    while (e.phase !== 'fini') e = avancer(e, m, 60);
    return e.messages.filter((x) => x.type === 'passager').length;
  };
  assert.deepEqual([paroles([0]), paroles([0, 1])], [0, 2]);
});

test('choix : relus dans le journal, et gardés par un fichier importé', () => {
  const m = lire('vent-de-face');
  const c = { ...choixDe(m), via: m.points[0].id, alt_ft: 3500, notes: [m.notams[0].id], passagers: [0], bagages_kg: 3, litres: 50 };
  const journal = [{ s: 0, ...actionPartir(m, c) }];
  const lus = choixDuVol(m, journal);
  for (const k of ['via', 'alt_ft', 'notes', 'passagers', 'bagages_kg', 'litres']) assert.deepEqual(lus[k], c[k]);
  const fichier = JSON.stringify({ debriefings: [{ mission: m.id, journal, s: 10, date: '2026-12-23T10:00:00Z' }] });
  const [carnet, n] = fusionner({ debriefings: [] }, fichier, [m]);
  assert.equal(n, 1);
  assert.deepEqual(carnet.debriefings[0].journal, journal);
  assert.equal(naviguer(m, lus).branches.length, 2);
});

test('vol d\'avant la 2.1 : rejoué sans les NOTAM ajoutés depuis', () => {
  for (const [id, lieu] of [['voyant-alternateur', /Grange/], ['ligne-de-grains', /Lande/]]) {
    const m = lire(id);
    const t = m.monde.terrains.find((x) => lieu.test(x.nom));
    const journal = [{ s: 0, type: 'partir', carburant_l: m.carburant.defaut_l }, { s: 180, type: 'aller', terrain: t.id }];
    const vieux = missionDuVol(m, journal);
    let e = rejouer(vieux, journal, 180);
    while (enVol(e)) e = avancer(e, vieux, 60);
    assert.equal(e.au_sol, t.id, id);
    const fini = [...journal, { s: e.s, type: 'renoncer' }];
    assert.equal(analyser(missionDuVol(m, fini), fini, e.s).fin.code, 'deroute');
    assert.equal(missionDuVol(m, [{ s: 0, ...actionPartir(m, choixDe(m)) }]), m);
  }
});

test('relief : le point le plus haut de la route, et un palier n\'est pas une descente', () => {
  const m = lire('plafond-qui-descend');
  assert.equal(naviguer(m, choixDe(m)).relief_max_ft, 1900);
  const journal = [{ s: 0, ...actionPartir(m, { ...choixDe(m), alt_ft: 1500 }) }];
  const b = analyser(m, journal, 4 * 3600);
  assert.deepEqual([b.fin.code, b.cause.descente], ['relief', false]);
});

test('vol libre : METAR complet et TAF', () => {
  const d = dossierDe(creerVolLibre(lire('vent-de-face'), { facteurs: ['brouillard'] }), choixDe(lire('vent-de-face')));
  assert.ok(d.meteo.bulletins.every((b) => / \d\d\/\d\d Q\d{4}=$/.test(b.metar)));
  assert.ok(d.meteo.bulletins.some((b) => b.taf));
  const nuit = dossierDe(creerVolLibre(lire('vent-de-face'), { facteurs: ['nuit'] }), choixDe(lire('vent-de-face')));
  assert.match(nuit.meteo.bulletins.find((b) => b.taf).taf, / 1515\/1523 /); // jamais de fin à minuit
});
