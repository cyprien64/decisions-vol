// Débriefing d'un vol : tout se recalcule à partir du journal. Fonctions pures.
import {
  derniereObservation, distance, masseA, meteoA, obscurite, prevue, route, solA, tenirRoute, terrain, travers, ventA, ventSol,
} from './monde.js';
import { EFFETS, actif, notamActif } from './notam.js';
import { REGLES, avionDe, enVol, puissanceDe, rejouer } from './moteur.js';

const PAS_MIN = 0.5;
const PROCHE_NM = 5; // le pilote voit la météo autour de lui
const LOCAL_NM = 10; // une observation vaut autour de son terrain

export const reserveDe = (mission) => mission.carburant.reserve_min ?? 30;

// Ce que le pilote pouvait savoir : vent mesuré avec retard, prévision, dernière observation reçue.
function croyance(mission, etat, lieu) {
  const mesure_min = etat.mesures.length ? (etat.s - etat.mesures[0].s) / 60 : 0;
  const plan = prevue(mission).monde;
  const vent = mesure_min >= 2 ? ventA(mission.monde, etat.t - mesure_min / 2, etat.alt_ft) : null;
  const recue = etat.observations[lieu.id] ?? derniereObservation(lieu, 0);
  return {
    vent: (t) => vent ?? ventA(plan, t, etat.alt_ft),
    sol: (t) => recue?.vent ?? ventA(plan, t, 0),
    meteo(p, t, auSol) {
      if (distance(p, etat) < PROCHE_NM) return auSol ? meteoA(mission.monde, p, etat.t) : etat.meteo;
      const m = meteoA(plan, p, t);
      if (!recue || distance(p, lieu) > LOCAL_NM) return m;
      // En route, bien au-dessus de la base annoncée et hors des nuages : le pilote passe par-dessus.
      if (!auSol && recue.temps !== 'TS' && recue.plafond_ft !== null && !etat.meteo.dans_nuage && etat.alt_ft > lieu.alt_ft + recue.plafond_ft + 1000) return m;
      return { ...m, visi_m: recue.visi_m, base_ft: recue.plafond_ft === null ? Infinity : lieu.alt_ft + recue.plafond_ft, orage: recue.temps === 'TS' };
    },
  };
}

// Distance, temps et autonomie restante vers un terrain, estimés par le pilote. Sans jugement : pour l'écran.
// min et autonomie_min valent null si le vent est trop fort pour avancer. Le circuit est compris.
export function versTerrain(mission, etat, id) {
  const lieu = terrain(mission, id);
  const avion = avionDe(mission);
  const p = puissanceDe(mission, etat);
  const nm = distance(etat, lieu);
  const v = tenirRoute(route(etat, lieu), p.vp_kt, croyance(mission, etat, lieu).vent(etat.t));
  const base = { terrain: id, nm, route: Math.round(route(etat, lieu)), cap: v?.cap ?? null };
  if (!v) return { ...base, min: null, autonomie_min: null };
  const vol_min = (nm / v.vsol_kt) * 60;
  const conso = ((p.conso_l_h * vol_min + avion.puissances[0].conso_l_h * REGLES.circuit_min) / 60) * etat.conso_facteur;
  return { ...base, min: vol_min + REGLES.circuit_min, autonomie_min: ((etat.carburant_l - conso) / (avion.conso_l_h * etat.conso_facteur)) * 60 };
}

// En partant maintenant tout droit vers ce terrain, s'y pose-t-on avec la réserve, sans nuage, relief ni nuit ?
// su = true : avec ce que le pilote pouvait savoir ; sinon avec le temps réel.
export function accessible(mission, etat, id, { su = false, fermetures = {} } = {}) {
  const lieu = terrain(mission, id);
  const avion = avionDe(mission);
  const p = puissanceDe(mission, etat);
  const vrai = { vent: (t) => ventA(mission.monde, t, etat.alt_ft), meteo: (q, t, auSol) => meteoA(mission.monde, q, t, auSol ? undefined : etat.alt_cible_ft), sol: (t) => ventSol(mission, lieu, t) };
  const sait = su ? croyance(mission, etat, lieu) : vrai;
  const non = (motif) => ({ ok: false, motif });
  if (lieu.piste.long_m < avion.piste_min_m) return non('piste');

  let { x, y, t } = etat;
  for (;;) {
    const reste = distance({ x, y }, lieu);
    const m = sait.meteo({ x, y }, t, reste < 0.01); // en route à son altitude, puis au sol pour se poser
    if (m.orage) return non('orage');
    if (m.visi_m < REGLES.visi_atterrissage_m) return non('visibilite');
    if (m.base_ft < solA(mission.monde, { x, y }) + REGLES.hauteur_atterrissage_ft) return non('plafond');
    if (reste < 0.01) break;
    const r = route({ x, y }, lieu);
    const v = tenirRoute(r, p.vp_kt, sait.vent(t));
    if (!v) return non('vent');
    const d = Math.min(reste, (v.vsol_kt * PAS_MIN) / 60);
    const dt = (d / v.vsol_kt) * 60;
    x += (d * (lieu.x - x)) / reste;
    y += (d * (lieu.y - y)) / reste;
    t += dt;
    if (t - etat.t > 600) return non('vent');
  }
  const vol_h = (t - etat.t) / 60;
  const circuit_h = REGLES.circuit_min / 60;
  const conso = (p.conso_l_h * vol_h + avion.puissances[0].conso_l_h * circuit_h) * etat.conso_facteur;
  const pose_min = t + REGLES.circuit_min;
  const autonomie_min = ((etat.carburant_l - conso) / (avion.conso_l_h * etat.conso_facteur)) * 60;
  const bilan = { pose_s: Math.round(pose_min * 60), autonomie_min };
  const ferme_s = su ? (etat.fermes.includes(id) ? 0 : Infinity) : fermetures[id] ?? Infinity;
  if (ferme_s <= bilan.pose_s || notamActif(mission, id, 'ferme', pose_min)) return { ...non('ferme'), ...bilan };
  if (obscurite(mission.monde, pose_min) >= 1) return { ...non('nuit'), ...bilan };
  if (travers(lieu, sait.sol(pose_min)) > (mission.avion.travers_max_kt ?? Infinity)) return { ...non('vent'), ...bilan };
  if (autonomie_min < reserveDe(mission)) return { ...non('carburant'), ...bilan };
  return { ok: true, motif: null, ...bilan };
}

// Première fois où une limite personnelle a été franchie en vol, ou null.
function limites(mission, choisies, points, fin) {
  const debut = (champ, test) => {
    const p = points.find(test);
    return { champ, choisie: choisies[champ], franchie_s: p?.s ?? null, valeur: p ? p[champ] : null };
  };
  const sortie = [];
  if (choisies.plafond_ft !== undefined) sortie.push(debut('plafond_ft', (p) => p.plafond_ft !== null && p.plafond_ft < choisies.plafond_ft));
  if (choisies.visi_m !== undefined) sortie.push(debut('visi_m', (p) => p.visi_m < choisies.visi_m));
  if (choisies.reserve_min !== undefined) {
    const p = fin && points.at(-1);
    sortie.push({ champ: 'reserve_min', choisie: choisies.reserve_min, franchie_s: p && p.autonomie_min < choisies.reserve_min ? p.s : null, valeur: p ? p.autonomie_min : null });
  }
  return sortie;
}

// Une masse se voit quand elle entre dans le cercle de visibilité, ou quand on l'a annoncée : la même règle que la carte.
const voit = (e, m, test) => (m.monde.masses ?? []).some((x) => {
  const q = masseA(x, e.t);
  return test(x) && (e.annonces.includes(x.id) || (q.force > 0 && distance(e, q) - x.rayon_nm < e.meteo.visi_m / 1852));
});
// Pour chaque accident : le message qui marque l'entrée dans le danger, et ce que le pilote voyait avant.
const DANGERS = {
  perte_de_controle: { code: 'nuage', signe: (e, m) => e.meteo.base_ft - e.alt_ft < 1000 || e.meteo.visi_m < 5000 || voit(e, m, (x) => x.plafond_ft < e.alt_ft && !(x.sommet_ft < e.alt_ft)) },
  orage: { code: 'orage', signe: (e, m) => voit(e, m, (x) => x.type === 'orage') },
  relief: { code: 'bas', debut: (e) => e.alt_ft > e.alt_cible_ft + 50, signe: (e) => e.hauteur_ft < 1000 },
  panne_moteur: { code: 'givre', debut: (e) => e.givre > 0 }, // le givre se forme avant le premier signe
};

export function analyser(mission, journal, jusqua_s, limitesChoisies = {}) {
  const etats = [];
  const fin = rejouer(mission, journal, jusqua_s, (e) => { if (enVol(e)) etats.push(e); });
  const fermetures = {};
  for (const m of fin.messages) {
    const i = (mission.evenements ?? []).findIndex((ev, n) => m.code === `evenement:${ev.id ?? `evenement-${n}`}`);
    const ferme = mission.evenements?.[i]?.effet?.fermer;
    if (ferme) fermetures[ferme] = m.s;
  }

  const points = [...etats, fin].map((e) => ({
    s: e.s, x: e.x, y: e.y, cap: e.cap, phase: e.phase, alt_ft: Math.round(e.alt_ft), relief_ft: Math.round(e.relief_ft),
    base_ft: Number.isFinite(e.meteo.base_ft) ? Math.round(e.meteo.base_ft) : null,
    plafond_ft: Number.isFinite(e.meteo.plafond_ft) ? Math.round(e.meteo.plafond_ft) : null,
    visi_m: Math.round(e.meteo.visi_m), carburant_l: e.carburant_l, autonomie_min: e.autonomie_min, vsol_kt: Math.round(e.vsol_kt),
  }));

  const libres = etats.filter((e) => e.phase === 'vol' || e.phase === 'attente');
  const ids = mission.monde.terrains.map((t) => t.id);
  const options = libres.map((e) => ({
    s: e.s,
    reel: Object.fromEntries(ids.map((id) => [id, accessible(mission, e, id, { fermetures })])),
    su: Object.fromEntries(ids.map((id) => [id, accessible(mission, e, id, { su: true })])),
  }));
  const possibles = (o) => ids.filter((id) => o.su[id].ok);
  const derniere = (id, cle) => {
    const n = options.findLastIndex((o) => o[cle][id].ok);
    if (n < 0) return { s: null, motif: options[0]?.[cle][id].motif ?? null, encore: false };
    return { s: options[n].s, motif: options[n + 1]?.[cle][id].motif ?? null, encore: n === options.length - 1 };
  };
  // NOTAM en vigueur pendant le vol qui changeaient ce terrain : le dossier le disait avant le départ. Le balisage ne compte que de nuit.
  const annonces = (id) => (mission.notams ?? []).filter((n) => n.lieu === id && EFFETS[n.code_q] && etats.some((e) => actif(mission, n, e.t) && (EFFETS[n.code_q] !== 'sans_balisage' || e.nuit >= 1)))
    .map((n) => ({ id: n.id, effet: EFFETS[n.code_q] }));
  const terrains = mission.monde.terrains.map((t) => ({ id: t.id, nom: t.nom, reel: derniere(t.id, 'reel'), su: derniere(t.id, 'su'), notams: annonces(t.id) }))
    .map((t) => ({ ...t, notam: t.notams.find((n) => n.effet === 'ferme')?.id ?? null }));

  const sans = options.filter((o) => possibles(o).length === 0).length;
  const seule = options.filter((o) => possibles(o).length === 1).length;
  // Une panne de moteur ou de carburant se voyait venir : même bien posé en campagne, la marge est perdue.
  const accident = fin.fin?.issue === 'mauvaise' || ['panne_seche', 'panne_moteur'].includes(fin.fin?.code);
  const sousReserve = Boolean(fin.fin) && etats.length > 0 && fin.autonomie_min < reserveDe(mission);
  let marge = 'conservee';
  // Posé avec plus de 5 kt dans le dos, sur une piste qu'il a choisie, alors que l'autre sens était mieux placé.
  if (seule >= 5 || fin.atterrissages.some((a) => a.arriere_kt > 5 && a.mieux !== a.qfu)) marge = 'reduite';
  if (sans > 0 || accident || sousReserve) marge = 'perdue';

  // Terrains où le pilote pouvait croire se poser, et où il se serait vraiment posé. Le mieux garni en carburant d'abord.
  const solutions = (o) => ids.filter((id) => o.su[id].ok && o.reel[id].ok).map((id) => ({ terrain: id, pose_s: o.reel[id].pose_s, autonomie_min: o.reel[id].autonomie_min }))
    .sort((a, b) => b.autonomie_min - a.autonomie_min);
  const derniereSolution = (liste) => liste.findLast((o) => solutions(o).length > 0) ?? null;

  // Moment clé : dernière minute où il restait une vraie solution, si la marge s'est ensuite perdue.
  let moment_cle = null;
  const danger_s = DANGERS[fin.fin?.code] ? fin.messages.findLast((m) => m.code === DANGERS[fin.fin.code].code)?.s ?? fin.s : Infinity;
  if (marge === 'perdue') {
    const premierSans = options.findIndex((o) => possibles(o).length === 0);
    const o = derniereSolution((premierSans < 0 ? options : options.slice(0, premierSans)).filter((x) => x.s < danger_s)); // une fois dans le danger, c'est trop tard
    if (o) moment_cle = { s: o.s, alternative: solutions(o)[0] };
  }

  // Cause d'un accident : quand le danger a commencé, et le premier signe que le pilote pouvait voir.
  function causeDe() {
    const danger = DANGERS[fin.fin?.code];
    if (!danger) return null;
    const entree = danger_s;
    const avant = etats.filter((e) => e.s <= entree);
    let debut_s = entree;
    if (danger.debut) for (let i = avant.length - 1; i >= 0 && danger.debut(avant[i]); i--) debut_s = avant[i].s;
    let alerte_s = danger.debut ? entree : debut_s;
    if (danger.signe) for (let i = avant.length - 1; i >= 0 && danger.signe(avant[i], mission); i--) alerte_s = avant[i].s;
    const alors = options.findLast((o) => o.s <= alerte_s);
    return {
      debut_s, alerte_s,
      descente: debut_s < entree, // relief : faux si le pilote volait en palier
      alternative: (alors && solutions(alors)[0]) ?? null,
      derniere_s: derniereSolution(options.filter((o) => o.s < entree))?.s ?? null, // dernière minute où se dérouter suffisait
    };
  }
  const utile = options.find((o) => possibles(o).length === 0);
  return {
    fin: fin.fin,
    marge, // qualité des décisions, jugée sur ce que le pilote pouvait savoir ; fin.issue est le résultat
    chance: marge === 'perdue' && fin.fin?.issue === 'bonne',
    moment_cle,
    cause: causeDe(),
    terrains,
    points,
    options: options.map((o) => ({ s: o.s, su: possibles(o), reel: ids.filter((id) => o.reel[id].ok) })),
    limites: limites(mission, limitesChoisies, points, fin.fin),
    urgence: { declaree_s: fin.messages.find((m) => m.code === 'urgence' || (m.code === 'radio:urgence' && m.recu))?.s ?? null, utile_s: utile?.s ?? null },
    // Réserve : première minute où l'autonomie est passée dessous. mayday_s : MAYDAY CARBURANT dit, même sans réponse.
    carburant: {
      reserve_s: etats.find((e) => e.autonomie_min < reserveDe(mission))?.s ?? null,
      mayday_s: fin.messages.find((m) => m.code === 'radio:urgence' && m.nature === 'carburant')?.s ?? null,
    },
    atterrissages: fin.atterrissages, // sur une piste choisie : { s, terrain, qfu, arriere_kt, mieux, necessaire_m, sans_vent_m, piste_m }
    messages: fin.messages,
  };
}
