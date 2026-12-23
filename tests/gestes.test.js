import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../src/vol/gestes.js';
import { actionsVol, feuilleAller, feuillePlus } from '../src/vol/ecrans.js';

const propre = (t) => assert.doesNotMatch(t, /undefined|NaN|null|\[object/);

test('radio : terrains puis information de vol, une touche envoie', () => {
  const t = g.feuilleRadio({ terrains: [{ id: 'sableval', nom: 'Sableval' }] });
  propre(t);
  assert.match(t, /data-radio="sableval" data-objet="observation"/);
  assert.match(t, /data-radio="info" data-objet="position"/);
});

test('PAN PAN et MAYDAY : aucune nature mise en avant', () => {
  for (const objet of ['difficulte', 'urgence']) {
    const t = g.feuilleAppel({ objet, cible: 'Sableval' });
    propre(t);
    assert.equal(t.match(/data-nature=/g).length, 5);
    assert.doesNotMatch(t, /class="principal"|aria-pressed="true"/);
  }
  assert.match(g.feuilleAppel({ objet: 'urgence', cible: null }), /Garder ce cap/);
});

test('échange : sans réponse, l\'écran n\'explique pas pourquoi', () => {
  assert.match(g.echange({ toi: 'A', qui: 'B', reponse: null }), /<p>Pas de réponse\.<\/p>/);
  assert.match(g.echange({ toi: 'A', qui: 'Sableval', reponse: '<b>' }), /Sableval.*&lt;b&gt;/);
});

test('arrivée : le vent est donné, aucune piste n\'est favorisée', () => {
  const vent = { dir: 260, kt: 13, hhmm: '13:30' };
  const t = g.arrivee({ nom: 'Sableval', qfus: ['07', '25'], vent });
  propre(t);
  assert.match(t, /260°, 13\u00a0kt, à 13\u00a0h\u00a030/);
  assert.doesNotMatch(t, /principal|aria-pressed/);
  assert.match(g.arrivee({ nom: 'Sableval', qfus: ['07', '25'], choisie: '25' }), /Finale piste 25.*pas reçu de vent.*remise_de_gaz/s);
});

test('journal, notes, vérifications, détail de route', () => {
  propre(g.feuilleNotes([]));
  propre(g.feuilleVerifier({ carburant_l: 40.6, autonomie_min: 95, rechauffage: false, vsol_kt: null, alt_ft: 2500 }));
  assert.equal(g.detailRoute({ cap: 5 }), 'Cap 005° · Aucune observation reçue');
  assert.match(g.pointage({ nom: 'Aigrefond', hhmm: '13:22', prevue: '13:18' }), /Prévu à 13/);
});

test('sans la radio dans le moteur, l\'écran de vol ne change pas', () => {
  const p = { puissance: 'Croisière', cap: 90, rechauffage: false };
  assert.doesNotMatch(actionsVol(), /data-do="radio"/);
  assert.match(actionsVol({ radio: true }), /data-do="radio"/);
  assert.match(feuillePlus({ ...p, possibles: ['observer', 'urgence'] }), /data-do="observer".*data-do="urgence"/s);
  assert.doesNotMatch(feuillePlus({ ...p, possibles: ['observer', 'urgence', 'radio'] }), /data-do="(observer|urgence)"/);
  assert.doesNotMatch(feuilleAller([], 'vers'), /data-do="point"/);
});
