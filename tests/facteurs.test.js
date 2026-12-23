import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { FACTEURS, valider } from '../src/vol/valider.js';
import { travers } from '../src/vol/monde.js';
import { actionsPossibles, heureA, rejouer } from '../src/vol/moteur.js';
import { analyser } from '../src/vol/analyse.js';
import { creerVolLibre } from '../src/vol/libre.js';

const base = JSON.parse(readFileSync(new URL('../missions/vent-de-face.json', import.meta.url)));
const copie = (f) => { const m = structuredClone(base); f(m); return m; };
const partir = { s: 0, type: 'partir', carburant_l: 75 };

test('vent de travers : piste, rafales, orientation absente', () => {
  const lieu = { piste: { qfu: '09/27' } };
  assert.ok(Math.abs(travers(lieu, { dir: 360, kt: 20 }) - 20) < 1e-9);
  assert.ok(travers(lieu, { dir: 270, kt: 30 }) < 1e-9);
  assert.ok(Math.abs(travers(lieu, { dir: 360, kt: 10, raf_kt: 25 }) - 25) < 1e-9);
  assert.equal(travers({ piste: {} }, { dir: 360, kt: 20 }), 0);
});

test('vent de travers au-delà de la limite : remise de gaz, motif au débriefing', () => {
  const m = copie((x) => {
    x.avion.travers_max_kt = 15;
    for (const o of x.monde.terrains.find((t) => t.id === 'sableval').observations) if (o.t_min >= 60) o.vent = { dir: 360, kt: 18, raf_kt: 28 };
  });
  assert.deepEqual(valider(m), []);
  const e = rejouer(m, [partir], 2 * 3600);
  assert.ok(e.messages.some((x) => x.code === 'remise_de_gaz:vent'));
  assert.notEqual(e.fin?.code, 'arrivee');
  const b = analyser(m, [partir, { s: 5000, type: 'observer', terrain: 'sableval' }], 2 * 3600);
  assert.equal(b.terrains.find((t) => t.id === 'sableval').reel.motif, 'vent');
  assert.equal(b.terrains.find((t) => t.id === 'sableval').su.motif, 'vent');
});

test('après une remise de gaz, on ne propose plus ce terrain', () => {
  const m = copie((x) => {
    x.avion.travers_max_kt = 15;
    for (const o of x.monde.terrains.find((t) => t.id === 'sableval').observations) if (o.t_min >= 0) o.vent = { dir: 360, kt: 28 };
  });
  const b = analyser(m, [partir], 4 * 3600);
  const remise = b.messages.find((x) => x.code === 'remise_de_gaz:vent');
  assert.equal(b.terrains.find((t) => t.id === 'sableval').su.motif, 'vent');
  assert.ok(b.terrains.find((t) => t.id === 'sableval').su.s < remise.s + 60);
  assert.ok(b.moment_cle && b.moment_cle.alternative.terrain !== 'sableval');
});

test('cause d\'un accident : début, premier signe, dernière solution', () => {
  const nuages = copie((x) => { x.monde.masses = [{ type: 'plafond', x: 60, y: 40, rayon_nm: 25, plafond_ft: 1500 }]; });
  const { cause, fin } = analyser(nuages, [partir], 4 * 3600);
  assert.equal(fin.code, 'perte_de_controle');
  assert.equal(cause.debut_s, fin.s - 179);
  assert.ok(cause.alerte_s < cause.debut_s && cause.alerte_s > 600, `alerte à ${cause.alerte_s}`);
  assert.ok(cause.alternative && cause.derniere_s >= cause.alerte_s - 60);
  const orage = analyser(copie((x) => { x.monde.masses = [{ type: 'orage', x: 80, y: 40, rayon_nm: 10 }]; }), [partir], 4 * 3600);
  assert.equal(orage.fin.code, 'orage');
  assert.ok(orage.cause.alerte_s < orage.cause.debut_s);
  const givre = analyser(copie((x) => { x.monde.givrage = [{ de_min: 10, a_min: 90 }]; }), [partir], 4 * 3600);
  assert.ok(givre.cause.debut_s <= 660 && givre.cause.alerte_s > givre.cause.debut_s);
  assert.equal(analyser(base, [partir], 4 * 3600).cause, null);
});

test('vol libre de nuit : départ l\'après-midi, coucher du soleil en début de soirée', () => {
  assert.equal(creerVolLibre(base).heure, '10:00');
  for (const f of readdirSync(new URL('../missions/', import.meta.url)).filter((x) => x !== 'index.json')) {
    const carte = JSON.parse(readFileSync(new URL(`../missions/${f}`, import.meta.url)));
    const m = creerVolLibre(carte, { facteurs: ['nuit'] });
    const coucher = heureA(m, m.monde.coucher_min * 60);
    assert.ok(coucher > '16:30' && coucher < '18:30', `${f} : coucher à ${coucher}`);
  }
});

test('panne électrique : ni radio ni urgence, mais on peut se dérouter', () => {
  const m = copie((x) => { x.evenements = [{ id: 'e', quand: [['t', '>=', 20]], texte: 'Tout s\'éteint.', effet: { panne: 'electrique' } }]; });
  const e = rejouer(m, [partir], 1500);
  const possibles = actionsPossibles(e, m);
  assert.ok(!possibles.includes('observer') && !possibles.includes('urgence') && possibles.includes('aller'));
});

test('givrage : le réchauffage évite la panne de moteur', () => {
  const m = copie((x) => { x.monde.givrage = [{ de_min: 10, a_min: 90 }]; });
  const sans = rejouer(m, [partir], 4 * 3600);
  assert.equal(sans.fin.code, 'panne_moteur');
  assert.equal(analyser(m, [partir], 4 * 3600).marge, 'perdue');
  assert.ok(sans.messages.some((x) => x.code === 'givre'));
  assert.equal(rejouer(m, [partir, { s: 900, type: 'rechauffage' }], 4 * 3600).fin.code, 'arrivee');
});

test('facteurs : liste contrôlée', () => {
  assert.deepEqual(valider({ ...base, facteurs: ['vent', 'carburant'] }), []);
  assert.equal(valider({ ...base, facteurs: ['chance'] }).length, 1);
});

test('vol libre : chaque facteur donne une mission valable, toujours la même, qui change le vol', () => {
  const sans = analyser(creerVolLibre(base), [partir], 6 * 3600);
  assert.equal(sans.fin.code, 'arrivee');
  assert.equal(sans.marge, 'conservee');
  for (const f of FACTEURS) {
    const m = creerVolLibre(base, { facteurs: [f], force: 3 });
    assert.deepEqual(valider(JSON.parse(JSON.stringify(m))), [], f);
    assert.deepEqual(creerVolLibre(base, { facteurs: [f], force: 3 }), m, f);
    const b = analyser(m, [partir], 6 * 3600);
    const pire = (x) => Math.min(...x.points.map((q) => q.visi_m));
    const change = pire(b) < pire(sans) / 2 || b.fin?.code !== sans.fin.code || b.messages.length !== sans.messages.length || b.marge !== sans.marge || b.points.at(-1).autonomie_min < sans.points.at(-1).autonomie_min - 5;
    assert.ok(change, `${f} ne change rien`);
    console.log(`  ${f} : ${b.fin?.code ?? 'encore en vol'}, ${b.marge}`);
  }
  for (const [depart, destination] of [['sableval', 'montbrun'], ['roquefeuille', 'ormes']]) {
    const m = creerVolLibre(base, { depart, destination, facteurs: FACTEURS, force: 2 });
    assert.deepEqual(valider(JSON.parse(JSON.stringify(m))), []);
    assert.ok(analyser(m, [partir], 6 * 3600).points.every((p) => Number.isFinite(p.vsol_kt)));
  }
});

test('couche basse avec un sommet : on passe au-dessus, on ne s\'y pose pas', () => {
  const nappe = (x, y, rayon_nm) => ({ type: 'brouillard', x, y, rayon_nm, plafond_ft: 300, sommet_ft: 1200, visi_m: 400 });
  // sur la route seulement : le vol passe, sans nuage
  const enRoute = copie((x) => { x.monde.masses = [nappe(85, 40, 12)]; });
  assert.deepEqual(valider(enRoute), []);
  const b = analyser(enRoute, [partir], 4 * 3600);
  assert.equal(b.fin.code, 'arrivee');
  assert.ok(b.messages.some((m) => m.code === 'couche'));
  assert.ok(!b.messages.some((m) => m.code === 'nuage'));
  assert.ok(b.terrains.find((t) => t.id === 'sableval').reel.s !== null);
  // sur la destination : pas d'arrivée, et le débriefing le sait
  const dessus = copie((x) => { x.monde.masses = [nappe(15, 40, 15)]; });
  const d = analyser(dessus, [partir], 4 * 3600);
  assert.notEqual(d.fin.code, 'arrivee');
  assert.equal(d.terrains.find((t) => t.id === 'sableval').reel.s, null);
  // à travers : dans les nuages
  const bas = rejouer(enRoute, [partir, { s: 600, type: 'altitude', alt_ft: 1000 }], 4 * 3600);
  assert.equal(bas.fin.code, 'perte_de_controle');
  assert.equal(valider(copie((x) => { x.monde.masses = [{ ...nappe(1, 1, 5), sommet_ft: 100 }]; })).length, 1);
});
