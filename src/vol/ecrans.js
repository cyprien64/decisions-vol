// Écrans de la version 2 : chaque fonction reçoit des données et renvoie du HTML. Aucun calcul de vol, aucun événement ici.
// Structure et textes : Expérience utilisateur, d'après la maquette v2. Classes : v2.css.
const NBSP = '\u00a0';
const html = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replaceAll('\'', '’')
  .replace(/ ([:;?!»])/g, `${NBSP}$1`).replace(/« /g, `«${NBSP}`);
const nombre = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u202f');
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

export const ico = (nom) => `<svg class="icone" aria-hidden="true"><use href="icones.svg#i-${nom}"/></svg>`;
const fond = (c = { moment: 'jour', temps: 'clair' }) => `<div class="fond ciel" data-moment="${c.moment}" data-temps="${c.temps}"></div>`;
const HORS_ECRAN = 'style="position:absolute;clip-path:inset(50%)"';
const titre = (t) => `<h1 tabindex="-1">${html(t)}</h1>`;

// ---------- Rubriques ----------
const RUBRIQUES = [['voler', 'Voler', 'avion'], ['decisions', 'Décisions', 'decisions'], ['debriefings', 'Débriefings', 'debriefings'], ['moi', 'Moi', 'moi'], ['aide', 'Aide', 'aide']];
export const barre = (actuelle) => RUBRIQUES.map(([id, nom, icone]) => `<a href="#${id}"${id === actuelle ? ' aria-current="page"' : ''}>${ico(icone)}<span>${nom}</span></a>`).join('');

export function voler({ missions, enCours, faites }) {
  return `${fond()}<div class="page"><div class="entete">${titre('Où vas-tu aujourd\'hui ?')}<p>Prépare ton vol, pilote-le, change d’avis quand tu veux.</p></div>
  ${enCours ? `<section class="bloc"><h2>Vol en cours</h2><p>${html(enCours.titre)}, ${heure(enCours.heure)}</p><div class="rang"><button class="principal" data-aller-a="vol">Reprendre</button></div></section>` : ''}
  <div class="missions">${missions.map((m) => `<article class="bloc mission">${ico(m.icone)}<h2>${html(m.titre)}</h2><p>${html(m.resume)}</p>
    <p class="discret">${html(m.theme)} · 3 à 8${NBSP}min · ${['', 'Facile', 'Moyen', 'Difficile'][m.difficulte]}${faites.has(m.id) ? ' · Déjà volé' : ''}</p>
    <button class="${enCours ? '' : 'principal'}" data-aller-a="preparer/${m.id}">Préparer ce vol</button></article>`).join('')}
    <article class="bloc mission">${ico('decisions')}<h2>Décisions rapides</h2><p>Cinq histoires à choix, sans carte.</p><p class="discret">4${NBSP}min chacune</p><button data-aller-a="decisions">Voir les histoires</button></article></div>
  <p class="discret">Terrains, avion et météo fictifs. Outil d’entraînement : il ne remplace ni ton instructeur ni les documents officiels.</p></div>`.replaceAll(' :', `${NBSP}:`);
}

// ---------- Préparer ----------
export const RESERVES = [30, 45, 60, 90];
// plan : { depart, prevu: { min, autonomie_min } } ; bulletins : [{ nom, obs, metar, taf }] ; terrains : [{ nom, nm, long_m, revetement, carburant, eclaire }]
export function resumePlan(plan) {
  const v = [['Départ', heure(plan.depart)], ['Vol prévu', plan.prevu.min === null ? 'Impossible' : duree(plan.prevu.min)], ['Reste prévu', plan.prevu.min === null ? 'Aucun' : duree(plan.prevu.autonomie_min)]];
  return v.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
}
export function preparer({ mission, depart, destination, nm, litres, reserve_min, plan, bulletins, terrains, coucher, remplace }) {
  return `${fond()}<div class="page"><div class="preparer">
  <div class="entete large"><button data-aller-a="voler">Retour</button>${titre(`${depart} vers ${destination}`)}<p>${html(mission.briefing)}</p><dl class="resume-vol" id="calcul" aria-live="polite">${resumePlan(plan)}</dl></div>
  <section class="bloc"><h2><label for="litres">Carburant${NBSP}: <output id="litres-valeur">${litres} litres</output></label></h2>
    <input type="range" id="litres" min="20" max="${mission.carburant.max_l}" step="1" value="${litres}">
    <p class="discret">Réservoir${NBSP}: ${mission.carburant.max_l} litres. Consommation prévue${NBSP}: ${mission.avion.conso_l_h}${NBSP}l/h. Distance${NBSP}: ${Math.round(nm)}${NBSP}NM.${mission.avion.travers_max_kt ? ` Vent de travers maximum${NBSP}: ${mission.avion.travers_max_kt}${NBSP}kt.` : ''}</p></section>
  <section class="bloc"><h2 id="titre-reserve">Ta réserve minimum à l’arrivée</h2>
    <div class="choix" role="group" aria-labelledby="titre-reserve">${RESERVES.map((v) => `<button data-reserve="${v}" aria-pressed="${v === reserve_min}">${v}${NBSP}min</button>`).join('')}</div>
    <p class="discret">Le débriefing la comparera à ton vol.</p></section>
  <section class="bloc"><h2>Météo</h2><p>${html(mission.prevision.texte)}</p>
    ${bulletins.map((b) => `<p><strong>${html(b.nom)}, ${heure(b.heure)}${NBSP}:</strong> ${observationTexte(b.obs)}.</p>`).join('')}
    <details><summary>Voir les messages bruts</summary>${bulletins.map((b) => `<p class="brut">${b.metar}</p>${b.taf ? `<p class="brut">${b.taf}</p>` : ''}`).join('')}</details></section>
  <section class="bloc"><h2>Terrains</h2><ul>${terrains.map((t) => `<li><strong>${html(t.nom)}</strong>${NBSP}: à ${Math.round(t.nm)}${NBSP}NM, piste ${t.qfu ? `${t.qfu} ` : ''}en ${t.revetement} de ${nombre(t.long_m)}${NBSP}m, ${t.carburant ? 'carburant' : 'pas de carburant'}${t.eclaire ? ', éclairé' : ''}</li>`).join('')}</ul>
    <p class="discret">${coucher ? `Coucher du soleil${NBSP}: ${heure(coucher)}. ` : ''}Heures en UTC.</p></section>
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
  <div class="bas"><button class="vues" data-do="cadrer">Toute la route</button><button class="principal se-poser" data-do="se_poser" hidden></button>
    <div class="panneau commandes"><div class="temps" id="temps" role="group" aria-label="Vitesse du temps">${[[0, `${ico('pause')}Pause`], [10, '×10'], [30, '×30'], [60, '×60']].map(([v, t]) => `<button data-temps="${v}">${t}</button>`).join('')}</div>
    <div class="actions" id="actions"></div></div></div></div>`;
}
const bouton = ([faire, icone, nom, touche]) => `<button data-do="${faire}">${ico(icone)}<span>${nom}</span>${touche ? `<kbd>${touche}</kbd>` : ''}</button>`;
export const actionsVol = () => [['aller', 'aller-vers', 'Aller à', 'T'], ['demi_tour', 'demi-tour', 'Demi-tour', 'D'], ['altitude', 'altitude', 'Altitude', 'H'], ['plus', 'actions', 'Plus', 'P']].map(bouton).join('');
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
const QUI = { passager: 'Passager', radio: 'Radio', dehors: 'Dehors', instruments: 'Instruments' };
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
const ligne = (attributs, nom, detail, valeur = '', actif = null) => `<button class="ligne" ${attributs}${actif === null ? '' : ` aria-pressed="${actif}"`}><strong>${html(nom)}</strong><small>${detail}</small>${valeur ? `<b>${valeur}</b>` : ''}</button>`;
// l : { id, nom, nm, route, min, autonomie_min, carburant, revetement, ferme }
export const ligneTerrain = (l, action = 'vers', nom = l.nom) => ligne(`data-${action}="${l.id}"`, nom,
  `${l.ferme ? 'Piste annoncée fermée · ' : ''}Piste ${l.qfu ? `${l.qfu} ` : ''}en ${l.revetement}${l.carburant ? ', carburant' : ''} · ${Math.round(l.nm)}${NBSP}NM ${versDirection(l.route)}`,
  l.min === null ? 'Vent trop fort' : `${duree(l.min)}<br><small>reste ${duree(l.autonomie_min)}</small>`);
export const feuilleAller = (lieux, action) => feuille('Aller à', `${lieux.map((l) => ligneTerrain(l, action)).join('')}<p class="discret">Temps et autonomie restante à l’arrivée, estimés avec le vent que tu mesures.</p>`);
export const feuilleTerrain = (l, { action, radio }) => feuille(l.nom, `${action ? ligneTerrain(l, action, 'Y aller') : ''}${radio ? ligne(`data-observer="${l.id}"`, 'Demander la météo', 'Dernière observation émise par ce terrain') : ''}`);
export const feuilleAltitude = ({ choix, actuelle }) => feuille('Altitude', choix.map((a) => ligne(`data-alt="${a.ft}"`, pieds(a.ft), `${pieds(a.hauteur_ft)} au-dessus du sol ici`, '', a.ft === actuelle)).join(''));
export const feuillePlus = ({ possibles, puissance, cap, rechauffage }) => feuille('Autres actions', [
  possibles.includes('reprendre') && ligne('data-do="reprendre"', 'Reprendre ta route', 'Tu arrêtes de tourner sur place'),
  possibles.includes('attendre') && ligne('data-do="attendre"', 'Attendre ici', 'Tourner en rond et réfléchir'),
  possibles.includes('observer') && ligne('data-do="observer"', 'Demander une observation', 'La météo d’un terrain, à la radio'),
  possibles.includes('puissance') && ligne('data-do="puissance"', 'Régler la puissance', `Maintenant${NBSP}: ${html(puissance.toLowerCase())}`),
  possibles.includes('rechauffage') && ligne('data-do="rechauffage"', rechauffage ? 'Couper le réchauffage carburateur' : 'Mettre le réchauffage carburateur', 'Contre le givre, consomme un peu plus'),
  possibles.includes('cap') && ligne('data-do="cap"', 'Prendre un cap', `Maintenant${NBSP}: ${degres(cap)}`),
  possibles.includes('urgence') && ligne('data-do="urgence"', 'Déclarer une urgence', 'Priorité à l’atterrissage'),
  possibles.includes('campagne') && ligne('data-do="campagne-confirmer"', 'Se poser en campagne', 'Termine le vol, avec confirmation'),
  ligne('data-aller-a="voler"', 'Quitter, garder ma place', 'Le vol t’attend dans «&nbsp;Voler&nbsp;»'),
].filter(Boolean).join(''));
export const feuillePuissance = ({ puissances, actuelle }) => feuille('Puissance', puissances.map((p) => ligne(`data-puissance="${p.id}"`, p.nom, `${p.vp_kt}${NBSP}kt dans l’air, ${String(p.conso_l_h).replace('.', ',')}${NBSP}l/h`, '', p.id === actuelle)).join(''));
export const degres = (c) => `${String(Math.round(c) % 360 || 360).padStart(3, '0')}°`;
export const feuilleCap = (cap) => { const c = Math.round(cap / 10) * 10 || 360; return feuille('Prendre un cap', `<p class="gros" id="cap-valeur">${degres(c)}</p><input type="range" id="cap" min="10" max="360" step="10" value="${c}" aria-label="Cap en degrés"><button class="principal" data-do="cap-ok">Prendre ce cap</button>`); };
export const feuilleObserver = (lieux) => feuille('Observation', lieux.map((l) => ligne(`data-observer="${l.id}"`, l.nom, `à ${Math.round(l.nm)}${NBSP}NM`)).join(''));
export const feuilleCampagne = () => feuille('Te poser en campagne ?', '<p>Le vol se terminera ici, dans le champ que tu choisis.</p><button class="principal" data-do="campagne">Oui, me poser</button>');

// ---------- Débriefer ----------
// Le résultat, dit sans juger : la qualité des décisions est donnée par la marge, plus bas.
const FINS = {
  arrivee: (n) => [`Posé à ${n}`, 'Tu es arrivé à destination.'],
  deroute: (n) => [`Posé à ${n}`, 'Tu n’es pas à destination, mais tu es posé sur un terrain. Le vol pourra reprendre plus tard.'],
  reste_au_sol: () => ['Tu es resté au sol', 'Renoncer est une décision de pilote, comme les autres.'],
  campagne: (n, issue) => ['Posé en campagne', issue === 'mauvaise' ? 'Tu t’es posé moteur en marche, mais le sol choisi a abîmé l’avion.' : 'Tu as choisi un champ et tu t’y es posé, moteur en marche.'],
  panne_seche: (n, issue) => ['Panne de carburant', issue === 'mauvaise' ? 'Le moteur s’est arrêté et l’atterrissage s’est mal passé.' : 'Le moteur s’est arrêté. Tu t’es posé dans un champ.'],
  panne_moteur: (n, issue) => ['Panne de moteur', issue === 'mauvaise' ? 'Le givre a étouffé le carburateur et l’atterrissage s’est mal passé.' : 'Le givre a étouffé le carburateur. Tu t’es posé dans un champ.'],
  relief: () => ['Collision avec le relief', 'L’avion a touché le sol en plein vol. La simulation s’arrête ici.'],
  perte_de_controle: () => ['Perte de contrôle dans les nuages', 'Sans voir l’horizon, tu as perdu le contrôle de l’avion. La simulation s’arrête ici.'],
  orage: () => ['Perte de contrôle dans l’orage', 'Les turbulences ont été plus fortes que l’avion. La simulation s’arrête ici.'],
  sortie_de_piste: () => ['Sortie de piste', 'La piste était trop courte pour cet avion.'],
};
const POSE = ['arrivee', 'deroute', 'campagne'];
export const titreFin = (fin, nom) => FINS[fin.code](nom, fin.issue)[0];
const MARGES = { conservee: ['ok', 'Marge conservée'], reduite: ['vigilance', 'Marge réduite'], perdue: ['danger', 'Marge perdue'] };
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
export function debriefer({ mission, b, hA, nomDe, reserve_min, limite_min, siParti, ciel }) {
  const [t, texte] = FINS[b.fin.code](nomDe(b.fin.terrain), b.fin.issue);
  const h = (s) => heure(hA(s));
  const lecons = `<section class="bloc"><h2>À retenir</h2><ul>${mission.lecons.map((l) => `<li>${html(l)}</li>`).join('')}</ul>${sources(mission.sources)}</section>`;
  const suite = `<div class="rang large"><button class="principal" data-aller-a="preparer/${mission.id}">Refaire ce vol</button><button data-aller-a="voler">Autres vols</button></div>`;
  if (b.points.length < 2) {
    return `${fond(ciel)}<div class="page"><div class="debrief"><div class="entete large">${titre(t)}<p>${html(texte)}</p></div>
    ${siParti ? `<section class="bloc"><h2>Et si tu étais parti ?</h2><p>Avec le même carburant, sans rien changer en route${NBSP}: ${html(titreFin(siParti.fin, nomDe(siParti.fin.terrain)))} à ${h(siParti.fin.s)}, avec ${duree(siParti.autonomie_min)} d’autonomie.</p></section>` : ''}${lecons}${suite}</div></div>`;
  }
  const arrivee = b.points.at(-1);
  const dest = b.terrains.find((x) => x.id === mission.destination);
  const [icone, nomMarge] = MARGES[b.marge];
  const alt = b.moment_cle?.alternative;
  const occasion = !dest.su.encore && dest.su.s !== null ? `Après ${h(dest.su.s)}, ${html(dest.nom)} n’était plus accessible avec ${reserve_min}${NBSP}min de réserve.`
    : dest.su.s === null ? `Dès le départ, ${html(dest.nom)} n’était pas accessible avec ${reserve_min}${NBSP}min de réserve.` : `${html(dest.nom)} est resté accessible avec ${reserve_min}${NBSP}min de réserve jusqu’au bout.`;
  const [debut, finVol] = [b.points[0].s, arrivee.s];
  const part = (x) => (x.encore ? 100 : x.s === null ? 0 : Math.max(2, ((x.s - debut) / (finVol - debut)) * 100));
  const dit = (x) => (x.encore ? 'jusqu’à la fin' : x.s === null ? 'jamais' : `jusqu’à ${h(x.s)}`);
  return `${fond(ciel)}<div class="page"><div class="debrief">
  <div class="entete large">${titre(t)}<p>${html(texte)}</p>${POSE.includes(b.fin.code) ? `<p class="gros">${duree(arrivee.autonomie_min)}</p><p>d’autonomie restante. Ta réserve de ${limite_min}${NBSP}min est ${arrivee.autonomie_min >= limite_min ? 'respectée' : 'entamée'}.</p>` : ''}</div>
  <section class="bloc"><h2>La dernière occasion sûre</h2><p><span class="marge marge-${b.marge}">${ico(icone)}${nomMarge}</span></p><p><strong>${occasion}</strong></p>
    ${alt ? `<p>À ${h(b.moment_cle.s)}, tu pouvais encore aller à ${html(nomDe(alt.terrain))}${NBSP}: posé à ${h(alt.pose_s)}, avec ${duree(alt.autonomie_min)} d’autonomie.</p>` : ''}
    ${b.chance ? '<p>Tu es arrivé, mais la chance a compté autant que tes décisions.</p>' : ''}
    <details${b.terrains.every((x) => x.su.encore) ? '' : ' open'}><summary>Terrain par terrain</summary><ul class="occasions">${b.terrains.map((x) => `<li>${html(x.nom)}${NBSP}: <strong>${dit(x.su)}</strong>${!x.su.encore && x.su.motif ? `, ${MOTIFS[x.su.motif]}` : ''}<div class="piste"><i style="width:${part(x.su).toFixed(0)}%"></i></div>${dit(x.reel) !== dit(x.su) ? `<small class="discret">Avec le vrai temps, que tu ne pouvais pas connaître${NBSP}: ${dit(x.reel)}.</small>` : ''}</li>`).join('')}</ul></details></section>
  <section class="bloc"><h2>Revoir le vol</h2><div class="relecture"><canvas id="carte-relecture" role="img" aria-label="Trajet du vol"></canvas></div>
    <input type="range" id="relire" min="0" max="${b.points.length - 1}" value="${b.points.length - 1}" aria-label="Minute du vol"><p id="relire-texte" aria-live="polite"></p><button data-do="rejouer">Rejouer à partir d’ici</button></section>
  ${lecons}
  <section class="bloc"><h2>Le détail du vol</h2>
  ${courbe(b.points, 'autonomie_min', { nom: 'Ton autonomie', format: duree, reference: { valeur: limite_min, texte: `ta limite de ${limite_min}${NBSP}min` } })}
  ${courbe(b.points.filter((p) => p.phase === 'vol'), 'vsol_kt', { nom: 'Ta vitesse sol', format: (v) => `${v}${NBSP}kt`, reference: { valeur: mission.avion.tas_kt, texte: `ta vitesse sans vent, ${mission.avion.tas_kt}${NBSP}kt` } })}
  <details><summary>Tes décisions</summary><ul>${b.messages.filter((m) => m.type === 'action').map((m) => `<li>${h(m.s)}${NBSP}: ${html(m.texte)}</li>`).join('')}</ul></details></section>
  ${suite}</div></div>`;
}
export const relireTexte = (p, hhmm) => `${heure(hhmm)}${NBSP}: autonomie ${duree(p.autonomie_min)}, ${p.phase === 'sol' || p.vsol_kt === 0 ? 'au sol' : `vitesse sol ${p.vsol_kt}${NBSP}kt`}, ${p.plafond_ft === null || p.plafond_ft > 8000 ? 'pas de plafond' : `vrai plafond ${pieds(p.plafond_ft)}`}.`;

// ---------- Débriefings, décisions, moi, aide ----------
export const debriefings = (vols) => `${fond()}<div class="page"><div class="entete">${titre('Débriefings')}<p>${vols.length ? 'Tes vols passés, à revoir ou à rejouer depuis une minute choisie.' : 'Tes vols terminés apparaîtront ici.'}</p></div>
  ${vols.length ? `<section class="bloc">${vols.map((v, i) => ligne(`data-aller-a="debriefing/${i}"`, v.titre, `${html(v.fin)} · ${v.date}`)).join('')}</section>` : '<div class="rang"><button class="principal" data-aller-a="voler">Choisir un vol</button></div>'}</div>`;
export const decisions = () => `${fond()}<div class="page"><div class="entete">${titre('Décisions rapides')}<p>Cinq histoires courtes : tu lis, tu choisis, puis tu débriefes.</p></div>
  <section class="bloc"><p>Ta progression de la première version est gardée.</p><div class="rang"><a class="principal" id="ouvrir-decisions" href="${globalThis.FICHIERS ? 'https://cyprien64.github.io/decisions-vol/" target="_blank" rel="noopener' : 'decisions.html'}">Ouvrir les cinq histoires</a></div></section></div>`;
export const moi = ({ vols, reserve_min }) => `${fond()}<div class="page"><div class="entete">${titre('Moi')}<p>${vols} vol${vols > 1 ? 's' : ''} débriefé${vols > 1 ? 's' : ''} sur cet appareil.</p></div>
  <section class="bloc"><h2 id="titre-reserve">Ta réserve habituelle</h2><div class="choix" role="group" aria-labelledby="titre-reserve">${RESERVES.map((v) => `<button data-reserve="${v}" aria-pressed="${v === reserve_min}">${v}${NBSP}min</button>`).join('')}</div></section>
  <section class="bloc"><h2>Tes données</h2><p>Elles restent dans ce navigateur. Rien n’est envoyé.</p></section></div>`;
const PREMIER_VOL = [
  ['Prépare', 'Lis la météo, choisis ton carburant et ta réserve, puis touche Partir.'],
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
  ['METAR', 'Observation de la météo d’un terrain, à une heure donnée.'],
  ['NM', 'Mille nautique\u00a0: 1,852 km.'],
  ['Plafond', 'Hauteur de la plus basse couche de nuages qui couvre plus de la moitié du ciel.'],
  ['Réserve', 'Carburant que tu veux encore avoir après l’atterrissage.'],
  ['TAF', 'Prévision de la météo d’un terrain, pour les heures à venir.'],
  ['UTC', 'Heure de référence en aviation, la même partout.'],
  ['Vent de face', 'Vent qui vient de devant\u00a0: il réduit ta vitesse sol et allonge le vol.'],
  ['VFR', 'Vol à vue\u00a0: tu dois voir dehors et rester hors des nuages.'],
  ['Vitesse sol', 'Vitesse réelle au-dessus du sol\u00a0: celle de l’avion dans l’air, corrigée du vent.'],
];
const definitions = (liste) => liste.map(([mot, sens]) => `<div><dt>${mot}</dt><dd>${sens}</dd></div>`).join('');
// r : REGLES du moteur, pour que l'aide dise toujours les vraies valeurs
export const aide = (r) => `${fond()}<div class="page"><div class="entete">${titre('Aide')}<p>Ton premier vol en quatre étapes.</p></div>
  <section class="bloc"><h2>Ton premier vol</h2><ol class="etapes">${PREMIER_VOL.map(([nom, texte]) => `<li><strong>${nom}.</strong> ${texte}</li>`).join('')}</ol><div class="rang"><button class="principal" data-aller-a="voler">Choisir un vol</button></div></section>
  <section class="bloc"><h2>En savoir plus</h2>
    <details><summary>Les actions en vol</summary><dl class="definitions">${definitions([
    ['Aller à', 'L’avion suit la route vers ce terrain malgré le vent, puis se pose seul.'],
    ['Demi-tour', 'L’avion repart dans l’autre sens et garde ce cap.'],
    ['Altitude', 'Monter ou descendre change le vent que tu rencontres et ta marge avec le relief et les nuages.'],
    ['Puissance', 'Plus vite, tu consommes davantage. Dans «\u00a0Plus\u00a0».'],
    ['Demander la météo', 'Un terrain te donne sa dernière observation, avec son heure.'],
    ['Déclarer une urgence', 'Tu passes en priorité à l’arrivée. Cela n’ajoute pas de carburant.'],
    ['Se poser en campagne', 'Le vol se termine dans un champ. Mieux vaut le faire moteur en marche qu’en panne.'],
  ])}</dl></details>
    <details><summary>Lire le débriefing</summary><p>La marge juge tes décisions, avec ce que tu pouvais savoir à ce moment-là. Le résultat dit seulement comment le vol a fini. On peut arriver avec une marge perdue, par chance.</p><p>La dernière occasion sûre est la dernière minute où tu pouvais encore rejoindre un terrain en gardant ta réserve.</p></details>
    <details><summary>Glossaire</summary><dl class="definitions">${definitions(GLOSSAIRE)}</dl></details>
    <details><summary>Ce que le simulateur suppose</summary><ul><li>Départ${NBSP}: ${r.depart_min}${NBSP}min. Circuit et atterrissage${NBSP}: ${r.circuit_min}${NBSP}min, ${r.circuit_urgence_min}${NBSP}min si tu déclares une urgence. Plein${NBSP}: ${r.plein_min}${NBSP}min.</li><li>Dans un nuage, tu perds le contrôle après ${r.nuage_max_s / 60}${NBSP}min.</li><li>Le vent est plus faible près du sol et plus fort en altitude.</li><li>Ta vitesse sol affichée est une moyenne sur ${r.mesure_s / 60}${NBSP}min${NBSP}: elle réagit avec retard.</li><li>Même vol et mêmes actions, même résultat. Il n’y a pas de hasard.</li></ul></details>
    <details><summary>Raccourcis clavier</summary><p>Espace${NBSP}: pause. 1, 2, 3${NBSP}: vitesse du temps. T${NBSP}: aller à. D${NBSP}: demi-tour. H${NBSP}: altitude. P${NBSP}: plus.</p></details></section>
  <p class="discret">Terrains, avion et météo fictifs. Outil d’entraînement${NBSP}: il ne remplace ni ton instructeur ni les documents officiels.</p></div>`;
export const erreur = () => `${fond({ moment: 'jour', temps: 'neutre' })}<div class="page"><div class="entete">${titre('Chargement impossible')}<p>Vérifie ta connexion, puis recharge la page.</p></div></div>`;
