// Joue chaque mission sans intervenir, puis avec un déroutement vers chaque terrain à plusieurs moments.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { valider } from '../src/vol/valider.js';
import { analyser } from '../src/vol/analyse.js';

const DOSSIER = new URL('../missions/', import.meta.url);
for (const f of readdirSync(DOSSIER).filter((n) => n.endsWith('.json') && n !== 'index.json')) {
  test(`mission ${f}`, () => {
    const m = JSON.parse(readFileSync(new URL(f, DOSSIER)));
    assert.deepEqual(valider(m), []);
    assert.equal(`${m.id}.json`, f);
    const partir = { s: 0, type: 'partir', carburant_l: m.carburant.max_l };
    const vols = [[{ s: 0, type: 'renoncer' }], [{ ...partir, carburant_l: m.carburant.defaut_l }], [partir]];
    for (const t of m.monde.terrains) for (const s of [900, 1800, 3000]) vols.push([partir, { s, type: 'aller', terrain: t.id }]);
    if (m.monde.givrage) { // le pilote attentif met le réchauffage dès le début du givrage
      const chaud = { s: Math.max(600, m.monde.givrage[0].de_min * 60 + 60), type: 'rechauffage' };
      vols.push(...vols.slice(2).map((j) => [...j, chaud].sort((a, b) => a.s - b.s)));
    }
    const bilans = vols.map((j) => analyser(m, j, 12 * 3600));
    for (const p of bilans.flatMap((b) => b.points)) {
      for (const cle of ['x', 'y', 'cap', 'alt_ft', 'relief_ft', 'visi_m', 'carburant_l', 'autonomie_min', 'vsol_kt']) assert.ok(Number.isFinite(p[cle]), `${cle} n'est pas un nombre`);
    }
    const codes = new Set(bilans.map((b) => `${b.fin?.code ?? 'pose'} ${b.marge}`));
    assert.ok(codes.size >= 3, `trop peu de vols différents : ${[...codes]}`);
    assert.ok(bilans.slice(1).some((b) => b.marge !== 'perdue'), 'aucun vol ne garde de marge');
    assert.ok(bilans.some((b) => b.marge === 'perdue'), 'aucune décision n\'a de conséquence');
  });
}
