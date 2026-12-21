// Une partie : les choix faits, les infos consultées et les limites du pilote. Fonctions pures, objet sauvegardable en JSON.
import { bilan, rejouer, versMinutes, vue } from './moteur.js';

// limites : { plafond_ft: 1500, … } ; infos : { "<n° de décision>": [n° des infos ouvertes] }
export const nouvelle = (scenario, limites = {}) => ({ scenario: scenario.id, limites, choix: [], infos: {} });

export const decider = (partie, idChoix) => ({ ...partie, choix: [...partie.choix, idChoix] });

export function consulter(partie, numero) {
  const n = partie.choix.length;
  const ouvertes = partie.infos[n] ?? [];
  return ouvertes.includes(numero) ? partie : { ...partie, infos: { ...partie.infos, [n]: [...ouvertes, numero] } };
}

// Garde les décisions d'avant n ; efface les suivantes et les infos ouvertes à partir de n.
export const rejouerDepuis = (partie, n) => ({
  ...partie,
  choix: partie.choix.slice(0, n),
  infos: Object.fromEntries(Object.entries(partie.infos).filter(([k]) => Number(k) < n)),
});

// null si la partie sauvegardée ne correspond plus au scénario (mise à jour du site).
export function restaurer(scenario, partie) {
  try {
    if (partie.scenario !== scenario.id) return null;
    rejouer(scenario, partie.choix);
    return { ...nouvelle(scenario), ...partie };
  } catch { return null; }
}

// Écran de vol : la vue du moteur, les infos déjà ouvertes et la météo de l'étape d'avant (null au départ).
export function ecranVol(scenario, partie) {
  const etat = rejouer(scenario, partie.choix);
  const passees = etat.parcours.map((p) => scenario.etapes[p.etape]);
  return {
    ...vue(scenario, etat),
    infos_ouvertes: partie.infos[partie.choix.length] ?? [],
    meteo_avant: passees.at(-1)?.meteo ?? null,
    trajet: [...passees, scenario.etapes[etat.etape]].map((e) => e.position),
  };
}

const valeur = (v, champ) => ({ heure: v.heure, autonomie_min: v.autonomie_min }[champ] ?? v.etape.meteo?.[champ]);

function comparerLimite(limite, choisie, b) {
  const { champ, sens } = limite;
  const franchit = (v) => {
    const x = valeur(v, champ);
    if (x === undefined || x === null) return false;
    const ecart = champ === 'heure' ? v.minutes - versMinutes(choisie) : x - choisie;
    return sens === 'min' ? ecart < 0 : ecart > 0;
  };
  // Heure et autonomie se jugent à l'arrivée, la météo à la première décision concernée.
  if (champ === 'autonomie_min' || champ === 'heure') {
    return { ...limite, choisie, franchie: franchit(b.arrivee), valeur: valeur(b.arrivee, champ), decision: null, poursuit: null };
  }
  const n = b.decisions.findIndex(franchit);
  if (n < 0) return { ...limite, choisie, franchie: false, valeur: null, decision: null, poursuit: null };
  return { ...limite, choisie, franchie: true, valeur: valeur(b.decisions[n], champ), decision: n, poursuit: b.decisions[n].choix.poursuit };
}

export function debriefing(scenario, partie) {
  const b = bilan(scenario, rejouer(scenario, partie.choix));
  return {
    ...b,
    decisions: b.decisions.map((d, n) => ({
      ...d,
      infos_non_ouvertes: (d.etape.infos ?? []).filter((_, i) => !(partie.infos[n] ?? []).includes(i)),
    })),
    limites: scenario.briefing.limites.filter((l) => partie.limites[l.champ] !== undefined)
      .map((l) => comparerLimite(l, partie.limites[l.champ], b)),
  };
}
