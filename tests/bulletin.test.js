import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { bulletins, metar, visibilite } from '../src/vol/bulletin.js';
import { decoder } from '../src/vol/decoder.js';

const dossier = new URL('../missions/', import.meta.url);
const missions = readdirSync(dossier).filter((f) => f !== 'index.json').map((f) => JSON.parse(readFileSync(new URL(f, dossier))));
const lieu = { nom: 'Les Ormes', code: 'XORM' };
const m = { heure: '10:00' };
const calme = { t_min: 0, vent: { dir: 280, kt: 12 }, visi_m: 10000, plafond_ft: null };
const plafondDe = (couches) => couches.find((c) => ['BKN', 'OVC'].includes(c.quantite))?.base_ft ?? null;

// Le message décodé dit la même chose que les valeurs du moteur, aux arrondis du METAR près.
function comparer(lu, vrai, ou) {
  assert.ok(Math.abs(((lu.vent.dir - vrai.vent.dir + 540) % 360) - 180) <= 5 || vrai.vent.kt < 1, `${ou} : direction`);
  assert.equal(lu.vent.kt, Math.round(vrai.vent.kt), `${ou} : vent`);
  assert.equal(lu.vent.raf_kt, vrai.vent.raf_kt, `${ou} : rafales`);
  assert.equal(lu.visi_m, vrai.visi_m >= 10000 ? 10000 : Number(visibilite(vrai.visi_m)), `${ou} : visibilité`);
  const plafond = vrai.plafond_ft === null || vrai.plafond_ft >= 5000 && !vrai.temps?.includes('TS') ? null : Math.floor(vrai.plafond_ft / 100) * 100;
  assert.equal(plafondDe(lu.couches), plafond, `${ou} : plafond`);
  assert.equal(lu.temps, vrai.temps, `${ou} : temps`);
  for (const c of ['temp_c', 'rosee_c', 'qnh']) if (vrai[c] !== undefined) assert.ok(Math.abs(lu[c] - vrai[c]) <= 1, `${ou} : ${c}`);
}

test('METAR complet : codes, couches, température, QNH', () => {
  const o = { ...calme, visi_m: 6500, plafond_ft: 1850, temps: '-RA', temp_c: 2, rosee_c: -1, qnh: 1009.8, couches: [{ quantite: 'FEW', base_ft: 900 }, { quantite: 'BKN', base_ft: 1800 }] };
  assert.equal(metar(m, lieu, o), 'METAR XORM 151000Z 28012KT 6000 -RA FEW009 BKN018 02/M01 Q1009=');
  assert.equal(metar(m, lieu, { ...calme, plafond_ft: 6000 }), 'METAR XORM 151000Z 28012KT CAVOK=');
  assert.match(metar(m, lieu, { ...calme, visi_m: 7000, plafond_ft: 6000 }), /7000 NSC=/);
  assert.match(metar(m, lieu, { ...calme, visi_m: 4000, temps: 'TS', plafond_ft: 3000 }), /4000 TS BKN030CB=/);
  assert.match(metar(m, lieu, { ...calme, visi_m: 430, temps: 'FG', plafond_ft: 200 }), /0400 FG BKN002=/);
});

test('décodeur : une phrase par groupe, et un groupe inconnu reste sans explication', () => {
  const d = decoder('METAR XORM 151000Z 28025G36KT 4000 +TSRA SCT040CB 02/M01 Q1009=', { XORM: 'Les Ormes' });
  const dit = d.groupes.map((g) => g.sens.replace(/[\u00a0\u202f]/g, ' '));
  assert.equal(dit[1], 'Les Ormes. Indicatif fictif.');
  assert.equal(dit[2], 'Observé le 15 à 10 h 00 UTC.');
  assert.equal(dit[3], 'Vent venant du 280°, 25 kt, rafales à 36 kt.');
  assert.equal(dit[5], 'Orage, pluie, fort.');
  assert.equal(dit[7], 'Température 2 °C, point de rosée −1 °C.');
  assert.equal(decoder('METAR XORM ZZZ9').groupes[2].sens, null);
});

test('toutes les missions : brut, décodé et moteur disent la même chose', () => {
  let n = 0;
  for (const mission of missions) {
    for (const t of mission.monde.terrains) {
      for (const o of t.observations ?? []) {
        const { groupes, periodes } = decoder(metar(mission, t, o));
        assert.ok(groupes.every((g) => g.sens), `${mission.id}, ${t.id} : ${JSON.stringify(groupes.filter((g) => !g.sens))}`);
        comparer(periodes[0], o, `${mission.id}, ${t.id}, ${o.t_min} min`);
        n++;
      }
    }
    for (const b of bulletins(mission, 0).filter((x) => x.taf)) {
      const { groupes, periodes } = decoder(b.taf);
      assert.ok(groupes.every((g) => g.sens), b.taf);
      const vraies = mission.monde.terrains.find((t) => t.id === b.id).taf;
      assert.equal(periodes.length, vraies.length);
      periodes.forEach((p, i) => comparer(p, vraies[i], `${mission.id}, TAF ${b.id}, période ${i}`));
    }
  }
  assert.ok(n > 300, `${n} METAR comparés`);
});

test('après un retard, le pilote reçoit le bulletin du moment', () => {
  const mission = missions.find((x) => x.id === 'vent-de-face');
  const [avant, apres] = [0, 60].map((t) => bulletins(mission, t).find((b) => b.id === mission.destination).obs.t_min);
  assert.ok(apres > avant && apres <= 60);
});
