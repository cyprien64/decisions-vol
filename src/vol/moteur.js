// Moteur du vol continu : fonctions pures. Format des missions et actions : docs/FORMAT-MISSIONS.md
// Le temps avance par pas fixes d'une seconde : mêmes actions aux mêmes secondes, même vol, quel que soit l'affichage.
import {
  angle, borner, derniereObservation, distance, ecartAngle, meteoA, obscurite, route, solA, tenirRoute, terrain, travers, ventA, ventSol, vitesseSol,
} from './monde.js';
import { notamActif } from './notam.js';

// Avion fictif : aucune valeur ne vient d'un manuel réel. La mission donne la croisière, le reste s'en déduit.
const AVION = { montee_ft_min: 500, alt_max_ft: 9500, piste_min_m: 500, arriere_max_kt: 10 };
const PUISSANCES = [
  { id: 'economique', nom: 'Économique', vitesse: 0.85, conso: 0.75 },
  { id: 'croisiere', nom: 'Croisière', vitesse: 1, conso: 1 },
  { id: 'rapide', nom: 'Rapide', vitesse: 1.1, conso: 1.3 },
];

export const REGLES = { // hypothèses du modèle, à afficher dans l'aide
  virage_deg_s: 3,
  circuit_min: 5, // de la verticale du terrain à l'arrêt
  circuit_urgence_min: 3, // urgence déclarée : priorité, circuit raccourci
  depart_min: 3, // roulage et décollage
  campagne_min: 3,
  plein_min: 20,
  verticale_nm: 2,
  nuage_max_s: 180, // sans instruments ni formation : perte de contrôle au bout de 3 minutes
  orage_max_s: 120,
  hauteur_basse_ft: 500,
  bord_nm: 5,
  mesure_s: 300, // la vitesse sol affichée est mesurée sur 5 minutes
  visi_atterrissage_m: 1500,
  hauteur_atterrissage_ft: 500,
  givre_min: 12, // en conditions givrantes sans réchauffage : le moteur s'arrête
  degivre_min: 3,
  rechauffage_conso: 1.1,
  pointage_nm: 3, // on peut noter l'heure à un point de repère
  arriere_kt: 6, // vent arrière qui allonge l'atterrissage de 20 % : 10 % d'une vitesse d'approche de 60 kt
  pente_max_ft_nm: 250, // au-delà, se poser en campagne finit mal
};

export const avionDe = (mission) => ({
  ...AVION,
  ...mission.avion,
  puissances: PUISSANCES.map((p) => ({
    id: p.id, nom: p.nom, vp_kt: Math.round(mission.avion.tas_kt * p.vitesse), conso_l_h: mission.avion.conso_l_h * p.conso,
  })),
});
// Le givre du carburateur fait perdre jusqu'à 25 % de vitesse ; le réchauffage consomme un peu plus.
export const puissanceDe = (mission, etat) => {
  const p = avionDe(mission).puissances.find((x) => x.id === etat.puissance);
  if (!etat.givre && !etat.rechauffage) return p;
  return { ...p, vp_kt: p.vp_kt * (1 - 0.25 * (etat.givre ?? 0)), conso_l_h: p.conso_l_h * (etat.rechauffage ? REGLES.rechauffage_conso : 1) };
};
// Altitude de croisière habituelle d'une mission, au départ d'un terrain.
export const altitudeDe = (mission, id) => mission.altitude_ft ?? Math.round((terrain(mission, id).alt_ft + 2000) / 500) * 500;
// Masse au départ. a_bord : { passagers: [rangs], bagages_kg }. La masse limite le départ et le plein ; elle ne change pas les performances.
export function chargeDe(mission, { passagers, bagages_kg }, carburant_l) {
  const charge_kg = passagers.reduce((s, i) => s + mission.charge.passagers[i].kg, bagages_kg);
  const carburant_kg = carburant_l * (mission.carburant.densite_kg_l ?? 0.72);
  return { charge_kg, carburant_kg, total_kg: mission.avion.masse_vide_kg + charge_kg + carburant_kg };
}
const enTrop = (mission, a_bord, litres) => (a_bord ? Math.max(0, Math.ceil(chargeDe(mission, a_bord, litres).total_kg - mission.avion.masse_max_kg)) : 0);
export const givrant = (monde, t) => (monde.givrage ?? []).some((g) => t >= g.de_min && t < g.a_min);
const sansRadio = (etat) => etat.pannes.some((p) => p === 'radio' || p === 'electrique');
const VOL = ['vol', 'attente', 'approche', 'campagne'];
export const enVol = (etat) => VOL.includes(etat.phase);

export const heureA = (mission, s) => {
  const [h, m] = mission.heure.split(':').map(Number);
  const total = (((h * 60 + m + Math.floor(s / 60)) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

function dire(etat, type, code, texte, plus = {}) {
  return { ...etat, messages: [...etat.messages, { s: etat.s, type, code, texte, pause: false, ...plus }] };
}

// Grandeurs déduites, recalculées après chaque pas : elles ne servent jamais d'entrée au pas suivant.
function completer(etat, mission) {
  const t = etat.s / 60;
  const p = puissanceDe(mission, etat);
  const meteo = meteoA(mission.monde, etat, t, etat.alt_ft);
  const vent = ventA(mission.monde, t, etat.alt_ft);
  const vole = etat.phase === 'vol';
  return {
    ...etat,
    t,
    vsol_kt: vole ? vitesseSol(etat.cap, p.vp_kt, vent).kt : 0,
    autonomie_min: (etat.carburant_l / (p.conso_l_h * etat.conso_facteur)) * 60,
    hauteur_ft: enVol(etat) ? etat.alt_ft - meteo.sol_ft : 0,
    relief_ft: meteo.sol_ft,
    meteo: { ...meteo, dans_nuage: enVol(etat) && etat.alt_ft >= meteo.base_ft },
    nuit: obscurite(mission.monde, t),
  };
}

// Ce que le pilote voit : des plages pour la météo, une vitesse sol mesurée qui retarde sur le vent.
const PLAFONDS = [0, 500, 1000, 1500, 2000, 3000, 5000, 8000];
const VISIBILITES = [0, 1500, 3000, 5000, 8000, 10000];
const plage = (bornes, v) => {
  const i = bornes.findLastIndex((b) => v >= b);
  return { min: bornes[i], max: bornes[i + 1] ?? null };
};
export function estimer(etat) {
  const a = etat.mesures[0];
  const duree_s = a ? etat.s - a.s : 0;
  return {
    plafond_ft: etat.meteo.plafond_ft >= PLAFONDS.at(-1) ? null : plage(PLAFONDS, etat.meteo.plafond_ft), // null : pas de plafond
    visi_m: plage(VISIBILITES, etat.meteo.visi_m),
    vsol_kt: duree_s >= 30 ? Math.round(((etat.parcouru_nm - a.nm) * 3600) / duree_s) : null,
    autonomie_min: Math.floor(etat.autonomie_min / 5) * 5,
  };
}

export function demarrer(mission) {
  const d = terrain(mission, mission.depart);
  return evenements(completer({
    s: 0, x: d.x, y: d.y, cap: route(d, terrain(mission, mission.destination)), alt_ft: d.alt_ft, alt_cible_ft: d.alt_ft,
    carburant_l: mission.carburant.defaut_l, puissance: 'croisiere', conso_facteur: 1,
    phase: 'sol', au_sol: d.id, reste_s: 0, cible: null, cap_voulu: null,
    point: null, a_bord: null, qfu: null, atterrissages: [], pointages: [], fermes: [], pannes: [], annonces: [], urgence: false, nuage_s: 0, orage_s: 0,
    parcouru_nm: 0, mesures: [], givre: 0, rechauffage: false,
    faits: [], observations: {}, messages: [], journal: [], fin: null,
  }, mission), mission);
}

// ---------- Événements ----------
const COMPARER = {
  '=': (a, b) => a === b, '!=': (a, b) => a !== b, '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b,
};
export const OPERATEURS = Object.keys(COMPARER);
const VARIABLES = {
  t: (e) => e.t, x: (e) => e.x, y: (e) => e.y, carburant_l: (e) => e.carburant_l, autonomie_min: (e) => e.autonomie_min, alt_ft: (e) => e.alt_ft,
  hauteur_ft: (e) => e.hauteur_ft, plafond_ft: (e) => e.meteo.plafond_ft, visi_m: (e) => e.meteo.visi_m, nuit: (e) => e.nuit,
  phase: (e) => e.phase, cible: (e) => e.cible, en_vol: (e) => enVol(e), au_sol: (e) => e.au_sol,
};
export const NOMS_VARIABLES = Object.keys(VARIABLES);

function vraie([nom, op, valeur], etat, mission) {
  const [cle, id] = nom.split(':');
  let v;
  if (cle === 'distance') v = distance(etat, terrain(mission, id));
  else if (cle === 'fait') v = etat.faits.includes(id);
  else v = VARIABLES[cle](etat);
  return COMPARER[op](v, valeur);
}

function appliquer(etat, effet = {}) {
  const e = { ...etat };
  if (effet.fermer) e.fermes = [...e.fermes, effet.fermer];
  if (effet.ouvrir) e.fermes = e.fermes.filter((id) => id !== effet.ouvrir);
  if (effet.annoncer) e.annonces = [...e.annonces, effet.annoncer];
  if (effet.panne) e.pannes = [...e.pannes, effet.panne];
  if (effet.conso_facteur) e.conso_facteur = effet.conso_facteur;
  if (effet.carburant_l) e.carburant_l = Math.max(0, e.carburant_l + effet.carburant_l);
  return e;
}

function evenements(etat, mission) {
  let e = etat;
  for (const [i, brut] of (mission.evenements ?? []).entries()) {
    const ev = { ...brut, id: brut.id ?? `evenement-${i}` };
    if (ev.type === 'passager' && e.a_bord?.passagers.length === 1) continue; // le pilote est seul
    if (e.faits.includes(ev.id) || !ev.quand.every((c) => vraie(c, e, mission))) continue;
    e = appliquer({ ...e, faits: [...e.faits, ev.id] }, ev.effet);
    if (ev.texte) e = dire(e, ev.type ?? 'info', `evenement:${ev.id}`, ev.texte, { pause: ev.pause !== false });
  }
  return e === etat ? e : completer(e, mission);
}

// ---------- Fins ----------
function finir(etat, code, issue, plus = {}) {
  return { ...etat, phase: 'fini', cible: null, fin: { code, issue, s: etat.s, terrain: null, ...plus } };
}

// Se poser hors d'un terrain : la pente, la nuit et la visibilité décident, jamais le hasard.
function poserCampagne(etat, mission, panne) {
  const d = 0.5;
  const pente = Math.hypot(
    solA(mission.monde, { x: etat.x + d, y: etat.y }) - solA(mission.monde, { x: etat.x - d, y: etat.y }),
    solA(mission.monde, { x: etat.x, y: etat.y + d }) - solA(mission.monde, { x: etat.x, y: etat.y - d }),
  );
  const mal = pente > REGLES.pente_max_ft_nm || (panne && etat.hauteur_ft < REGLES.hauteur_basse_ft) || etat.nuit >= 1 || meteoA(mission.monde, etat, etat.s / 60).visi_m < REGLES.visi_atterrissage_m;
  return finir(etat, panne || 'campagne', mal ? 'mauvaise' : 'mitigee', { pente_ft_nm: Math.round(pente) });
}

// Fermé par un événement de la mission, ou par un NOTAM en vigueur.
export const estFerme = (etat, mission, id) => etat.fermes.includes(id) || Boolean(notamActif(mission, id, 'ferme', etat.s / 60));

export function empechement(etat, mission, id) {
  const lieu = terrain(mission, id);
  const m = meteoA(mission.monde, lieu, etat.s / 60);
  if (estFerme(etat, mission, id)) return 'ferme';
  if (m.visi_m < REGLES.visi_atterrissage_m || m.plafond_ft < REGLES.hauteur_atterrissage_ft) return 'meteo';
  if (obscurite(mission.monde, etat.s / 60) >= 1 && (!lieu.eclaire || notamActif(mission, id, 'sans_balisage', etat.s / 60))) return 'nuit';
  if (travers(lieu, ventSol(mission, lieu, etat.s / 60)) > (mission.avion.travers_max_kt ?? Infinity)) return 'vent';
  return null;
}

export const sensDe = (lieu) => (lieu.piste.qfu ? lieu.piste.qfu.split('/') : []);
// Vent arrière (positif) sur un sens de piste.
export const arriere = (qfu, vent) => -vent.kt * Math.cos(((vent.dir - Number.parseInt(qfu, 10) * 10) * Math.PI) / 180);
// Le sens le plus face au vent ; par vent presque nul, le premier.
export function pisteFace(lieu, vent) {
  const sens = sensDe(lieu);
  return vent.kt < 3 ? sens[0] : [...sens].sort((a, b) => arriere(a, vent) - arriere(b, vent))[0];
}
const longueurUtile = (e, mission, lieu) => avionDe(mission).piste_min_m * (e.qfu ? 1 + (0.2 * Math.max(0, arriere(e.qfu, ventSol(mission, lieu, e.s / 60)))) / REGLES.arriere_kt : 1);
// Limite de vent arrière, rafales comprises : seulement si le pilote a choisi sa piste.
const tropArriere = (e, mission, lieu) => {
  const vent = ventSol(mission, lieu, e.s / 60);
  return Boolean(e.qfu) && arriere(e.qfu, { ...vent, kt: Math.max(vent.kt, vent.raf_kt ?? 0) }) > avionDe(mission).arriere_max_kt;
};

// À la verticale du terrain visé, l'avion s'intègre et se pose seul.
const integrer = (e, lieu) => dire({
  ...e, phase: 'approche', point: null, qfu: null, cible: lieu.id, mesures: [], reste_s: (e.urgence ? REGLES.circuit_urgence_min : REGLES.circuit_min) * 60,
}, 'info', 'integration', `Tu t'intègres pour te poser à ${lieu.nom}.`, { terrain: lieu.id });

function toucher(etat, mission) {
  const id = etat.cible;
  const lieu = terrain(mission, id);
  const obstacle = empechement(etat, mission, id) ?? (tropArriere(etat, mission, lieu) ? 'arriere' : null);
  const base = { ...etat, x: lieu.x, y: lieu.y, alt_ft: lieu.alt_ft, alt_cible_ft: lieu.alt_ft };
  if (obstacle) { // remise de gaz : l'état a changé pendant l'approche
    // Il a vu le terrain : il en connaît maintenant le vent, le plafond et la visibilité.
    const t = etat.s / 60;
    const m = meteoA(mission.monde, lieu, t);
    const vu = { t_min: t, vent: ventSol(mission, lieu, t), visi_m: m.visi_m, plafond_ft: Number.isFinite(m.plafond_ft) ? m.plafond_ft : null };
    return dire({ ...etat, phase: 'attente', reste_s: 0, observations: { ...etat.observations, [id]: vu } }, 'alerte', `remise_de_gaz:${obstacle}`,
      { ferme: `La piste est ${etat.fermes.includes(id) ? 'occupée' : 'fermée'}. Tu remets les gaz.`, meteo: 'Tu ne vois pas assez la piste. Tu remets les gaz.', nuit: 'Il fait nuit et la piste n\'est pas éclairée. Tu remets les gaz.', vent: 'Le vent de travers est trop fort pour cet avion. Tu remets les gaz.', arriere: `Piste ${etat.qfu}, le vent arrière est trop fort pour cet avion. Tu remets les gaz.` }[obstacle], { pause: true, terrain: id });
  }
  const necessaire_m = Math.round(longueurUtile(etat, mission, lieu));
  if (etat.qfu) { // gardé pour le débriefing
    const vent = ventSol(mission, lieu, etat.s / 60);
    base.atterrissages = [...etat.atterrissages, { s: etat.s, terrain: id, qfu: etat.qfu, arriere_kt: Math.round(arriere(etat.qfu, vent)), mieux: pisteFace(lieu, vent), necessaire_m, sans_vent_m: avionDe(mission).piste_min_m, piste_m: lieu.piste.long_m }];
  }
  if (lieu.piste.long_m < longueurUtile(etat, mission, lieu)) return finir(base, 'sortie_de_piste', 'mauvaise', { terrain: id });
  if (id === mission.destination) return finir(base, 'arrivee', 'bonne', { terrain: id });
  return dire({ ...base, phase: 'sol', au_sol: id, cible: null, reste_s: 0, urgence: false, nuage_s: 0, orage_s: 0, givre: 0, rechauffage: false },
    'info', 'pose', `Tu es posé à ${lieu.nom}.`, { pause: true, terrain: id });
}

// ---------- Un pas d'une seconde ----------
function pas(etat, mission) {
  const e = { ...etat, s: etat.s + 1 };
  if (!enVol(e)) return e;
  const t = e.s / 60;
  const avion = avionDe(mission);
  const p = e.phase === 'vol' ? puissanceDe(mission, e) : avion.puissances[0];
  e.carburant_l = Math.max(0, e.carburant_l - (p.conso_l_h * e.conso_facteur) / 3600);

  if (mission.monde.givrage) {
    const monte = givrant(mission.monde, t) && !e.rechauffage;
    e.givre = borner(e.givre + (monte ? 1 / (REGLES.givre_min * 60) : e.rechauffage ? -1 / (REGLES.degivre_min * 60) : 0), 0, 1);
  }

  if (e.phase === 'vol') {
    const vent = ventA(mission.monde, t, e.alt_ft);
    let cap = e.cap_voulu;
    if (e.point || e.cible) {
      const r = route(e, e.point ?? terrain(mission, e.cible));
      cap = tenirRoute(r, p.vp_kt, vent)?.cap ?? r;
    }
    e.cap = angle(e.cap + borner(ecartAngle(e.cap, cap), -REGLES.virage_deg_s, REGLES.virage_deg_s));
    const v = vitesseSol(e.cap, p.vp_kt, vent);
    e.x += v.x / 3600;
    e.y += v.y / 3600;
    e.parcouru_nm += v.kt / 3600;
    if (e.s % 30 === 0) e.mesures = [...e.mesures.filter((m) => m.s >= e.s - REGLES.mesure_s), { s: e.s, nm: e.parcouru_nm }];
  } else e.cap = angle(e.cap + REGLES.virage_deg_s); // attente, approche : cercles sur place

  const vertical = avion.montee_ft_min / 60;
  if (e.phase === 'vol' || e.phase === 'attente') e.alt_ft += borner(e.alt_cible_ft - e.alt_ft, -vertical, vertical);
  else {
    const sol = solA(mission.monde, e);
    e.alt_ft = sol + ((e.alt_ft - sol) * e.reste_s) / (e.reste_s + 1); // descente régulière jusqu'au sol
    e.reste_s -= 1;
  }
  return e;
}

const bord = (e, m) => Math.min(e.x, e.y, m.monde.largeur_nm - e.x, m.monde.hauteur_nm - e.y);
const SEUILS = [ // un message à l'entrée, puis plus rien tant que la situation dure
  ['nuage', (e) => e.meteo.dans_nuage, 'danger', 'Tu es dans les nuages. Tu ne vois plus ni le sol ni l\'horizon.'],
  ['orage', (e) => e.meteo.orage, 'danger', 'Tu entres dans l\'orage. L\'avion est très secoué.'],
  ['bas', (e) => e.phase === 'vol' && e.hauteur_ft < REGLES.hauteur_basse_ft && e.alt_cible_ft - e.relief_ft < REGLES.hauteur_basse_ft, 'alerte', 'Tu es très bas au-dessus du sol.'],
  ['couche', (e) => e.meteo.couche, 'info', 'Une couche blanche cache le sol sous toi.'],
  ['givre', (e) => e.givre >= 0.35, 'alerte', 'Le régime du moteur baisse sans que tu touches aux gaz.'],
  ['nuit', (e) => e.nuit >= 1, 'alerte', 'Il fait nuit.'],
  ['bord', (e, m) => !e.cible && !e.point && bord(e, m) < REGLES.bord_nm, 'alerte', 'Tu approches du bord de la carte.'],
];

function consequences(etat, mission) {
  let e = etat;
  if (!enVol(e)) return e;
  e.nuage_s = e.meteo.dans_nuage ? e.nuage_s + 1 : 0;
  e.orage_s = e.meteo.orage ? e.orage_s + 1 : 0;
  if (e.phase === 'approche' && e.reste_s <= 0) return completer(toucher(e, mission), mission);
  if (e.phase === 'campagne' && e.reste_s <= 0) return poserCampagne(e, mission, null);
  if (e.carburant_l <= 0) return poserCampagne(e, mission, 'panne_seche');
  if (e.givre >= 1) return poserCampagne(e, mission, 'panne_moteur');
  if (e.phase !== 'approche' && e.phase !== 'campagne' && e.hauteur_ft <= 0) return finir(e, 'relief', 'mauvaise');
  if (e.nuage_s >= REGLES.nuage_max_s) return finir(e, 'perte_de_controle', 'mauvaise');
  if (e.orage_s >= REGLES.orage_max_s) return finir(e, 'orage', 'mauvaise');

  for (const [code, test, type, texte] of SEUILS) {
    const actif = test(e, mission);
    if (actif === e.faits.includes(`seuil:${code}`)) continue;
    e = { ...e, faits: actif ? [...e.faits, `seuil:${code}`] : e.faits.filter((f) => f !== `seuil:${code}`) };
    if (actif) e = dire(e, type, code, texte, { pause: true });
  }
  if (e.phase === 'vol' && e.point && distance(e, e.point) < 0.1) {
    const passe = e.point.nom ? `Tu passes ${e.point.nom}.` : 'Tu es au point choisi.';
    e = e.cible ? dire({ ...e, point: null }, 'info', 'point', `${passe} Tu continues vers ${terrain(mission, e.cible).nom}.`)
      : dire({ ...e, point: null, phase: 'attente', cap_voulu: e.cap }, 'info', 'point', `${passe} Tu tournes sur place.`, { pause: true });
  }
  if (e.phase === 'vol' && e.cible && distance(e, terrain(mission, e.cible)) < 0.1) {
    const lieu = terrain(mission, e.cible);
    e = estFerme(e, mission, lieu.id)
      ? dire({ ...e, phase: 'attente' }, 'alerte', 'verticale_ferme', `Tu es à la verticale de ${lieu.nom}. La piste est fermée.`, { pause: true, terrain: lieu.id })
      : integrer(e, lieu);
  }
  if (!e.cible && e.phase === 'vol' && bord(e, mission) < 0) {
    const centre = { x: mission.monde.largeur_nm / 2, y: mission.monde.hauteur_nm / 2 };
    e = dire({ ...e, cap_voulu: Math.round(route(e, centre)) }, 'alerte', 'hors_carte', 'La carte s\'arrête ici. Tu fais demi-tour.', { pause: true });
  }
  return e;
}

// Avance de « secondes » entières. S'arrête plus tôt si un message demande une pause ou si le vol est fini.
export function avancer(etat, mission, secondes) {
  let e = etat;
  for (let i = 0; i < secondes && e.phase !== 'fini'; i++) {
    const avant = e.messages.length;
    e = completer(pas(e, mission), mission);
    e = consequences(e, mission);
    if (e.phase !== 'fini') e = evenements(e, mission);
    if (e.messages.slice(avant).some((m) => m.pause)) break;
  }
  return e;
}

// ---------- Actions du pilote ----------
const verticale = (e, m) => m.monde.terrains.find((t) => distance(e, t) <= REGLES.verticale_nm);
const OBJETS = { observation: 'Tu demandes la météo.', piste: 'Tu demandes l\'état de la piste.', position: 'Tu annonces ta position.', difficulte: 'PAN PAN, PAN PAN, PAN PAN', urgence: 'MAYDAY, MAYDAY, MAYDAY' };
const NATURES = ['meteo', 'carburant', 'moteur', 'electrique', 'perdu'];
export const pointProche = (e, m) => (['vol', 'attente'].includes(e.phase) && m.points?.find((p) => distance(e, p) <= REGLES.pointage_nm && !e.pointages.some((x) => x.id === p.id))) || null;
const entier = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;

// Chaque action : quand elle est possible, puis son effet. Un effet renvoie l'état, ou un texte de refus.
const ACTIONS = {
  partir: {
    si: (e) => e.phase === 'sol',
    faire(e, m, { carburant_l = e.carburant_l, vers = m.destination, via, alt_ft, passagers, bagages_kg = 0 }) {
      const premier = e.journal.every((a) => a.type !== 'partir');
      if (!terrain(m, vers) || vers === e.au_sol) return 'Choisis un autre terrain.';
      if (carburant_l !== e.carburant_l && !premier) return 'Fais d\'abord le plein.';
      if (!entier(carburant_l, 1, m.carburant.max_l)) return `Le réservoir contient ${m.carburant.max_l} L au plus.`;
      if (estFerme(e, m, e.au_sol)) return 'La piste est fermée.';
      const d = terrain(m, e.au_sol);
      const point = via === undefined ? null : m.points?.find((p) => p.id === via);
      if (point === undefined) return 'Point inconnu.';
      if (alt_ft !== undefined && !entier(alt_ft, d.alt_ft + REGLES.hauteur_basse_ft, avionDe(m).alt_max_ft)) return 'Choisis une autre altitude.';
      let { a_bord } = e;
      if (passagers && m.charge) {
        if (!passagers.includes(0) || new Set(passagers).size !== passagers.length || !passagers.every((i) => m.charge.passagers[i]) || !entier(bagages_kg, 0, m.charge.bagages_max_kg)) return 'Vérifie qui est à bord et les bagages.';
        a_bord = { passagers, bagages_kg };
        const charge = chargeDe(m, a_bord, 0).charge_kg - m.charge.max_kg;
        if (charge > 0) return `Personnes et bagages : ${charge} kg de trop pour partir.`;
      }
      const trop = enTrop(m, a_bord, carburant_l);
      if (trop) return `L'avion est trop lourd de ${trop} kg pour partir.`;
      const roulage_l = (avionDe(m).conso_l_h * REGLES.depart_min) / 60;
      return dire({
        ...e, s: e.s + REGLES.depart_min * 60, carburant_l: Math.max(0, carburant_l - roulage_l), phase: 'vol', mesures: [], au_sol: null, cible: vers, point, a_bord, cap: route(d, point ?? terrain(m, vers)),
        alt_ft: d.alt_ft + 500, alt_cible_ft: Math.min(alt_ft ?? altitudeDe(m, d.id), avionDe(m).alt_max_ft), puissance: 'croisiere',
      }, 'action', 'partir', `Décollage vers ${terrain(m, vers).nom}${point ? `, par ${point.nom}` : ''}.`);
    },
  },
  patienter: {
    si: (e) => e.phase === 'sol',
    faire(e, m, { minutes }) {
      if (!entier(minutes, 1, 720)) return 'Choisis une durée.';
      return dire({ ...e, s: e.s + Math.round(minutes) * 60 }, 'action', 'patienter', `Tu attends ${Math.round(minutes)} min au sol.`);
    },
  },
  ravitailler: {
    si: (e, m) => e.phase === 'sol' && Boolean(terrain(m, e.au_sol).services?.includes('carburant')),
    faire(e, m, { carburant_l: voulu }) {
      // Sans quantité : le plein, ou ce que la masse maximale permet.
      const plein = m.carburant.max_l;
      const carburant_l = voulu ?? (enTrop(m, e.a_bord, plein) ? Math.max(e.carburant_l, Math.floor((m.avion.masse_max_kg - chargeDe(m, e.a_bord, 0).total_kg) / (m.carburant.densite_kg_l ?? 0.72))) : plein);
      if (notamActif(m, e.au_sol, 'sans_carburant', e.s / 60)) return 'Il n\'y a pas de carburant ici en ce moment.';
      if (!entier(carburant_l, e.carburant_l, m.carburant.max_l)) return `Choisis entre ${Math.ceil(e.carburant_l)} et ${m.carburant.max_l} L.`;
      const trop = enTrop(m, e.a_bord, carburant_l);
      if (trop) return `L'avion serait trop lourd de ${trop} kg.`;
      return dire({ ...e, s: e.s + REGLES.plein_min * 60, carburant_l }, 'action', 'ravitailler', `Tu as ${Math.round(carburant_l)} L à bord${voulu === undefined && carburant_l < plein ? ' : la masse maximale ne permet pas plus' : ''}.`);
    },
  },
  renoncer: {
    si: (e) => e.phase === 'sol',
    faire: (e, m) => finir(e, e.au_sol === m.depart ? 'reste_au_sol' : 'deroute', 'bonne', { terrain: e.au_sol }),
  },
  aller: {
    si: (e) => ['vol', 'attente'].includes(e.phase),
    faire(e, m, { terrain: id, x, y }) {
      if (id === undefined && x !== undefined) { // un point de la carte, pour contourner : la cible ne change pas
        if (!entier(x, 0, m.monde.largeur_nm) || !entier(y, 0, m.monde.hauteur_nm)) return 'Choisis un point sur la carte.';
        const suite = e.cible ? ` Ensuite, ${terrain(m, e.cible).nom}.` : '';
        return dire({ ...e, phase: 'vol', point: { x, y }, cap_voulu: null }, 'action', 'aller', `Tu vas vers le point choisi.${suite}`);
      }
      const lieu = terrain(m, id);
      if (!lieu) return 'Terrain inconnu.';
      return dire({ ...e, phase: 'vol', cible: id, point: null, cap_voulu: null }, 'action', 'aller', `Tu vas vers ${lieu.nom}.`, { terrain: id });
    },
  },
  demi_tour: {
    si: (e) => e.phase === 'vol',
    faire: (e) => dire({ ...e, cible: null, point: null, cap_voulu: angle(e.cap + 180) }, 'action', 'demi_tour', 'Tu fais demi-tour.'),
  },
  cap: {
    si: (e) => ['vol', 'attente'].includes(e.phase),
    faire(e, m, { cap }) {
      if (!Number.isFinite(cap)) return 'Cap incorrect.';
      const c = Math.round(angle(cap)) % 360;
      return dire({ ...e, phase: 'vol', cible: null, point: null, cap_voulu: c }, 'action', 'cap', `Tu prends le cap ${String(c || 360).padStart(3, '0')}.`);
    },
  },
  altitude: {
    si: (e) => ['vol', 'attente'].includes(e.phase),
    faire(e, m, { alt_ft }) {
      if (!entier(alt_ft, 0, avionDe(m).alt_max_ft)) return `L'avion monte à ${avionDe(m).alt_max_ft} ft au plus.`;
      const sens = alt_ft > e.alt_ft ? 'montes' : 'descends';
      return dire({ ...e, alt_cible_ft: alt_ft }, 'action', 'altitude', `Tu ${sens} à ${Math.round(alt_ft)} ft.`);
    },
  },
  puissance: {
    si: (e) => e.phase === 'vol',
    faire(e, m, { puissance }) {
      const p = avionDe(m).puissances.find((x) => x.id === puissance);
      return p ? dire({ ...e, puissance }, 'action', 'puissance', `Puissance : ${p.nom.toLowerCase()}.`) : 'Puissance inconnue.';
    },
  },
  rechauffage: {
    si: (e) => enVol(e),
    faire: (e) => dire({ ...e, rechauffage: !e.rechauffage }, 'action', 'rechauffage', e.rechauffage ? 'Tu coupes le réchauffage du carburateur.' : 'Tu mets le réchauffage du carburateur.'),
  },
  attendre: {
    si: (e) => e.phase === 'vol',
    faire: (e) => dire({ ...e, phase: 'attente', mesures: [], cap_voulu: e.cap_voulu ?? e.cap }, 'action', 'attendre', 'Tu tournes sur place.'),
  },
  reprendre: {
    si: (e) => e.phase === 'attente',
    faire: (e) => (e.point || e.cible || e.cap_voulu !== null ? dire({ ...e, phase: 'vol' }, 'action', 'reprendre', 'Tu reprends ta route.') : 'Choisis où aller.'),
  },
  observer: {
    si: (e) => e.phase !== 'fini' && !sansRadio(e),
    faire(e, m, { terrain: id }) {
      const lieu = terrain(m, id);
      if (!lieu) return 'Terrain inconnu.';
      const o = derniereObservation(lieu, e.t);
      if (!o) return `${lieu.nom} n'émet pas d'observation.`;
      return dire({ ...e, observations: { ...e.observations, [id]: o } }, 'action', 'observer', `Observation de ${lieu.nom}, émise à ${heureA(m, o.t_min * 60)}.`, { terrain: id, observation: o });
    },
  },
  urgence: {
    si: (e) => enVol(e) && !e.urgence && !e.pannes.includes('electrique'), // sans électricité, ni radio ni transpondeur
    faire: (e) => dire({ ...e, urgence: true }, 'action', 'urgence', 'Tu déclares une urgence. Tu as la priorité.'),
  },
  // Le message part toujours ; il ne reçoit de réponse que si la radio marche et si quelqu'un écoute. Les phrases : radio.js.
  radio: {
    si: (e) => e.phase !== 'fini',
    faire(e, m, { a, objet, nature, intentions = 'cible' }) {
      const suite = (etat, plus) => dire(etat, 'radio', `radio:${objet}`, OBJETS[objet], { a, pause: true, ...plus });
      const marche = !sansRadio(e);
      if (objet === 'observation' || objet === 'piste') {
        const lieu = terrain(m, a);
        if (!lieu) return 'Terrain inconnu.';
        const o = derniereObservation(lieu, e.t);
        const recu = marche && Boolean(o);
        if (objet === 'observation') return suite(recu ? { ...e, observations: { ...e.observations, [a]: o } } : e, recu ? { recu, observation: o } : { recu });
        return suite(e, { recu, etat: e.fermes.includes(a) ? 'bloquee' : estFerme(e, m, a) ? 'notam' : 'libre' });
      }
      if (objet === 'position') return suite(e, { recu: marche });
      if (!['difficulte', 'urgence'].includes(objet) || !NATURES.includes(nature)) return 'Dis quel est le problème.';
      return suite(objet === 'urgence' && marche && enVol(e) ? { ...e, urgence: true } : e, { recu: marche, nature, intentions });
    },
  },
  pointer: {
    si: (e, m) => Boolean(pointProche(e, m)),
    faire(e, m) {
      const p = pointProche(e, m);
      return dire({ ...e, pointages: [...e.pointages, { id: p.id, s: e.s }] }, 'action', 'pointer', `Tu notes l'heure à ${p.nom} : ${heureA(m, e.s)}.`);
    },
  },
  verifier: {
    si: (e) => enVol(e),
    faire: (e) => dire(e, 'action', 'verifier', 'Tu as fait tes vérifications.'),
  },
  piste: {
    si: (e, m) => e.phase === 'approche' && sensDe(terrain(m, e.cible)).length > 1,
    faire: (e, m, { qfu }) => (sensDe(terrain(m, e.cible)).includes(qfu) ? dire({ ...e, qfu }, 'action', 'piste', `Tu prends la piste ${qfu}.`) : 'Piste inconnue.'),
  },
  remise_de_gaz: {
    si: (e) => e.phase === 'approche',
    faire: (e, m) => dire({ ...e, phase: 'attente', reste_s: 0, qfu: null, alt_cible_ft: Math.max(e.alt_cible_ft, terrain(m, e.cible).alt_ft + 1000) }, 'action', 'remise_de_gaz', 'Tu remets les gaz. Tu tournes au-dessus du terrain.'),
  },
  se_poser: {
    si: (e, m) => ['vol', 'attente'].includes(e.phase) && Boolean(verticale(e, m)),
    faire(e, m) {
      const lieu = verticale(e, m);
      if (estFerme(e, m, lieu.id)) return `La piste de ${lieu.nom} est fermée.`;
      return integrer(e, lieu);
    },
  },
  campagne: {
    si: (e) => ['vol', 'attente'].includes(e.phase),
    faire: (e) => dire({ ...e, phase: 'campagne', cible: null, reste_s: REGLES.campagne_min * 60 }, 'action', 'campagne', 'Tu choisis un champ et tu te prépares à t\'y poser.'),
  },
};

export const actionsPossibles = (etat, mission) => (etat.phase === 'fini' ? []
  : Object.keys(ACTIONS).filter((nom) => ACTIONS[nom].si(etat, mission)));

// Une action impossible ne change rien au vol et n'entre pas au journal, mais elle reçoit toujours une réponse.
export function agir(etat, mission, action) {
  const a = ACTIONS[action.type];
  if (!a) throw new Error(`Action inconnue « ${action.type} »`);
  if (etat.phase === 'fini') return etat;
  if (!a.si(etat, mission)) return dire(etat, 'refus', action.type, 'Ce n\'est pas possible maintenant.');
  const suite = a.faire(etat, mission, action);
  if (typeof suite === 'string') return dire(etat, 'refus', action.type, suite);
  const e = completer({ ...suite, journal: [...etat.journal, { s: etat.s, ...action }] }, mission);
  return e.phase === 'fini' ? e : evenements(e, mission);
}

// Refait un vol à partir de ses actions : c'est aussi le format de sauvegarde ({ journal, s }).
// suivi(etat), facultatif, est appelé chaque minute de vol.
export function rejouer(mission, journal, jusqua, suivi) {
  let e = demarrer(mission);
  const aller = (s) => {
    while (e.s < s && e.phase !== 'fini') {
      e = avancer(e, mission, Math.min(60 - (e.s % 60), s - e.s));
      if (suivi && e.s % 60 === 0) suivi(e);
    }
  };
  for (const action of journal) { aller(action.s); e = agir(e, mission, action); }
  aller(jusqua);
  return e;
}
