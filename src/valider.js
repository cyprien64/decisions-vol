// Contrôle d'un scénario : forme, liens, sources, puis exploration de tous les parcours possibles.
import { MARGES, OPERATEURS, demarrer, choisir, choixPossibles, estFini } from './moteur.js';

export const ISSUES = ['bonne', 'mitigee', 'mauvaise'];
export const LIMITES = ['plafond_ft', 'visibilite_m', 'vent_kt', 'heure', 'autonomie_min'];
export const STATUTS = ['verifie', 'a_verifier'];
export const POINTS = ['depart', 'destination', 'deroutement', 'repere'];
export const OBSERVATIONS = ['visuel', 'instrument', 'radio', 'meteo', 'carte', 'passager'];
const NUMERIQUES = ['carburant_l', 'ecoule_min'];
const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;
// Tout est fictif : ni code de terrain français ni fréquence réelle dans les textes.
const DONNEE_REELLE = /\bLF[A-Z]{2}\b|\b1[1-3]\d[.,]\d{2,3}\b/;
const MAX_ETATS = 20000;
const MAX_DECISIONS = 30;

const texte = (v) => typeof v === 'string' && v.trim() !== '';
const nombre = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const coordonnees = (v) => Array.isArray(v) && v.length === 2 && v.every((n) => nombre(n) && n <= 100);
const objet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// publication = false accepte les sources « a_verifier », pour travailler sur un brouillon.
export function valider(s, { publication = true } = {}) {
  const erreurs = [];
  const exiger = (ok, message) => { if (!ok) erreurs.push(message); return ok; };
  if (!exiger(objet(s), 'le scénario doit être un objet')) return { erreurs, stats: null };

  exiger(s.format === 1, 'format : doit valoir 1');
  exiger(/^[a-z0-9-]+$/.test(s.id ?? ''), 'id : minuscules, chiffres et tirets seulement');
  for (const cle of ['titre', 'resume', 'objectif', 'theme']) exiger(texte(s[cle]), `${cle} : texte manquant`);
  exiger([1, 2, 3].includes(s.difficulte), 'difficulte : 1, 2 ou 3');
  exiger(nombre(s.duree_jeu_min), 'duree_jeu_min : nombre manquant');
  exiger(texte(s.briefing?.texte), 'briefing.texte : texte manquant');
  const limites = s.briefing?.limites ?? [];
  exiger(limites.length >= 1 && limites.length <= 3, 'briefing.limites : 1 à 3 limites personnelles');
  limites.forEach((l, i) => {
    const bonne = l.champ === 'heure' ? (v) => HEURE.test(v) : nombre;
    exiger(LIMITES.includes(l.champ) && texte(l.texte) && ['min', 'max'].includes(l.sens)
      && l.valeurs?.length === 3 && l.valeurs.every(bonne),
    `briefing.limites[${i}] : il faut champ, texte, sens (min ou max) et 3 valeurs`);
  });
  exiger(s.avion?.fictif === true, 'avion.fictif : doit valoir true');
  const reel = JSON.stringify({ ...s, sources: null }).match(DONNEE_REELLE);
  exiger(!reel, `code de terrain ou fréquence réels interdits : « ${reel?.[0]} »`);
  const points = s.route?.points ?? [];
  exiger(points.length >= 2, 'route.points : au moins deux points');
  points.forEach((p, i) => exiger(texte(p.nom) && POINTS.includes(p.type) && coordonnees(p.position),
    `route.points[${i}] : il faut nom, type et position [x, y] de 0 à 100`));
  exiger(nombre(s.avion?.conso_l_h), 'avion.conso_l_h : nombre manquant');
  exiger(texte(s.avion?.nom), 'avion.nom : texte manquant');
  exiger(HEURE.test(s.etat_initial?.heure ?? ''), 'etat_initial.heure : format HH:MM');
  exiger(nombre(s.etat_initial?.carburant_l), 'etat_initial.carburant_l : nombre manquant');

  const sources = objet(s.sources) ? s.sources : {};
  for (const [id, src] of Object.entries(sources)) {
    exiger(texte(src?.titre) && /^https:\/\//.test(src?.url ?? '') && /^\d{4}-\d{2}-\d{2}$/.test(src?.consulte ?? ''),
      `sources.${id} : il faut titre, url en https et consulte (AAAA-MM-JJ)`);
    exiger(STATUTS.includes(src?.statut), `sources.${id} : statut inconnu « ${src?.statut} »`);
    exiger(!publication || src?.statut !== 'a_verifier', `sources.${id} : source « a_verifier », publication refusée`);
  }
  const verifierSources = (liste, ou) => {
    if (liste === undefined) return;
    if (!exiger(Array.isArray(liste), `${ou} : sources doit être une liste`)) return;
    for (const id of liste) exiger(Object.hasOwn(sources, id), `${ou} : source inconnue « ${id} »`);
  };

  const etapes = objet(s.etapes) ? s.etapes : {};
  const existe = (id) => Object.hasOwn(etapes, id);
  exiger(existe(s.depart), `depart : étape inconnue « ${s.depart} »`);

  const faits = new Set(Object.keys(s.etat_initial?.faits ?? {}));
  for (const e of Object.values(etapes)) for (const c of e?.choix ?? []) Object.keys(c?.faits ?? {}).forEach((f) => faits.add(f));
  const verifierConditions = (liste, ou, obligatoire) => {
    if (liste === undefined && !obligatoire) return;
    if (!exiger(Array.isArray(liste) && liste.length > 0, `${ou} : « si » doit être une liste de conditions`)) return;
    for (const c of liste) {
      if (!exiger(Array.isArray(c) && c.length === 3, `${ou} : condition mal formée ${JSON.stringify(c)}`)) continue;
      const [nom, op, valeur] = c;
      exiger(OPERATEURS.includes(op), `${ou} : opérateur inconnu « ${op} »`);
      if (nom === 'heure') exiger(HEURE.test(valeur), `${ou} : heure attendue au format HH:MM`);
      else if (NUMERIQUES.includes(nom)) exiger(nombre(valeur), `${ou} : nombre attendu pour « ${nom} »`);
      else exiger(faits.has(nom), `${ou} : variable inconnue « ${nom} »`);
    }
  };

  (s.alertes ?? []).forEach((a, i) => {
    exiger(texte(a.texte), `alertes[${i}] : texte manquant`);
    verifierConditions(a.si, `alertes[${i}]`, true);
    verifierSources(a.sources, `alertes[${i}]`);
  });

  for (const [id, e] of Object.entries(etapes)) {
    const ou = `etapes.${id}`;
    if (!exiger(objet(e), `${ou} : doit être un objet`)) continue;
    exiger(texte(e.titre), `${ou} : titre manquant`);
    exiger(texte(e.texte), `${ou} : texte manquant`);
    exiger(Boolean(e.fin) !== Array.isArray(e.choix), `${ou} : il faut soit « choix », soit « fin »`);
    exiger(coordonnees(e.position), `${ou} : position [x, y] de 0 à 100 manquante`);
    for (const cle of ['plafond_ft', 'visibilite_m', 'vent_kt']) {
      exiger(e.meteo?.[cle] === undefined || nombre(e.meteo[cle]), `${ou}.meteo.${cle} : nombre attendu`);
    }
    for (const cle of ['nuit', 'pluie']) {
      const v = e.ambiance?.[cle];
      exiger(v === undefined || (nombre(v) && v <= 1), `${ou}.ambiance.${cle} : nombre de 0 à 1 attendu`);
    }
    exiger([undefined, true, false].includes(e.ambiance?.au_sol), `${ou}.ambiance.au_sol : true ou false attendu`);
    (e.infos ?? []).forEach((n, i) => exiger(texte(n.demande) && texte(n.reponse), `${ou}.infos[${i}] : demande ou reponse manquante`));
    (e.observations ?? []).forEach((o, i) => {
      exiger(OBSERVATIONS.includes(o.type) && texte(o.texte), `${ou}.observations[${i}] : type ou texte incorrect`);
    });
    (e.bascules ?? []).forEach((b, i) => {
      exiger(existe(b.vers), `${ou}.bascules[${i}] : étape inconnue « ${b.vers} »`);
      verifierConditions(b.si, `${ou}.bascules[${i}]`, true);
    });
    if (e.fin) {
      exiger(ISSUES.includes(e.fin.issue), `${ou}.fin : issue inconnue « ${e.fin.issue} »`);
      exiger(e.fin.lecons?.length > 0 && e.fin.lecons.every(texte), `${ou}.fin : au moins une leçon`);
    }
    const vus = new Set();
    for (const c of Array.isArray(e.choix) ? e.choix : []) {
      const oc = `${ou}.choix.${c.id}`;
      exiger(texte(c.id) && !vus.has(c.id), `${oc} : id manquant ou en double`);
      vus.add(c.id);
      exiger(texte(c.texte), `${oc} : texte manquant`);
      exiger(texte(c.conseil), `${oc} : conseil manquant`);
      exiger(typeof c.poursuit === 'boolean', `${oc} : poursuit doit valoir true ou false`);
      exiger(MARGES.includes(c.marge), `${oc} : marge inconnue « ${c.marge} »`);
      (c.regles ?? []).forEach((g, i) => {
        exiger(texte(g.texte) && g.sources?.length > 0, `${oc}.regles[${i}] : une règle a un texte et au moins une source`);
        verifierSources(g.sources, `${oc}.regles[${i}]`);
      });
      exiger(existe(c.vers), `${oc} : étape inconnue « ${c.vers} »`);
      exiger(c.duree_min === undefined || nombre(c.duree_min), `${oc} : duree_min doit être un nombre positif`);
      exiger(c.conso_l_h === undefined || nombre(c.conso_l_h), `${oc} : conso_l_h doit être un nombre positif`);
      verifierConditions(c.si, oc, false);
    }
  }
  // L'exploration suppose un scénario bien formé.
  return erreurs.length ? { erreurs, stats: null } : explorer(s);
}

function explorer(s) {
  const erreurs = new Set();
  const visitees = new Set();
  const dejaVus = new Set();
  const stats = { etats: 0, fins: new Set(), decisions_max: 0 };
  let pile;
  try { pile = [demarrer(s)]; } catch (e) { return { erreurs: [e.message], stats: null }; }
  while (pile.length) {
    const etat = pile.pop();
    const faits = Object.entries(etat.faits).sort(([a], [b]) => (a < b ? -1 : 1));
    const cle = JSON.stringify([etat.etape, etat.minutes, etat.carburant_l, faits]);
    if (dejaVus.has(cle)) continue;
    dejaVus.add(cle);
    visitees.add(etat.etape);
    stats.etats++;
    stats.decisions_max = Math.max(stats.decisions_max, etat.parcours.length);
    if (stats.etats > MAX_ETATS) { erreurs.add(`plus de ${MAX_ETATS} situations possibles : scénario trop vaste`); break; }
    if (estFini(s, etat)) { stats.fins.add(etat.etape); continue; }
    if (etat.parcours.length >= MAX_DECISIONS) { erreurs.add(`boucle possible : ${MAX_DECISIONS} décisions sans fin, étape « ${etat.etape} »`); continue; }
    const choix = choixPossibles(s, etat);
    if (choix.length < 2) erreurs.add(`etapes.${etat.etape} : moins de deux choix disponibles dans certains parcours`);
    if (choix.length && choix.every((c) => c.marge === 'perdue')) erreurs.add(`etapes.${etat.etape} : aucun choix raisonnable dans certains parcours`);
    for (const c of choix) {
      try { pile.push(choisir(s, etat, c.id)); } catch (e) { erreurs.add(e.message); }
    }
  }
  for (const id of Object.keys(s.etapes)) if (!visitees.has(id)) erreurs.add(`etapes.${id} : jamais atteinte`);
  return { erreurs: [...erreurs], stats: { ...stats, fins: [...stats.fins].sort() } };
}
