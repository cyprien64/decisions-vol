import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { actif, dateDe, notamActif } from '../src/vol/notam.js';
import { notam } from '../src/vol/notam-brut.js';
import { agir, avancer, demarrer, rejouer } from '../src/vol/moteur.js';
import { analyser } from '../src/vol/analyse.js';

const lire = (id) => JSON.parse(readFileSync(new URL(`../missions/${id}.json`, import.meta.url)));
const TOUJOURS = { id: 'X0001/26', portee: 'A', de_min: -60, a_min: 9999, texte: 'TEXTE', decode: 'Texte.' };
const avec = (id, ...notams) => ({ ...lire(id), notams: notams.map((n, i) => ({ ...TOUJOURS, id: `X000${i}/26`, ...n })) });

test('créneaux : heures, jours, nuit, et période', () => {
  const m = { heure: '10:00', jour: 15, mois: 3 }; // dimanche 15 mars 2026
  assert.equal(dateDe(m, 0).getUTCDay(), 0);
  const a = (creneaux, t, plus) => actif(m, { de_min: -9999, a_min: null, creneaux, ...plus }, t);
  assert.deepEqual([a('0700-1200', 0), a('0700-1200', 119), a('0700-1200', 120)], [true, true, false]);
  assert.deepEqual([a('SAT SUN 0800-1800', 0), a('MON-FRI 0800-1800', 0), a('MON-FRI 0800-1800', 1440)], [true, false, true]);
  assert.deepEqual([a('2200-1100', 0), a('SAT 2200-1100', 0), a('SUN 2200-1100', 0)], [true, true, false]);
  assert.deepEqual([a(undefined, 59, { de_min: 60 }), a(undefined, 60, { de_min: 60 }), a(undefined, 90, { de_min: 60, a_min: 90 })], [false, true, false]);
});

test('NOTAM brut : lignes, dates à dix chiffres, position fictive', () => {
  const m = lire('plafond-qui-descend');
  const r = notam(m, m.notams.find((n) => n.code_q === 'QMRLC'));
  assert.match(r.brut, /^X\d{4}\/26 NOTAMN\nQ\) XFIR\/QMRLC\/IV\/NBO\/A\/000\/999\/\d{4}N\d{5}E005\nA\) X[A-Z]{3} B\) 26\d{8} C\) 26\d{8}\nD\) 0700-1200\nE\) /);
  assert.match(notam(m, { ...TOUJOURS, code_q: 'QWPLW', lieu: 'region', a_min: null, x: 20, y: 70, rayon_nm: 2, bas: 0, haut: 9500 }).brut, /\/W?A?\/?000\/095\/0110N00020E002\nA\) XFIR B\) \d{10} C\) PERM\nE\) TEXTE\nF\) SFC G\) 9500FT AMSL$/);
  for (const f of readdirSync(new URL('../missions/', import.meta.url)).filter((x) => x !== 'index.json')) {
    const mission = lire(f.replace('.json', ''));
    for (const n of mission.notams ?? []) {
      const { brut, groupes } = notam(mission, n);
      assert.ok(groupes.every((g) => brut.includes(g.groupe) && g.sens), `${f}, ${n.id}`);
      assert.doesNotMatch(brut + JSON.stringify(groupes), /undefined|NaN|voir le texte, voir/, `${f}, ${n.id}`);
    }
  }
});

test('piste fermée par NOTAM : pas de départ, pas d\'atterrissage, et l\'analyse le sait', () => {
  const depart = lire('vent-de-face').depart;
  const bloque = avec('vent-de-face', { code_q: 'QMRLC', lieu: depart });
  assert.equal(agir(demarrer(bloque), bloque, { type: 'partir', carburant_l: 60 }).phase, 'sol');

  const partir = { s: 0, type: 'partir', carburant_l: 75, vers: 'sableval' };
  const ferme = avec('vent-de-face', { code_q: 'QFALC', lieu: 'sableval' });
  let e = rejouer(ferme, [partir], 200);
  while (!e.messages.some((x) => x.code === 'verticale_ferme') && e.phase !== 'fini') e = avancer(e, ferme, 60);
  assert.equal(e.phase, 'attente');
  const b = analyser(ferme, [partir], 3600);
  const t = b.terrains.find((x) => x.id === 'sableval');
  assert.deepEqual([t.su.s, t.su.motif, t.reel.s, t.notam], [null, 'ferme', null, 'X0000/26']);
  assert.ok(b.options.every((o) => !o.su.includes('sableval') && !o.reel.includes('sableval')));
  assert.equal(analyser(lire('vent-de-face'), [partir], 3600).terrains.find((x) => x.id === 'sableval').notam, null);
});

test('créneau terminé : la piste rouvre ; carburant et balisage suivent leur NOTAM', () => {
  const m = avec('plafond-qui-descend', { code_q: 'QMRLC', lieu: 'storens', de_min: -9999, creneaux: '0700-1200' });
  assert.equal(notamActif(m, 'storens', 'ferme', 0), null); // départ à 13:00
  assert.ok(notamActif(m, 'storens', 'ferme', -90));
  const sec = avec('vent-de-face', { code_q: 'QFUAU', lieu: lire('vent-de-face').depart, de_min: 60 });
  const plein = (min) => { let e = demarrer(sec); if (min) e = agir(e, sec, { type: 'patienter', minutes: min }); return agir(e, sec, { type: 'ravitailler' }).messages.at(-1).type; };
  assert.deepEqual([plein(0), plein(90)], ['action', 'refus']);
});

test('analyse : NOTAM de carburant et de balisage, le balisage seulement de nuit', () => {
  const partir = { s: 0, type: 'partir', carburant_l: 75 };
  const jour = avec('vent-de-face', { code_q: 'QFUAU', lieu: 'roquefeuille' }, { code_q: 'QLEAS', lieu: 'roquefeuille' });
  const nuit = { ...jour, monde: { ...jour.monde, coucher_min: 0, nuit_min: 10 } };
  const effets = (m) => analyser(m, [partir], 1800).terrains.find((t) => t.id === 'roquefeuille').notams.map((n) => n.effet);
  assert.deepEqual([effets(jour), effets(nuit)], [['sans_carburant'], ['sans_carburant', 'sans_balisage']]);
});
