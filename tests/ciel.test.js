import test from 'node:test';
import assert from 'node:assert/strict';
import { ciel, tempsDuCiel } from '../src/ciel.js';

test('ciel : la pire information connue gagne', () => {
  assert.equal(tempsDuCiel({ orage: true, pluie: true, visi_m: 2000, plafond_ft: 800 }), 'orage');
  assert.equal(tempsDuCiel({ pluie: true, visi_m: 2000, plafond_ft: 800 }), 'pluie');
  assert.equal(tempsDuCiel({ visi_m: 4999, plafond_ft: 800 }), 'brume');
  assert.equal(tempsDuCiel({ visi_m: 9000, plafond_ft: 3000 }), 'couvert');
  assert.equal(tempsDuCiel({ visi_m: 9000, plafond_ft: null }), 'nuages');
  assert.equal(tempsDuCiel({ visi_m: 10000, plafond_ft: null }), 'clair');
});

test('ciel : neutre sans donnée, jamais « beau temps » par défaut', () => {
  assert.equal(tempsDuCiel(null), 'neutre');
  assert.equal(tempsDuCiel({ visi_m: 10000 }), 'neutre');
  assert.equal(tempsDuCiel({ plafond_ft: null }), 'neutre');
});

test('ciel : soir 45 min avant le coucher, puis nuit', () => {
  const a = (minute) => ciel({ minute, coucher_min: 430, nuit_min: 460, meteo: null }).moment;
  assert.deepEqual([a(0), a(384), a(385), a(459), a(460)], ['jour', 'jour', 'soir', 'soir', 'nuit']);
});
