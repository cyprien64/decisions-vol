// Le dossier de vol et les choix du départ. Chargé avec l'écran Préparer. Le pilote n'y voit que la prévision et les derniers bulletins.
// Formes attendues par dossier.js : tests/exemple-dossier.js.
import { borner, distance, prevue, route, solA, tenirRoute, terrain, ventA } from './monde.js';
import { REGLES, altitudeDe, avionDe, chargeDe, heureA } from './moteur.js';
import { bulletins, codeDe } from './bulletin.js';
import { decoder } from './decoder.js';
import { notam } from './notam-brut.js';
import { carteTemps, heuresCartes, planTerrain } from './planches.js';

// Les choix par défaut : route directe, altitude habituelle, tout le monde à bord.
export const choixDe = (mission) => ({
  litres: mission.carburant.defaut_l, retard: 0, via: null, alt_ft: altitudeDe(mission, mission.depart), degagement: null, avion: 'ecole', imprevus: 0,
  passagers: mission.charge?.passagers.map((_, i) => i) ?? [], bagages_kg: mission.charge?.bagages_kg ?? 0, notes: [], ouverts: new Set(),
});
// Ceux d'un vol déjà parti, relus dans son premier départ.
export const choixDuVol = (mission, journal) => {
  const { carburant_l, ...a } = journal.find((x) => x.type === 'partir') ?? {};
  return { ...choixDe(mission), ...a, litres: carburant_l ?? mission.carburant.defaut_l, retard: journal[0]?.type === 'patienter' ? journal[0].minutes : 0 };
};
// Un journal venu d'un fichier peut citer un point ou un terrain qui n'existe pas dans la mission : le départ se fait sans.
export const journalConnu = (mission, journal) => journal.map((a) => {
  if (a.type !== 'partir') return a;
  const { via, degagement, passagers, notes, ...reste } = a;
  return {
    ...reste, ...(mission.points?.some((p) => p.id === via) && { via }), ...(terrain(mission, degagement) && { degagement }),
    ...(Array.isArray(passagers) && { passagers }), ...(Array.isArray(notes) && { notes }),
  };
});
export const actionPartir = (mission, c) => ({
  type: 'partir', carburant_l: c.litres, alt_ft: c.alt_ft, notes: c.notes,
  ...(c.avion !== 'ecole' && { avion: c.avion }), ...(c.imprevus && { imprevus: c.imprevus, graine: c.graine }),
  ...(c.via && { via: c.via }), ...(c.degagement && { degagement: c.degagement }), ...(mission.charge && { passagers: c.passagers, bagages_kg: c.bagages_kg }),
});

// Journal de navigation : le vent prévu, à l'altitude choisie, au milieu de chaque branche.
// total : les branches seules ; reste_l et reste_min : à l'arrêt, roulage et circuit compris. min vaut null si le vent est trop fort pour avancer.
export function naviguer(mission, c) {
  const plan = prevue(mission).monde;
  const { vp_kt, conso_l_h } = avionDe(mission).puissances.find((p) => p.id === 'croisiere');
  const depart = terrain(mission, mission.depart);
  const arrivee = terrain(mission, mission.destination);
  const points = mission.points ?? [];
  const debut = c.retard + REGLES.depart_min;
  let t = debut;
  let ici = depart;
  const branches = [];
  let relief_ft = 0;
  for (const vers of [points.find((p) => p.id === c.via), arrivee].filter(Boolean)) {
    const nm = distance(ici, vers);
    const r = route(ici, vers);
    for (let d = 0; d <= nm; d += 0.5) relief_ft = Math.max(relief_ft, solA(mission.monde, { x: ici.x + ((vers.x - ici.x) * d) / nm, y: ici.y + ((vers.y - ici.y) * d) / nm }));
    const milieu = t + (nm / vp_kt) * 30;
    const v = tenirRoute(r, vp_kt, ventA(plan, milieu, c.alt_ft));
    const min = v && (nm / v.vsol_kt) * 60;
    branches.push({ vers: vers.nom, nm, route: r, cap: v?.cap ?? r, vsol_kt: v?.vsol_kt ?? 0, min, carburant_l: (min * conso_l_h) / 60 });
    t += min ?? 0;
    ici = vers;
  }
  const somme = (champ) => branches.reduce((s, b) => s + b[champ], 0);
  const possible = branches.every((b) => b.min !== null);
  const circuit_l = (avionDe(mission).puissances[0].conso_l_h * REGLES.circuit_min) / 60;
  const reste_l = c.litres - somme('carburant_l') - (conso_l_h * REGLES.depart_min) / 60 - circuit_l;
  const vent = ventA(plan, debut, c.alt_ft);
  return {
    branches, relief_max_ft: Math.ceil(relief_ft / 50) * 50, alt_ft: c.alt_ft, vent: { dir: dix(vent.dir), kt: Math.round(vent.kt) },
    total: { nm: somme('nm'), min: possible ? somme('min') : null, carburant_l: somme('carburant_l'), reste_l, reste_min: (reste_l / conso_l_h) * 60 },
    choix: {
      via: c.via, points: points.map(({ id, nom }) => ({ id, nom })), alt_ft: c.alt_ft, altitudes: altitudes(mission), degagement: c.degagement,
      degagements: mission.monde.terrains.filter((x) => x !== arrivee).map((x) => ({ id: x.id, nom: x.nom, nm: distance(arrivee, x) })).sort((a, b) => a.nm - b.nm),
    },
  };
}
const dix = (dir) => (Math.round(dir / 10) * 10) % 360 || 360;
function altitudes(mission) {
  const usuelle = altitudeDe(mission, mission.depart);
  const sol = Math.max(...[mission.depart, mission.destination].map((id) => terrain(mission, id).alt_ft));
  return [-1000, 0, 1000, 2000].map((d) => usuelle + d).filter((ft) => ft === usuelle || (ft >= sol + REGLES.hauteur_basse_ft && ft <= avionDe(mission).alt_max_ft));
}
// Pour l'en-tête de Préparer : du départ à l'arrêt.
export function prevoir(mission, c) {
  const { total } = naviguer(mission, c);
  return total.min === null || total.reste_l < 0 ? { min: null, autonomie_min: null } : { min: total.min + REGLES.depart_min + REGLES.circuit_min, autonomie_min: total.reste_min };
}

// Heure prévue à un point de repère, en secondes : là où la route prévue passe au plus près.
export function prevueA(mission, c, point) {
  const { branches } = naviguer(mission, c);
  let ici = terrain(mission, mission.depart);
  let t = c.retard + REGLES.depart_min;
  let mieux = { ecart: Infinity, t };
  for (const [i, b] of branches.entries()) {
    const vers = i < branches.length - 1 ? mission.points.find((p) => p.id === c.via) : terrain(mission, mission.destination);
    const [dx, dy] = [vers.x - ici.x, vers.y - ici.y];
    const f = borner(((point.x - ici.x) * dx + (point.y - ici.y) * dy) / (dx * dx + dy * dy), 0, 1);
    const ecart = distance(point, { x: ici.x + f * dx, y: ici.y + f * dy });
    if (ecart < mieux.ecart) mieux = { ecart, t: t + f * b.min };
    t += b.min;
    ici = vers;
  }
  return Math.round(mieux.t * 60);
}

export function masse(mission, c) {
  if (!mission.charge) return null;
  const { charge_kg, carburant_kg, total_kg } = chargeDe(mission, c, c.litres);
  const { passagers, bagages_max_kg, max_kg } = mission.charge;
  return {
    vide_kg: mission.avion.masse_vide_kg, passagers: passagers.map((p, i) => ({ ...p, a_bord: c.passagers.includes(i), impose: i === 0 })), // le premier est le pilote
    bagages_kg: c.bagages_kg, bagages_max_kg, litres: c.litres, max_l: mission.carburant.max_l, carburant_kg, total_kg, max_kg: mission.avion.masse_max_kg, charge_kg, charge_max_kg: max_kg, arriere_max_kt: avionDe(mission).arriere_max_kt,
  };
}

export const notams = (mission, c) => (mission.notams ?? []).map((n) => ({ ...notam(mission, n), retenu: c.notes.includes(n.id) }));

const NUAGES = { FEW: 'Quelques nuages', SCT: 'Nuages épars', BKN: 'Ciel fragmenté', OVC: 'Ciel couvert' };
export function dossierDe(mission, c) {
  const { monde } = mission;
  const depart = terrain(mission, mission.depart);
  const noms = Object.fromEntries(monde.terrains.map((t) => [codeDe(t), t.nom]));
  const lire = (texte) => (texte ? decoder(texte, noms).groupes : null);
  const plan = prevue(mission).monde;
  const debut = c.retard + REGLES.depart_min;
  return {
    meteo: {
      bulletins: bulletins(mission, c.retard).map((b) => ({ nom: b.nom, code: b.code, metar: b.metar, metar_groupes: lire(b.metar), taf: b.taf, taf_groupes: lire(b.taf) })),
      cartes: heuresCartes(mission).map((t) => carteTemps(mission, t)),
      cartes_groupes: [...new Set((mission.prevision.couches ?? []).map((x) => x.quantite))].map((q) => ({ groupe: q, sens: NUAGES[q] })),
      vents: [1500, 2500, 4500, 6500].map((alt_ft) => { const v = ventA(plan, debut, alt_ft); return { alt_ft, dir: dix(v.dir), kt: Math.round(v.kt) }; }),
    },
    notams: notams(mission, c),
    terrains: [...monde.terrains].sort((a, b) => rang(mission, a) - rang(mission, b) || distance(depart, a) - distance(depart, b)).map((t) => ({
      nom: t.nom, code: codeDe(t), role: { [mission.destination]: 'Destination', [mission.depart]: 'Départ' }[t.id], alt_ft: t.alt_ft, nm: distance(depart, t), route: route(depart, t),
      pistes: [t.piste], circuit: t.circuit, services: t.services, eclaire: t.eclaire, consignes: t.consignes, plan: planTerrain(t),
    })),
    navigation: { ...naviguer(mission, c), coucher: monde.coucher_min === undefined ? null : heureA(mission, monde.coucher_min * 60) },
    masse: masse(mission, c),
  };
}
const rang = (mission, t) => (t.id === mission.depart ? 0 : t.id === mission.destination ? 1 : 2);
