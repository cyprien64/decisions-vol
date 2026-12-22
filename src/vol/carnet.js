// Ce que l'appareil garde de la version 2 : le vol en cours, les débriefings passés, la dernière préparation.
// Un vol tient dans { mission, journal, s, limites } : le moteur le refait à l'identique. La version 1 garde sa propre clé.
const CLE = 'simulateur-decisions:v2';
export const MAX_DEBRIEFINGS = 40;
const VIDE = { vol: null, debriefings: [], limites: { reserve_min: 45 } };

const volValide = (v) => Boolean(v) && typeof v.mission === 'string' && Array.isArray(v.journal) && Number.isInteger(v.s);

export function lire(stockage) {
  try {
    stockage ??= globalThis.localStorage;
    const d = { ...VIDE, ...JSON.parse(stockage.getItem(CLE)) };
    return { ...d, vol: volValide(d.vol) ? d.vol : null, debriefings: (Array.isArray(d.debriefings) ? d.debriefings : []).filter(volValide) };
  } catch { return { ...VIDE }; }
}

export function ecrire(donnees, stockage) {
  try { stockage ??= globalThis.localStorage; stockage.setItem(CLE, JSON.stringify(donnees)); return true; } catch { return false; }
}

// Le plus récent d'abord ; les plus anciens sortent quand le carnet est plein.
export const ranger = (donnees, vol) => ({ ...donnees, vol: null, debriefings: [vol, ...donnees.debriefings].slice(0, MAX_DEBRIEFINGS) });
