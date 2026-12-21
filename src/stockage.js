// Progression gardée sur l'appareil. Un stockage refusé (navigation privée) ne bloque jamais le jeu.
// en_cours : une partie de partie.js ; termines : { id: date } ; limites : { id: dernières limites choisies }
const CLE = 'simulateur-decisions:v1';
const VIDE = { en_cours: null, termines: {}, limites: {} };

// L'accès à localStorage peut lui-même échouer (cookies bloqués) : il reste donc dans le try.
export function lire(stockage) {
  try { stockage ??= globalThis.localStorage; return { ...VIDE, ...JSON.parse(stockage.getItem(CLE)) }; } catch { return { ...VIDE }; }
}

export function ecrire(donnees, stockage) {
  try { stockage ??= globalThis.localStorage; stockage.setItem(CLE, JSON.stringify(donnees)); return true; } catch { return false; }
}
