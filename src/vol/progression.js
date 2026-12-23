// Ce que le pilote a déjà travaillé, facteur par facteur, et l'identifiant d'un vol libre. Aucun HTML, aucune note.
import { NOMS_FACTEURS } from './facteurs.js';

export const FACTEURS = Object.keys(NOMS_FACTEURS);

// Un vol libre tient dans son identifiant : libre:<carte>:<facteurs>:<force>:<aller|retour>. Le carnet le retrouve donc sans rien garder d'autre.
export const idLibre = ({ carte, facteurs = [], force = 2, retour = false }) => ['libre', carte, facteurs.join('+'), force, retour ? 'retour' : 'aller'].join(':');
export function lireLibre(id) {
  const [type, carte, liste, force, sens] = id.split(':');
  if (type !== 'libre') return null;
  return { carte, facteurs: (liste ?? '').split('+').filter((f) => FACTEURS.includes(f)), force: [1, 2, 3].includes(Number(force)) ? Number(force) : 2, retour: sens === 'retour' };
}
export const facteursDe = (missions, id) => lireLibre(id)?.facteurs ?? missions.find((m) => m.id === id)?.facteurs ?? [];

// Seuls les facteurs d'au moins une mission sont proposés : l'orientation reviendra avec la sienne.
export const proposes = (missions) => FACTEURS.filter((f) => missions.some((m) => m.facteurs?.includes(f)));

// debriefings : du plus récent au plus ancien
export function progression(debriefings, missions) {
  return proposes(missions).map((facteur) => {
    const vols = debriefings.filter((d) => facteursDe(missions, d.mission).includes(facteur));
    return { facteur, vols: vols.length, marge: vols.find((d) => d.marge)?.marge ?? null };
  });
}
