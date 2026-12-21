import test from 'node:test';
import assert from 'node:assert/strict';
import { valider } from '../src/valider.js';
import { lire, ecrire } from '../src/stockage.js';
import { exemple } from './exemple.js';

const refuse = (modifier, motif) => {
  const s = exemple();
  modifier(s);
  assert.match(valider(s).erreurs.join('\n'), motif);
};

test('le scénario d\'exemple est valide et entièrement exploré', () => {
  const { erreurs, stats } = valider(exemple());
  assert.deepEqual(erreurs, []);
  assert.deepEqual(stats.fins, ['fin_ko', 'fin_ok']);
  assert.equal(stats.decisions_max, 2);
});

test('erreurs de forme', () => {
  assert.match(valider(null).erreurs[0], /objet/);
  refuse((s) => { s.etapes.a.choix[0].vers = 'zzz'; }, /étape inconnue « zzz »/);
  refuse((s) => { s.etapes.a.choix[0].regles[0].sources = ['zzz']; }, /source inconnue/);
  refuse((s) => { delete s.etapes.a.choix[0].conseil; }, /conseil manquant/);
  refuse((s) => { s.etapes.b.choix[0].si = [['prevnu', '=', true]]; }, /variable inconnue « prevnu »/);
  refuse((s) => { s.avion.fictif = false; }, /avion.fictif/);
  refuse((s) => { s.etapes.a.choix[0].regles[0].sources = []; }, /au moins une source/);
  refuse((s) => { s.briefing.limites[0].valeurs = [1]; }, /3 valeurs/);
  refuse((s) => { s.etapes.a.ambiance = { nuit: 2 }; }, /nuit : nombre de 0 à 1/);
  refuse((s) => { delete s.etapes.a.choix[0].poursuit; }, /poursuit/);
  refuse((s) => { s.etapes.a.choix[0].marge = 'x'; }, /marge inconnue/);
  refuse((s) => { s.etapes.a.texte = 'Cap sur LFXX'; }, /réels interdits/);
  refuse((s) => { s.sources.s1.url = 'http://example.org'; }, /https/);
});

test('erreurs de parcours', () => {
  refuse((s) => { s.etapes.perdue = { titre: 'P', texte: 'P', position: [1, 1], fin: { issue: 'bonne', lecons: ['x'] } }; }, /perdue : jamais atteinte/);
  refuse((s) => { s.etapes.b.choix[0].si = [['prevenu', '=', true]]; }, /moins de deux choix/);
  refuse((s) => { s.etapes.b.choix[0].marge = 'perdue'; }, /aucun choix raisonnable/);
  refuse((s) => { s.etapes.a.choix[0].vers = 'a'; }, /boucle possible/);
  refuse((s) => { s.etapes.a.bascules = [{ si: [['prevenu', '=', false]], vers: 'a' }]; }, /Bascules en boucle/);
});

test('stockage : absent, abîmé ou refusé', () => {
  const m = new Map();
  const ok = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  assert.deepEqual(lire(ok), { en_cours: null, termines: {}, limites: {} });
  ecrire({ en_cours: { scenario: 'x', choix: ['a'] }, termines: {} }, ok);
  assert.deepEqual(lire(ok).en_cours.choix, ['a']);
  assert.equal(lire({ getItem: () => '{abîmé' }).en_cours, null);
  assert.equal(ecrire({}, { setItem() { throw new Error('refusé'); } }), false);
});

test('source à vérifier : acceptée en brouillon, refusée en publication', () => {
  const s = exemple();
  s.sources.s1.statut = 'a_verifier';
  assert.match(valider(s).erreurs.join(), /publication refusée/);
  assert.deepEqual(valider(s, { publication: false }).erreurs, []);
});

test('stockage : accès à localStorage interdit par le navigateur', () => {
  const avant = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
  try {
    assert.equal(lire().en_cours, null);
    assert.equal(ecrire({}), false);
  } finally {
    if (avant) Object.defineProperty(globalThis, 'localStorage', avant); else delete globalThis.localStorage;
  }
});
