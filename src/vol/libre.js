// Vol libre : fabrique une mission à partir d'une carte et de facteurs cochés. Mêmes choix, même vol : aucun hasard.
// Le pilote sait quels facteurs il a cochés, mais pas où ni quand ils arrivent.
import { distance, meteoA, terrain, ventA } from './monde.js';

const FOIS = { 1: 0.7, 2: 1, 3: 1.3 }; // force : léger, moyen, fort
const NOMS = {
  vent: 'vent', carburant: 'carburant', plafond: 'plafond', visibilite: 'visibilité', orage: 'orage', brouillard: 'brouillard', nuit: 'nuit',
  panne: 'panne électrique', passagers: 'passagers', fatigue: 'fatigue', piste: 'piste occupée', orientation: 'position perdue',
};

// carte : une mission existante, dont on reprend terrains, relief, repères, avion et sources.
export function creerVolLibre(carte, { depart = carte.depart, destination = carte.destination, facteurs = [], heure = facteurs.includes('nuit') ? '16:30' : '10:00', force = 2 } = {}) {
  const f = FOIS[force];
  const a = facteurs.includes.bind(facteurs);
  const [d, b] = [terrain(carte, depart), terrain(carte, destination)];
  const nm = distance(d, b);
  const u = { x: (b.x - d.x) / nm, y: (b.y - d.y) / nm };
  const sur = (part, cote = 0) => ({ x: d.x + (b.x - d.x) * part - u.y * cote, y: d.y + (b.y - d.y) * part + u.x * cote }); // cote : NM à gauche de la route
  const vol_min = (nm / carte.avion.tas_kt) * 60;
  const face = ((Math.atan2(u.x, u.y) * 180) / Math.PI + 360) % 360; // le vent de face vient de la destination
  const calme = [{ t_min: 0, dir: Math.round(face), kt: 8 }];
  const masses = [];
  const evenements = [];
  const quand = (part) => [['t', '>=', Math.round(3 + vol_min * part)], ['en_vol', '=', true]];

  if (a('plafond')) masses.push({ id: 'plafond', type: 'plafond', ...sur(0.85), rayon_nm: Math.min(30, nm * 0.4), plafond_ft: Math.round((b.alt_ft + 1300 / f) / 100) * 100, dx: -u.x * 8 * f, dy: -u.y * 8 * f, debut_min: Math.round(vol_min * 0.2) });
  if (a('visibilite')) masses.push({ id: 'brume', type: 'visi', ...sur(0.8), rayon_nm: Math.min(30, nm * 0.4), visi_m: { 1: 4000, 2: 2500, 3: 1300 }[force], debut_min: Math.round(vol_min * 0.2) });
  if (a('brouillard')) masses.push({ id: 'brouillard', type: 'brouillard', ...sur(1), rayon_nm: 8, visi_m: 600, plafond_ft: b.alt_ft + 200, sommet_ft: b.alt_ft + 900, debut_min: Math.round(vol_min * 0.5) });
  if (a('orage')) { // il coupe la route au moment où l'avion arrive aux deux tiers
    const t_h = (vol_min * 0.65) / 60;
    const kt = 15 * f;
    masses.push({ id: 'orage', type: 'orage', ...sur(0.65, kt * t_h), rayon_nm: 6 * f, dx: u.y * kt, dy: -u.x * kt, plafond_ft: b.alt_ft + 1500, visi_m: 3000 });
  }
  if (a('carburant')) evenements.push({ id: 'fuite', quand: quand(0.25), type: 'instruments', texte: 'La jauge baisse plus vite que d\'habitude.', effet: { conso_facteur: 1 + 0.3 * f } });
  if (a('panne')) evenements.push({ id: 'electrique', quand: quand(0.4), type: 'instruments', texte: 'La radio et les instruments électriques s\'éteignent. Le moteur tourne normalement.', effet: { panne: 'electrique' } });
  if (a('orientation')) evenements.push({ id: 'perdu', quand: quand(0.35), type: 'dehors', texte: 'Tu ne reconnais plus les repères au sol. Ta position n\'apparaît plus sur la carte.', effet: { panne: 'position' } });
  if (a('passagers')) evenements.push({ id: 'malade', quand: quand(0.45), type: 'passager', texte: '« Je ne me sens pas bien. On peut se poser bientôt ? »' });
  if (a('fatigue')) evenements.push({ id: 'fatigue', quand: quand(0.55), type: 'info', texte: 'Tu relis deux fois la même fréquence. Tu te sens fatigué.' });
  if (a('piste')) evenements.push({ id: 'piste', quand: [[`distance:${destination}`, '<', 15]], type: 'radio', texte: `Un avion est immobilisé sur la piste de ${b.nom}. La piste est fermée.`, effet: { fermer: destination } });

  const monde = {
    ...carte.monde,
    vent: a('vent') ? [...calme, { ...calme[0], t_min: 10 }, { ...calme[0], t_min: Math.round(10 + vol_min * 0.5), kt: Math.round(32 * f) }] : calme,
    ciel: { plafond_ft: null, visi_m: 15000 }, masses, givrage: undefined,
    coucher_min: a('nuit') ? Math.round(vol_min * 0.6) : undefined,
    nuit_min: a('nuit') ? Math.round(vol_min * 0.6) + 30 : undefined,
  };
  // Les terrains qui émettent des observations donnent toutes les 30 min la météo du monde, à l'instant de l'observation.
  const observer = (t) => Array.from({ length: 13 }, (_, i) => {
    const t_min = -30 + i * 30;
    const m = meteoA(monde, t, t_min);
    const v = ventA(monde, t_min, 0);
    const plafond_ft = m.plafond_ft < 5000 ? Math.round(m.plafond_ft / 100) * 100 : null;
    const temps = m.orage ? 'TS' : m.visi_m < 1000 ? 'FG' : m.visi_m < 5000 ? 'BR' : undefined;
    const connue = t.observations[0]; // température et pression de la carte ; dans la brume, l'air est presque saturé
    const reel = connue.temp_c === undefined ? {} : { temp_c: connue.temp_c, rosee_c: m.visi_m < 5000 ? connue.temp_c - (m.visi_m < 1000 ? 0 : 1) : connue.rosee_c, qnh: connue.qnh };
    return { t_min, ...reel, vent: { dir: (Math.round(v.dir / 10) * 10) % 360 || 360, kt: Math.round(v.kt) }, visi_m: Math.min(10000, Math.round(m.visi_m / 100) * 100), plafond_ft, ...(temps && { temps }) };
  });
  monde.terrains = carte.monde.terrains.map((t) => ({ ...t, taf: t.taf?.length ? [{ de_min: -60, a_min: Math.min(480, 23 * 60 - Number(heure.slice(0, 2)) * 60 - Number(heure.slice(3))), vent: { dir: (Math.round(face / 10) * 10) % 360 || 360, kt: 8 }, visi_m: 10000, plafond_ft: null }] : undefined, // la prévision est calme : les facteurs sont des surprises
      observations: t.observations?.length ? observer(t) : [] }));

  const liste = facteurs.map((x) => NOMS[x]).join(', ');
  return {
    ...carte, id: 'vol-libre', titre: `De ${d.nom} à ${b.nom}`, theme: 'Vol libre', depart, destination, heure, facteurs, evenements, monde,
    notams: undefined, // ils sont datés pour la mission d'origine
    resume: liste ? `Avec : ${liste}.` : 'Sans difficulté ajoutée.',
    briefing: `Tu pars de ${d.nom} vers ${b.nom}. ${liste ? `Tu as choisi : ${liste}. À toi de voir où et quand.` : 'La météo est calme.'}`,
    prevision: { texte: 'Vent faible, ciel dégagé, visibilité supérieure à 10 km au départ. La suite peut changer.', vent: calme, ciel: { plafond_ft: null, visi_m: 10000 } },
    lecons: ['Compare ce que tu savais à chaque minute avec ce que tu as décidé.'],
  };
}
