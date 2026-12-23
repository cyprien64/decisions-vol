import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FACTEURS, facteursDe, idLibre, lireLibre, progression, proposes } from '../src/vol/progression.js';
import { FACTEURS as VALIDES } from '../src/vol/valider.js';
import { debriefings, decisions, libre, moi, voler } from '../src/vol/ecrans.js';

const missions = [
  { id: 'a', titre: 'A', icone: 'vent', theme: 'T', difficulte: 1, resume: 'r', facteurs: ['vent', 'nuit'] },
  { id: 'b', titre: 'B', icone: 'vent', theme: 'T', difficulte: 2, resume: 'r', facteurs: ['orage'] },
];
const sain = (t) => assert.doesNotMatch(t, /undefined|NaN|null/);

test('facteurs : la même liste que le validateur', () => assert.deepEqual([...FACTEURS].sort(), [...VALIDES].sort()));

test('vol libre : aller et retour de l\'identifiant', () => {
  const choix = { carte: 'a', facteurs: ['vent', 'panne'], force: 3, retour: true };
  assert.deepEqual(lireLibre(idLibre(choix)), choix);
  assert.deepEqual(lireLibre(idLibre({ carte: 'a' })), { carte: 'a', facteurs: [], force: 2, retour: false });
  assert.equal(lireLibre('vent-de-face'), null);
  assert.deepEqual(facteursDe(missions, 'libre:a:orage+<b>:9:x'), ['orage']);
});

test('progression : dernier vol connu, sans note', () => {
  const p = progression([{ mission: 'a' }, { mission: 'libre:b:nuit:2:aller', marge: 'reduite' }, { mission: 'a', marge: 'perdue' }], missions);
  assert.deepEqual(p, [{ facteur: 'vent', vols: 2, marge: 'perdue' }, { facteur: 'orage', vols: 0, marge: null }, { facteur: 'nuit', vols: 3, marge: 'reduite' }]);
  sain(moi({ vols: 3, reserve_min: 45, progres: p }));
  sain(moi({ vols: 0, reserve_min: 45, progres: [] }));
});

test('accueil : chaque vol une seule fois, le premier non volé en avant', () => {
  const t = voler({ missions, faites: new Set(['a']) });
  assert.equal(t.match(/preparer\/a"/g).length, 1);
  assert.match(t, /<article[^>]*>.*<h2>B<\/h2>/);
  sain(t);
  sain(voler({ missions: missions.map(({ facteurs, ...m }) => m), faites: new Set() }));
});

test('autres écrans : aucun trou', () => {
  sain(debriefings([]));
  sain(debriefings([{ titre: 'A', icone: 'vent', fin: 'Posé', date: '1 mai' }]));
  sain(decisions({ histoires: [{ id: 'x', titre: 'X', theme: '?', resume: 'r', difficulte: 1, duree_jeu_min: 4 }], faites: new Set(['x']) }));
  const t = libre({ cartes: [{ id: 'a', depart: 'D', destination: 'E', nm: 40.2 }], facteurs: proposes(missions) });
  sain(t);
  assert.match(t, /value="orage"/);
  assert.doesNotMatch(t, /value="orientation"/);
});
