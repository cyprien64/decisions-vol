// Contrôle d'une mission : forme et liens. Le contenu se juge en jouant (tests/missions.test.js).
import { NOMS_VARIABLES, OPERATEURS } from './moteur.js';

const texte = (v) => typeof v === 'string' && v.trim() !== '';
const nombre = Number.isFinite;
const DONNEE_REELLE = /\bLF[A-Z]{2}\b|\b1[1-3]\d[.,]\d{2,3}\b/;
const MASSES = ['plafond', 'visi', 'orage', 'brouillard'];
const PANNES = ['radio', 'position', 'electrique'];
export const FACTEURS = ['vent', 'carburant', 'plafond', 'visibilite', 'orage', 'brouillard', 'nuit', 'panne', 'passagers', 'fatigue', 'piste', 'orientation'];
const EFFETS = ['annoncer', 'fermer', 'ouvrir', 'panne', 'conso_facteur', 'carburant_l'];

export function valider(m, { publication = true } = {}) {
  const erreurs = [];
  const exiger = (ok, message) => { if (!ok) erreurs.push(message); return Boolean(ok); };
  exiger(m.format === 1, 'format : doit valoir 1');
  exiger(/^[a-z0-9-]+$/.test(m.id ?? ''), 'id : minuscules, chiffres et tirets');
  for (const c of ['titre', 'theme', 'resume', 'briefing']) exiger(texte(m[c]), `${c} : texte manquant`);
  exiger(/^([01]\d|2[0-3]):[0-5]\d$/.test(m.heure ?? ''), 'heure : format HH:MM');
  exiger(m.avion?.fictif === true && m.avion.tas_kt > 0 && m.avion.conso_l_h > 0, 'avion : fictif = true, tas_kt et conso_l_h');
  exiger(m.avion?.travers_max_kt === undefined || m.avion.travers_max_kt > 0, 'avion.travers_max_kt : nombre positif');
  for (const f of m.facteurs ?? []) exiger(FACTEURS.includes(f), `facteurs : « ${f} » inconnu`);
  const c = m.carburant ?? {};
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
  verifierVent(w.vent, 'monde.vent');
  verifierCiel(w.ciel, 'monde.ciel');
  verifierVent(m.prevision?.vent, 'prevision.vent');
  verifierCiel(m.prevision?.ciel, 'prevision.ciel');
  exiger(texte(m.prevision?.texte), 'prevision.texte : texte manquant');
  exiger((w.givrage ?? []).every((g) => g.a_min > g.de_min), 'monde.givrage : de_min avant a_min');
  exiger((w.coucher_min === undefined) === (w.nuit_min === undefined) && !(w.nuit_min <= w.coucher_min), 'monde : coucher_min avant nuit_min, ou aucun des deux');

  const ids = new Set();
  for (const t of w.terrains ?? []) {
    exiger(texte(t.id) && !ids.has(t.id), `terrains.${t.id} : id manquant ou en double`);
    ids.add(t.id);
    exiger(texte(t.nom) && dedans(t.x, t.y) && nombre(t.alt_ft) && t.piste?.long_m > 0, `terrains.${t.id} : nom, x, y dans la carte, alt_ft et piste.long_m`);
    exiger(m.avion?.travers_max_kt === undefined || /^\d\d/.test(t.piste?.qfu ?? ''), `terrains.${t.id}.piste.qfu : nécessaire avec travers_max_kt`);
    (t.observations ?? []).forEach((o, i, l) => {
      exiger(nombre(o.t_min) && (!i || o.t_min > l[i - 1].t_min) && o.vent, `terrains.${t.id}.observations[${i}] : t_min croissants et vent`);
      verifierCiel(o, `terrains.${t.id}.observations[${i}]`);
    });
    (t.taf ?? []).forEach((p, i, l) => {
      exiger(p.a_min > p.de_min && (!i || p.de_min === l[i - 1].a_min) && p.vent, `terrains.${t.id}.taf[${i}] : périodes qui se suivent et vent`);
      verifierCiel(p, `terrains.${t.id}.taf[${i}]`);
    });
  }
  exiger(ids.has(m.depart) && ids.has(m.destination) && m.depart !== m.destination, 'depart et destination : deux terrains de la carte');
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
