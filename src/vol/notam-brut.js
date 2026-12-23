// NOTAM bruts, fabriqués à partir des champs de la mission, et leur explication. Rien n'est réel : la région et les terrains sont inventés.
// Structure : exemple de la DGAC et EASA NPA 2016-02. Codes Q : FAA, NOTAM Appendix B.
import { codeDe } from './bulletin.js';
import { dateDe } from './notam.js';

const NBSP = '\u00a0';
const chiffres = (n, taille) => String(n).padStart(taille, '0');
const nombre = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '\u202f');
const SUJETS = {
  FA: 'terrain', FU: 'carburant', FF: 'incendie et secours', MR: 'piste', MX: 'voie de circulation', LE: 'balisage lumineux de piste', LR: 'balisage lumineux du terrain',
  OB: 'obstacle', OL: 'feux d’obstacle', WP: 'parachutage', WG: 'planeurs', WU: 'aéronefs sans équipage', WA: 'présentation en vol', WE: 'exercices', RT: 'zone réglementée temporaire', RD: 'zone dangereuse',
};
const ETATS = {
  LC: 'fermé', AS: 'hors service', AU: 'non disponible', AH: 'horaires modifiés', LT: 'limité', LW: 'aura lieu', CE: 'dressé', HW: 'travaux en cours', HX: 'oiseaux', CA: 'activé', CH: 'modifié', LP: 'interdit', XX: 'voir le texte',
};
const PORTEES = { A: 'aux abords du terrain', E: 'en route', W: 'zone à éviter en route' };
const OBJETS = { MR: 'NBO', FA: 'NBO', FU: 'BO', LE: 'BO', LR: 'BO' }; // les autres : M, divers
const JOURS = { SUN: 'dimanche', MON: 'lundi', TUE: 'mardi', WED: 'mercredi', THU: 'jeudi', FRI: 'vendredi', SAT: 'samedi' };

const dix = (d) => [d.getUTCFullYear() % 100, d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes()].map((n) => chiffres(n, 2)).join('');
const enClair = (d) => `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })} à ${chiffres(d.getUTCHours(), 2)}${NBSP}h${NBSP}${chiffres(d.getUTCMinutes(), 2)} UTC`;
const heures = (t) => t.replace(/(\d\d)(\d\d)/g, `$1${NBSP}h${NBSP}$2`).replace('-', ' à ');
// Carte fictive : son coin bas gauche est à 0° N, 0° E, en pleine mer. À l'équateur, 1 NM vaut 1 minute dans les deux sens.
const position = (n) => { const v = Math.round(n); return [Math.floor(v / 60), v % 60]; };

// Renvoie { id, brut, groupes: [{ groupe, sens }] }.
export function notam(mission, n) {
  const region = mission.region ?? 'XFIR';
  const lieu = mission.monde.terrains.find((t) => t.id === n.lieu);
  const place = n.x === undefined ? lieu : n;
  const rayon = Math.max(1, Math.round(n.rayon_nm ?? 5));
  const [lat, lon] = [position(place.y), position(place.x)];
  const niveaux = n.bas === undefined ? '000/999' : `${chiffres(Math.floor(n.bas / 100), 3)}/${chiffres(Math.ceil(n.haut / 100), 3)}`;
  const q = `Q) ${region}/${n.code_q}/IV/${OBJETS[n.code_q.slice(1, 3)] ?? 'M'}/${n.portee}/${niveaux}/${lat.map((v) => chiffres(v, 2)).join('')}N${chiffres(lon[0], 3)}${chiffres(lon[1], 2)}E${chiffres(rayon, 3)}`;
  const ou = lieu ? codeDe(lieu) : region;
  const [debut, fin] = [dateDe(mission, n.de_min), n.a_min === null ? null : dateDe(mission, n.a_min)];
  const alt = (ft) => (ft === 0 ? 'SFC' : `${ft}FT AMSL`);
  const [sujet, etat] = [SUJETS[n.code_q.slice(1, 3)], ETATS[n.code_q.slice(3)]];
  const portee = [...n.portee].map((p) => PORTEES[p]).join(', ');
  const jours = n.creneaux?.replace(/ ?\d{4}-\d{4}$/, '');
  const groupes = [
    [`${n.id} NOTAMN`, `Nouveau NOTAM, numéro ${n.id}`],
    [q, `Région ${region} (fictive). Sujet${NBSP}: ${sujet ?? 'voir le texte'}. État${NBSP}: ${etat ?? 'voir le texte'}. Pour tous les vols, ${portee}. Rayon${NBSP}: ${rayon}${NBSP}NM`],
    [`A) ${ou}`, lieu ? `Terrain${NBSP}: ${lieu.nom}` : `Toute la région ${region}`],
    [`B) ${dix(debut)}`, `Début${NBSP}: ${enClair(debut)}`],
    [`C) ${fin ? dix(fin) : 'PERM'}`, fin ? `Fin${NBSP}: ${enClair(fin)}` : 'Permanent'],
    n.creneaux && [`D) ${n.creneaux}`, `${jours ? 'Seulement ' : 'Chaque jour '}${jours ? `${jours.replace(/[A-Z]{3}/g, (j) => JOURS[j]).replaceAll('-', ' à ').replaceAll(/(\w) (?!à )(?<!à )/g, '$1, ')}, ` : ''}de ${heures(n.creneaux.slice(-9))} UTC`],
    [`E) ${n.texte.replaceAll('’', '\'')}`, n.decode],
    n.bas !== undefined && [`F) ${alt(n.bas)}`, n.bas === 0 ? 'À partir du sol' : `À partir de ${nombre(n.bas)}${NBSP}ft d’altitude`],
    n.haut !== undefined && [`G) ${alt(n.haut)}`, `Jusqu’à ${nombre(n.haut)}${NBSP}ft d’altitude`],
  ].filter(Boolean);
  const t = groupes.map(([g]) => g);
  const brut = [t[0], t[1], t.filter((g) => /^[ABC]\) /.test(g)).join(' '), t.find((g) => g.startsWith('D) ')), t.find((g) => g.startsWith('E) ')), t.filter((g) => /^[FG]\) /.test(g)).join(' ')].filter(Boolean).join('\n');
  return { id: n.id, brut, groupes: groupes.map(([groupe, sens]) => ({ groupe, sens })) };
}
