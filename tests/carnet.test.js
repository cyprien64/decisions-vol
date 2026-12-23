import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_DEBRIEFINGS, ecrire, lire, ranger } from '../src/vol/carnet.js';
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
