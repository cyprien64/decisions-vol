import test from 'node:test';
import assert from 'node:assert/strict';
import { carte, echapper, reglages, vuePoste } from '../src/dessins.js';

test('réglages bornés de 0 à 1, beau temps par défaut', () => {
  assert.equal(reglages(), '--plafond:1.00;--visi:1.00;--nuit:0.00;--pluie:0.00');
  assert.equal(reglages({ plafond_ft: 100, visibilite_m: 5500 }, { nuit: 0.4 }), '--plafond:0.00;--visi:0.50;--nuit:0.40;--pluie:0.00');
});

test('vue : classe et réglages posés sur le dessin', () => {
  assert.match(vuePoste('<svg class="vue">', { ambiance: { au_sol: true } }), /class="vue au-sol" style="--plafond:1/);
});

test('carte : textes échappés, avion orienté, attente sur place', () => {
  const points = [{ nom: '<b>', type: 'depart', position: [10, 50] }, { nom: 'Deux', type: 'destination', position: [90, 50] }];
  const svg = carte(points, [[10, 50], [50, 50], [50, 50]]);
  assert.ok(!svg.includes('<b>') && svg.includes(echapper('<b>')));
  assert.match(svg, /translate\(200 82.5\) rotate\(0\)/);
  assert.match(svg, /Avion : en route/);
});
