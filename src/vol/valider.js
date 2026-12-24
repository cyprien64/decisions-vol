// Contrôle d'une mission : forme et liens. Le contenu se juge en jouant (tests/missions.test.js).
import { CRENEAUX } from './notam.js';
import { NOMS_VARIABLES, OPERATEURS } from './moteur.js';

const texte = (v) => typeof v === 'string' && v.trim() !== '';
const nombre = Number.isFinite;
const DONNEE_REELLE = /\bLF[A-Z]{2}\b|\b1[1-3]\d[.,]\d{2,3}\b/;
const MASSES = ['plafond', 'visi', 'orage', 'brouillard'];
const PANNES = ['radio', 'position', 'electrique'];
export const FACTEURS = ['vent', 'carburant', 'plafond', 'visibilite', 'orage', 'brouillard', 'nuit', 'panne', 'passagers', 'fatigue', 'piste', 'orientation'];
export const QUANTITES = ['FEW', 'SCT', 'BKN', 'OVC'];
const CODE = /^X[A-Z]{3}$/; // aucun terrain réel n'a un indicatif de cette forme
const EFFETS = ['annoncer', 'fermer', 'ouvrir', 'panne', 'conso_facteur', 'carburant_l'];

export function valider(m, { publication = true } = {}) {
  const erreurs = [];
  const exiger = (ok, message) => { if (!ok) erreurs.push(message); return Boolean(ok); };
  exiger(m.format === 1, 'format : doit valoir 1');
  exiger(/^[a-z0-9-]+$/.test(m.id ?? ''), 'id : minuscules, chiffres et tirets');
  exiger(m.mois === undefined || (Number.isInteger(m.mois) && m.mois >= 1 && m.mois <= 12), 'mois : de 1 à 12');
  for (const c of ['titre', 'theme', 'resume', 'briefing']) exiger(texte(m[c]), `${c} : texte manquant`);
  exiger(/^([01]\d|2[0-3]):[0-5]\d$/.test(m.heure ?? ''), 'heure : format HH:MM');
  exiger(m.avion?.fictif === true && m.avion.tas_kt > 0 && m.avion.conso_l_h > 0, 'avion : fictif = true, tas_kt et conso_l_h');
  for (const c of ['travers_max_kt', 'arriere_max_kt']) exiger(m.avion?.[c] === undefined || m.avion[c] > 0, `avion.${c} : nombre positif`);
  for (const f of m.facteurs ?? []) exiger(FACTEURS.includes(f), `facteurs : « ${f} » inconnu`);
  const c = m.carburant ?? {};
  exiger(c.densite_kg_l === undefined || (c.densite_kg_l > 0.6 && c.densite_kg_l < 0.9), 'carburant.densite_kg_l : entre 0,6 et 0,9');
  exiger(m.region === undefined || CODE.test(m.region), 'region : X suivi de 3 majuscules');
  exiger(c.defaut_l > 0 && c.max_l >= c.defaut_l && nombre(c.reserve_min), 'carburant : defaut_l, max_l et reserve_min');
  exiger(m.lecons?.length > 0 && m.lecons.every(texte), 'lecons : au moins une');
  const reel = JSON.stringify({ ...m, sources: null }).match(DONNEE_REELLE);
  exiger(!reel, `code de terrain ou fréquence réels interdits : « ${reel?.[0]} »`);
  for (const [id, s] of Object.entries(m.sources ?? {})) {
    exiger(texte(s.titre) && /^https:\/\//.test(s.url ?? ''), `sources.${id} : titre et url en https`);
    exiger(s.statut === 'verifie' || (s.statut === 'a_verifier' && !publication), `sources.${id} : source non vérifiée`);
  }

  const w = m.monde ?? {};
  const dedans = (x, y) => nombre(x) && nombre(y) && x >= 0 && y >= 0 && x <= w.largeur_nm && y <= w.hauteur_nm;
  const verifierVent = (liste, ou) => exiger(liste?.length > 0 && liste.every((v, i) => nombre(v.t_min) && nombre(v.dir) && v.kt >= 0 && (!i || v.t_min > liste[i - 1].t_min)), `${ou} : t_min croissants, dir et kt`);
  const verifierCiel = (v, ou) => exiger(v && (v.plafond_ft === null || nombre(v.plafond_ft)) && v.visi_m > 0, `${ou} : plafond_ft (ou null) et visi_m`);
  // METAR et TAF : ce qui est écrit doit dire la même chose que plafond_ft et visi_m, les valeurs du moteur.
  const verifierBulletin = (o, ou) => {
    verifierCiel(o, ou);
    exiger((o.temp_c === undefined) === (o.rosee_c === undefined) && !(o.rosee_c > o.temp_c), `${ou} : temp_c et rosee_c ensemble, rosee_c au plus égale à temp_c`);
    exiger(o.qnh === undefined || (o.qnh > 940 && o.qnh < 1060), `${ou}.qnh : en hPa`);
    if (o.temps?.includes('FG')) exiger(o.visi_m < 1000, `${ou} : FG veut dire moins de 1 000 m de visibilité`);
    if (o.temps?.includes('BR')) exiger(o.visi_m >= 1000 && o.visi_m <= 5000, `${ou} : BR veut dire entre 1 000 et 5 000 m de visibilité`);
    if (!o.couches) return;
    exiger(o.couches.every((n, i, l) => QUANTITES.includes(n.quantite) && n.base_ft >= 0 && n.base_ft % 100 === 0 && (!i || n.base_ft > l[i - 1].base_ft)), `${ou}.couches : quantite, base_ft par centaines, de bas en haut`);
    const plafond = o.couches.find((n) => ['BKN', 'OVC'].includes(n.quantite))?.base_ft ?? null;
    exiger(plafond === (o.plafond_ft === null ? null : Math.floor(o.plafond_ft / 100) * 100), `${ou}.couches : la première couche BKN ou OVC est à plafond_ft`);
  };
  verifierVent(w.vent, 'monde.vent');
  verifierCiel(w.ciel, 'monde.ciel');
  verifierVent(m.prevision?.vent, 'prevision.vent');
  verifierCiel(m.prevision?.ciel, 'prevision.ciel');
  exiger(texte(m.prevision?.texte), 'prevision.texte : texte manquant');
  exiger((w.givrage ?? []).every((g) => g.a_min > g.de_min), 'monde.givrage : de_min avant a_min');
  exiger((w.coucher_min === undefined) === (w.nuit_min === undefined) && !(w.nuit_min <= w.coucher_min), 'monde : coucher_min avant nuit_min, ou aucun des deux');

  const ids = new Set();
  const codes = new Set([m.region]);
  for (const t of w.terrains ?? []) {
    exiger(texte(t.id) && !ids.has(t.id), `terrains.${t.id} : id manquant ou en double`);
    ids.add(t.id);
    exiger(texte(t.nom) && dedans(t.x, t.y) && nombre(t.alt_ft) && t.piste?.long_m > 0, `terrains.${t.id} : nom, x, y dans la carte, alt_ft et piste.long_m`);
    exiger(m.avion?.travers_max_kt === undefined || /^\d\d/.test(t.piste?.qfu ?? ''), `terrains.${t.id}.piste.qfu : nécessaire avec travers_max_kt`);
    (t.observations ?? []).forEach((o, i, l) => {
      exiger(nombre(o.t_min) && (!i || o.t_min > l[i - 1].t_min) && o.vent, `terrains.${t.id}.observations[${i}] : t_min croissants et vent`);
      verifierBulletin(o, `terrains.${t.id}.observations[${i}]`);
    });
    (t.taf ?? []).forEach((p, i, l) => {
      exiger(p.a_min > p.de_min && (!i || p.de_min === l[i - 1].a_min) && p.vent, `terrains.${t.id}.taf[${i}] : périodes qui se suivent et vent`);
      verifierBulletin(p, `terrains.${t.id}.taf[${i}]`);
    });
    exiger(t.code === undefined || (CODE.test(t.code) && !codes.has(t.code)), `terrains.${t.id}.code : X suivi de 3 majuscules, différent des autres`);
    codes.add(t.code);
    exiger(!t.circuit || (['gauche', 'droite'].includes(t.circuit.cote) && t.circuit.hauteur_ft > 0), `terrains.${t.id}.circuit : cote (gauche ou droite) et hauteur_ft`);
    exiger(!t.consignes || (Array.isArray(t.consignes) && t.consignes.every(texte)), `terrains.${t.id}.consignes : liste de textes`);
  }
  exiger(ids.has(m.depart) && ids.has(m.destination) && m.depart !== m.destination, 'depart et destination : deux terrains de la carte');
  verifierDossier(m, { exiger, dedans, ids });
  (w.relief ?? []).forEach((r, i) => exiger(r.rayon_nm > 0 && nombre(r.sommet_ft) && nombre(r.x) && nombre(r.y), `relief[${i}] : x, y, rayon_nm, sommet_ft`));
  (w.masses ?? []).forEach((r, i) => exiger(MASSES.includes(r.type) && r.rayon_nm > 0 && nombre(r.x) && nombre(r.y) && (nombre(r.plafond_ft) || nombre(r.visi_m) || r.type === 'orage'), `masses[${i}] : type, x, y, rayon_nm, et plafond_ft ou visi_m`));
  (w.masses ?? []).forEach((r, i) => exiger(r.sommet_ft === undefined || r.sommet_ft > (r.plafond_ft ?? -1), `masses[${i}].sommet_ft : au-dessus de plafond_ft`));
  (m.evenements ?? []).forEach((e, i) => {
    exiger(texte(e.texte) || e.effet, `evenements[${i}] : texte ou effet`);
    const liste = Array.isArray(e.quand) ? e.quand : [];
    exiger(liste.length > 0, `evenements[${i}].quand : liste de conditions`);
    for (const [nom, op] of liste) {
      const [cle, id] = String(nom).split(':');
      exiger(NOMS_VARIABLES.includes(nom) || (cle === 'distance' && ids.has(id)) || cle === 'fait', `evenements[${i}] : variable inconnue « ${nom} »`);
      exiger(OPERATEURS.includes(op), `evenements[${i}] : opérateur inconnu « ${op} »`);
    }
    for (const k of Object.keys(e.effet ?? {})) exiger(EFFETS.includes(k), `evenements[${i}] : effet inconnu « ${k} »`);
    if (e.effet?.panne) exiger(PANNES.includes(e.effet.panne), `evenements[${i}] : panne inconnue « ${e.effet.panne} »`);
    if (e.effet?.annoncer) exiger((w.masses ?? []).some((x) => x.id === e.effet.annoncer), `evenements[${i}] : masse inconnue « ${e.effet.annoncer} »`);
    for (const k of ['fermer', 'ouvrir']) if (e.effet?.[k]) exiger(ids.has(e.effet[k]), `evenements[${i}] : terrain inconnu « ${e.effet[k]} »`);
  });
  return erreurs;
}

// Ce que le pilote lit et choisit avant de partir. Tout est facultatif.
function verifierDossier(m, { exiger, dedans, ids }) {
  (m.prevision?.couches ?? []).forEach((n, i) => exiger(
    nombre(n.t_min) && n.zone?.length >= 3 && n.zone.every((p) => p.length === 2 && p.every(nombre)) && QUANTITES.includes(n.quantite) && nombre(n.base_ft) && n.sommet_ft > n.base_ft,
    `prevision.couches[${i}] : t_min, zone (3 points au moins), quantite, base_ft sous sommet_ft`,
  ));

  const connus = new Set(ids);
  for (const p of m.points ?? []) {
    exiger(texte(p.id) && !connus.has(p.id) && texte(p.nom) && dedans(p.x, p.y), `points.${p.id} : id différent des terrains, nom, x et y dans la carte`);
    connus.add(p.id);
  }

  const numeros = new Set();
  for (const n of m.notams ?? []) {
    const ou = `notams.${n.id}`;
    exiger(/^[A-Z]\d{4}\/\d{2}$/.test(n.id ?? '') && !numeros.has(n.id), `${ou} : id comme A0123/26, sans doublon`);
    numeros.add(n.id);
    exiger(/^Q[A-Z]{4}$/.test(n.code_q ?? ''), `${ou}.code_q : Q suivi de 4 lettres`);
    exiger(['A', 'E', 'W', 'AE', 'AW'].includes(n.portee), `${ou}.portee : A, E, W, AE ou AW`);
    exiger(n.lieu === 'region' || ids.has(n.lieu), `${ou}.lieu : un terrain, ou region`);
    exiger(nombre(n.de_min) && (n.a_min === null || n.a_min > n.de_min), `${ou} : de_min avant a_min (null : permanent)`);
    exiger(texte(n.texte) && texte(n.decode) && (n.creneaux === undefined || CRENEAUX.test(n.creneaux)), `${ou} : texte, decode, et creneaux comme 0700-1200 ou SAT SUN 0800-1800`);
    exiger((n.bas === undefined) === (n.haut === undefined) && !(n.bas >= n.haut), `${ou} : bas sous haut, en ft, ou aucun des deux`);
    const place = [n.x, n.y, n.rayon_nm].filter((v) => v !== undefined).length;
    exiger(place === 0 || (place === 3 && dedans(n.x, n.y) && n.rayon_nm > 0), `${ou} : x, y et rayon_nm ensemble`);
    exiger(n.lieu !== 'region' || place === 3, `${ou} : x, y et rayon_nm nécessaires pour la région`);
  }

  const { masse_vide_kg: vide, masse_max_kg: max } = m.avion ?? {};
  exiger((vide === undefined) === (max === undefined) && !(vide >= max), 'avion : masse_vide_kg sous masse_max_kg, ou aucune des deux');
  const c = m.charge;
  if (!c) return;
  exiger(vide > 0 && max > 0, 'charge : demande avion.masse_vide_kg et masse_max_kg');
  exiger((c.passagers ?? []).every((p) => texte(p.nom) && p.kg > 0), 'charge.passagers : nom et kg');
  exiger(c.max_kg > 0 && c.bagages_kg >= 0 && c.bagages_max_kg >= c.bagages_kg, 'charge : max_kg, bagages_kg et bagages_max_kg');
}
