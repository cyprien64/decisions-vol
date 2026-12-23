// Ce que l'appareil garde de la version 2 : le vol en cours, les débriefings passés, la dernière préparation.
// Un vol tient dans { mission, journal, s, limites } : le moteur le refait à l'identique. La version 1 garde sa propre clé.
import { idLibre, lireLibre } from './progression.js';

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

// Efface tout le site sur cet appareil, histoires de la version 1 comprises.
export function effacer(stockage) {
  try { stockage ??= globalThis.localStorage; for (const cle of [CLE, 'simulateur-decisions:v1']) stockage.removeItem(cle); } catch { /* rien n'était gardé */ }
}

// Un journal venu d'un fichier : des nombres et des identifiants simples, dans une durée de vol possible. Sinon null.
const JOUR_S = 24 * 3600;
const simple = (x) => typeof x === 'boolean' || (typeof x === 'number' && Math.abs(x) <= JOUR_S) || (typeof x === 'string' && /^[\w/-]{1,40}$/.test(x));
const champSain = (x) => simple(x) || (Array.isArray(x) && x.length <= 20 && x.every(simple)); // listes : passagers, notes
const journalSain = (v) => v.s >= 0 && v.s <= JOUR_S && v.journal.length <= 1000
  && v.journal.every((a, i) => a && Number.isInteger(a.s) && a.s >= (v.journal[i - 1]?.s ?? 0) && a.s <= v.s && typeof a.type === 'string' && Object.values(a).every(champSain));

// Ajoute les débriefings d'un fichier enregistré sur un autre appareil. Rend [carnet, nombre ajouté], ou null pour un fichier inconnu.
// Le fichier vient de l'extérieur : on ne reprend que les champs connus, avec leur type.
export function fusionner(donnees, texte, missions) {
  const lus = lire({ getItem: () => texte }).debriefings
    .filter((v) => journalSain(v) && missions.some((m) => m.id === (lireLibre(v.mission)?.carte ?? v.mission)) && !Number.isNaN(Date.parse(v.date)))
    .map((v) => ({ mission: lireLibre(v.mission) ? idLibre(lireLibre(v.mission)) : v.mission, journal: v.journal, s: v.s, limites: { reserve_min: Number(v.limites?.reserve_min) || VIDE.limites.reserve_min }, litres: Number(v.litres) || undefined, fin: String(v.fin ?? ''), date: v.date, marge: ['conservee', 'reduite', 'perdue'].find((m) => m === v.marge) }));
  if (!lus.length) return [donnees, null];
  const connues = new Set(donnees.debriefings.map((v) => v.date));
  const nouveaux = lus.filter((v) => !connues.has(v.date));
  const debriefings = [...donnees.debriefings, ...nouveaux].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, MAX_DEBRIEFINGS);
  return [{ ...donnees, debriefings }, nouveaux.length];
}
