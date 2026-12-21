// Écrans du simulateur : chaque fonction reçoit des données et renvoie du HTML. Ni DOM, ni stockage, ni navigation.
// Tout texte venu d'un scénario passe par echapper(). Noms de classes : ux/SPEC-UX.md.
// svg : contenu de scenes/vue.svg, fourni par app.js ; une chaîne vide retire simplement l'image.
import { carte, echapper, ico, vuePoste } from './dessins.js';

const h = (texte) => echapper(texte ?? '');

// ---------- Mise en forme des valeurs ----------
const INSECABLE = '\u00a0';
const decimal = (n) => String(n).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
export const duree = (min) => (min >= 60
  ? `${Math.floor(min / 60)}${INSECABLE}h${INSECABLE}${String(min % 60).padStart(2, '0')}`
  : `${min}${INSECABLE}min`);
const heure = (hhmm) => String(hhmm).replace(':', `${INSECABLE}h${INSECABLE}`);
const avecUnite = (unite) => (n) => `${decimal(n)}${INSECABLE}${unite}`;

const CHAMPS = {
  heure: { nom: 'Heure', icone: 'attendre', ecrire: heure },
  autonomie_min: { nom: 'Autonomie', icone: 'carburant', ecrire: duree },
  plafond_ft: { nom: 'Plafond', icone: 'plafond', ecrire: avecUnite('ft') },
  visibilite_m: { nom: 'Visibilité', icone: 'visibilite', ecrire: (m) => avecUnite('km')(m / 1000) },
  vent_kt: { nom: 'Vent', icone: 'vent', ecrire: avecUnite('kt') },
};
const METEO = ['plafond_ft', 'visibilite_m', 'vent_kt'];
const MARGE = {
  conservee: { nom: 'Marge conservée', icone: 'ok' },
  reduite: { nom: 'Marge réduite', icone: 'vigilance' },
  perdue: { nom: 'Marge perdue', icone: 'danger' },
};
const THEMES = { Météo: 'plafond', Carburant: 'carburant', Terrain: 'terrain', Lumière: 'coucher', 'Facteur humain': 'passagers' };
const DIFFICULTE = { 1: 'Facile', 2: 'Moyen', 3: 'Difficile' };
const OBSERVATIONS = { visuel: 'Dehors', instrument: 'Instruments', radio: 'Radio', meteo: 'Météo', carte: 'Carte', passager: 'Passager' };

// ---------- Morceaux communs ----------
const retour = '<button type="button" data-go="accueil">Retour aux vols</button>';
const titre = (texte) => `<h1 tabindex="-1">${h(texte)}</h1>`;

function etat(v) {
  const meteo = v.etape.meteo ?? {};
  const valeurs = { heure: v.heure, autonomie_min: v.autonomie_min, ...meteo };
  const cases = ['heure', 'autonomie_min', ...METEO].filter((c) => valeurs[c] !== undefined && valeurs[c] !== null);
  return `<div class="etat"><dl aria-label="État du vol">${cases.map((c) => {
    const avant = METEO.includes(c) ? v.meteo_avant?.[c] : undefined;
    const change = avant !== undefined && avant !== valeurs[c];
    return `<div><dt>${ico(CHAMPS[c].icone)}${CHAMPS[c].nom}</dt><dd>${h(CHAMPS[c].ecrire(valeurs[c]))}<small>${
      change ? `${valeurs[c] < avant ? '↓' : '↑'} avant ${h(CHAMPS[c].ecrire(avant).split(INSECABLE)[0])}` : ''}</small></dd></div>`;
  }).join('')}</dl></div>`;
}

// Sans météo connue, pas d'image : un ciel bleu par défaut pourrait contredire le texte.
const vueEtape = (svg, etape) => (etape.meteo || etape.ambiance ? vuePoste(svg, etape) : '');
const alertes = (v) => v.alertes.map((a) => `<p class="alerte" role="status">${h(a.texte)}</p>`).join('');
const observations = (liste) => (liste?.length
  ? `<ul class="observations">${liste.map((o) => `<li><strong>${OBSERVATIONS[o.type] ?? ''} :</strong> ${h(o.texte)}</li>`).join('')}</ul>` : '');

// ---------- Écrans ----------
// enCours : partie sauvegardée non finie, ou null. termines : { id: date }.
export function accueil({ scenarios, enCours = null, termines = {}, svg = '' }) {
  const reprise = enCours && scenarios.find((s) => s.id === enCours.scenario);
  return `${vuePoste(svg, { meteo: { plafond_ft: 2300, visibilite_m: 9000 }, ambiance: { nuit: 0.42 } }, 'accueil-image')}
${titre('Entraîne-toi à décider')}
<p>Un vol, un imprévu, plusieurs choix. Tu vois les conséquences, puis on en parle au débriefing.</p>
${reprise ? `<div class="encart"><strong>Vol en cours : ${h(reprise.titre)}</strong><div class="actions"><button type="button" class="btn-principal" data-go="vol">Reprendre</button><button type="button" data-go="debut" data-scenario="${h(reprise.id)}">Recommencer</button></div></div>` : ''}
<h2>Choisis un vol</h2>
<div class="vols">${scenarios.map((s) => `<article class="vol">${ico(THEMES[s.theme] ?? 'avion')}<h3>${h(s.titre)}</h3><p>${h(s.resume)}</p>
<p class="discret">${[s.theme, `${s.duree_jeu_min}${INSECABLE}min`, DIFFICULTE[s.difficulte], termines[s.id] && 'Déjà fait'].filter(Boolean).map(h).join(' · ')}</p>
<button type="button" class="btn-principal" data-go="debut" data-scenario="${h(s.id)}" aria-label="Préparer le vol : ${h(s.titre)}">Préparer ce vol</button></article>`).join('')}</div>
<p class="discret">Outil d'entraînement. Il ne remplace ni ton instructeur ni les documents officiels.</p>`;
}

// limites : dernières limites choisies pour ce vol. remplace : titre du vol en cours que « Commencer » effacerait.
export function briefing({ scenario, limites = {}, remplace = null }) {
  const { avion, etat_initial: depart, route } = scenario;
  const noms = (type) => route.points.filter((p) => p.type === type).map((p) => p.nom).join(', ');
  const autonomie = avion.conso_l_h > 0 ? Math.floor((depart.carburant_l / avion.conso_l_h) * 60) : null;
  const lignes = [
    ['Trajet', `${noms('depart')} vers ${noms('destination')}`],
    ['Déroutement possible', noms('deroutement')],
    ['Tu commences', scenario.etapes[scenario.depart].ambiance?.au_sol ? 'Au sol' : 'En vol, déjà en route'],
    ['Heure au début', heure(depart.heure)],
    ['Autonomie au début', autonomie === null ? '' : duree(autonomie)],
    ['Avion', avion.nom],
  ].filter(([, valeur]) => valeur);
  const demandees = scenario.briefing.limites;
  const complet = demandees.every((l) => l.valeurs.includes(limites[l.champ]));
  return `${retour}${titre(scenario.titre)}
<p>${h(scenario.briefing.texte)}</p>
<dl class="encart">${lignes.map(([nom, valeur]) => `<div><dt class="discret">${nom}</dt><dd>${h(valeur)}</dd></div>`).join('')}</dl>
<h2>Fixe tes limites avant de partir</h2>
<p>On les comparera à tes décisions au débriefing.</p>
${remplace ? `<p class="encart">Commencer ce vol effacera ton vol en cours : ${h(remplace)}.</p>` : ''}
<form id="form-limites">${demandees.map((l) => `<fieldset><legend>${h(l.texte)}</legend><div class="choix-liste choix-court">${l.valeurs.map((x) =>
    `<label class="choix"><input type="radio" name="${h(l.champ)}" value="${h(x)}"${limites[l.champ] === x ? ' checked' : ''} required><span>${h(CHAMPS[l.champ].ecrire(x))}</span></label>`).join('')}</div></fieldset>`).join('')}
<button class="btn-principal btn-large"${complet ? '' : ' disabled'}>Commencer le vol</button></form>`;
}

// v vient de ecranVol(). Ses choix portent aussi la marge et le conseil : rien de cela ne doit sortir ici.
export function vol(v, scenario, { svg = '' } = {}) {
  const infos = v.etape.infos ?? [];
  return `<div class="ecran-vol"><div class="colonne-etat">${vueEtape(svg, v.etape)}${etat(v)}${carte(scenario.route.points, v.trajet)}</div>
<div class="colonne-decision">${titre(v.etape.titre)}
<p>${h(v.etape.texte)}</p>${observations(v.etape.observations)}${alertes(v)}
${infos.length ? `<h2>Te renseigner avant de choisir</h2>${infos.map((n, i) =>
    `<details data-info="${i}"${v.infos_ouvertes.includes(i) ? ' open' : ''}><summary>${h(n.demande)}</summary><p>${h(n.reponse)}</p></details>`).join('')}` : ''}
<form id="form-decision"><fieldset><legend>Que fais-tu ?</legend><div class="choix-liste">${v.choix.map((c) =>
    `<label class="choix"><input type="radio" name="choix" value="${h(c.id)}" required><span>${h(c.texte)}</span></label>`).join('')}</div></fieldset>
<button class="btn-principal btn-large" disabled>Valider ma décision</button></form>
<div class="actions"><button type="button" data-go="accueil">Quitter, garder ma place</button></div></div></div>`;
}

export function fin(v, scenario, { svg = '' } = {}) {
  return `<div class="ecran-fin">${vueEtape(svg, v.etape)}${titre(v.etape.titre)}<p>${h(v.etape.texte)}</p>${alertes(v)}${etat(v)}${carte(scenario.route.points, v.trajet)}
<button type="button" class="btn-principal btn-large" data-go="debrief">Voir le débriefing</button></div>`;
}

function limite(l, decisions) {
  const { ecrire } = CHAMPS[l.champ];
  let suite;
  if (l.champ === 'autonomie_min' || l.champ === 'heure') { // jugées à la fin du vol
    suite = l.valeur === null ? 'pas de mesure à la fin du vol.'
      : `${l.franchie ? 'non respecté' : 'respecté'}, ${l.champ === 'heure' ? 'le vol finit à' : 'il restait'} ${ecrire(l.valeur)}.`;
  } else if (!l.franchie) suite = 'jamais atteint au moment de décider.';
  else suite = `atteint à ${heure(decisions[l.decision].heure)} (${ecrire(l.valeur)}), et tu as ${l.poursuit ? 'continué' : 'changé de plan'}.`;
  return `<li><strong>${h(l.texte)} ${h(ecrire(l.choisie))} :</strong> ${h(suite)}</li>`;
}

const lien = (source) => (/^https:\/\//.test(source?.url ?? '')
  ? `<a href="${h(source.url)}" target="_blank" rel="noopener noreferrer">${h(source.titre)}</a>${source.statut === 'a_verifier' ? ' (à vérifier)' : ''}`
  : h(source?.titre));
const textesOfficiels = (regles, sources) => (regles.length
  ? `<div class="regle"><p><strong>Ce que disent les textes officiels</strong></p>${regles.map((r) =>
    `<p>${h(r.texte)}<br>Source : ${r.sources.map((id) => lien(sources[id])).join(', ')}</p>`).join('')}</div>` : '');

function decision(d, n, scenario, dejaCites) {
  const { choix, alternatives } = d;
  const regles = (choix.regles ?? []).filter((r) => !dejaCites.has(r.texte)); // un même texte n'est cité qu'une fois
  regles.forEach((r) => dejaCites.add(r.texte));
  return `<li><p class="discret">${h(heure(d.heure))} · ${h(d.etape.titre)}</p><h3>${h(choix.texte)}</h3>
<p><span class="marge marge-${h(choix.marge)}">${ico(MARGE[choix.marge].icone)}${MARGE[choix.marge].nom}</span></p>
<p><strong>Conseil :</strong> ${h(choix.conseil)}</p>
${alternatives.length ? `<div class="alternative"><p><strong>${alternatives.length > 1 ? 'Les meilleurs choix possibles' : 'Le meilleur choix possible'} à ce moment</strong></p><ul>${alternatives.map((c) =>
    `<li><strong>${h(c.texte)}.</strong> ${h(c.conseil)}</li>`).join('')}</ul></div>` : ''}
${textesOfficiels(regles, scenario.sources)}
${d.infos_non_ouvertes.length ? `<div class="discret"><p>Tu n'as pas demandé :</p><ul>${d.infos_non_ouvertes.map((i) => `<li>${h(i.demande)} ${h(i.reponse)}</li>`).join('')}</ul></div>` : ''}
<button type="button" data-replay="${n}">Rejouer depuis cette décision</button></li>`;
}

export function debrief(d, scenario) {
  const cle = d.moment_cle === null ? null : d.decisions[d.moment_cle];
  const dejaCites = new Set();
  return `${retour}${titre(d.arrivee.etape.titre)}
<div class="encart">${d.chance ? '<p><strong>Le vol finit bien, mais la chance a joué.</strong></p>' : ''}
${cle ? `<p><strong>Le moment clé, à ${h(heure(cle.heure))} : ${h(cle.choix.texte)}.</strong></p><p>${h(cle.choix.conseil)}</p>`
    : '<p><strong>Tu as gardé ta marge à chaque décision.</strong></p>'}</div>
<h2>À retenir</h2>
<ul class="lecons">${d.arrivee.etape.fin.lecons.map((l) => `<li>${h(l)}</li>`).join('')}</ul>
<p class="discret">But de ce vol : ${h(scenario.objectif)}</p>
${d.limites.length ? `<h2>Tes limites</h2><ul class="limites">${d.limites.map((l) => limite(l, d.decisions)).join('')}</ul>` : ''}
<h2>Tes décisions</h2>
<ol class="decisions">${d.decisions.map((x, n) => decision(x, n, scenario, dejaCites)).join('')}</ol>
<div class="actions"><button type="button" class="btn-principal" data-go="debut" data-scenario="${h(scenario.id)}">Recommencer ce vol</button><button type="button" data-go="accueil">Choisir un autre vol</button></div>`;
}
