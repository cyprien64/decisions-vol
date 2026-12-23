// METAR et TAF bruts, fabriqués à partir des valeurs de la mission. Les heures de la mission sont en UTC.
// Les terrains sont fictifs : leur code commence par X. Sans code, leur nom le remplace.
import { derniereObservation } from './monde.js';

const deux = (n) => String(n).padStart(2, '0');
const trois = (n) => String(n).padStart(3, '0');

export function date(mission, t_min) {
  const [h, m] = mission.heure.split(':').map(Number);
  const total = h * 60 + m + t_min;
  const jour = (mission.jour ?? 15) + Math.floor(total / 1440);
  const reste = ((total % 1440) + 1440) % 1440;
  return { jour: deux(jour), h: deux(Math.floor(reste / 60)), m: deux(reste % 60) };
}
const sansAccent = (lieu) => lieu.nom.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase();
export const codeDe = (lieu) => lieu.code ?? sansAccent(lieu);
const vent = ({ dir, kt, raf_kt }) => (kt < 1 ? '00000KT' : `${trois((Math.round(dir / 10) * 10) % 360 || 360)}${deux(Math.round(kt))}${raf_kt ? `G${deux(Math.round(raf_kt))}` : ''}KT`);

// Arrondi vers le bas, au pas du METAR : 50 m sous 800 m, 100 m sous 5 km, 1 km au-delà.
export function visibilite(visi_m) {
  if (visi_m >= 10000) return '9999';
  const pas = visi_m < 800 ? 50 : visi_m < 5000 ? 100 : 1000;
  return String(Math.floor(visi_m / pas) * pas).padStart(4, '0');
}

const BASSE_FT = 5000; // au-dessus, sans cumulonimbus, un bulletin ne donne pas les nuages
function nuages({ plafond_ft, couches, temps }) {
  const liste = couches ?? (plafond_ft === null ? [] : [{ quantite: 'BKN', base_ft: plafond_ft }]);
  const orage = temps?.includes('TS');
  if (orage && !liste.length) return ['SCT040CB']; // un orage a toujours son cumulonimbus ; SCT n'est pas un plafond
  const cb = orage ? Math.max(0, liste.findIndex((n) => ['BKN', 'OVC'].includes(n.quantite))) : -1;
  return liste.map((n, i) => ({ ...n, cb: i === cb })).filter((n) => n.base_ft < BASSE_FT || n.cb)
    .map((n) => `${n.quantite}${trois(Math.floor(n.base_ft / 100))}${n.cb ? 'CB' : ''}`);
}
function ciel(o) {
  const liste = nuages(o);
  if (o.visi_m >= 10000 && !liste.length && !o.temps) return 'CAVOK';
  return [visibilite(o.visi_m), o.temps, liste.join(' ') || 'NSC'].filter(Boolean).join(' ');
}
const degres = (c) => `${Math.round(c) < 0 ? 'M' : ''}${deux(Math.abs(Math.round(c)))}`;

export function metar(mission, lieu, o) {
  const d = date(mission, o.t_min);
  return `${['METAR', codeDe(lieu), `${d.jour}${d.h}${d.m}Z`, vent(o.vent), ciel(o), o.temp_c !== undefined && `${degres(o.temp_c)}/${degres(o.rosee_c)}`, o.qnh !== undefined && `Q${String(Math.floor(o.qnh)).padStart(4, '0')}`].filter(Boolean).join(' ')}=`;
}

const EMIS_AVANT_MIN = 40; // un TAF sort avant le début de sa validité
export function taf(mission, lieu) {
  const periodes = lieu.taf ?? [];
  if (!periodes.length) return null;
  const emis = date(mission, periodes[0].de_min - EMIS_AVANT_MIN);
  const debut = date(mission, periodes[0].de_min);
  const fin = date(mission, periodes.at(-1).a_min);
  const corps = periodes.map((p, i) => {
    const d = date(mission, p.de_min);
    return `${i ? ` FM${d.jour}${d.h}${d.m}` : ''} ${vent(p.vent)} ${ciel(p)}`;
  }).join('');
  return `TAF ${codeDe(lieu)} ${emis.jour}${emis.h}${emis.m}Z ${debut.jour}${debut.h}/${fin.jour}${fin.h}${corps}=`;
}

// Ce que le pilote reçoit à la minute t (0 au départ, plus s'il retarde) : une ligne par terrain qui émet un bulletin.
export const bulletins = (mission, t) => mission.monde.terrains.flatMap((lieu) => {
  const obs = derniereObservation(lieu, t);
  return obs ? [{ id: lieu.id, nom: lieu.nom, code: codeDe(lieu), obs, metar: metar(mission, lieu, obs), taf: taf(mission, lieu) }] : [];
});
