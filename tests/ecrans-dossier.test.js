import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bilanMasse, dossier, feuilleNotes, refusMasse, sommaire, volets } from '../src/vol/dossier.js';
import { DOSSIER } from './exemple-dossier.js';

const page = (volet, d = DOSSIER) => dossier({ id: 'x', volet, d, depart: 'Brévanne', destination: 'Montclair-le-Haut' });
const sain = (t) => assert.doesNotMatch(t, /undefined|NaN|null|\[object/);

test('dossier : chaque volet sans trou, avec la suite', () => {
  for (const v of volets(DOSSIER)) sain(page(v));
  assert.match(page('meteo'), /dossier\/x\/notam">Suite/);
  assert.match(page('masse'), /Revenir à la préparation/);
});

test('dossier : le message brut est donné tel quel, avant son explication', () => {
  const t = page('meteo');
  assert.ok(t.includes(DOSSIER.meteo.bulletins[0].metar));
  assert.ok(t.indexOf('class="brut"') < t.indexOf('Décoder'));
});

test('dossier : les NOTAM gardent leur ordre, retenus ou non', () => {
  const t = page('notam');
  assert.ok(t.indexOf('B0412/26') < t.indexOf('B0398/26'));
});

test('sommaire : seulement les volets connus', () => {
  const t = sommaire({ id: 'x', d: { terrains: DOSSIER.terrains, notams: [] }, ouverts: new Set(['terrains']) });
  sain(t);
  assert.equal(t.match(/data-aller-a/g).length, 1);
  assert.match(t, /Ouvert/);
});

test('masse : refus avec le chiffre, seulement au-dessus du maximum', () => {
  assert.equal(refusMasse({ total_kg: 900, max_kg: 900 }), '');
  assert.match(refusMasse({ total_kg: 932, max_kg: 900 }), /932.kg, soit 32.kg/);
  assert.match(refusMasse({ total_kg: 800, max_kg: 900, charge_kg: 330, charge_max_kg: 325 }), /Trop de charge.*5.kg/);
  assert.match(bilanMasse({ ...DOSSIER.masse, total_kg: 932 }), /class="refus"/);
});

test('journal : heures notées en vol', () => {
  const t = feuilleNotes({ navigation: DOSSIER.navigation, notams: [], heures: [{ nom: 'Luzerac', prevu: '13:20', note: '13:22' }, { nom: 'Pont-Vert', prevu: '13:40', note: null }] });
  sain(t);
  assert.match(t, /Litres.*Luzerac.: prévu à 13.h.20, noté à 13.h.22\..*Pont-Vert.: prévu à 13.h.40\./s);
});

test('préparer : le sommaire et le refus de masse', async () => {
  const { preparer } = await import('../src/vol/ecrans.js');
  const { readFileSync } = await import('node:fs');
  const mission = JSON.parse(readFileSync(new URL('../missions/vent-de-face.json', import.meta.url)));
  const base = { mission, depart: 'A', destination: 'B', nm: 70, litres: 60, reserve_min: 45, plan: { depart: '10:00', prevu: { min: 50, autonomie_min: 70 } }, dossier: '' };
  assert.match(preparer(base), /id="refus"[^>]* hidden/);
  assert.doesNotMatch(preparer({ ...base, mission: { ...base.mission, facteurs: ['orage'] } }), /class="facteurs"/); // ils donneraient la réponse avant le dossier
  const t = preparer({ ...base, dossier: sommaire({ id: 'x', d: DOSSIER, ouverts: new Set() }), refus: refusMasse({ total_kg: 932, max_kg: 900 }) });
  assert.match(t, /Ton dossier de vol/);
  assert.doesNotMatch(t, /<h2>Terrains<\/h2>|id="refus"[^>]* hidden/);
});

test('décodage : les nombres ne se coupent pas', () => {
  const d = { ...DOSSIER, notams: [{ id: 'A', brut: 'A', retenu: false, groupes: [{ groupe: 'E)', sens: 'Base à 2 500 ft, de 13 h 30 à 15 h, 2 grues' }] }] };
  assert.match(page('notam', d), /2\u00a0500\u00a0ft, de 13\u00a0h\u00a030 à 15\u00a0h, 2 grues/);
});
