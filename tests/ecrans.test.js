import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accueil, briefing, debrief, duree, fin, vol } from '../src/ecrans.js';
import { decider, debriefing, ecranVol, nouvelle } from '../src/partie.js';
import { exemple } from './exemple.js';

const PIEGE = '<img src=x onerror="x">';
// Remplace tous les textes affichés par un texte piégé.
const pieger = (o, cle) => {
  if (Array.isArray(o)) return o.map((x) => pieger(x, cle));
  if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, pieger(v, k)]));
  return ['titre', 'texte', 'resume', 'objectif', 'nom', 'demande', 'reponse', 'conseil', 'lecons', 'theme'].includes(cle) ? PIEGE : o;
};
const limites = { plafond_ft: 3000, autonomie_min: 45, heure: '23:45' };
const jouer = (s, ids) => ids.reduce(decider, nouvelle(s, limites));

test('durées', () => {
  assert.equal(duree(45), '45\u00a0min');
  assert.equal(duree(125), '2\u00a0h\u00a005');
});

test('les textes des scénarios sont échappés sur tous les écrans', () => {
  const s = pieger(exemple());
  const p = jouer(s, ['attendre', 'insister']);
  const pages = [accueil({ scenarios: [s], enCours: nouvelle(s) }), briefing({ scenario: s, remplace: PIEGE }),
    vol(ecranVol(s, nouvelle(s)), s), fin(ecranVol(s, p), s), debrief(debriefing(s, p), s)];
  for (const html of pages) { assert.ok(!html.includes('<img')); assert.ok(html.includes('&lt;img')); }
});

test('rien ne souffle la réponse pendant le vol', () => {
  const s = exemple();
  const html = vol(ecranVol(s, nouvelle(s)), s);
  for (const mot of ['marge', 'conseil', 'Consomme', 'Informe', 'conservee', 'reduite', 'perdue']) assert.ok(!html.includes(mot), mot);
});

test('briefing : bouton actif seulement si toutes les limites sont connues', () => {
  const s = exemple();
  assert.match(briefing({ scenario: s }), /btn-large" disabled/);
  assert.doesNotMatch(briefing({ scenario: s, limites }), / disabled/);
});

test('débriefing : alternatives, limites, rejouer', () => {
  const s = exemple();
  const html = debrief(debriefing(s, jouer(s, ['attendre', 'insister'])), s);
  assert.match(html, /Le meilleur choix possible à ce moment/);
  assert.match(html, /data-replay="1"/);
  assert.equal(html.match(/marge marge-/g).length, 2);
  assert.doesNotMatch(html, /undefined|NaN|null/);
});

test('briefing : dit si le vol commence au sol ou en route', () => {
  const s = exemple();
  assert.match(briefing({ scenario: s }), /En vol, déjà en route/);
  s.etapes[s.depart].ambiance = { au_sol: true };
  assert.match(briefing({ scenario: s }), /Au sol/);
  assert.doesNotMatch(briefing({ scenario: s }), /Autonomie au départ/);
});
