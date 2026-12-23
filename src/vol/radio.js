// Ce que le pilote dit à la radio, et ce qu'on lui répond. Fonctions pures, chargées au départ du vol.
// En capitales : expressions tirées de la DGAC, SERA v2.3 du 17/01/2026. En minuscules : assemblé par nous. Le détail est dans docs/SOURCES.md.
import { derniereObservation, distance, route, terrain } from './monde.js';
import { heureA, pisteFace } from './moteur.js';

const MOI = 'École 21'; // indicatif inventé
const INFO = 'Information de vol';
const trois = (d) => String(Math.round(d) % 360 || 360).padStart(3, '0');
const dizaine = (d) => trois(Math.round(d / 10) * 10);
const DIRECTIONS = ['au nord', 'au nord-est', 'à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest'];
const NATURES = { meteo: 'météo', carburant: 'carburant', moteur: 'moteur', electrique: 'panne électrique', perdu: 'je suis perdu' };
const NUAGES = { FEW: 'quelques nuages', SCT: 'nuages épars', BKN: 'ciel fragmenté', OVC: 'ciel couvert' };
const de = (nom) => (/^[aeiouyhéèêâîô]/i.test(nom) ? `d'${nom}` : `de ${nom}`);

export function position(mission, e) {
  const t = [...mission.monde.terrains].sort((a, b) => distance(e, a) - distance(e, b))[0];
  const nm = Math.round(distance(e, t));
  if (nm < 1) return `verticale ${t.nom}`;
  return `${nm} mille${nm > 1 ? 's' : ''} ${DIRECTIONS[Math.round(route(t, e) / 45) % 8]} ${de(t.nom)}`;
}
const altitude = (e) => `${Math.round(e.alt_ft / 100) * 100} pieds`;
const visi = (m) => (m >= 10000 ? '10 kilomètres ou plus' : m >= 5000 ? `${Math.floor(m / 1000)} kilomètres` : `${m} mètres`);
const nuages = (o) => (o.couches?.length ? o.couches.map((c) => `${NUAGES[c.quantite]} ${c.base_ft} pieds`).join(', ') : o.plafond_ft === null ? 'pas de plafond' : `plafond ${o.plafond_ft} pieds`);
const vent = (v) => `VENT ${v.kt ? `${trois(v.dir)} degrés, ${v.kt} nœuds${v.raf_kt ? `, rafales ${v.raf_kt}` : ''}` : 'calme'}`;

// m : un message « radio:… » du moteur ; e : l'état au même instant. Rend { toi, qui, reponse } ; reponse null : personne n'a répondu.
export function echange(mission, e, m) {
  const objet = m.code.slice('radio:'.length);
  const lieu = terrain(mission, m.a);
  const rendre = (toi, qui, reponse) => ({ toi, qui, reponse: m.recu ? reponse() : null });
  if (objet === 'observation') {
    const o = m.observation;
    return rendre(`${lieu.nom}, ${MOI}, demande vent, visibilité et QNH.`, lieu.nom, () => [
      `${MOI}, ${lieu.nom}, observation de ${heureA(mission, o.t_min * 60)} : PISTE ${pisteFace(lieu, o.vent)}`, vent(o.vent), `visibilité ${visi(o.visi_m)}`, nuages(o), o.qnh && `QNH ${o.qnh}`,
    ].filter(Boolean).join(', ') + '.');
  }
  if (objet === 'piste') {
    return rendre(`${lieu.nom}, ${MOI}, demande état de la piste.`, lieu.nom, () => {
      const qfu = pisteFace(lieu, derniereObservation(lieu, m.s / 60).vent);
      if (m.etat === 'notam') return `${MOI}, piste ${qfu} fermée.`;
      return m.etat === 'bloquee' ? `${MOI}, PISTE ${qfu} BLOQUÉE. RAPPELEZ INTENTIONS.` : `${MOI}, PAS DE TRAFIC CONNU PISTE ${qfu}.`;
    });
  }
  const cible = terrain(mission, e.cible);
  const vers = cible ? `vers ${cible.nom}` : `cap ${dizaine(e.cap)}`;
  if (objet === 'position') return rendre(`${INFO}, ${MOI}, ${position(mission, e)}, ${heureA(mission, m.s)}, ${altitude(e)}, ${vers}.`, INFO, () => `${MOI}, reçu.`);
  const mot = objet === 'urgence' ? 'MAYDAY' : 'PAN PAN';
  const intention = { cible: cible ? `vers ${cible.nom}` : 'je garde ce cap', cap: 'je garde ce cap', demi_tour: 'demi-tour', campagne: 'atterrissage en campagne' }[m.intentions];
  const carburant = m.nature === 'carburant' && objet === 'urgence';
  return rendre(`${mot}, ${mot}, ${mot}, ${carburant ? 'CARBURANT, ' : ''}${INFO}, ${MOI}, ${carburant ? '' : `${NATURES[m.nature]}, `}${intention}, ${position(mission, e)}, ${altitude(e)}, cap ${dizaine(e.cap)}.`, INFO, () => `${MOI}, ${mot} reçu.`);
}

// Annonces d'arrivée : personne n'y répond.
export const annonces = {
  circuit: (mission, e) => `${MOI}, ${position(mission, e)}, ${altitude(e)}, POUR ATTERRISSAGE.`,
  vent_arriere: (qfu) => `${MOI}, VENT ARRIÈRE piste ${qfu}.`,
  finale: (qfu) => `${MOI}, FINALE piste ${qfu}.`,
  remise_de_gaz: () => `${MOI}, JE REMETS LES GAZ.`,
};
