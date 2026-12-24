import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aLieu, aide, html, observationTexte, resumeVol, titreFin, vol } from '../src/vol/ecrans.js';
import { debriefer, preparation } from '../src/vol/debriefing.js';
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
  assert.match(t, /cap 090°.*Plafond estimé entre.*Les Ormes.*61 milles nautiques à l’ouest\.$/);
});

test('astuce au premier vol seulement', () => {
  assert.match(vol({ terrains: [], premier: true }), /astuce/);
  assert.doesNotMatch(vol({ terrains: [] }), /astuce/);
});

test('débriefing : revenir au départ après un vol n\'est pas « rester au sol »', () => {
  let e = avancer(agir(demarrer(mission), mission, { type: 'partir', carburant_l: 62 }), mission, 1500);
  e = agir(e, mission, { type: 'aller', terrain: mission.depart });
  while (e.phase !== 'sol') e = avancer(e, mission, 60);
  e = agir(e, mission, { type: 'renoncer' });
  assert.equal(e.fin.code, 'reste_au_sol');
  const t = debriefer({ mission, b: analyser(mission, e.journal, e.s, { reserve_min: 45 }), hA: () => '10:00', nomDe: () => 'Montbrun', reserve_min: 30, limite_min: 45, ciel: undefined });
  assert.match(t, /De retour à Montbrun.*autonomie restante/s);
  assert.doesNotMatch(t, /resté au sol/);
  assert.equal(titreFin(e.fin, 'Montbrun', true), 'De retour à Montbrun');
  assert.equal(titreFin(e.fin, 'Montbrun', false), 'Tu es resté au sol');
});

test('débriefing : un accident parle de sa cause, pas de l\'autonomie', () => {
  const s = 3000;
  const nuages = JSON.parse(JSON.stringify(mission));
  nuages.monde.masses = [{ type: 'plafond', x: 60, y: 30, rayon_nm: 200, dx: 0, dy: 0, debut_min: 5, plafond_ft: 700 }];
  const b = analyser(nuages, [{ s: 0, type: 'partir', carburant_l: 62 }], 40000, { reserve_min: 45 });
  assert.equal(b.fin.code, 'perte_de_controle');
  const dire = (cause) => debriefer({ mission, b: { ...b, cause }, hA: (x) => (x === s ? '10:50' : '10:00'), nomDe: () => 'Les Ormes', reserve_min: 30, limite_min: 45, ciel: undefined });
  for (const t of [dire(null), dire({ debut_s: s, alerte_s: 2400, alternative: { terrain: 'ormes', pose_s: s, autonomie_min: 60 } })]) assert.doesNotMatch(t, /undefined|NaN|autonomie restante|jusqu’au bout/);
  assert.match(dire({ debut_s: s, alerte_s: null, alternative: null }), /10.h.50<\/p><p>Entrée dans les nuages/);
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

test('débriefing : la préparation, en faits', () => {
  const m = { destination: 'c', points: [{ id: 'pont', nom: 'Le Pont' }] };
  const b = { fin: { terrain: 'b' }, terrains: [{ id: 'a', nom: 'Alba', notam: 'X0001/26' }, { id: 'b', nom: 'Bora', notams: [{ id: 'X0002/26', effet: 'sans_carburant' }] }] };
  const dire = (partir, ...suite) => preparation({ mission: m, b, nomDe: (id) => ({ a: 'Alba', b: 'Bora' }[id]), journal: [{ type: 'partir', ...partir }, ...suite] });
  assert.match(dire({ notes: ['X0001/26'], via: 'pont', alt_ft: 2500, degagement: 'b' }), /par Le Pont, à 2\u202f500.*Bora\. C’est là.*fermait Alba\. Il était dans tes notes.*pas de carburant à Bora/s);
  assert.doesNotMatch(dire({ notes: [] }), /Alba/, 'terrain fermé sans rôle dans le vol : pas de reproche');
  assert.match(dire({ notes: [] }, { type: 'aller', terrain: 'a' }), /Alba\. Il n’était pas dans tes notes/);
  assert.equal(dire({ carburant_l: 50 }), '');
  assert.equal(preparation({ mission: m, b, nomDe: String }), '');
});

test('débriefing : relief touché en palier ou en descente', () => {
  const m = JSON.parse(readFileSync(new URL('../missions/plafond-qui-descend.json', import.meta.url)));
  const jouer = (alt_ft, puis_ft) => {
    let e = agir(demarrer(m), m, { type: 'partir', carburant_l: m.carburant.defaut_l, notes: [], alt_ft });
    for (let i = 0; i < 200 && e.phase !== 'fini'; i++) {
      if (i === 38 && puis_ft) e = agir(e, m, { type: 'altitude', alt_ft: puis_ft });
      e = avancer(e, m, 60);
    }
    assert.equal(e.fin.code, 'relief');
    return debriefer({ mission: m, b: analyser(m, e.journal, e.s, { reserve_min: 45 }), hA: () => '13:40', nomDe: String, reserve_min: 45, limite_min: 45, ciel: { moment: 'jour', temps: 'clair' }, journal: e.journal });
  };
  const t = jouer(1500);
  assert.match(t, /Vol trop bas vers le relief/);
  assert.doesNotMatch(t, /descente/);
  assert.match(jouer(2500, 1500), /Début de la descente vers le relief/);
});

test('« à » et « de » devant un terrain en Le ou Les', () => {
  assert.equal(aLieu('Les Ormes'), 'aux Ormes');
  assert.equal(aLieu('Le Lannec'), 'au Lannec');
  assert.equal(aLieu('La Vère'), 'à La Vère');
  assert.equal(html('Posé à Les Ormes, près de Le Lannec. Il dit : « Les autres ! »').replaceAll('\u00a0', ' '), 'Posé aux Ormes, près du Lannec. Il dit : « Les autres ! »');
});

test('débriefing : radio, heures notées et réserve finale', () => {
  let e = agir(demarrer(mission), mission, { type: 'partir', carburant_l: 60, notes: [], via: mission.points[0].id });
  e = agir(e, mission, { type: 'radio', a: 'sableval', objet: 'observation' });
  let note = false;
  for (let i = 0; i < 300 && e.phase !== 'fini' && e.phase !== 'sol'; i++) {
    if (!note) { const s = agir(e, mission, { type: 'pointer' }); if (s.pointages.length) { e = s; note = true; } }
    if (i === 40) e = agir(e, mission, { type: 'radio', a: 'info', objet: 'urgence', nature: 'carburant', intentions: 'cible' });
    e = avancer(e, mission, 60);
  }
  const b = analyser(mission, e.journal, e.s, { reserve_min: 45 });
  const nomDe = (id) => mission.monde.terrains.find((t) => t.id === id)?.nom ?? '';
  const t = debriefer({ mission, b, hA: () => '11:00', nomDe, reserve_min: 30, limite_min: 45, ciel: { moment: 'jour', temps: 'clair' }, journal: e.journal, prevue: () => '10:33' }).replaceAll('\u00a0', ' ');
  assert.ok(note);
  assert.match(t, /Radio, météo demandée à Sableval\./);
  assert.match(t, /Radio, MAYDAY, carburant\./);
  assert.match(t, /Tu as dit MAYDAY CARBURANT à 11 h 00/);
  assert.match(t, /prévu à 10 h 33, noté à 11 h 00/);
  assert.doesNotMatch(t, /undefined|NaN/);
  const autre = (carburant, journal = e.journal) => debriefer({ mission, b: { ...b, carburant }, hA: () => '11:00', nomDe, reserve_min: 30, limite_min: 45, ciel: { moment: 'jour', temps: 'clair' }, journal, prevue: () => '10:33' });
  assert.match(autre({ reserve_s: 60, mayday_s: null }), /MAYDAY CARBURANT n’a pas été dit/);
  assert.doesNotMatch(autre({ reserve_s: null, mayday_s: 60 }), /réserve finale de/, 'réserve intacte : rien à dire');
  assert.doesNotMatch(autre({ reserve_s: 60, mayday_s: null }, [{ s: 0, type: 'partir', carburant_l: 60 }]), /MAYDAY CARBURANT/, 'vol d\'avant la radio');
});
