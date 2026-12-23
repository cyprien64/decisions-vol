import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aide, debriefer, observationTexte, resumeVol, titreFin, vol } from '../src/vol/ecrans.js';
import { REGLES, agir, avancer, demarrer } from '../src/vol/moteur.js';
import { analyser } from '../src/vol/analyse.js';

const mission = JSON.parse(readFileSync(new URL('../missions/vent-de-face.json', import.meta.url)));
const CODES = ['arrivee', 'deroute', 'reste_au_sol', 'campagne', 'panne_seche', 'relief', 'perte_de_controle', 'orage', 'sortie_de_piste'];

test('vent : élision devant une voyelle', () => {
  const o = (dir) => observationTexte({ vent: { dir, kt: 10 }, visi_m: 10000, plafond_ft: null });
  assert.match(o(270), /vent d’ouest/);
  assert.match(o(180), /vent de sud/);
});

test('chaque fin a un titre', () => { for (const code of CODES) assert.ok(titreFin({ code, issue: 'mauvaise' }, 'Sableval'), code); });

test('aide : valeurs du moteur, aucun trou', () => {
  const t = aide(REGLES);
  assert.doesNotMatch(t, /undefined|NaN/);
  assert.match(t, /Glossaire/);
});

test('résumé pour VoiceOver', () => {
  const t = resumeVol({ hhmm: '10:24', cap: 90, hauteur_ft: 2510, lieux: [{ nom: 'Les Ormes', nm: 60.6, route: 270 }],
    est: { autonomie_min: 95, vsol_kt: 69, plafond_ft: { min: 1500, max: 2000 }, visi_m: { min: 5000, max: 8000 } } });
  assert.match(t, /cap 090°.*Plafond estimé entre.*Les Ormes.*61 milles nautiques vers l’ouest\.$/);
});

test('astuce au premier vol seulement', () => {
  assert.match(vol({ terrains: [], premier: true }), /astuce/);
  assert.doesNotMatch(vol({ terrains: [] }), /astuce/);
});

test('débriefing : sans intervenir et en campagne', () => {
  for (const campagne of [false, true]) {
    let e = agir(demarrer(mission), mission, { type: 'partir', carburant_l: 62 });
    while (!e.fin && e.s < 40000) {
      e = avancer(e, mission, 60);
      if (campagne && e.s > 1800 && e.phase === 'vol') e = agir(e, mission, { type: 'campagne' });
    }
    const t = debriefer({ mission, b: analyser(mission, e.journal, e.s, { reserve_min: 45 }), hA: () => '10:00', nomDe: (id) => id ?? '', reserve_min: 30, limite_min: 45, ciel: undefined });
    assert.doesNotMatch(t, /undefined|NaN|null/, e.fin.code);
  }
});
