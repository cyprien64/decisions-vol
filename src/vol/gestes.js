// Gestes en vol : radio, pointage, choix de piste, vérifications. Données -> HTML, rien d'autre.
// Chargé au départ du vol, avec dossier.css. Les phrases radio viennent du moteur : aucune n'est écrite ici.
import { degres, duree, feuille, heure, html, ligne, nombre, observationTexte } from './ecrans.js';
import { brut, decoder, journal } from './dossier.js';

const NBSP = '\u00a0';

// ---------- Radio ----------
export const NATURES = [['meteo', 'Météo'], ['carburant', 'Carburant'], ['moteur', 'Moteur'], ['electrique', 'Panne électrique'], ['perdu', 'Je suis perdu']];
const appel = (a, objet, nom, detail) => ligne(`data-radio="${html(a)}" data-objet="${objet}"`, nom, detail);
// terrains : la cible puis le plus proche, sans doublon : [{ id, nom }]
export const feuilleRadio = ({ terrains }) => feuille('Radio', `${terrains.map((t) => `<h3>${html(t.nom)}</h3>
  <div class="paire">${appel(t.id, 'observation', 'Météo', 'Vent, visibilité, QNH')}${appel(t.id, 'piste', 'Piste', 'Trafic, état')}</div>`).join('')}
  <h3>Information de vol</h3>${appel('info', 'position', 'Annoncer ma position', 'Où tu es, ton altitude, où tu vas')}
  <h3>Ça ne va pas</h3><div class="paire">${ligne('data-do="difficulte"', 'PAN PAN', 'Message d’urgence')}${ligne('data-do="urgence"', 'MAYDAY', 'Message de détresse')}</div>`);

// objet : 'difficulte' (PAN PAN) ou 'urgence' (MAYDAY). La nature envoie le message, aucune n'est proposée d'avance.
export const feuilleAppel = ({ objet, cible }) => feuille(objet === 'urgence' ? 'MAYDAY' : 'PAN PAN', `<div class="appel"><div><fieldset><legend>Ce que tu vas faire</legend><div class="cases cases-une">${[
  cible ? ['cible', `Aller vers ${cible}`] : ['cap', 'Garder ce cap'], ['demi_tour', 'Faire demi-tour'], ['campagne', 'Me poser en campagne'],
].map(([id, nom], i) => `<label><input type="radio" name="intentions" value="${id}"${i ? '' : ' checked'}><span>${html(nom)}</span></label>`).join('')}</div></fieldset>
  <p class="discret">Tu l’annonces seulement${NBSP}: l’avion ne change pas de route.</p></div>
  <div><h3>Le problème, puis le message part</h3><div class="paire">${NATURES.map(([id, nom]) => `<button data-radio="info" data-objet="${objet}" data-nature="${id}">${nom}</button>`).join('')}</div></div></div>`);

// m : { toi, qui, reponse } ; reponse vide : personne n'a répondu
export const echange = ({ toi, qui, reponse }) => `<div class="echange"><p><strong>Toi${NBSP}:</strong> «${NBSP}${html(toi)}${NBSP}»</p><p>${reponse ? `<strong>${html(qui)}${NBSP}:</strong> «${NBSP}${html(reponse)}${NBSP}»` : 'Pas de réponse.'}</p></div><button class="principal" data-do="lu">Continuer</button>`;

// ---------- Pointage et journal ----------
export const boutonPointer = (nom) => `Noter l’heure à ${html(nom)}`;
export const pointage = ({ nom, hhmm, prevue }) => `${nom} à ${heure(hhmm)}. Prévu à ${heure(prevue)}.`;
// n : la navigation du dossier, avec reelles : ['13:22', null, …]
export const feuilleJournal = (n) => feuille('Journal de navigation', journal({ ...n, reelles: n.reelles ?? [] }));
export const feuilleNotes = (notams) => feuille('Mes notes', notams.length ? notams.map((n) => `<article>${brut(n.brut)}${decoder(n.groupes)}</article>`).join('') : '<p>Tu n’as gardé aucun NOTAM avant de partir.</p>');

// ---------- Arrivée ----------
// vent : dernier vent reçu, { dir, kt, raf_kt, hhmm }, ou rien. L'écran ne dit pas quelle piste il favorise.
const ventRecu = (v) => (v ? `Dernier vent reçu${NBSP}: ${degres(v.dir)}, ${v.kt}${NBSP}kt${v.raf_kt ? `, rafales ${v.raf_kt}${NBSP}kt` : ''}, à ${heure(v.hhmm)}.` : 'Tu n’as pas reçu de vent pour ce terrain.');
export const arrivee = ({ nom, qfus, vent, choisie }) => `<p><strong>${choisie ? `Finale piste ${html(choisie)}` : `Quelle piste à ${html(nom)}${NBSP}?`}</strong><br>${ventRecu(vent)}</p><div class="rang">${choisie
  ? '<button data-do="continuer">Continuer</button><button data-do="remise_de_gaz">Remettre les gaz</button>'
  : qfus.map((q) => `<button data-piste="${html(q)}">Piste ${html(q)}</button>`).join('')}</div>`;

// ---------- Contourner, vérifier ----------
export const invitePoint = () => '<p>Touche la carte à l’endroit où tu veux passer.</p><button data-do="point-annuler">Annuler</button>';
export const feuilleVerifier = ({ carburant_l, autonomie_min, rechauffage, vsol_kt, alt_ft }) => feuille('Vérifications', `<dl class="donnees">${[
  ['Carburant', `${Math.round(carburant_l)}${NBSP}litres, ${duree(autonomie_min)}`],
  ['Réchauffage carburateur', rechauffage ? 'En marche' : 'Coupé'],
  ['Vitesse sol', vsol_kt === null ? 'Pas encore mesurée' : `${vsol_kt}${NBSP}kt`],
  ['Altitude', `${nombre(alt_ft)}${NBSP}ft`],
].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><button class="principal" data-do="verifier">C’est vérifié</button>`);

// Sous chaque terrain de « Aller à » : cap à prendre et dernière observation reçue
export const detailRoute = ({ cap, obs }) => [cap === undefined || cap === null ? '' : `Cap ${degres(cap)}`, obs ? `${heure(obs.hhmm)}${NBSP}: ${observationTexte(obs)}` : 'Aucune observation reçue'].filter(Boolean).join(' · ');
