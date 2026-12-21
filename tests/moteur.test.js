import test from 'node:test';
import assert from 'node:assert/strict';
import { demarrer, choisir, rejouer, vue, bilan, versHeure, versMinutes } from '../src/moteur.js';
import { exemple } from './exemple.js';

test('heures : aller-retour et passage de minuit', () => {
  assert.equal(versHeure(versMinutes('09:05')), '09:05');
  assert.equal(versHeure(versMinutes('23:30') + 40), '00:10');
});

test('un choix fait avancer le temps et consommer le carburant', () => {
  const s = exemple();
  const v = vue(s, rejouer(s, ['attendre']));
  assert.equal(v.id, 'b');
  assert.equal(v.heure, '00:10');
  assert.equal(v.carburant_l, 10);
  assert.equal(v.autonomie_min, 20);
  assert.deepEqual(v.alertes.map((a) => a.texte), ['Carburant bas']);
});

test('conso_l_h propre à un choix, y compris zéro (au sol)', () => {
  const s = exemple();
  s.etapes.a.choix[0].conso_l_h = 0;
  assert.equal(rejouer(s, ['attendre']).carburant_l, 30);
});

test('une bascule vraie change l\'étape', () => {
  const s = exemple();
  assert.equal(rejouer(s, ['appeler']).etape, 'fin_ok');
});

test('un choix caché par sa condition est refusé', () => {
  const s = exemple();
  s.etapes.b.choix[0].si = [['prevenu', '=', true]];
  const e = rejouer(s, ['attendre']);
  assert.deepEqual(vue(s, e).choix.map((c) => c.id), ['insister']);
  assert.throws(() => choisir(s, e, 'poser'), /indisponible/);
});

test('le carburant ne devient jamais négatif', () => {
  const s = exemple();
  assert.equal(rejouer(s, ['attendre', 'insister']).carburant_l, 0);
});

test('choisir ne modifie ni l\'état ni le scénario', () => {
  const s = exemple();
  const e = demarrer(s);
  const avant = JSON.stringify([s, e]);
  choisir(s, e, 'appeler');
  assert.equal(JSON.stringify([s, e]), avant);
});

test('bilan : moment clé, alternative et chance', () => {
  const s = exemple();
  const b = bilan(s, rejouer(s, ['attendre', 'poser']));
  assert.equal(b.marge, 'reduite');
  assert.equal(b.moment_cle, 0);
  assert.equal(b.chance, false);
  assert.deepEqual(b.decisions.map((d) => d.alternatives.map((c) => c.id)), [['appeler'], []]);
  assert.deepEqual(b.decisions.map((d) => d.heure), ['23:30', '00:10']);
  assert.equal(bilan(s, rejouer(s, ['appeler'])).moment_cle, null);
  s.etapes.fin_ko.fin.issue = 'bonne';
  const c = bilan(s, rejouer(s, ['attendre', 'insister']));
  assert.equal(c.moment_cle, 1); // la marge perdue passe avant la marge réduite
  assert.equal(c.chance, true);
  assert.throws(() => bilan(s, demarrer(s)), /avant la fin/);
});
