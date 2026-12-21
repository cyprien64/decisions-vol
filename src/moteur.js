// Moteur de scénarios : fonctions pures, sans DOM ni réseau. Format : docs/FORMAT-SCENARIOS.md
// Une partie se résume à la liste des choix faits : tout le reste se recalcule avec rejouer().

export const MARGES = ['conservee', 'reduite', 'perdue']; // du meilleur au pire
const MAX_BASCULES = 20;

export const versMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

export const versHeure = (minutes) => {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

const COMPARER = {
  '=': (a, b) => a === b,
  '!=': (a, b) => a !== b,
  '<': (a, b) => a < b,
  '<=': (a, b) => a <= b,
  '>': (a, b) => a > b,
  '>=': (a, b) => a >= b,
};
export const OPERATEURS = Object.keys(COMPARER);

// Une condition est [variable, opérateur, valeur]. Une liste de conditions est vraie si toutes le sont.
export function conditionVraie(conditions, etat) {
  return (conditions ?? []).every(([nom, op, valeur]) => {
    const attendu = nom === 'heure' ? versMinutes(valeur) : valeur;
    const actuel = { heure: etat.minutes, carburant_l: etat.carburant_l, ecoule_min: etat.ecoule_min }[nom]
      ?? etat.faits[nom] ?? false;
    return COMPARER[op](actuel, attendu);
  });
}

function entrer(scenario, etat, idEtape) {
  let id = idEtape;
  for (let i = 0; i < MAX_BASCULES; i++) {
    const bascule = scenario.etapes[id].bascules?.find((b) => conditionVraie(b.si, etat));
    if (!bascule) return { ...etat, etape: id };
    id = bascule.vers;
  }
  throw new Error(`Bascules en boucle à partir de l'étape « ${idEtape} »`);
}

export function demarrer(scenario) {
  const { heure, carburant_l, faits } = scenario.etat_initial;
  return entrer(scenario, {
    etape: null, minutes: versMinutes(heure), ecoule_min: 0, carburant_l, faits: { ...faits }, parcours: [],
  }, scenario.depart);
}

export const estFini = (scenario, etat) => Boolean(scenario.etapes[etat.etape].fin);

export const choixPossibles = (scenario, etat) =>
  (scenario.etapes[etat.etape].choix ?? []).filter((c) => conditionVraie(c.si, etat));

export function choisir(scenario, etat, idChoix) {
  const choix = choixPossibles(scenario, etat).find((c) => c.id === idChoix);
  if (!choix) throw new Error(`Choix « ${idChoix} » indisponible à l'étape « ${etat.etape} »`);
  const duree = choix.duree_min ?? 0;
  const conso = choix.conso_l_h ?? scenario.avion.conso_l_h;
  return entrer(scenario, {
    ...etat,
    minutes: etat.minutes + duree,
    ecoule_min: etat.ecoule_min + duree,
    carburant_l: Math.max(0, Math.round((etat.carburant_l - (conso * duree) / 60) * 100) / 100),
    faits: { ...etat.faits, ...choix.faits },
    parcours: [...etat.parcours, { etape: etat.etape, choix: idChoix }],
  }, choix.vers);
}

export const rejouer = (scenario, idsChoix) =>
  idsChoix.reduce((etat, id) => choisir(scenario, etat, id), demarrer(scenario));

// Tout ce que l'écran doit afficher à un instant donné.
export function vue(scenario, etat) {
  const etape = scenario.etapes[etat.etape];
  const conso = scenario.avion.conso_l_h;
  return {
    id: etat.etape,
    etape,
    heure: versHeure(etat.minutes),
    minutes: etat.minutes, // ne revient pas à zéro à minuit : à utiliser pour comparer
    carburant_l: etat.carburant_l,
    autonomie_min: conso > 0 ? Math.floor((etat.carburant_l / conso) * 60) : null,
    alertes: (scenario.alertes ?? []).filter((a) => conditionVraie(a.si, etat)),
    choix: choixPossibles(scenario, etat),
    fini: Boolean(etape.fin),
  };
}

const rang = (choix) => MARGES.indexOf(choix.marge);

// Le bilan sépare la qualité des décisions et le résultat : une bonne issue après une marge perdue est signalée.
export function bilan(scenario, etat) {
  if (!estFini(scenario, etat)) throw new Error('Bilan demandé avant la fin du scénario');
  let courant = demarrer(scenario);
  const decisions = etat.parcours.map(({ choix: id }) => {
    const v = vue(scenario, courant);
    const choix = v.choix.find((c) => c.id === id);
    const meilleur = Math.min(...v.choix.map(rang));
    courant = choisir(scenario, courant, id);
    return { ...v, choix, alternatives: meilleur < rang(choix) ? v.choix.filter((c) => rang(c) === meilleur) : [] };
  });
  const pire = Math.max(0, ...decisions.map((d) => rang(d.choix)));
  const arrivee = vue(scenario, etat);
  return {
    arrivee,
    decisions,
    marge: MARGES[pire],
    moment_cle: pire === 0 ? null : decisions.findIndex((d) => rang(d.choix) === pire),
    chance: arrivee.etape.fin.issue === 'bonne' && MARGES[pire] === 'perdue',
  };
}
