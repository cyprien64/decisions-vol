// METAR et TAF bruts, fabriqués à partir des valeurs de la mission. Les heures de la mission sont en UTC.
// Les terrains sont fictifs : leur nom remplace le code OACI.
const deux = (n) => String(n).padStart(2, '0');
const trois = (n) => String(n).padStart(3, '0');

function date(mission, t_min) {
  const [h, m] = mission.heure.split(':').map(Number);
  const total = h * 60 + m + t_min;
  const jour = (mission.jour ?? 15) + Math.floor(total / 1440);
  const reste = ((total % 1440) + 1440) % 1440;
  return { jour: deux(jour), h: deux(Math.floor(reste / 60)), m: deux(reste % 60) };
}
const nom = (lieu) => lieu.nom.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase();
const vent = ({ dir, kt, raf_kt }) => (kt < 1 ? '00000KT' : `${trois(dir || 360)}${deux(kt)}${raf_kt ? `G${deux(raf_kt)}` : ''}KT`);

function ciel({ visi_m, plafond_ft, temps }) {
  if (visi_m >= 10000 && plafond_ft === null && !temps) return 'CAVOK';
  const visi = visi_m >= 10000 ? '9999' : String(Math.floor(visi_m / 100) * 100).padStart(4, '0');
  const nuages = plafond_ft === null ? (temps === 'TS' ? 'BKN040CB' : 'NSC') : `BKN${trois(Math.floor(plafond_ft / 100))}${temps === 'TS' ? 'CB' : ''}`;
  return [visi, temps, nuages].filter(Boolean).join(' ');
}

export function metar(mission, lieu, o) {
  const d = date(mission, o.t_min);
  return `METAR ${nom(lieu)} ${d.jour}${d.h}${d.m}Z ${vent(o.vent)} ${ciel(o)}=`;
}

export function taf(mission, lieu) {
  const periodes = lieu.taf ?? [];
  if (!periodes.length) return null;
  const debut = date(mission, periodes[0].de_min);
  const fin = date(mission, periodes.at(-1).a_min);
  const corps = periodes.map((p, i) => {
    const d = date(mission, p.de_min);
    return `${i ? ` FM${d.jour}${d.h}${d.m}` : ''} ${vent(p.vent)} ${ciel(p)}`;
  }).join('');
  return `TAF ${nom(lieu)} ${debut.jour}${debut.h}${debut.m}Z ${debut.jour}${debut.h}/${fin.jour}${fin.h}${corps}=`;
}
