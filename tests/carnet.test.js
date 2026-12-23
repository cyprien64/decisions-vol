import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_DEBRIEFINGS, ecrire, lire, effacer, fusionner, ranger } from '../src/vol/carnet.js';
import { chiffres, direction, duree, observationTexte, versDirection } from '../src/vol/ecrans.js';
import { masseVue } from '../src/vol/carte.js';

const memoire = (texte = null) => ({ getItem: () => texte, setItem(_, t) { texte = t; } });
const vol = { mission: 'a', journal: [{ s: 0, type: 'partir' }], s: 60, limites: {} };

test('carnet : aller et retour, contenu abîmé et stockage refusé', () => {
  const m = memoire();
  assert.equal(ecrire({ ...lire(m), vol }, m), true);
  assert.deepEqual(lire(m).vol, vol);
  assert.equal(lire(memoire('{abîmé')).vol, null);
  assert.equal(lire(memoire('{"vol":{"mission":"a"}}')).vol, null);
  assert.deepEqual(lire(memoire('{"debriefings":"non"}')).debriefings, []);
  assert.equal(ecrire({}, { setItem() { throw new Error('plein'); } }), false);
});

test('carnet : le débriefing le plus récent d\'abord, nombre limité', () => {
  let c = { ...lire(memoire()), vol };
  for (let i = 0; i < MAX_DEBRIEFINGS + 3; i++) c = ranger(c, { ...vol, s: i });
  assert.equal(c.debriefings.length, MAX_DEBRIEFINGS);
  assert.equal(c.debriefings[0].s, MAX_DEBRIEFINGS + 2);
  assert.equal(c.vol, null);
});

test('valeurs affichées', () => {
  assert.equal(duree(65), '1\u00a0h\u00a005');
  assert.equal(duree(-3), '0\u00a0min');
  assert.equal(direction(350), 'nord');
  assert.equal(versDirection(90), 'à l’est');
  assert.equal(versDirection(130), 'au sud-est');
  assert.match(observationTexte({ vent: { dir: 270, kt: 10 }, visi_m: 10000, plafond_ft: null }), /^vent d’ouest 10/);
  const v = chiffres({ est: { autonomie_min: 65, vsol_kt: null, plafond_ft: { min: 1000, max: 1500 }, visi_m: { min: 10000, max: null } }, hhmm: '09:05', hauteur_ft: 1983 });
  assert.equal(v.autonomie, '1<small>h</small>05');
  assert.equal(v.vsol, '–');
  assert.match(v.plafond, /^1\u202f000–1\u202f500/);
});

test('on voit un nuage proche, ou annoncé', () => {
  const m = { id: 'grain', rayon_nm: 5 };
  const ici = { x: 0, y: 0 };
  assert.equal(masseVue(m, { x: 80, y: 0 }, ici, 10000), 0);
  assert.equal(masseVue(m, { x: 8, y: 0 }, ici, 10000), 1);
  assert.equal(masseVue(m, { x: 80, y: 0 }, { ...ici, annonces: ['grain'] }, 10000), 1);
  const observe = (o) => masseVue(m, { x: 80, y: 0 }, { ...ici, observations: { a: o } }, 10000, [{ id: 'a', x: 75, y: 0 }]);
  assert.equal(observe({ plafond_ft: 900, visi_m: 10000 }), 1);
  assert.equal(observe({ plafond_ft: null, visi_m: 10000 }), 0);
});

test('carnet : reprendre le fichier d\'un autre appareil sans doublon ni champ inconnu', () => {
  const d = (date, plus) => ({ ...vol, date, ...plus });
  const ici = { ...lire(memoire()), debriefings: [d('2026-12-20T10:00:00Z')] };
  const fichier = JSON.stringify({ debriefings: [d('2026-12-20T10:00:00Z'), d('2026-12-21T10:00:00Z', { limites: { reserve_min: '<b>' }, marge: '<b>', autre: 1 }), d('2026-12-22T10:00:00Z', { mission: 'inconnue' })] });
  const [c, n] = fusionner(ici, fichier, [{ id: 'a' }]);
  assert.equal(n, 1);
  assert.deepEqual(c.debriefings.map((v) => v.date.slice(8, 10)), ['21', '20']);
  assert.doesNotMatch(JSON.stringify(c), /<b>|autre/);
  assert.equal(fusionner(ici, 'abîmé', [{ id: 'a' }])[1], null);
  // un journal impossible bloquerait la page ou écrirait du HTML dans l'écran
  for (const plus of [{ s: 1e12 }, { s: -5 }, { journal: [null] }, { journal: [{ s: 0, type: 'aller', terrain: '<img src=x>' }] }, { journal: [{ s: 0, type: 'patienter', minutes: 1e12 }] }, { journal: [{ s: 0, type: 'partir', carburant_l: { x: 1 } }] }]) {
    assert.equal(fusionner(ici, JSON.stringify({ debriefings: [d('2026-12-23T10:00:00Z', plus)] }), [{ id: 'a' }])[1], null, JSON.stringify(plus));
  }
  const libre = fusionner(ici, JSON.stringify({ debriefings: [d('2026-12-23T10:00:00Z', { mission: 'libre:a:vent+<b>:9:x' })] }), [{ id: 'a' }]);
  assert.equal(libre[0].debriefings[0].mission, 'libre:a:vent:2:aller');
});

test('carnet : tout effacer', () => {
  const cles = [];
  effacer({ removeItem: (c) => cles.push(c) });
  assert.equal(cles.length, 2);
});
