// Ce qui change d'un vol à l'autre sur une même mission : l'avion choisi et les imprévus. Chargé avec l'écran Préparer.
// Tout tient dans l'action « partir » ({ avion, imprevus, graine }) : le vol se rejoue donc à l'identique.
import { distance, terrain } from './monde.js';
import { avionDe } from './moteur.js';
import { NBSP, html } from './ecrans.js';

// Avions fictifs : valeurs inventées pour l'exercice. « ecole » est celui de la mission, sans changement.
export const AVIONS = [
  { id: 'ecole', nom: 'École', texte: 'L’avion prévu pour cette mission.' },
  { id: 'leger', nom: 'Léger', texte: 'Lent et sobre. Il se pose court, mais le vent de face le freine beaucoup.', avion: { nom: 'Avion léger fictif', tas_kt: 80, conso_l_h: 18, montee_ft_min: 400, piste_min_m: 350, masse_vide_kg: 540, masse_max_kg: 865 } },
  { id: 'voyage', nom: 'Voyage', texte: 'Rapide, mais il consomme plus et demande une piste plus longue.', avion: { nom: 'Avion de voyage fictif', tas_kt: 130, conso_l_h: 42, montee_ft_min: 700, piste_min_m: 700, masse_vide_kg: 680, masse_max_kg: 1005 } },
];
export function avecAvion(mission, id) {
  const choisi = AVIONS.find((a) => a.id === id)?.avion;
  if (!choisi) return mission;
  const { masse_vide_kg, masse_max_kg, ...reste } = choisi;
  return { ...mission, avion: { ...mission.avion, ...reste, ...(mission.charge && { masse_vide_kg, masse_max_kg }) } };
}

export const NOMBRES = [[0, 'Aucun'], [1, 'Un peu'], [2, 'Plus']];
// part : moment du vol direct, de 0 à 1. b : terrain de destination. Les « petits » n'ont pas d'effet : ils occupent le pilote, comme en vrai.
const GRAVES = [
  { id: 'fuite', nom: 'une consommation anormale', part: [0.15, 0.4], type: 'instruments', texte: () => 'La jauge baisse plus vite que d’habitude.', effet: () => ({ conso_facteur: 1.35 }) },
  { id: 'electrique', nom: 'une panne électrique', part: [0.2, 0.6], type: 'instruments', texte: () => 'La radio et les instruments électriques s’éteignent. Le moteur tourne normalement.', effet: () => ({ panne: 'electrique' }) },
  { id: 'piste', nom: 'une piste occupée', part: [0.35, 0.7], type: 'radio', texte: (b) => `${b.nom} : un avion est immobilisé sur la piste. Elle est fermée. Réouverture inconnue.`, effet: (b) => ({ fermer: b.id }) },
  { id: 'malade', nom: 'une personne malade à bord', part: [0.2, 0.6], type: 'passager', texte: () => '« J’ai très mal au ventre et je transpire. Il faut qu’on se pose vite. »' },
];
const PETITS = [
  { id: 'porte', nom: 'une porte mal fermée', part: [0.03, 0.12], type: 'dehors', texte: () => 'Un sifflement et un courant d’air : la porte est mal fermée. L’avion vole normalement.' },
  { id: 'oiseaux', nom: 'un vol d’oiseaux', part: [0.1, 0.8], type: 'dehors', texte: () => 'Un vol d’oiseaux passe juste sous l’aile. Rien n’a touché l’avion.' },
  { id: 'photo', nom: 'une demande de détour', part: [0.2, 0.7], type: 'passager', texte: () => '« C’est ma maison, là, à gauche ! On descend faire un tour au-dessus ? »' },
  { id: 'carte', nom: 'une carte tombée', part: [0.1, 0.7], type: 'toi', texte: () => 'Ta carte a glissé sous le siège. Tu ne peux pas la reprendre sans quitter le dehors des yeux.' },
  { id: 'trafic', nom: 'un avion croisé', part: [0.2, 0.8], type: 'dehors', texte: () => 'Un avion te croise, un peu plus bas, sans avoir parlé à la radio.' },
];
// Suite de nombres entre 0 et 1, toujours la même pour une graine donnée.
function tirage(graine) {
  let n = graine >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = Math.imul(n ^ (n >>> 15), n | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const seul = (partir, mission) => Array.isArray(partir.passagers) && mission.charge && partir.passagers.length === 1;
// partir : l'action, avec son instant s
export function imprevus(mission, partir) {
  const n = [0, 1, 2].includes(partir.imprevus) ? partir.imprevus : 0;
  if (!n || !Number.isInteger(partir.graine)) return [];
  const hasard = tirage(partir.graine);
  const deja = (mission.evenements ?? []).map((ev) => ev.effet ?? {});
  // Jamais deux fois le même problème : la mission a peut-être déjà le sien.
  const permis = (x) => !(x.id === 'fuite' && deja.some((f) => f.conso_facteur)) && !(x.id === 'electrique' && deja.some((f) => f.panne === 'electrique'))
    && !(x.id === 'piste' && deja.some((f) => f.fermer || f.ouvrir)) && !(x.type === 'passager' && seul(partir, mission));
  const tirer = (liste) => {
    const reste = liste.filter(permis);
    return Array.from({ length: Math.min(n, reste.length) }, () => reste.splice(Math.floor(hasard() * reste.length), 1)[0]);
  };
  const b = terrain(mission, mission.destination);
  const vol_min = (distance(terrain(mission, mission.depart), b) / mission.avion.tas_kt) * 60;
  return [...tirer(GRAVES), ...tirer(PETITS)].map((x) => ({
    id: `imprevu-${x.id}`, nom: x.nom, type: x.type, texte: x.texte(b), ...(x.effet && { effet: x.effet(b) }),
    quand: [['t', '>=', Math.round(partir.s / 60 + 3 + vol_min * (x.part[0] + hasard() * (x.part[1] - x.part[0])))], ['en_vol', '=', true]],
  }));
}

// La mission telle que ce vol la joue. journal : les actions du pilote.
export function missionJouee(mission, journal) {
  const partir = journal.find((a) => a.type === 'partir');
  if (!partir) return mission;
  const m = avecAvion(mission, partir.avion);
  const plus = imprevus(m, partir);
  return plus.length ? { ...m, evenements: [...(m.evenements ?? []), ...plus] } : m;
}

const boutons = (titre, champ, choix, voulu) => `<h2 id="titre-${champ}">${titre}</h2><div class="choix choix-trois" role="group" aria-labelledby="titre-${champ}">${choix.map(([v, nom]) => `<button data-${champ}="${v}" aria-pressed="${v === voulu}">${nom}</button>`).join('')}</div>`;
export function blocs(mission, { avion, imprevus: n }) {
  const a = avionDe(mission);
  return `<section class="bloc">${boutons('Ton avion', 'avion', AVIONS.map((x) => [x.id, x.nom]), avion)}
    <p>${AVIONS.find((x) => x.id === avion).texte}</p><p class="discret">${a.tas_kt}${NBSP}kt, ${a.conso_l_h}${NBSP}l/h, ${a.piste_min_m}${NBSP}m de piste au moins. Avion inventé.</p></section>
  <section class="bloc">${boutons('Des imprévus', 'imprevus', NOMBRES, n)}
    <p class="discret">Tirés au sort au départ${NBSP}: panne, passager, piste occupée. Ils changent à chaque vol.</p></section>`;
}
// Pour le débriefing : ce qui s'est vraiment produit pendant ce vol.
export function resumeVariantes(mission, journal, messages) {
  const partir = journal.find((a) => a.type === 'partir');
  const lignes = [];
  const a = AVIONS.find((x) => x.id === partir?.avion && x.avion);
  if (a) lignes.push(`Avion${NBSP}: ${a.nom}.`);
  const venus = (mission.evenements ?? []).filter((ev) => ev.id?.startsWith('imprevu-') && messages.some((m) => m.code === `evenement:${ev.id}`));
  if (venus.length) lignes.push(`Imprévus de ce vol${NBSP}: ${html(venus.map((x) => x.nom).join(', '))}.`);
  else if (partir?.imprevus) lignes.push('Aucun imprévu n’a eu le temps d’arriver.');
  return lignes;
}
