import test from 'node:test';
import assert from 'node:assert/strict';
import { nouvelle, decider, consulter, rejouerDepuis, restaurer, ecranVol, debriefing } from '../src/partie.js';
import { exemple } from './exemple.js';

const LIMITES = { plafond_ft: 3000, autonomie_min: 30, heure: '23:45' };

test('infos ouvertes : mémorisées par décision, sans doublon', () => {
  const s = exemple();
  const p = consulter(consulter(nouvelle(s), 0), 0);
  assert.deepEqual(p.infos, { 0: [0] });
  assert.deepEqual(ecranVol(s, p).infos_ouvertes, [0]);
  assert.deepEqual(ecranVol(s, decider(p, 'attendre')).infos_ouvertes, []);
});

test('la météo d\'avant sert à montrer le changement', () => {
  const s = exemple();
  assert.equal(ecranVol(s, nouvelle(s)).meteo_avant, null);
  assert.equal(ecranVol(s, decider(nouvelle(s), 'attendre')).meteo_avant.plafond_ft, 2500);
  assert.equal(ecranVol(s, decider(nouvelle(s), 'attendre')).trajet.length, 2);
});

test('rejouer depuis une décision efface la suite et ses infos', () => {
  const p = { scenario: 'exemple', limites: LIMITES, choix: ['attendre', 'poser'], infos: { 0: [0], 1: [0] } };
  assert.deepEqual(rejouerDepuis(p, 1), { ...p, choix: ['attendre'], infos: { 0: [0] } });
  assert.deepEqual(rejouerDepuis(p, 0), { ...p, choix: [], infos: {} });
});

test('restaurer : après JSON, ou null si le scénario a changé', () => {
  const s = exemple();
  const p = JSON.parse(JSON.stringify(decider(nouvelle(s, LIMITES), 'attendre')));
  assert.deepEqual(restaurer(s, p), p);
  assert.equal(restaurer(s, { ...p, choix: ['disparu'] }), null);
  assert.equal(restaurer(s, { ...p, scenario: 'autre' }), null);
  assert.equal(restaurer(s, null), null);
});

test('débriefing : limites comparées et infos non ouvertes', () => {
  const s = exemple();
  const d = debriefing(s, { ...nouvelle(s, LIMITES), choix: ['attendre', 'poser'] });
  const [plafond, autonomie, heure] = d.limites;
  assert.deepEqual([plafond.franchie, plafond.valeur, plafond.decision, plafond.poursuit], [true, 2500, 0, true]);
  assert.deepEqual([autonomie.franchie, autonomie.valeur], [true, 15]);
  assert.deepEqual([heure.franchie, heure.decision, heure.valeur], [true, null, '00:15']);
  assert.deepEqual(d.decisions.map((x) => x.infos_non_ouvertes.length), [1, 0]);
});
