// Application de la version 2 : navigation, boucle de temps, sauvegarde, gestes. Les règles sont dans moteur.js, le HTML dans ecrans.js.
import * as ecrans from './ecrans.js';
import { creerCarte, preparerFond } from './carte.js';
import { missionDuVol } from './notam.js';
import { ciel } from '../ciel.js';
import { REGLES, actionsPossibles, agir, avancer, avionDe, demarrer, enVol, estimer, heureA, pointProche, puissanceDe, rejouer, sensDe } from './moteur.js';
import { borner, derniereObservation, distance, solA, terrain } from './monde.js';
import { effacer, ecrire, fusionner, lire, ranger } from './carnet.js';
import { facteursDe, idLibre, lireLibre, progression, proposes } from './progression.js';
import { lire as lireHistoires } from '../stockage.js';

const $ = (s) => document.querySelector(s);
const appli = $('#appli');
const barre = $('.barre');
const feuille = $('#feuille');
let carnet = lire();
let missions = [];
let ecran = '';
let mission = null;
let prep = null; // les choix du départ : choixDe() de preparation.js
let carte = null;
let revu = null; // débriefing affiché : { vol, b }

// vol : l'état du moteur et ce que l'écran doit retenir autour
let e = null;
let limites = null;
let lus = 0; // messages déjà vus
let trajet = [];
let avant = null; // pour « Annuler »
let vitesse = 0;
let voulue = 30;
let image = 0;
let horloge = 0;
let reste_s = 0;
let chiffres_ms = 0;
let garde_ms = 0;
let minuteur = 0;
let vise = false; // le prochain appui sur la carte choisit un point
let etape = ''; // arrivée : '', 'piste' ou 'finale', déjà montrée

// L'aperçu en un seul fichier (outils/apercu.js) fournit les données ici ; le site les télécharge.
const charges = new Map();
async function json(chemin) {
  if (globalThis.FICHIERS?.[chemin]) return globalThis.FICHIERS[chemin];
  if (!charges.has(chemin)) {
    const r = await fetch(chemin);
    if (!r.ok) throw new Error(`${chemin} : ${r.status}`);
    charges.set(chemin, await r.json());
  }
  return charges.get(chemin);
}
async function chargerMission(id) {
  const l = lireLibre(id);
  const carte = await json(`missions/${encodeURIComponent(l ? l.carte : id)}.json`);
  if (!l) return carte;
  const [depart, destination] = l.retour ? [carte.destination, carte.depart] : [carte.depart, carte.destination];
  const { creerVolLibre } = await import('./libre.js');
  return { ...creerVolLibre(carte, { depart, destination, facteurs: l.facteurs, force: l.force }), id };
}
// Le dossier de vol n'est chargé qu'avec Préparer : l'accueil s'ouvre plus vite.
let P = null; // preparation.js
let D = null; // dossier.js
let A = null; // analyse.js, chargé avec le vol ou le débriefing
let G = null; // gestes.js
let R = null; // radio.js
let V = null; // variantes.js
let habille = null;
const charger = async () => { [P, D, V] = await Promise.all([import('./preparation.js'), import('./dossier.js'), import('./variantes.js')]); };
// Attend la feuille de style du dossier, sinon ses dessins s'afficheraient bruts. Sans elle (hors ligne), le texte reste lisible.
const habiller = () => (habille ??= globalThis.FICHIERS ? Promise.resolve() : new Promise((ok) => {
  const l = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'dossier.css', onload: ok, onerror: () => { l.remove(); habille = null; ok(); } });
  document.head.append(l);
}));
async function preparation(id) {
  await charger();
  mission = await chargerMission(id);
  if (prep?.id !== id) prep = { id, ...P.choixDe(mission) }; // aller et venir ne perd aucun choix
  mission = V.avecAvion(mission, prep.avion);
}
const viaDe = (journal) => mission.points?.find((p) => p.id === journal.find((a) => a.type === 'partir')?.via) ?? null;
const titreDe = (id) => (lireLibre(id) ? 'Vol libre' : missions.find((m) => m.id === id)?.titre ?? id);
const nomDe = (id) => (id ? terrain(mission, id).nom : '');
const hA = (s) => heureA(mission, s);

// ---------- Sauvegarde ----------
function garder() {
  if (e && e.phase !== 'fini') carnet.vol = { mission: mission.id, journal: e.journal, s: e.s, limites, lus, heure: hA(e.s) };
  ecrire(carnet);
}
function poser(vol, etat) {
  e = etat;
  limites = vol.limites;
  lus = vol.lus ?? e.messages.length;
}
function refaire(vol) {
  trajet = [];
  return rejouer(mission, vol.journal, vol.s, (x) => { if (enVol(x)) trajet.push({ x: x.x, y: x.y }); });
}

// ---------- Navigation : l'adresse dit l'écran, « Précédent » marche donc partout ----------
const RENDU = {
  voler(facteur) {
    const v = carnet.vol;
    appli.innerHTML = ecrans.voler({
      missions, faites: new Set(carnet.debriefings.map((d) => d.mission)),
      enCours: v && { titre: titreDe(v.mission), heure: v.heure ?? '' }, filtre: facteur,
    });
    if (facteur) { filtrer(facteur); $('[data-filtre][aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }
  },
  async libre() {
    const cartes = await Promise.all(missions.map((m) => chargerMission(m.id)));
    appli.innerHTML = ecrans.libre({ facteurs: proposes(missions), cartes: cartes.map((c) => {
      const [d, a] = [terrain(c, c.depart), terrain(c, c.destination)];
      return { id: c.id, depart: d.nom, destination: a.nom, nm: distance(d, a) };
    }) });
  },
  async preparer(id) {
    await preparation(id);
    const m = mission;
    const [d, a] = [terrain(m, m.depart), terrain(m, m.destination)];
    appli.innerHTML = ecrans.preparer({
      mission: m, depart: d.nom, destination: a.nom, nm: distance(d, a), litres: prep.litres, reserve_min: carnet.limites.reserve_min, plan: plan(),
      dossier: D.sommaire({ id, d: P.dossierDe(m, prep), ouverts: prep.ouverts }), variantes: V.blocs(m, prep), refus: avis(),
      remplace: carnet.vol && titreDe(carnet.vol.mission),
    });
    boutonRetard();
    habiller();
    setTimeout(() => preparerFond(m), 300); // le décor est prêt avant le départ
  },
  async dossier(id, volet) {
    await Promise.all([preparation(id), habiller()]);
    const d = P.dossierDe(mission, prep);
    if (!D.volets(d).includes(volet)) return aller(`preparer/${id}`, true);
    prep.ouverts.add(volet);
    appli.innerHTML = D.dossier({ id, volet, d, depart: nomDe(mission.depart), destination: nomDe(mission.destination) });
    $('.onglets [aria-current]').scrollIntoView({ inline: 'center', block: 'nearest' });
    return undefined;
  },
  async vol() {
    if (!e || e.phase === 'fini' || !carnet.vol) {
      if (!carnet.vol) return aller('voler', true);
      await charger();
      mission = V.missionJouee(missionDuVol(await chargerMission(carnet.vol.mission), carnet.vol.journal), carnet.vol.journal);
      poser(carnet.vol, refaire(carnet.vol));
      if (e.phase === 'fini') return finir();
    }
    await Promise.all([charger(), habiller(), (async () => { [A, G, R] = await Promise.all([import('./analyse.js'), import('./gestes.js'), import('./radio.js')]); })()]);
    [vise, etape] = [false, ''];
    appli.innerHTML = ecrans.vol({ terrains: mission.monde.terrains, premier: !carnet.debriefings.length && e.s < 600 });
    carte = creerCarte($('#carte-vol'), mission, { via: viaDe(e.journal), auToucher: (p) => { if (vise) versPoint(p); }, boutons: [...appli.querySelectorAll('.terrain')], auGeste: () => { $('[data-do=cadrer]').textContent = 'Suivre l’avion'; } });
    placerCarte();
    carte.cadrer('suivi');
    actions();
    temps(0);
    messages();
    arriver();
    return undefined;
  },
  async debriefing(n) {
    const vol = carnet.debriefings[Number(n)];
    if (!vol) return aller('debriefings', true);
    await charger();
    mission = V.missionJouee(missionDuVol(await chargerMission(vol.mission), vol.journal), vol.journal);
    A ??= await import('./analyse.js');
    const journal = P.journalConnu(mission, vol.journal);
    const b = A.analyser(mission, journal, vol.s, vol.limites);
    revu = { vol, b };
    if (vol.marge !== b.marge) { vol.marge = b.marge; ecrire(carnet); } // pour les listes, sans refaire l'analyse
    const auSol = b.fin.code === 'reste_au_sol' && b.points.length < 2;
    const essai = auSol && rejouer(mission, [{ s: vol.s, type: 'partir', carburant_l: vol.litres ?? mission.carburant.defaut_l }], vol.s + 12 * 3600);
    const p = b.points.at(-1);
    const { debriefer } = await import('./debriefing.js');
    appli.innerHTML = debriefer({
      mission, b, hA, nomDe, reserve_min: A.reserveDe(mission), limite_min: vol.limites.reserve_min, journal, variantes: V.resumeVariantes(mission, journal, b.messages), prevue: (p) => hA(P.prevueA(mission, P.choixDuVol(mission, journal), p)),
      siParti: essai?.fin && essai, ciel: cielDe(p.s / 60, { plafond_ft: p.plafond_ft, visi_m: p.visi_m }),
    });
    if (b.points.length > 1) {
      carte = creerCarte($('#carte-relecture'), mission, { toutVoir: true, via: viaDe(journal) });
      relire(b.points.length - 1);
    }
    return undefined;
  },
  debriefings() {
    appli.innerHTML = ecrans.debriefings(carnet.debriefings.map((v) => ({ titre: titreDe(v.mission), icone: missions.find((m) => m.id === v.mission)?.icone ?? 'avion', marge: v.marge, fin: v.fin ?? '', date: new Date(v.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) })));
  },
  async decisions() { appli.innerHTML = ecrans.decisions({ histoires: await json('scenarios/index.json'), faites: new Set(Object.keys(lireHistoires().termines)) }); },
  moi() { appli.innerHTML = ecrans.moi({ vols: carnet.debriefings.length, reserve_min: carnet.limites.reserve_min, progres: progression(carnet.debriefings, missions) }); },
  aide() { appli.innerHTML = ecrans.aide(REGLES); },
};
const RUBRIQUE = { preparer: 'voler', dossier: 'voler', libre: 'voler', debriefing: 'debriefings' };

let adresse = location.hash.slice(1) || 'voler';
if (location.search.includes('maj=')) history.replaceState(null, '', location.pathname + location.hash); // après une mise à jour, voir sw.js
async function montrer() {
  const [nom, ...suite] = adresse.split('/');
  const voulu = RENDU[nom] ? nom : 'voler';
  if (ecran === 'vol') { temps(0); garder(); }
  carte?.detruire();
  carte = null;
  if (feuille.open) feuille.close();
  ecran = voulu;
  appli.dataset.ecran = voulu;
  barre.hidden = voulu === 'vol';
  barre.innerHTML = ecrans.barre(RUBRIQUE[voulu] ?? voulu);
  try { await RENDU[voulu](...suite.map(decodeURIComponent)); } catch (x) { console.error(x); appli.innerHTML = ecrans.erreur(); }
  scrollTo(0, 0);
  appli.querySelector('h1')?.focus({ preventScroll: true });
}
function aller(ou, remplacer = false) {
  adresse = ou;
  try { // une page isolée (aperçu) peut refuser l'historique : l'écran s'affiche quand même
    if (remplacer) history.replaceState(null, '', `#${ou}`);
    else if (location.hash !== `#${ou}`) history.pushState(null, '', `#${ou}`);
  } catch { /* sans « Précédent » */ }
  return montrer();
}
const suivreAdresse = () => { // « Précédent », « Suivant », ou adresse tapée
  const voulue = location.hash.slice(1) || 'voler';
  if (!missions.length) { adresse = voulue; return; } // le site se charge encore : il ouvrira cette adresse
  if (voulue !== adresse) { adresse = voulue; montrer(); }
};
addEventListener('popstate', suivreAdresse);
addEventListener('hashchange', suivreAdresse);

function filtrer(facteur) { // sans refaire l'écran : la place et le focus ne bougent pas
  let n = 0;
  for (const x of appli.querySelectorAll('[data-facteurs]')) { x.hidden = Boolean(facteur) && !x.dataset.facteurs.split(' ').includes(facteur); n += !x.hidden; }
  for (const b of appli.querySelectorAll('[data-filtre]')) b.setAttribute('aria-pressed', b.dataset.filtre === facteur);
  $('#compte').textContent = ecrans.compte(n, facteur);
}

// ---------- Préparer ----------
const auDepart = () => (prep.retard ? agir(demarrer(mission), mission, { type: 'patienter', minutes: prep.retard }) : demarrer(mission));
function plan() {
  const sol = auDepart();
  return { depart: hA(sol.s), prevu: P.prevoir(mission, prep) };
}
const refus = () => { const m = P.masse(mission, prep); return m ? D.refusMasse(m) : ''; };
// Ce qui empêche de partir, sinon ce qui est arrivé pendant qu'on retardait : le pilote doit le savoir avant de partir.
const avis = () => refus() || auDepart().messages.filter((x) => x.pause).map((x) => ecrans.html(x.texte)).join(' ');
function montrerRefus(texte) { const z = $('#refus'); z.innerHTML = texte; z.hidden = !texte; }
const boutonRetard = () => { $('[data-do=retarder]').textContent = prep.retard ? `Retard : ${ecrans.duree(prep.retard)}` : 'Retarder de 30 min'; };
function regler(champ, valeur) { // un choix du départ, et tout ce qui en dépend à l'écran
  prep[champ] = valeur;
  if ($('#calcul')) { $('#calcul').innerHTML = ecrans.resumePlan(plan()); montrerRefus(avis()); }
  if ($('#journal')) $('#journal').innerHTML = D.blocJournal(P.naviguer(mission, prep));
  if ($('#bilan-masse')) $('#bilan-masse').innerHTML = D.bilanMasse(P.masse(mission, prep));
}
function commencer(action) {
  const sol = auDepart();
  const prevue = mission;
  if (action.type === 'partir') mission = V.missionJouee(mission, [{ ...action, s: sol.s }]);
  const suite = agir(sol, mission, action);
  if (action.type === 'partir' && suite.phase === 'sol') { mission = prevue; montrerRefus(refus() || suite.messages.at(-1).texte); $('#refus').scrollIntoView({ block: 'center' }); return undefined; }
  limites = { ...carnet.limites };
  trajet = [];
  lus = sol.messages.length;
  e = suite;
  if (e.phase === 'fini') return finir();
  prep = null;
  carnet.vol = null; // l'ancien vol en cours est remplacé
  garder();
  return aller('vol');
}

// ---------- Boucle de vol ----------
const estimation = () => estimer(e);
const cielDe = (t, meteo) => ciel({ minute: t, coucher_min: mission.monde.coucher_min ?? Infinity, nuit_min: mission.monde.nuit_min ?? Infinity, meteo });
const attente = () => e.messages.slice(lus).filter((m) => m.pause || m.observation);

function dessiner() {
  const est = estimation();
  const bas = est.plafond_ft && est.plafond_ft.min < 3000 ? 1 - est.plafond_ft.min / 3000 : 0;
  carte?.dessiner(e, { trajet, visi_m: est.visi_m.max ?? est.visi_m.min, couvert: bas });
}
function chiffrer() {
  const est = estimation();
  for (const [nom, valeur] of Object.entries(ecrans.chiffres({ est, hhmm: hA(e.s), hauteur_ft: e.hauteur_ft }))) {
    const z = $(`[data-valeur="${nom}"]`);
    if (z.innerHTML !== valeur) z.innerHTML = valeur;
  }
  Object.assign($('#chiffres').dataset, cielDe(e.t, { plafond_ft: est.plafond_ft?.min ?? null, visi_m: est.visi_m.min }));
  const depart_s = e.journal.findLast((a) => a.type === 'partir')?.s ?? 0;
  const proche = actionsPossibles(e, mission).includes('se_poser') && e.s - depart_s > 600 && mission.monde.terrains.find((t) => distance(e, t) <= REGLES.verticale_nm);
  const repere = !proche && pointProche(e, mission);
  const b = $('.se-poser');
  b.hidden = !proche && !repere;
  b.classList.toggle('pointer', Boolean(repere));
  b.dataset.do = repere ? 'pointer' : 'se_poser';
  if (!b.hidden) b.innerHTML = repere ? G.boutonPointer(repere.nom) : `Se poser ${ecrans.aLieu(proche.nom)}`;
}
function resumer() {
  $('#resume').textContent = ecrans.resumeVol({
    hhmm: hA(e.s), est: estimation(), cible: nomDe(e.cible), cap: e.cap, hauteur_ft: e.hauteur_ft,
    lieux: mission.monde.terrains.map((t) => ({ nom: t.nom, ...A.versTerrain(mission, e, t.id) })).sort((a, b) => a.nm - b.nm),
  });
}
function temps(v) {
  cancelAnimationFrame(image);
  if (ecran !== 'vol' || !e) return;
  if (!enVol(e)) v = 0; // au sol, le temps avance par les actions
  vitesse = v;
  if (v) {
    voulue = v;
    $('#arrivee').hidden = true;
    $('.astuce')?.remove(); // l'astuce du premier vol a servi
    if (vise) { vise = false; messages(); }
  }
  for (const b of appli.querySelectorAll('[data-temps]')) b.setAttribute('aria-pressed', Number(b.dataset.temps) === v);
  if (v) { horloge = performance.now(); reste_s = 0; image = requestAnimationFrame(boucle); return; }
  if (!$('#chiffres')) return;
  chiffrer();
  dessiner();
  resumer();
  garder();
}
function boucle(ms) {
  reste_s += (Math.min(100, Math.max(0, ms - horloge)) / 1000) * vitesse; // un ralentissement ne fait pas sauter l'avion
  horloge = ms;
  const secondes = Math.floor(reste_s);
  reste_s -= secondes;
  if (secondes) {
    const minute = Math.floor(e.t);
    e = avancer(e, mission, secondes);
    if (Math.floor(e.t) !== minute) trajet.push({ x: e.x, y: e.y });
  }
  if (e.phase === 'fini') { finir(); return; }
  if (attente().length) { actions(); temps(0); messages(); arriver(); return; }
  if (arriver()) return;
  dessiner();
  if (ms - chiffres_ms > 250) { chiffrer(); chiffres_ms = ms; }
  if (ms - garde_ms > 5000) { garder(); garde_ms = ms; }
  image = requestAnimationFrame(boucle);
}
function finir() {
  cancelAnimationFrame(image);
  vitesse = 0;
  const litres = e.journal.find((a) => a.type === 'partir')?.carburant_l ?? prep?.litres;
  carnet = ranger(carnet, { mission: mission.id, journal: e.journal, s: e.s, limites, litres, fin: ecrans.titreFin(e.fin, nomDe(e.fin.terrain), e.journal.some((a) => a.type === 'partir')), date: new Date().toISOString() });
  e = null;
  prep = null;
  ecrire(carnet);
  return aller('debriefing/0', true);
}

// ---------- Messages, réponses, actions ----------
function messages() {
  const [m] = attente();
  const z = $('#message');
  z.hidden = !m;
  if (!m) return;
  $('#reponse').hidden = true;
  z.innerHTML = m.code.startsWith('radio:') ? G.echange(R.echange(mission, e, m)) : ecrans.message(m);
}
function lu(reprendre = true) { // passe au message suivant
  const [m] = attente();
  if (m) lus = e.messages.indexOf(m) + 1;
  messages();
  if (reprendre && !attente().length) temps(voulue);
}
function repondre(texte, annulable = false, duree_ms = 6000) {
  const z = $('#reponse');
  clearTimeout(minuteur);
  z.hidden = false;
  z.innerHTML = ecrans.reponse(texte, annulable);
  minuteur = setTimeout(() => { z.hidden = true; }, duree_ms);
}
function actions() {
  $('#actions').innerHTML = e.phase === 'sol' ? ecrans.actionsEscale({ plein: actionsPossibles(e, mission).includes('ravitailler') && e.carburant_l < mission.carburant.max_l - 1 }) : ecrans.actionsVol({ radio: true });
  $('#temps').hidden = e.phase === 'sol';
}
// Arrivée : le temps s'arrête pour choisir la piste, puis en finale. Rend vrai s'il vient de s'arrêter.
function arriver() {
  const voulu = e.phase !== 'approche' ? '' : !e.qfu ? 'piste' : e.reste_s <= 60 ? 'finale' : 'vent_arriere';
  if (voulu === etape) return false;
  etape = voulu;
  const z = $('#arrivee');
  const lieu = terrain(mission, e.cible);
  z.hidden = !['piste', 'finale'].includes(etape) || sensDe(lieu).length < 2;
  if (z.hidden) return false;
  const o = recue(e.cible);
  temps(0);
  z.hidden = false;
  z.innerHTML = G.arrivee({ nom: lieu.nom, qfus: sensDe(lieu), vent: o && { ...o.vent, hhmm: hA(o.t_min * 60) }, choisie: e.qfu });
  repondre(etape === 'piste' ? R.annonces.circuit(mission, e) : R.annonces.finale(e.qfu));
  return true;
}
const recue = (id) => e.observations[id] ?? derniereObservation(terrain(mission, id), 0); // la dernière que le pilote a eue
const versPoint = (p) => { const [x, y] = [[p.x, mission.monde.largeur_nm], [p.y, mission.monde.hauteur_nm]].map(([v, max]) => Math.round(borner(v, 0, max) * 10) / 10); ordre({ type: 'aller', x, y }); }; // hors de la carte : son bord
function ordre(action) {
  vise = false;
  if (feuille.open) feuille.close();
  while (attente().length) lu(false); // agir, c'est avoir lu
  avant = { e, lus, trajet: [...trajet] };
  const n = e.messages.length;
  e = agir(e, mission, action);
  if (e.phase === 'fini') { finir(); return; }
  const [dernier] = e.messages.slice(n);
  actions();
  messages();
  if (attente().length) { temps(0); return; }
  lus = e.messages.length;
  temps(dernier?.type === 'refus' ? 0 : voulue);
  if (dernier) repondre(dernier.texte, dernier.type === 'action' && action.type !== 'urgence', dernier.type === 'refus' ? 15000 : 6000);
  arriver();
  garder();
}
const lignes = () => mission.monde.terrains.filter((t) => t.id !== e.au_sol).map(ligneDe).sort((a, b) => a.nm - b.nm);
const ligneDe = (t) => ({ id: t.id, nom: t.nom, ...A.versTerrain(mission, e, t.id), carburant: t.services?.includes('carburant'), revetement: t.piste.revetement, qfu: t.piste.qfu, ferme: e.fermes.includes(t.id) });
function ouvrir(contenu) { // le temps s'arrête pendant qu'on lit
  temps(0);
  feuille.innerHTML = contenu;
  if (!feuille.open) feuille.showModal();
  feuille.scrollTop = 0;
}
const versAction = () => (e.phase === 'sol' ? 'repartir' : 'vers');
const FAIRE = {
  radio() {
    const proches = lignes();
    ouvrir(G.feuilleRadio({ terrains: [...new Set([e.cible ?? proches[0].id, proches[0].id])].map((id) => ({ id, nom: nomDe(id) })) }));
  },
  difficulte: () => ouvrir(G.feuilleAppel({ objet: 'difficulte', cible: nomDe(e.cible) })),
  urgence: () => ouvrir(G.feuilleAppel({ objet: 'urgence', cible: nomDe(e.cible) })),
  pointer() {
    const p = pointProche(e, mission);
    if (!p) return;
    const texte = G.pointage({ nom: p.nom, hhmm: hA(e.s), prevue: hA(P.prevueA(mission, P.choixDuVol(mission, e.journal), p)) });
    ordre({ type: 'pointer' });
    repondre(texte, true);
  },
  verifications: () => ouvrir(G.feuilleVerifier({ ...e, ...estimation() })),
  continuer: () => temps(voulue),
  remise_de_gaz() { ordre({ type: 'remise_de_gaz' }); repondre(R.annonces.remise_de_gaz(), true); },
  point() {
    temps(0);
    feuille.close();
    vise = true;
    $('#message').innerHTML = G.invitePoint();
    $('#message').hidden = false;
  },
  'point-annuler'() { vise = false; messages(); },
  partir: () => commencer(P.actionPartir(mission, { ...prep, graine: Math.floor(Math.random() * 80000) })),
  renoncer: () => (ecran === 'vol' ? ordre({ type: 'renoncer' }) : commencer({ type: 'renoncer' })),
  retarder() { regler('retard', (prep.retard + 30) % 150); boutonRetard(); },
  notes() {
    const c = P.choixDuVol(mission, e.journal);
    const heures = (mission.points ?? []).map((p) => ({ p, note: e.pointages.find((x) => x.id === p.id) })).filter(({ p, note }) => note || p.id === c.via)
      .map(({ p, note }) => ({ nom: p.nom, prevu: hA(P.prevueA(mission, c, p)), note: note ? hA(note.s) : null }));
    ouvrir(D.feuilleNotes({ navigation: P.naviguer(mission, c), heures, notams: P.notams(mission, c).filter((n) => n.retenu) }));
  },
  lu: () => lu(),
  annuler() {
    ({ e, lus, trajet } = avant);
    actions();
    temps(0);
    messages();
    $('#arrivee').hidden = true;
    etape = '';
    if (!arriver()) repondre('Action annulée. Le temps est en pause.');
  },
  cadrer(b) {
    const suivre = carte.mode() !== 'suivi';
    carte.cadrer(suivre ? 'suivi' : 'route');
    b.textContent = suivre ? 'Toute la route' : 'Suivre l’avion';
  },
  fermer: () => feuille.close(),
  aller: () => ouvrir(ecrans.feuilleAller(lignes().map((l) => { const o = recue(l.id); return { ...l, plus: G.detailRoute({ cap: l.cap, obs: o && { ...o, hhmm: hA(o.t_min * 60) } }) }; }), versAction(), { point: e.phase !== 'sol' })),
  repartir: () => ouvrir(ecrans.feuilleAller(lignes(), 'repartir')),
  altitude() {
    const sol = solA(mission.monde, e);
    const choix = [1500, 2500, 3500, 4500, 5500, 6500].filter((ft) => ft > sol + 300 && ft <= avionDe(mission).alt_max_ft).map((ft) => ({ ft, hauteur_ft: Math.round((ft - sol) / 100) * 100 }));
    ouvrir(ecrans.feuilleAltitude({ choix, actuelle: e.alt_cible_ft }));
  },
  plus: () => ouvrir(ecrans.feuillePlus({ possibles: actionsPossibles(e, mission), puissance: puissanceDe(mission, e).nom, cap: e.cap, rechauffage: e.rechauffage })),
  puissance: () => ouvrir(ecrans.feuillePuissance({ puissances: avionDe(mission).puissances, actuelle: e.puissance })),
  cap: () => ouvrir(ecrans.feuilleCap(e.cap)),
  'cap-ok': () => ordre({ type: 'cap', cap: Number($('#cap').value) }),
  'campagne-confirmer': () => ouvrir(ecrans.feuilleCampagne()),
  patienter: () => ordre({ type: 'patienter', minutes: 30 }),
  exporter() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ debriefings: carnet.debriefings })], { type: 'application/json' }));
    a.download = 'decisions-en-vol.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  },
  importer: () => $('#fichier').click(),
  effacer: () => ouvrir(ecrans.feuilleEffacer()),
  'effacer-oui'() {
    effacer();
    carnet = lire();
    e = null;
    montrer();
  },
  rejouer() {
    const s = revu.b.points[Number($('#relire').value)].s;
    const vol = { ...revu.vol, s, journal: P.journalConnu(mission, revu.vol.journal).filter((a) => a.s < s), lus: undefined };
    poser(vol, refaire(vol));
    lus = e.messages.length;
    garder();
    aller('vol');
  },
};
function relire(i) {
  const p = revu.b.points[i];
  carte.dessiner({ ...p, t: p.s / 60, hauteur_ft: p.alt_ft - p.relief_ft }, { trajet: revu.b.points });
  $('#relire-texte').textContent = ecrans.relireTexte(p, hA(p.s));
}

document.addEventListener('click', (ev) => {
  if (ev.target === feuille) { feuille.close(); return; } // touché à côté
  const lien = ev.target.closest('.barre a');
  if (lien) { ev.preventDefault(); aller(lien.hash.slice(1)); return; }
  const b = ev.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.allerA) aller(d.allerA);
  else if (d.filtre !== undefined) filtrer(d.filtre);
  else if (d.temps !== undefined) { const v = Number(d.temps); if (v) while (attente().length) lu(false); temps(v); }
  else if (d.reserve) {
    carnet.limites = { ...carnet.limites, reserve_min: Number(d.reserve) };
    ecrire(carnet);
    for (const x of appli.querySelectorAll('[data-reserve]')) x.setAttribute('aria-pressed', x === b);
  } else if (d.choix) {
    regler(d.choix, d.choix === 'alt_ft' ? Number(d.valeur) : d.valeur || null);
    for (const x of appli.querySelectorAll(`[data-choix="${d.choix}"]`)) x.setAttribute('aria-pressed', x === b);
  } else if (d.avion || d.imprevus) { // toute la fiche en dépend : on refait l'écran sans bouger
    if (d.avion) prep.avion = d.avion; else prep.imprevus = Number(d.imprevus);
    const y = scrollY;
    RENDU.preparer(prep.id).then(() => { scrollTo(0, y); $(d.avion ? `[data-avion="${d.avion}"]` : `[data-imprevus="${d.imprevus}"]`)?.focus({ preventScroll: true }); });
  } else if (d.notam) {
    const retenu = !prep.notes.includes(d.notam);
    regler('notes', retenu ? [...prep.notes, d.notam] : prep.notes.filter((n) => n !== d.notam));
    b.outerHTML = D.boutonNote(d.notam, retenu);
    $(`[data-notam="${d.notam}"]`).focus();
  } else if (d.terrain && vise) versPoint(terrain(mission, d.terrain));
  else if (d.terrain) {
    const l = ligneDe(terrain(mission, d.terrain));
    const possibles = actionsPossibles(e, mission);
    ouvrir(ecrans.feuilleTerrain(l, { action: l.id !== e.au_sol && (possibles.includes('aller') || possibles.includes('partir')) && versAction(), radio: true }));
  } else if (d.vers) ordre({ type: 'aller', terrain: d.vers });
  else if (d.repartir) ordre({ type: 'partir', vers: d.repartir });
  else if (d.observer) ordre({ type: 'radio', a: d.observer, objet: 'observation' });
  else if (d.radio) ordre({ type: 'radio', a: d.radio, objet: d.objet, ...(d.nature && { nature: d.nature, intentions: $('[name=intentions]:checked').value }) });
  else if (d.piste) { ordre({ type: 'piste', qfu: d.piste }); repondre(R.annonces.vent_arriere(d.piste), true); }
  else if (d.alt) ordre({ type: 'altitude', alt_ft: Number(d.alt) });
  else if (d.puissance) ordre({ type: 'puissance', puissance: d.puissance });
  else if (FAIRE[d.do]) FAIRE[d.do](b);
  else if (d.do) ordre({ type: d.do });
});
document.addEventListener('input', (ev) => {
  const v = Number(ev.target.value);
  if (ev.target.id === 'litres') { $('#litres-valeur').textContent = `${v} litres`; regler('litres', v); }
  if (ev.target.id === 'bagages') { $('#bagages-valeur').textContent = `${v} kg`; regler('bagages_kg', v); }
  if (ev.target.name === 'passager') regler('passagers', [0, ...[...appli.querySelectorAll('[name=passager]:checked')].map((x) => Number(x.value))]);
  if (ev.target.id === 'relire') relire(v);
  if (ev.target.id === 'cap') $('#cap-valeur').textContent = ecrans.degres(v);
});
document.addEventListener('change', async (ev) => {
  if (ev.target.id !== 'fichier' || !ev.target.files[0]) return;
  const [suivant, n] = fusionner(carnet, await ev.target.files[0].text(), missions);
  carnet = suivant;
  ecrire(carnet);
  await montrer();
  $('#etat-donnees').textContent = ecrans.importes(n);
});
document.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  aller(`preparer/${idLibre({ carte: f.get('carte'), facteurs: f.getAll('facteurs'), force: f.get('force'), retour: f.has('retour') })}`);
});
document.addEventListener('keydown', (ev) => {
  if (ecran !== 'vol' || !e || feuille.open || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const k = ev.key.toLowerCase();
  if (k === ' ' && !ev.target.closest('button')) {
    ev.preventDefault();
    if (attente().length) lu(); else temps(vitesse ? 0 : voulue);
  } else if (['1', '2', '3'].includes(k)) $(`[data-temps="${[10, 30, 60][k - 1]}"]`).click();
  else {
    const b = [...$('#actions').querySelectorAll('button')].find((x) => x.querySelector('kbd')?.textContent.toLowerCase() === k);
    b?.click();
  }
});

// ---------- L'iPhone se verrouille, l'onglet passe derrière : pause et sauvegarde ----------
const quitter = () => { if (ecran === 'vol' && e) temps(0); };
document.addEventListener('visibilitychange', () => { if (document.hidden) quitter(); });
addEventListener('pagehide', quitter);

function placerCarte() { // l'avion et la route se placent dans ce que les panneaux laissent libre
  const [c, h, b] = ['.vol', '.haut', '.bas'].map((s) => $(s).getBoundingClientRect());
  const vide = { haut: 0, bas: 0, gauche: 0, droite: 0 };
  let suivi = vide;
  let route = vide;
  if (c.width >= 1100) route = { ...vide, bas: c.height - b.top, haut: h.bottom / 2 };
  else if (c.width > c.height || c.width >= 820) { // panneaux de côté : la route passe à droite des chiffres, au-dessus des commandes
    suivi = { ...vide, gauche: h.right, droite: c.width - b.left };
    route = { ...vide, gauche: h.right, bas: c.height - b.top };
  } else suivi = route = { ...vide, haut: $('#chiffres').getBoundingClientRect().bottom, bas: c.height - b.top };
  carte.placer({ suivi, route });
}
addEventListener('resize', () => { if (ecran === 'vol' && carte) placerCarte(); });

try {
  missions = await json('missions/index.json');
  if (carnet.vol && !missions.some((m) => m.id === (lireLibre(carnet.vol.mission)?.carte ?? carnet.vol.mission))) carnet.vol = null; // mission retirée du site
  await montrer();
  document.fonts?.ready.then(() => { if (ecran === 'vol' && e) dessiner(); });
} catch (x) { console.error(x); appli.innerHTML = ecrans.erreur(); }
navigator.serviceWorker?.addEventListener('message', (ev) => { // nouvelle version installée, voir sw.js
  if (ev.data !== 'maj') return;
  if (ecran === 'vol') { temps(0); garder(); }
  location.reload();
});
navigator.serviceWorker?.startMessages();
if (!globalThis.FICHIERS) navigator.serviceWorker?.register('sw.js').catch(() => {}); // sans hors ligne, le site marche quand même
