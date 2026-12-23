// NOTAM : ce qu'ils changent pendant le vol. Le texte brut est dans notam-brut.js, chargé avec le dossier.
const JOURS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
export const CRENEAUX = /^(?:((?:SUN|MON|TUE|WED|THU|FRI|SAT)(?:[ -](?:SUN|MON|TUE|WED|THU|FRI|SAT))*) )?([01]\d|2[0-3])([0-5]\d)-([01]\d|2[0-3])([0-5]\d)$/;
const AN = 26;

// Date complète d'une minute de la mission, en UTC. mois et jour : ceux de la mission.
export function dateDe(mission, t_min) {
  const [h, m] = mission.heure.split(':').map(Number);
  return new Date(Date.UTC(2000 + AN, (mission.mois ?? 1) - 1, mission.jour ?? 15, h, m + Math.floor(t_min)));
}

// « SAT SUN » : ces jours-là ; « MON-FRI » : du premier au dernier compris.
function jourCompris(jours, jour) {
  return jours.split(' ').some((j) => {
    const [a, b = a] = j.split('-').map((x) => JOURS.indexOf(x));
    return a <= b ? jour >= a && jour <= b : jour >= a || jour <= b;
  });
}
function dansCreneau(creneaux, d) {
  const [, jours, h1, m1, h2, m2] = creneaux.match(CRENEAUX);
  const [debut, fin, ici] = [h1 * 60 + Number(m1), h2 * 60 + Number(m2), d.getUTCHours() * 60 + d.getUTCMinutes()];
  const veille = fin <= debut && ici < fin; // créneau commencé la veille
  if (jours && !jourCompris(jours, (d.getUTCDay() + (veille ? 6 : 0)) % 7)) return false;
  return fin > debut ? ici >= debut && ici < fin : ici >= debut || veille;
}
export const actif = (mission, n, t) => t >= n.de_min && (n.a_min === null || t < n.a_min) && (!n.creneaux || dansCreneau(n.creneaux, dateDe(mission, t)));

// Codes qui changent le vol. Les autres se lisent seulement.
export const EFFETS = { QMRLC: 'ferme', QFALC: 'ferme', QFUAU: 'sans_carburant', QLEAS: 'sans_balisage' };
export const notamActif = (mission, id, effet, t) => (mission.notams ?? []).find((n) => n.lieu === id && EFFETS[n.code_q] === effet && actif(mission, n, t)) ?? null;

// La mission telle qu'un vol l'a connue : avant la version 2.1, « partir » n'avait pas de notes et la mission pas de NOTAM. Sinon un vieux vol se rejouerait autrement.
export function missionDuVol(mission, journal) {
  const depart = journal.find((a) => a.type === 'partir');
  return depart && !depart.notes ? { ...mission, notams: [] } : mission;
}
