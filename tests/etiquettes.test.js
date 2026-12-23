import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { seTouchent } from '../src/carte-rendu.js';

test('carte : deux noms qui se chevauchent sont repérés, deux voisins non', () => {
  assert.equal(seTouchent([0, 0, 50, 16], [[40, 8, 90, 24]]), true);
  assert.equal(seTouchent([0, 0, 50, 16], [[50, 0, 90, 16], [0, 16, 50, 32]]), false);
  assert.equal(seTouchent([0, 0, 50, 16], []), false);
});

test('icônes : une par facteur, sans doublon', () => {
  const ids = [...readFileSync(new URL('../icones.svg', import.meta.url), 'utf8').matchAll(/id="i-([a-z-]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const f of ['vent', 'carburant', 'plafond', 'visibilite', 'orage', 'brouillard', 'nuit', 'panne', 'passagers', 'fatigue', 'piste', 'orientation']) assert.ok(ids.includes(f), f);
});
