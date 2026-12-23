// Écrans de la version 2 : chaque fonction reçoit des données et renvoie du HTML. Aucun calcul de vol, aucun événement ici.
// Structure et textes : Expérience utilisateur, d'après la maquette v2. Classes : v2.css.
import { NOMS_FACTEURS, cases, ico, pastilles } from './facteurs.js';
import { lireLibre, proposes } from './progression.js';

const NBSP = '\u00a0';
export const html = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replaceAll('\'', '’')
  .replace(/ ([:;?!»])/g, `${NBSP}$1`).replace(/« /g, `«${NBSP}`);
export const nombre = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u202f');
const deux = (n) => String(n).padStart(2, '0');
const unite = (n, u) => `${n}<small>${u}</small>`;

// ---------- Formats, en texte simple ----------
export const heure = (hhmm) => hhmm.replace(':', `${NBSP}h${NBSP}`);
export const duree = (min) => {
  const m = Math.max(0, Math.floor(min));
  return m >= 60 ? `${Math.floor(m / 60)}${NBSP}h${NBSP}${deux(m % 60)}` : `${m}${NBSP}min`;
};
const pieds = (n) => `${nombre(n)}${NBSP}ft`;
const CARDINAUX = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'];
export const direction = (deg) => CARDINAUX[Math.round(deg / 45) % 8];
const voyelle = (d) => /^[eo]/.test(d);
const deDirection = (deg) => { const d = direction(deg); return voyelle(d) ? `d’${d}` : `de ${d}`; };
export const versDirection = (deg) => { const d = direction(deg); return voyelle(d) ? `à l’${d}` : `au ${d}`; };
const ventTexte = (v) => `vent ${deDirection(v.dir)} ${v.kt}${NBSP}kt${v.raf_kt ? `, rafales ${v.raf_kt}${NBSP}kt` : ''}`;
const visiTexte = (m) => (m >= 10000 ? `plus de 10${NBSP}km de visibilité` : `${m >= 5000 ? Math.round(m / 1000) : String(m / 1000).replace('.', ',')}${NBSP}km de visibilité`);
const plafondTexte = (ft) => (ft === null ? 'pas de plafond' : `plafond à ${pieds(ft)}`);
const TEMPS = { RA: 'pluie', BR: 'brume', FG: 'brouillard', TS: 'orage', SH: 'averses', DZ: 'bruine' };
export const observationTexte = (o) => [ventTexte(o.vent), visiTexte(o.visi_m), plafondTexte(o.plafond_ft), TEMPS[o.temps]].filter(Boolean).join(', ');

export const fond = (c = { moment: 'jour', temps: 'clair' }) => `<div class="fond ciel" data-moment="${c.moment}" data-temps="${c.temps}"></div>`;
const HORS_ECRAN = 'style="position:absolute;clip-path:inset(50%)"';
export const titre = (t) => `<h1 tabindex="-1">${html(t)}</h1>`;
export const ligne = (attributs, nom, detail, valeur = '', actif = null) => `<button class="ligne" ${attributs}${actif === null ? '' : ` aria-pressed="${actif}"`}><strong>${html(nom)}</strong><small>${detail}</small>${valeur ? `<b>${valeur}</b>` : ''}</button>`;
const MARGES = { conservee: ['ok', 'Marge conservée'], reduite: ['vigilance', 'Marge réduite'], perdue: ['danger', 'Marge perdue'] };
const badge = (marge, texte) => `<span class="marge marge-${marge}">${ico(MARGES[marge][0])}${texte ?? MARGES[marge][1]}</span>`;
const badgeCourt = (marge) => (MARGES[marge] ? badge(marge, { conservee: 'Conservée', reduite: 'Réduite', perdue: 'Perdue' }[marge]) : '');
const enPhrase = (liste) => { const t = liste.filter((f) => NOMS_FACTEURS[f]).map((f) => NOMS_FACTEURS[f]).join(', '); return t && t[0] + t.slice(1).toLowerCase(); };
const DIFFICULTES = ['', 'Facile', 'Moyen', 'Difficile'];
// Une ligne avec une icône ; adresse : un lien vers une autre page, sinon un bouton
export const ligneIcone = ({ attributs, icone, nom, detail, valeur = '', adresse }) => `<${adresse ? `a href="${adresse}"` : 'button'} class="ligne ligne-icone" ${attributs ?? ''}>${ico(icone)}<strong>${html(nom)}</strong><small>${detail}</small>${valeur && `<b>${valeur}</b>`}</${adresse ? 'a' : 'button'}>`;

// ---------- Rubriques ----------
const RUBRIQUES = [['voler', 'Voler', 'avion'], ['decisions', 'Décisions', 'decisions'], ['debriefings', 'Débriefings', 'debriefings'], ['moi', 'Moi', 'moi'], ['aide', 'Aide', 'aide']];
export const barre = (actuelle) => RUBRIQUES.map(([id, nom, icone]) => `<a href="#${id}"${id === actuelle ? ' aria-current="page"' : ''}>${ico(icone)}<span>${nom}</span></a>`).join('');

const FAIT = `<span class="fait">${ico('ok')}Déjà volé</span>`;
// faites : ids déjà volés ; filtre : facteur choisi dans « Moi », ou undefined
export function voler({ missions, enCours, faites, filtre }) {
  const prochain = missions.find((m) => !faites.has(m.id)) ?? missions[0];
  const presents = proposes(missions);
  const pour = (m) => `data-facteurs="${(m.facteurs ?? []).join(' ')}"`;
  const detail = (m) => [DIFFICULTES[m.difficulte], enPhrase(m.facteurs ?? []) || html(m.theme)].join(' · ');
  return `${fond()}<div class="page"><div class="entete">${titre('Où vas-tu aujourd\'hui ?')}<p>Prépare ton vol, pilote-le, change d’avis quand tu veux.</p></div>
  ${enCours ? `<section class="bloc"><h2>Vol en cours</h2><p>${html(enCours.titre)}, ${heure(enCours.heure)}</p><div class="rang"><button class="principal" data-aller-a="vol">Reprendre</button></div></section>` : ''}
  <div class="missions">${presents.length > 1 ? `<div class="filtre large" role="group" aria-label="Choisir par facteur"><button data-filtre="" aria-pressed="${!filtre}">Tous</button>${presents.map((f) => `<button data-filtre="${f}" aria-pressed="${f === filtre}">${ico(f)}${NOMS_FACTEURS[f]}</button>`).join('')}</div><p id="compte" role="status" ${HORS_ECRAN}></p>` : ''}
    <article class="bloc mission large" ${pour(prochain)}>${ico(prochain.icone)}<h2>${html(prochain.titre)}</h2><p>${html(prochain.resume)}</p>
      ${pastilles(prochain.facteurs ?? [])}<p class="discret">${DIFFICULTES[prochain.difficulte]}${faites.has(prochain.id) ? ' · Déjà volé' : ''}</p><button class="${enCours ? '' : 'principal'}" data-aller-a="preparer/${prochain.id}">Préparer ce vol</button></article>
    ${missions.filter((m) => m !== prochain).map((m) => ligneIcone({ attributs: `${pour(m)} data-aller-a="preparer/${m.id}"`, icone: m.icone, nom: m.titre, detail: detail(m), valeur: faites.has(m.id) ? FAIT : '' })).join('')}
    ${ligneIcone({ attributs: 'data-aller-a="libre"', icone: 'plus', nom: 'Vol libre', detail: 'Choisis ta carte et tes facteurs' })}</div>
  <p class="discret">Un vol dure 3 à 8${NBSP}min. Terrains, avion et météo fictifs. Outil d’entraînement${NBSP}: il ne remplace ni ton instructeur ni les documents officiels.</p></div>`;
}
const coche = (type, champ, valeur, nom, icone, actif) => `<label><input type="${type}" name="${champ}" value="${valeur}"${actif ? ' checked' : ''}>${icone ? ico(icone) : ''}<span>${nom}</span></label>`;
export const compte = (n, f) => (f ? `${n} vol${n > 1 ? 's' : ''} avec le facteur ${NOMS_FACTEURS[f].toLowerCase()}` : 'Tous les vols');

// ---------- Vol libre ----------
// cartes : [{ id, depart, destination, nm, terrains }]
export const libre = ({ cartes, facteurs }) => `${fond()}<div class="page"><form id="form-libre" class="preparer">
  <div class="entete large"><button type="button" data-aller-a="voler">Retour</button>${titre('Vol libre')}<p>Tu sais ce qui peut arriver, pas où ni quand.</p></div>
  <section class="bloc"><h2><label for="carte-libre">Ta carte</label></h2><select id="carte-libre" name="carte">${cartes.map((c) => `<option value="${c.id}">${html(c.depart)} vers ${html(c.destination)}, ${Math.round(c.nm)} NM</option>`).join('')}</select>
    <div class="cases cases-une">${coche('checkbox', 'retour', 'oui', 'Voler dans l’autre sens', 'demi-tour')}</div></section>
  <fieldset class="bloc"><legend>La force des facteurs</legend><div class="cases cases-trois">${[['1', 'Légère'], ['2', 'Moyenne'], ['3', 'Forte']].map(([v, nom]) => coche('radio', 'force', v, nom, null, v === '2')).join('')}</div></fieldset>
  <fieldset class="bloc large"><legend>Tes facteurs</legend><p class="discret">Un ou deux suffisent pour un premier essai. Aucun${NBSP}: un vol calme.</p>${cases(facteurs)}</fieldset>
  <div class="barre-depart barre-une"><button class="principal">Préparer ce vol</button></div></form></div>`;

// ---------- Préparer ----------
export const RESERVES = [30, 45, 60, 90];
// plan : { depart, prevu: { min, autonomie_min } } ; bulletins : [{ nom, obs, metar, taf }] ; terrains : [{ nom, nm, long_m, revetement, carburant, eclaire }]
export function resumePlan(plan) {
  const v = [['Départ', heure(plan.depart)], ['Vol prévu', plan.prevu.min === null ? 'Impossible' : duree(plan.prevu.min)], ['Reste prévu', plan.prevu.min === null ? 'Aucun' : duree(plan.prevu.autonomie_min)]];
  return v.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
}
// dossier : le HTML de sommaire() (dossier.js) ; refus : refusMasse()
export function preparer({ mission, depart, destination, nm, litres, reserve_min, plan, remplace, dossier, refus = '' }) {
  return `${fond()}<div class="page"><div class="preparer">
  <div class="entete large"><button data-aller-a="${lireLibre(mission.id) ? 'libre' : 'voler'}">Retour</button>${titre(`${depart} vers ${destination}`)}<p>${html(mission.briefing)}</p><dl class="resume-vol" id="calcul" aria-live="polite">${resumePlan(plan)}</dl></div>
  <section class="bloc"><h2><label for="litres">Carburant${NBSP}: <output id="litres-valeur">${litres} litres</output></label></h2>
    <input type="range" id="litres" min="20" max="${mission.carburant.max_l}" step="1" value="${litres}">
    <p class="discret">Réservoir${NBSP}: ${mission.carburant.max_l} litres. Consommation prévue${NBSP}: ${mission.avion.conso_l_h}${NBSP}l/h. Distance${NBSP}: ${Math.round(nm)}${NBSP}NM.${mission.avion.travers_max_kt ? ` Vent de travers maximum${NBSP}: ${mission.avion.travers_max_kt}${NBSP}kt.` : ''}</p></section>
  <section class="bloc"><h2 id="titre-reserve">Ta réserve minimum à l’arrivée</h2>
    <div class="choix" role="group" aria-labelledby="titre-reserve">${RESERVES.map((v) => `<button data-reserve="${v}" aria-pressed="${v === reserve_min}">${v}${NBSP}min</button>`).join('')}</div>
    <p class="discret">Le débriefing la comparera à ton vol.</p></section>
  ${dossier}
  <p class="bloc refus large" id="refus" role="alert"${refus ? '' : ' hidden'}>${refus}</p>
  ${remplace ? `<p class="discret large">Partir remplacera ton vol en cours, «${NBSP}${html(remplace)}${NBSP}».</p>` : ''}
  <div class="barre-depart"><button class="principal" data-do="partir">Partir</button><button data-do="retarder">Retarder de 30${NBSP}min</button><button data-do="renoncer">Renoncer</button></div></div></div>`;
}

// ---------- Voler ----------
const CHIFFRES = [['autonomie', 'Autonomie', 1], ['heure', 'Heure', 1], ['vsol', 'Vitesse sol', 1], ['hauteur', 'Hauteur sol'], ['plafond', 'Plafond estimé'], ['visi', 'Visi. estimée']];
// premier : aucun vol terminé sur cet appareil. L'astuce s'efface dès que le temps passe (v2.css).
export function vol({ terrains, premier = false }) {
  return `<div class="vol"><h1 tabindex="-1" ${HORS_ECRAN}>Vol en cours</h1><p id="resume" ${HORS_ECRAN}></p>
  <div class="carte"><canvas id="carte-vol" role="img" aria-label="Carte du vol" aria-describedby="resume"></canvas>
    ${terrains.map((t) => `<button class="terrain" data-terrain="${t.id}"><span>${html(t.nom)}, voir et y aller</span></button>`).join('')}</div>
  <div class="haut"><dl class="panneau ciel chiffres" id="chiffres" aria-label="État du vol">${CHIFFRES.map(([id, nom, fort]) => `<div class="chiffre${fort ? ' chiffre-fort' : ''}"><dt>${nom}</dt><dd data-valeur="${id}"></dd></div>`).join('')}</dl>
    <div class="panneau message" id="message" role="status" hidden></div>${premier ? '<p class="panneau astuce">Le temps est arrêté. <strong>Touche ×30 pour avancer.</strong> Pour changer de route, touche un terrain ou «&nbsp;Aller à&nbsp;».</p>' : ''}<div class="panneau reponse" id="reponse" role="status" hidden></div></div>
  <div class="bas"><button class="vues" data-do="cadrer">Toute la route</button><button class="principal se-poser" data-do="se_poser" hidden></button><div class="panneau arrivee" id="arrivee" role="group" aria-label="Arrivée" hidden></div>
    <div class="panneau commandes"><div class="temps" id="temps" role="group" aria-label="Vitesse du temps">${[[0, `${ico('pause')}Pause`], [10, '×10'], [30, '×30'], [60, '×60']].map(([v, t]) => `<button data-temps="${v}">${t}</button>`).join('')}</div>
    <div class="actions" id="actions"></div></div></div></div>`;
}
const bouton = ([faire, icone, nom, touche]) => `<button data-do="${faire}">${ico(icone)}<span>${nom}</span>${touche ? `<kbd>${touche}</kbd>` : ''}</button>`;
export const actionsVol = ({ radio } = {}) => [['aller', 'aller-vers', 'Aller à', 'T'], ['demi_tour', 'demi-tour', 'Demi-tour', 'D'], ...(radio ? [['radio', 'radio', 'Radio', 'R']] : []), ['altitude', 'altitude', 'Altitude', 'H'], ['plus', 'actions', 'Plus', 'P']].map(bouton).join('');
export const actionsEscale = ({ plein }) => [['repartir', 'avion', 'Repartir', 'T'], ...(plein ? [['ravitailler', 'carburant', 'Faire le plein']] : []), ['patienter', 'attendre', `Attendre 30${NBSP}min`], ['renoncer', 'rester-au-sol', 'S’arrêter là']].map(bouton).join('');

const dureeChiffres = (min) => (min >= 60 ? `${Math.floor(min / 60)}<small>h</small>${deux(Math.floor(min % 60))}` : unite(Math.floor(min), 'min'));
// est : estimer() du moteur
export function chiffres({ est, hhmm, hauteur_ft }) {
  const [h, m] = hhmm.split(':');
  const p = est.plafond_ft;
  const v = est.visi_m;
  const km = (n) => String(n / 1000).replace('.', ',');
  return {
    autonomie: dureeChiffres(est.autonomie_min),
    heure: `${h}<small>h</small>${m}`,
    vsol: est.vsol_kt === null ? '–' : unite(est.vsol_kt, 'kt'),
    hauteur: unite(nombre(Math.round(hauteur_ft / 50) * 50), 'ft'),
    plafond: p === null ? 'Aucun' : p.max === null ? `> ${unite(nombre(p.min), 'ft')}` : unite(`${nombre(p.min)}–${nombre(p.max)}`, 'ft'),
    visi: v.max === null ? `> ${unite(km(v.min), 'km')}` : unite(`${km(v.min)}–${km(v.max)}`, 'km'),
  };
}
const QUI = { passager: 'Passager', radio: 'Radio', dehors: 'Dehors', instruments: 'Instruments', toi: 'Toi' };
export const message = (m) => `<p>${QUI[m.type] ? `<strong>${QUI[m.type]}${NBSP}:</strong> ` : ''}${html(m.texte)}${m.observation ? `<br>${observationTexte(m.observation)}.` : ''}</p><button class="principal" data-do="lu">Continuer</button>`;
export const reponse = (texte, annulable) => `<span>${html(texte)}</span>${annulable ? '<button data-do="annuler">Annuler</button>' : ''}`;
// Ce que VoiceOver lit à la place de la carte
export const resumeVol = ({ hhmm, est, cible, cap, hauteur_ft, lieux }) => {
  const p = est.plafond_ft;
  return html([
    `Il est ${heure(hhmm)}`,
    cible ? `Tu vas vers ${cible}` : `Tu tiens le cap ${degres(cap)}`,
    `Autonomie estimée ${duree(est.autonomie_min)}`,
    est.vsol_kt === null ? '' : `Vitesse sol ${est.vsol_kt} nœuds`,
    `Hauteur ${nombre(Math.round(hauteur_ft / 50) * 50)} pieds`,
    p === null ? 'Pas de plafond' : p.max === null ? `Plafond estimé à plus de ${nombre(p.min)} pieds` : `Plafond estimé entre ${nombre(p.min)} et ${nombre(p.max)} pieds`,
    est.visi_m.max === null ? `Visibilité de plus de ${est.visi_m.min / 1000} kilomètres` : `Visibilité entre ${String(est.visi_m.min / 1000).replace('.', ',')} et ${String(est.visi_m.max / 1000).replace('.', ',')} kilomètres`,
    ...lieux.map((l) => `${l.nom} : ${Math.round(l.nm)} milles nautiques ${versDirection(l.route)}`),
  ].filter(Boolean).join('. ') + '.');
};

// ---------- Feuilles ----------
export const feuille = (nom, contenu) => `<div class="feuille"><div class="feuille-tete"><h2 id="feuille-titre">${html(nom)}</h2><button data-do="fermer">Fermer</button></div>${contenu}</div>`;
// l : { id, nom, nm, route, min, autonomie_min, carburant, revetement, ferme }
export const ligneTerrain = (l, action = 'vers', nom = l.nom) => ligne(`data-${action}="${l.id}"`, nom,
  `${l.ferme ? 'Piste annoncée fermée · ' : ''}Piste ${l.qfu ? `${l.qfu} ` : ''}en ${l.revetement}${l.carburant ? ', carburant' : ''} · ${Math.round(l.nm)}${NBSP}NM ${versDirection(l.route)}${l.plus ? `<br>${l.plus}` : ''}`,
  l.min === null ? 'Vent trop fort' : `${duree(l.min)}<br><small>reste ${duree(l.autonomie_min)}</small>`);
// l.plus : detailRoute() de gestes.js ; point : on peut aussi viser un point de la carte
export const feuilleAller = (lieux, action, { point } = {}) => feuille('Aller à', `${lieux.map((l) => ligneTerrain(l, action)).join('')}${point ? ligne('data-do="point"', 'Choisir un point', `Pour contourner${NBSP}: touche ensuite la carte`) : ''}<p class="discret">Temps et autonomie restante à l’arrivée, estimés avec le vent que tu mesures.</p>`);
export const feuilleTerrain = (l, { action, radio }) => feuille(l.nom, `${action ? ligneTerrain(l, action, 'Y aller') : ''}${radio ? ligne(`data-observer="${l.id}"`, 'Demander la météo', 'Dernière observation émise par ce terrain') : ''}`);
export const feuilleAltitude = ({ choix, actuelle }) => feuille('Altitude', choix.map((a) => ligne(`data-alt="${a.ft}"`, pieds(a.ft), `${pieds(a.hauteur_ft)} au-dessus du sol ici`, '', a.ft === actuelle)).join(''));
export const feuillePlus = ({ possibles, puissance, cap, rechauffage }) => feuille('Autres actions', [
  possibles.includes('reprendre') && ligne('data-do="reprendre"', 'Reprendre ta route', 'Tu arrêtes de tourner sur place'),
  possibles.includes('attendre') && ligne('data-do="attendre"', 'Attendre ici', 'Tourner en rond et réfléchir'),
  possibles.includes('verifier') && ligne('data-do="verifications"', 'Vérifications', 'Carburant, réchauffage, vitesse sol'),
  possibles.includes('observer') && !possibles.includes('radio') && ligne('data-do="observer"', 'Demander une observation', 'La météo d’un terrain, à la radio'),
  possibles.includes('puissance') && ligne('data-do="puissance"', 'Régler la puissance', `Maintenant${NBSP}: ${html(puissance.toLowerCase())}`),
  possibles.includes('rechauffage') && ligne('data-do="rechauffage"', rechauffage ? 'Couper le réchauffage carburateur' : 'Mettre le réchauffage carburateur', 'Contre le givre, consomme un peu plus'),
  possibles.includes('cap') && ligne('data-do="cap"', 'Prendre un cap', `Maintenant${NBSP}: ${degres(cap)}`),
  possibles.includes('urgence') && !possibles.includes('radio') && ligne('data-do="urgence"', 'Déclarer une urgence', 'Priorité à l’atterrissage'),
  possibles.includes('campagne') && ligne('data-do="campagne-confirmer"', 'Se poser en campagne', 'Termine le vol, avec confirmation'),
  ligne('data-do="notes"', 'Mes notes', 'Journal de navigation et NOTAM gardés'),
  ligne('data-aller-a="voler"', 'Quitter, garder ma place', 'Le vol t’attend dans «&nbsp;Voler&nbsp;»'),
].filter(Boolean).join(''));
export const feuillePuissance = ({ puissances, actuelle }) => feuille('Puissance', puissances.map((p) => ligne(`data-puissance="${p.id}"`, p.nom, `${p.vp_kt}${NBSP}kt dans l’air, ${String(p.conso_l_h).replace('.', ',')}${NBSP}l/h`, '', p.id === actuelle)).join(''));
export const degres = (c) => `${String(Math.round(c) % 360 || 360).padStart(3, '0')}°`;
export const feuilleCap = (cap) => { const c = Math.round(cap / 10) * 10 || 360; return feuille('Prendre un cap', `<p class="gros" id="cap-valeur">${degres(c)}</p><input type="range" id="cap" min="10" max="360" step="10" value="${c}" aria-label="Cap en degrés"><button class="principal" data-do="cap-ok">Prendre ce cap</button>`); };
export const feuilleCampagne = () => feuille('Te poser en campagne ?', '<p>Le vol se terminera ici, dans le champ que tu choisis.</p><button class="principal" data-do="campagne">Oui, me poser</button>');

// ---------- Débriefer ----------
// Le résultat, dit sans juger : la qualité des décisions est donnée par la marge, plus bas.
const FINS = {
  arrivee: (n) => [`Posé à ${n}`, 'Tu es arrivé à destination.'],
  deroute: (n) => [`Posé à ${n}`, 'Tu n’es pas à destination, mais tu es posé sur un terrain. Le vol pourra reprendre plus tard.'],
  reste_au_sol: () => ['Tu es resté au sol', 'Renoncer est une décision de pilote, comme les autres.'],
  retour: (n) => [`De retour à ${n}`, 'Revenir se poser au départ est une décision de pilote, comme les autres.'],
  campagne: (n, issue) => ['Posé en campagne', issue === 'mauvaise' ? 'Tu t’es posé moteur en marche, mais le sol choisi a abîmé l’avion.' : 'Tu as choisi un champ et tu t’y es posé, moteur en marche.'],
  panne_seche: (n, issue) => ['Panne de carburant', issue === 'mauvaise' ? 'Le moteur s’est arrêté et l’atterrissage s’est mal passé.' : 'Le moteur s’est arrêté. Tu t’es posé dans un champ.'],
  panne_moteur: (n, issue) => ['Panne de moteur', issue === 'mauvaise' ? 'Le givre a étouffé le carburateur et l’atterrissage s’est mal passé.' : 'Le givre a étouffé le carburateur. Tu t’es posé dans un champ.'],
  relief: () => ['Collision avec le relief', 'L’avion a touché le sol en plein vol. La simulation s’arrête ici.'],
  perte_de_controle: () => ['Perte de contrôle dans les nuages', 'Sans voir l’horizon, tu as perdu le contrôle de l’avion. La simulation s’arrête ici.'],
  orage: () => ['Perte de contrôle dans l’orage', 'Les turbulences ont été plus fortes que l’avion. La simulation s’arrête ici.'],
  sortie_de_piste: () => ['Sortie de piste', 'La piste était trop courte pour cet avion.'],
};
const POSE = ['arrivee', 'deroute', 'retour', 'campagne'];
// Accidents dont le carburant n'est pas la cause : le débriefing parle de la cause, pas de l'autonomie.
const CAUSES = { perte_de_controle: 'Entrée dans les nuages', orage: 'Entrée dans l’orage', relief: 'Début de la descente vers le relief', panne_moteur: 'Début du givrage', sortie_de_piste: '' };
// Le moteur dit « reste_au_sol » pour tout arrêt au terrain de départ, même après un vol.
const codeFin = (fin, aVole) => (fin.code === 'reste_au_sol' && aVole ? 'retour' : fin.code);
export const titreFin = (fin, nom, aVole) => FINS[codeFin(fin, aVole)](nom, fin.issue)[0];
const MOTIFS = { carburant: 'réserve entamée ensuite', plafond: 'plafond trop bas ensuite', visibilite: 'visibilité trop faible ensuite', orage: 'orage ensuite', nuit: 'nuit ensuite', ferme: 'piste fermée ensuite', vent: 'vent trop fort ensuite', piste: 'piste trop courte' };

function courbe(points, champ, { nom, format, reference }) {
  const max = Math.max(...points.map((p) => p[champ]), reference?.valeur ?? 0) * 1.1 || 1;
  const [s0, s1] = [points[0].s, points.at(-1).s];
  const y = (v) => (108 - (v / max) * 104).toFixed(1);
  const trace = points.map((p) => `${(((p.s - s0) / Math.max(1, s1 - s0)) * 300).toFixed(1)} ${y(p[champ])}`).join('L');
  return `<details><summary>${nom}</summary><svg class="courbe" viewBox="0 0 300 110" preserveAspectRatio="none" role="img" aria-label="${nom}, de ${format(points[0][champ])} à ${format(points.at(-1)[champ])}">
    ${reference ? `<path d="M0 ${y(reference.valeur)}H300" fill="none" stroke="var(--bord)" stroke-width="1.5" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>` : ''}<path d="M${trace}" fill="none" stroke="var(--action)" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>
    <p class="discret">De ${format(points[0][champ])} à ${format(points.at(-1)[champ])}.${reference ? ` Pointillés${NBSP}: ${reference.texte}.` : ''}</p></details>`;
}
const sources = (s) => `<details><summary>Ce que disent les textes officiels</summary><ul>${Object.values(s).map((x) => `<li><a href="${html(x.url)}" target="_blank" rel="noopener">${html(x.titre)}</a></li>`).join('')}</ul></details>`;

// b : analyser() ; hA(s) : heure "HH:MM" ; nomDe(id) ; reserve_min : réserve de la mission ; siParti : fin du vol sans intervenir, si le pilote a renoncé
// Ce que le pilote avait décidé avant de partir, face à ce qui s'est passé. Des faits, pas de note.
// journal : les actions du pilote ; un vol enregistré avant la version 2.1 n'a pas de notes, donc pas de bloc
// b.terrains[].notams : [{ id, effet }], actifs pendant le vol ; à défaut, notam : celui qui fermait la piste
const EFFETS = { ferme: (t) => `fermait ${t}`, sans_carburant: (t) => `annonçait qu’il n’y avait pas de carburant à ${t}`, sans_balisage: (t) => `annonçait le balisage en panne à ${t}` };
export function preparation({ mission, b, nomDe, journal = [] }) {
  const partir = journal.find((a) => a.type === 'partir');
  if (!partir?.notes) return '';
  const { via, alt_ft, degagement, notes } = partir;
  // Un NOTAM n'est cité que s'il touchait un terrain visé, ou si le pilote l'avait gardé : sinon, ce serait un reproche injuste.
  const vises = new Set([mission.destination, degagement, b.fin.terrain, ...journal.map((a) => a.terrain ?? a.vers)]);
  const cites = b.terrains.flatMap((t) => (t.notams ?? (t.notam ? [{ id: t.notam, effet: 'ferme' }] : [])).filter((n) => EFFETS[n.effet] && (vises.has(t.id) || notes.includes(n.id))).map((n) => ({ ...n, nom: t.nom })));
  return `<section class="bloc"><h2>Ta préparation</h2><ul>${[
    `Route ${via ? `par ${html(mission.points.find((p) => p.id === via).nom)}` : 'directe'}${alt_ft ? `, à ${pieds(alt_ft)}` : ''}.`,
    !degagement ? 'Tu es parti sans choisir de terrain de dégagement.' : `Dégagement prévu${NBSP}: ${html(nomDe(degagement))}.${b.fin.terrain === degagement ? ' C’est là que tu t’es posé.' : ''}`,
    ...cites.map((n) => `Le NOTAM ${html(n.id)} ${EFFETS[n.effet](html(n.nom))}. ${notes.includes(n.id) ? 'Il était dans tes notes.' : 'Il n’était pas dans tes notes.'}`),
  ].map((l) => `<li>${l}</li>`).join('')}</ul></section>`;
}
export function debriefer({ mission, b, hA, nomDe, reserve_min, limite_min, siParti, ciel, journal }) {
  const code = codeFin(b.fin, b.points.length > 1);
  const [t, texte] = FINS[code](nomDe(b.fin.terrain), b.fin.issue);
  const h = (s) => heure(hA(s));
  const lecons = `<section class="bloc"><h2>À retenir</h2><ul>${mission.lecons.map((l) => `<li>${html(l)}</li>`).join('')}</ul>${sources(mission.sources)}</section>`;
  const suite = `<div class="rang large"><button class="principal" data-aller-a="preparer/${mission.id}">Refaire ce vol</button><button data-aller-a="voler">Autres vols</button></div>`;
  if (b.points.length < 2) {
    return `${fond(ciel)}<div class="page"><div class="debrief"><div class="entete large">${titre(t)}<p>${html(texte)}</p></div>
    ${siParti ? `<section class="bloc"><h2>Et si tu étais parti ?</h2><p>Avec le même carburant, sans rien changer en route${NBSP}: ${html(titreFin(siParti.fin, nomDe(siParti.fin.terrain)))} à ${h(siParti.fin.s)}, avec ${duree(siParti.autonomie_min)} d’autonomie.</p></section>` : ''}${lecons}${suite}</div></div>`;
  }
  const arrivee = b.points.at(-1);
  const dest = b.terrains.find((x) => x.id === mission.destination);
  const alt = b.moment_cle?.alternative;
  const occasion = !dest.su.encore && dest.su.s !== null ? `Après ${h(dest.su.s)}, ${html(dest.nom)} n’était plus accessible avec ${reserve_min}${NBSP}min de réserve.`
    : dest.su.s === null ? `Dès le départ, ${html(dest.nom)} n’était pas accessible avec ${reserve_min}${NBSP}min de réserve.` : `${html(dest.nom)} est resté accessible avec ${reserve_min}${NBSP}min de réserve jusqu’au bout.`;
  const accident = b.fin.code in CAUSES;
  // On peut toucher le relief sans jamais descendre : la cause ne parle de descente que s'il y en a eu une.
  const enPalier = b.fin.code === 'relief' && Math.max(...b.points.map((p) => p.alt_ft)) - arrivee.alt_ft < 200;
  const { debut_s = null, alerte_s = null, derniere_s = null, alternative = null } = b.cause ?? {};
  const possible = (s, a) => `<p>À ${h(s)}, tu pouvais encore aller à ${html(nomDe(a.terrain))}${NBSP}: posé à ${h(a.pose_s)}, avec ${duree(a.autonomie_min)} d’autonomie.</p>`;
  const [debut, finVol] = [b.points[0].s, arrivee.s];
  const part = (x) => (x.encore ? 100 : x.s === null ? 0 : Math.max(2, ((x.s - debut) / (finVol - debut)) * 100));
  const dit = (x) => (x.encore ? 'jusqu’à la fin' : x.s === null ? 'jamais' : `jusqu’à ${h(x.s)}`);
  return `${fond(ciel)}<div class="page"><div class="debrief">
  <div class="entete large">${titre(t)}<p>${html(texte)}</p>${POSE.includes(code) ? `<p class="gros">${duree(arrivee.autonomie_min)}</p><p>d’autonomie restante. Ta réserve de ${limite_min}${NBSP}min est ${arrivee.autonomie_min >= limite_min ? 'respectée' : 'entamée'}.</p>` : ''}${accident && CAUSES[b.fin.code] && debut_s !== null ? `<p class="gros">${h(debut_s)}</p><p>${enPalier ? 'Vol trop bas vers le relief' : CAUSES[b.fin.code]}.</p>` : ''}</div>
  <section class="bloc"><h2>${accident ? 'Ce qui restait possible' : 'La dernière occasion sûre'}</h2><p>${badge(b.marge)}</p>${accident ? '' : `<p><strong>${occasion}</strong></p>`}
    ${accident && alerte_s !== null ? `<p><strong>Premier signe visible à ${h(alerte_s)}.</strong></p>` : ''}${accident ? (alternative && alerte_s !== null ? possible(alerte_s, alternative) : '') + (derniere_s !== null ? `<p>Te dérouter suffisait jusqu’à ${h(derniere_s)}.</p>` : '') : alt ? possible(b.moment_cle.s, alt) : ''}
    ${b.chance ? '<p>Tu es arrivé, mais la chance a compté autant que tes décisions.</p>' : ''}
    <details${accident || b.terrains.every((x) => x.su.encore) ? '' : ' open'}><summary>Terrain par terrain</summary><ul class="occasions">${b.terrains.map((x) => `<li>${html(x.nom)}${NBSP}: <strong>${dit(x.su)}</strong>${!x.su.encore && x.su.motif ? `, ${MOTIFS[x.su.motif]}` : ''}<div class="piste"><i style="width:${part(x.su).toFixed(0)}%"></i></div>${dit(x.reel) !== dit(x.su) ? `<small class="discret">Avec le vrai temps, que tu ne pouvais pas connaître${NBSP}: ${dit(x.reel)}.</small>` : ''}</li>`).join('')}</ul></details></section>
  <section class="bloc"><h2>Revoir le vol</h2><div class="relecture"><canvas id="carte-relecture" role="img" aria-label="Trajet du vol"></canvas></div>
    <input type="range" id="relire" min="0" max="${b.points.length - 1}" value="${b.points.length - 1}" aria-label="Minute du vol"><p id="relire-texte" aria-live="polite"></p><button data-do="rejouer">Rejouer à partir d’ici</button></section>
  ${preparation({ mission, b, nomDe, journal })}
  ${lecons}
  <section class="bloc"><h2>Le détail du vol</h2>
  ${courbe(b.points, 'autonomie_min', { nom: 'Ton autonomie', format: duree, reference: { valeur: limite_min, texte: `ta limite de ${limite_min}${NBSP}min` } })}
  ${courbe(b.points.filter((p) => p.phase === 'vol'), 'vsol_kt', { nom: 'Ta vitesse sol', format: (v) => `${v}${NBSP}kt`, reference: { valeur: mission.avion.tas_kt, texte: `ta vitesse sans vent, ${mission.avion.tas_kt}${NBSP}kt` } })}
  <details><summary>Tes décisions</summary><ul>${b.messages.filter((m) => m.type === 'action').map((m) => `<li>${h(m.s)}${NBSP}: ${html(m.texte)}</li>`).join('')}</ul></details></section>
  ${suite}</div></div>`;
}
export const relireTexte = (p, hhmm) => `${heure(hhmm)}${NBSP}: autonomie ${duree(p.autonomie_min)}, ${p.phase === 'sol' || p.vsol_kt === 0 ? 'au sol' : `vitesse sol ${p.vsol_kt}${NBSP}kt`}, ${p.plafond_ft === null || p.plafond_ft > 8000 ? 'pas de plafond' : `vrai plafond ${pieds(p.plafond_ft)}`}.`;

// ---------- Débriefings, décisions, moi, aide ----------
const definitions = (liste) => liste.map(([mot, sens]) => `<div><dt>${mot}</dt><dd>${sens}</dd></div>`).join('');
const LIRE = [
  ['Ta marge', 'Elle juge tes décisions avec ce que tu savais, pas le résultat.'],
  ['Ta dernière occasion sûre', 'La dernière minute où chaque terrain restait accessible.'],
  ['Une autre fin', 'Rejoue le vol depuis la minute de ton choix.'],
];
// vols : [{ titre, fin, date, marge, facteurs }], du plus récent au plus ancien
export const debriefings = (vols) => `${fond()}<div class="page"><div class="entete">${titre('Débriefings')}<p>${vols.length ? 'Tes vols passés, avec la marge que tu as gardée.' : 'Après chaque vol, tu retrouveras ici tes décisions.'}</p></div>
  ${vols.length ? `<div class="missions">${vols.map((v, i) => ligneIcone({ attributs: `data-aller-a="debriefing/${i}"`, icone: v.icone, nom: v.titre, detail: `${html(v.fin)}<br>${v.date}`, valeur: badgeCourt(v.marge) })).join('')}</div>
  <div class="rang suite"><button data-aller-a="moi">Voir ta progression</button></div>`
    : `<section class="bloc"><h2>Ce que tu y verras</h2><dl class="definitions">${definitions(LIRE)}</dl><div class="rang"><button class="principal" data-aller-a="voler">Choisir un vol</button></div></section>`}</div>`;

// histoires : scenarios/index.json ; faites : ids déjà lus dans la version 1
const VERS_HISTOIRES = globalThis.FICHIERS ? 'https://cyprien64.github.io/decisions-vol/decisions.html' : 'decisions.html';
const ICONE_THEME = { Météo: 'plafond', Carburant: 'carburant', Terrain: 'terrain', Lumière: 'coucher', 'Facteur humain': 'passagers' };
export const decisions = ({ histoires, faites }) => `${fond()}<div class="page"><div class="entete">${titre('Décisions rapides')}<p>Des histoires à choix, sans carte. Tu lis, tu choisis, tu débriefes.</p></div>
  <div class="missions">${histoires.map((h) => ligneIcone({ adresse: `${VERS_HISTOIRES}#${h.id}`, icone: ICONE_THEME[h.theme] ?? 'decisions', nom: h.titre, detail: `${html(h.resume)}<br>${DIFFICULTES[h.difficulte]} · ${h.duree_jeu_min}${NBSP}min`, valeur: faites.has(h.id) ? `<span class="fait">${ico('ok')}Déjà lue</span>` : '' })).join('')}</div></div>`;

// progres : progression() ; vols : nombre de vols débriefés
export const moi = ({ vols, reserve_min, progres }) => `${fond()}<div class="page"><div class="entete">${titre('Moi')}<p>${vols ? `${vols} vol${vols > 1 ? 's' : ''} débriefé${vols > 1 ? 's' : ''} sur cet appareil.` : 'Ta progression se remplira après ton premier vol.'}</p></div>
  ${progres.length ? `<section class="bloc"><h2>Ta progression par facteur</h2><p class="discret">La marge de ton dernier vol avec chaque facteur. Touche un facteur pour choisir un vol.</p><div class="missions">${progres.map((p) => ligneIcone({ attributs: `data-aller-a="voler/${p.facteur}"`, icone: p.facteur, nom: NOMS_FACTEURS[p.facteur], detail: p.vols ? `${p.vols} vol${p.vols > 1 ? 's' : ''}` : 'Pas encore volé', valeur: badgeCourt(p.marge) })).join('')}</div></section>` : ''}
  <section class="bloc"><h2 id="titre-reserve">Ta réserve habituelle</h2><p class="discret">Elle sera proposée à chaque préparation.</p><div class="choix" role="group" aria-labelledby="titre-reserve">${RESERVES.map((v) => `<button data-reserve="${v}" aria-pressed="${v === reserve_min}">${v}${NBSP}min</button>`).join('')}</div></section>
  <section class="bloc"><h2>Tes données</h2><p>Elles restent dans ce navigateur. Rien n’est envoyé. Pour les retrouver sur un autre appareil, enregistre un fichier ici, puis ouvre-le là-bas.</p>
    <div class="rang suite"><button data-do="exporter"${vols ? '' : ' disabled'}>Enregistrer mes débriefings</button><button data-do="importer">Ouvrir un fichier</button><button data-do="effacer">Tout effacer</button></div>
    <input type="file" id="fichier" accept="application/json,.json" hidden><p id="etat-donnees" role="status"></p></section></div>`;
export const feuilleEffacer = () => feuille('Tout effacer ?', '<p>Tes débriefings, ton vol en cours, ta réserve et ta progression dans les décisions rapides seront supprimés de cet appareil. C’est définitif.</p><button class="principal" data-do="effacer-oui">Oui, tout effacer</button>');
export const importes = (n) => (n === null ? 'Ce fichier ne contient pas de débriefings.' : n ? `${n} débriefing${n > 1 ? 's' : ''} ajouté${n > 1 ? 's' : ''}.` : 'Ces débriefings sont déjà ici.');
const PREMIER_VOL = [
  ['Prépare', 'Choisis ton carburant et ta réserve. Ouvre ton dossier de vol si tu veux, puis touche Partir.'],
  ['Fais passer le temps', 'Touche ×10, ×30 ou ×60. Pause l’arrête. Le temps s’arrête aussi quand on te parle.'],
  ['Surveille', 'Compare ta vitesse sol et ton autonomie à ce que tu avais prévu. Rien ne te dira quand décider.'],
  ['Change d’avis quand tu veux', 'Touche un terrain sur la carte, ou «\u00a0Aller à\u00a0». «\u00a0Annuler\u00a0» revient en arrière juste après une action.'],
];
const GLOSSAIRE = [
  ['Autonomie', 'Temps de vol possible avec le carburant qui reste.'],
  ['Cap', 'Direction vers laquelle pointe le nez de l’avion\u00a0: 090° est l’est, 270° l’ouest.'],
  ['Déroutement', 'Se poser ailleurs qu’à la destination prévue.'],
  ['ft', 'Pied, l’unité de hauteur. 1\u202f000 ft font environ 300 mètres.'],
  ['Hauteur', 'Distance entre l’avion et le sol sous lui. L’altitude, elle, part du niveau de la mer.'],
  ['kt', 'Nœud, l’unité de vitesse\u00a0: un mille nautique par heure.'],
  ['MAYDAY', 'Message de détresse\u00a0: danger grave et imminent, il te faut une aide immédiate.'],
  ['METAR', 'Observation de la météo d’un terrain, à une heure donnée.'],
  ['NM', 'Mille nautique\u00a0: 1,852 km.'],
  ['NOTAM', 'Avis officiel sur un terrain ou une zone\u00a0: piste fermée, grue, activité prévue.'],
  ['PAN PAN', 'Message d’urgence\u00a0: la sécurité est en jeu, sans besoin d’aide immédiate.'],
  ['Plafond', 'Hauteur de la plus basse couche de nuages qui couvre plus de la moitié du ciel.'],
  ['QFU', 'Numéro d’une piste\u00a0: son orientation en dizaines de degrés. La 25 se prend vers 250°.'],
  ['QNH', 'Pression à régler sur l’altimètre pour qu’il indique l’altitude.'],
  ['Réserve', 'Carburant que tu veux encore avoir après l’atterrissage.'],
  ['TAF', 'Prévision de la météo d’un terrain, pour les heures à venir.'],
  ['UTC', 'Heure de référence en aviation, la même partout.'],
  ['Vent de face', 'Vent qui vient de devant\u00a0: il réduit ta vitesse sol et allonge le vol.'],
  ['VFR', 'Vol à vue\u00a0: tu dois voir dehors et rester hors des nuages.'],
  ['Vitesse sol', 'Vitesse réelle au-dessus du sol\u00a0: celle de l’avion dans l’air, corrigée du vent.'],
];
// r : REGLES du moteur, pour que l'aide dise toujours les vraies valeurs
export const aide = (r) => `${fond()}<div class="page"><div class="entete">${titre('Aide')}<p>Ton premier vol en quatre étapes.</p></div>
  <section class="bloc"><h2>Ton premier vol</h2><ol class="etapes">${PREMIER_VOL.map(([nom, texte]) => `<li><strong>${nom}.</strong> ${texte}</li>`).join('')}</ol><div class="rang"><button class="principal" data-aller-a="voler">Choisir un vol</button></div></section>
  <section class="bloc"><h2>En savoir plus</h2>
    <details><summary>Les actions en vol</summary><dl class="definitions">${definitions([
    ['Aller à', 'L’avion suit la route vers ce terrain malgré le vent, puis se pose seul.'],
    ['Demi-tour', 'L’avion repart dans l’autre sens et garde ce cap.'],
    ['Altitude', 'Monter ou descendre change le vent que tu rencontres et ta marge avec le relief et les nuages.'],
    ['Puissance', 'Plus vite, tu consommes davantage. Dans «\u00a0Plus\u00a0».'],
    ['Radio', 'Tu parles à un terrain ou à l’information de vol. Elle informe, elle ne décide pas pour toi. Expressions tirées du texte officiel, dialogues simplifiés.'],
    ['Se poser en campagne', 'Le vol se termine dans un champ. Mieux vaut le faire moteur en marche qu’en panne.'],
  ])}</dl></details>
    <details><summary>Lire le débriefing</summary><p>La marge juge tes décisions, avec ce que tu pouvais savoir à ce moment-là. Le résultat dit seulement comment le vol a fini. On peut arriver avec une marge perdue, par chance.</p><p>La dernière occasion sûre est la dernière minute où tu pouvais encore rejoindre un terrain en gardant ta réserve.</p></details>
    <details><summary>Glossaire</summary><dl class="definitions">${definitions(GLOSSAIRE)}</dl></details>
    <details><summary>Ce que le simulateur suppose</summary><ul><li>Départ${NBSP}: ${r.depart_min}${NBSP}min. Circuit et atterrissage${NBSP}: ${r.circuit_min}${NBSP}min, ${r.circuit_urgence_min}${NBSP}min si tu déclares une urgence. Plein${NBSP}: ${r.plein_min}${NBSP}min.</li><li>Un litre d’essence pèse 0,72${NBSP}kg${NBSP}: une hypothèse, pour un avion fictif.</li><li>Dans un nuage, tu perds le contrôle après ${r.nuage_max_s / 60}${NBSP}min.</li><li>Le vent est plus faible près du sol et plus fort en altitude.</li><li>Ta vitesse sol affichée est une moyenne sur ${r.mesure_s / 60}${NBSP}min${NBSP}: elle réagit avec retard.</li><li>Même vol et mêmes actions, même résultat. Il n’y a pas de hasard.</li></ul></details>
    <details><summary>Raccourcis clavier</summary><p>Espace${NBSP}: pause. 1, 2, 3${NBSP}: vitesse du temps. T${NBSP}: aller à. D${NBSP}: demi-tour. R${NBSP}: radio. H${NBSP}: altitude. P${NBSP}: plus.</p></details></section>
  <p class="discret">Terrains, avion et météo fictifs. Outil d’entraînement${NBSP}: il ne remplace ni ton instructeur ni les documents officiels.</p></div>`;
export const erreur = () => `${fond({ moment: 'jour', temps: 'neutre' })}<div class="page"><div class="entete">${titre('Chargement impossible')}<p>Vérifie ta connexion, puis recharge la page.</p></div></div>`;
