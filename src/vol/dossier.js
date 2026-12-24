// Le dossier de vol, lu avant le départ. Même règle qu'ecrans.js : des données en entrée, du HTML en sortie, aucun calcul.
// Le message brut vient toujours d'abord ; « Décoder » l'explique sans dire ce qui compte pour ce vol : le tri est le travail du pilote.
import { duree, feuille, fond, heure, html, ligneIcone, nombre, titre, versDirection } from './ecrans.js';
import { ico } from './facteurs.js';

const NBSP = '\u00a0';
const kg = (n) => `${nombre(n)}${NBSP}kg`;
const degres = (c) => `${String(Math.round(c) % 360 || 360).padStart(3, '0')}°`;
// Un nombre ne se coupe ni en son milieu, ni avant son unité.
const phrase = (t) => html(t).replace(/(\d) (?=\d{3}(?!\d)|(?:ft|kt|kg|NM|km|m|h|min|hPa|°C|%|l)(?![\p{L}\d]))/gu, `$1${NBSP}`).replace(/(\d\u00a0h) (?=\d)/g, `$1${NBSP}`);
const pluriel = (n, mot) => `${n}${NBSP}${mot}${n > 1 ? 's' : ''}`;

// d : { meteo, notams, terrains, navigation, masse } ; un volet sans données n'est pas proposé.
const VOLETS = {
  meteo: { nom: 'Météo', icone: 'plafond', resume: (d) => [`${d.meteo.bulletins.length}${NBSP}METAR`, d.meteo.bulletins.some((b) => b.taf) && 'TAF', d.meteo.cartes?.length && 'carte', d.meteo.vents && 'vents'].filter(Boolean).join(', ') },
  notam: { nom: 'NOTAM', icone: 'source', resume: (d) => { const n = d.notams.filter((x) => x.retenu).length; return `${pluriel(d.notams.length, 'message')}${n ? `, ${n}${NBSP}dans tes notes` : ''}`; } },
  terrains: { nom: 'Terrains', icone: 'terrain', resume: (d) => pluriel(d.terrains.length, 'fiche') },
  navigation: { nom: 'Navigation', icone: 'aller-vers', resume: (d) => { const { via, points, alt_ft } = d.navigation.choix; return `${via ? `Par ${html(points.find((p) => p.id === via).nom)}` : 'Route directe'}, ${nombre(alt_ft)}${NBSP}ft`; } },
  masse: { nom: 'Masse', icone: 'passagers', resume: (d) => `${kg(d.masse.total_kg)} sur ${kg(d.masse.max_kg)}` },
};
const CLES = { notam: 'notams' };
export const volets = (d) => Object.keys(VOLETS).filter((v) => { const x = d[CLES[v] ?? v]; return Array.isArray(x) ? x.length : x; });

// Le sommaire, dans l'écran Préparer. ouverts : volets déjà lus
export const sommaire = ({ id, d, ouverts }) => `<section class="bloc large"><h2>Ton dossier de vol</h2><div class="missions">${volets(d).map((v) => ligneIcone({
  attributs: `data-aller-a="dossier/${id}/${v}"`, icone: VOLETS[v].icone, nom: VOLETS[v].nom, detail: VOLETS[v].resume(d), valeur: ouverts.has(v) ? `<span class="fait">${ico('ok')}Ouvert</span>` : '',
})).join('')}</div></section>`;
// Deux limites : la masse de l'avion, et la charge (personnes et bagages) quand la mission en donne une.
export function refusMasse({ total_kg, max_kg, charge_kg = 0, charge_max_kg = Infinity }) {
  if (total_kg > max_kg) return `Trop lourd pour partir${NBSP}: ${kg(total_kg)}, soit ${kg(total_kg - max_kg)} de plus que le maximum.`;
  return charge_kg > charge_max_kg ? `Trop de charge pour partir${NBSP}: ${kg(charge_kg)} de personnes et de bagages, soit ${kg(charge_kg - charge_max_kg)} de plus que le maximum.` : '';
}

// groupes : [{ groupe, sens }], dans l'ordre du message
const decoder = (groupes) => (groupes?.length ? `<details class="decoder"><summary>Décoder</summary><dl class="decode">${groupes.map((g) => `<div><dt>${html(g.groupe)}</dt><dd>${phrase(g.sens)}</dd></div>`).join('')}</dl></details>` : '');
const brut = (texte) => `<p class="brut">${String(texte).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(/^(Q\).*)$/m, (q) => q.replace(/\//g, '/<wbr>'))}</p>`;

// ---------- Météo ----------
// bulletins : [{ nom, code, metar, metar_groupes, taf, taf_groupes }] ; cartes : une carteTemps() de planches.js par heure ; cartes_groupes : leurs codes ; vents : [{ alt_ft, dir, kt }]
const meteo = ({ meteo: m }) => `${m.bulletins.map((b) => `<section class="bloc bulletin"><h2>${html(b.nom)} <span class="code">${html(b.code)}</span></h2>${brut(b.metar)}${decoder(b.metar_groupes)}${b.taf ? brut(b.taf) + decoder(b.taf_groupes) : '<p class="discret">Pas de TAF pour ce terrain.</p>'}</section>`).join('')}
  ${m.cartes?.length ? `<section class="bloc"><h2>Temps significatif prévu</h2>${m.cartes.join('')}${decoder(m.cartes_groupes)}</section>` : ''}
  ${m.vents ? `<section class="bloc"><h2>Vents prévus en altitude</h2><table class="tableau"><thead><tr><th scope="col">Altitude</th><th scope="col">Vient du</th><th scope="col">Vitesse</th></tr></thead><tbody>${m.vents.map((v) => `<tr><th scope="row">${nombre(v.alt_ft)}${NBSP}ft</th><td>${degres(v.dir)}</td><td>${v.kt}${NBSP}kt</td></tr>`).join('')}</tbody></table></section>` : ''}`;

// ---------- NOTAM ----------
// notams : [{ id, brut, groupes, retenu }], dans l'ordre de publication, jamais triés pour le pilote
export const boutonNote = (id, retenu) => `<button data-notam="${html(id)}" aria-pressed="${retenu}">${retenu ? 'Dans tes notes' : 'Garder dans mes notes'}</button>`;
const notam = ({ notams }) => `<p class="discret large sur-ciel">Garde ceux qui comptent pour toi${NBSP}: tu les retrouveras en vol.</p>${notams.map((n) => `<article class="bloc notam"><h2 style="position:absolute;clip-path:inset(50%)">NOTAM ${html(n.id)}</h2>${brut(n.brut)}${decoder(n.groupes)}<div class="rang">${boutonNote(n.id, n.retenu)}</div></article>`).join('')}`;

// ---------- Terrains ----------
// terrains : [{ nom, code, role, alt_ft, nm, route, pistes: [{ qfu, long_m, revetement }], circuit, services, eclaire, consignes, plan }] ; plan : planTerrain() de planches.js
const SERVICES = { carburant: 'Carburant' };
const fiche = (t) => `<article class="bloc fiche"><h2>${html(t.nom)} <span class="code">${html(t.code)}</span></h2><p class="discret">${t.role ? `${html(t.role)}. ` : ''}${t.nm ? `À ${Math.round(t.nm)}${NBSP}NM ${versDirection(t.route)} du départ.` : ''}</p>
  ${t.plan ?? ''}
  <dl class="donnees">${[
    ['Altitude', `${nombre(t.alt_ft)}${NBSP}ft`],
    ...t.pistes.map((p) => [`Piste ${p.qfu ?? ''}`, `${nombre(p.long_m)}${NBSP}m, ${p.revetement === 'dur' ? 'revêtue' : `en ${p.revetement}`}`]),
    t.circuit && ['Circuit', `À ${t.circuit.cote}, ${nombre(t.circuit.hauteur_ft)}${NBSP}ft au-dessus du sol`],
    ['Services', (t.services ?? []).map((s) => SERVICES[s] ?? html(s)).join(', ') || 'Aucun'],
    ['Balisage de nuit', t.eclaire ? 'Oui' : 'Non'],
    ['Fréquence', 'Non donnée, terrain fictif'],
  ].filter(Boolean).map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>
  ${t.consignes?.length ? `<h3>Consignes</h3><ul>${t.consignes.map((c) => `<li>${phrase(c)}</li>`).join('')}</ul>` : ''}</article>`;
const terrains = ({ terrains: liste }) => liste.map(fiche).join('');

// ---------- Navigation ----------
const choisir = (champ, legende, options, actif) => `<section class="bloc"><h2 id="choix-${champ}">${legende}</h2><div class="choix choix-libre" role="group" aria-labelledby="choix-${champ}">${options.map(([v, nom, detail]) => `<button data-choix="${champ}" data-valeur="${v}" aria-pressed="${v === actif}">${html(nom)}${detail ? `<small>${detail}</small>` : ''}</button>`).join('')}</div></section>`;
// branches : [{ vers, route, cap, vsol_kt, min, carburant_l }]
export const journal = ({ branches, total, alt_ft, vent }) => `<table class="tableau journal"><caption>${nombre(alt_ft)}${NBSP}ft, vent prévu ${degres(vent.dir)}, ${vent.kt}${NBSP}kt</caption>
  <thead><tr><th scope="col">Vers</th><th scope="col"><abbr title="Route vraie">Rv</abbr></th><th scope="col"><abbr title="Cap vrai">Cv</abbr></th><th scope="col"><abbr title="Vitesse sol, en nœuds">Vs</abbr></th><th scope="col">Min</th><th scope="col">Litres</th></tr></thead>
  <tbody>${branches.map((b) => `<tr><th scope="row">${html(b.vers)}<small>${Math.round(b.nm)}${NBSP}NM</small></th><td>${degres(b.route)}</td><td>${degres(b.cap)}</td><td>${Math.round(b.vsol_kt)}</td><td>${Math.round(b.min)}</td><td>${Math.round(b.carburant_l)}</td></tr>`).join('')}</tbody>
  <tfoot><tr><th scope="row">Total<small>${Math.round(total.nm)}${NBSP}NM</small></th><td></td><td></td><td></td><td>${Math.round(total.min)}</td><td>${Math.round(total.carburant_l)}</td></tr></tfoot></table>`;
const navigation = ({ navigation: n }) => `<section class="bloc large"><h2>Journal de navigation</h2><div id="journal" aria-live="polite">${blocJournal(n)}</div><p class="discret">Degrés vrais${NBSP}: le monde est fictif, sans déclinaison. Cap et vitesse sol calculés avec le vent prévu.${n.coucher ? ` Coucher du soleil${NBSP}: ${heure(n.coucher)} UTC.` : ''}</p></section>
  ${n.choix.points.length ? choisir('via', 'Ta route', [['', 'Directe'], ...n.choix.points.map((p) => [p.id, `Par ${p.nom}`])], n.choix.via ?? '') : ''}
  ${choisir('alt_ft', 'Ton altitude', n.choix.altitudes.map((a) => [a, `${nombre(a)}${NBSP}ft`]), n.choix.alt_ft)}
  ${choisir('degagement', 'Ton terrain de dégagement', [['', 'Aucun'], ...n.choix.degagements.map((t) => [t.id, t.nom, `${Math.round(t.nm)}${NBSP}NM après l’arrivée`])], n.choix.degagement ?? '')}`;
export const blocJournal = (n) => `${journal(n)}<p>Il te resterait <strong>${Math.round(n.total.reste_l)}${NBSP}litres</strong> à l’arrivée, soit ${duree(n.total.reste_min)}, roulage et circuit compris.${n.relief_max_ft ? ` Point le plus haut sur ta route${NBSP}: ${nombre(n.relief_max_ft)}${NBSP}ft.` : ''}</p>`;
// En vol : ce qu'on a préparé. heures : [{ nom, prevu, note }], les points de repère, note vaut null tant que l'heure n'est pas notée ; notams : seulement ceux que le pilote a gardés
export const feuilleNotes = ({ navigation: n, heures, notams }) => feuille('Mes notes', `<h3>Journal de navigation</h3>${journal(n)}${heures.length ? `<h3>Points de repère</h3><ul>${heures.map((x) => `<li>${html(x.nom)}${NBSP}: prévu à ${heure(x.prevu)}${x.note ? `, noté à ${heure(x.note)}` : ''}.</li>`).join('')}</ul>` : ''}<h3>NOTAM gardés</h3>${notams.length ? notams.map((x) => brut(x.brut) + decoder(x.groupes)).join('') : '<p>Aucun.</p>'}`);

// ---------- Masse ----------
// masse : { vide_kg, passagers: [{ nom, kg, a_bord, impose }], bagages_kg, bagages_max_kg, litres, max_l, carburant_kg, total_kg, max_kg, charge_kg, charge_max_kg }
export const bilanMasse = (m) => `<p class="gros">${nombre(m.total_kg)}<small>kg</small></p><p>pour ${kg(m.max_kg)} au maximum.${m.charge_max_kg ? ` Personnes et bagages${NBSP}: ${kg(m.charge_kg)} sur ${kg(m.charge_max_kg)}.` : ''}</p><div class="piste"><i style="width:${Math.min(100, (m.total_kg / m.max_kg) * 100).toFixed(1)}%"></i></div>
  <dl class="donnees">${[['Avion vide', m.vide_kg], ['Personnes', m.passagers.filter((p) => p.a_bord).reduce((s, p) => s + p.kg, 0)], ['Bagages', m.bagages_kg], ['Carburant', m.carburant_kg]].map(([a, b]) => `<div><dt>${a}</dt><dd>${kg(b)}</dd></div>`).join('')}</dl>${refusMasse(m) ? `<p class="refus">${refusMasse(m)}</p>` : ''}`;
const masse = ({ masse: m }) => `<section class="bloc"><h2>Masse au départ</h2><div id="bilan-masse" aria-live="polite">${bilanMasse(m)}</div><p class="discret">Limite de cet avion à l’atterrissage${NBSP}: ${m.arriere_max_kt}${NBSP}kt de vent arrière, rafales comprises.</p></section>
  <section class="bloc"><h2>À bord</h2><div class="cases cases-une">${m.passagers.map((p, i) => (p.impose ? `<p class="impose">${html(p.nom)}, ${kg(p.kg)}</p>` : `<label><input type="checkbox" name="passager" value="${i}"${p.a_bord ? ' checked' : ''}><span>${html(p.nom)}, ${kg(p.kg)}</span></label>`)).join('')}</div>
    ${reglage('bagages', 'Bagages', m.bagages_kg, m.bagages_max_kg, 'kg', 0)}${reglage('litres', 'Carburant', m.litres, m.max_l, 'litres', 20)}</section>`;
export const reglage = (id, nom, valeur, max, unite, min) => `<h3><label for="${id}">${nom}${NBSP}: <output id="${id}-valeur">${valeur}${NBSP}${unite}</output></label></h3><input type="range" id="${id}" min="${min}" max="${max}" step="1" value="${valeur}">`;

const CONTENU = { meteo, notam, terrains, navigation, masse };
export function dossier({ id, volet, d, depart, destination }) {
  const liste = volets(d);
  const suivant = liste[liste.indexOf(volet) + 1];
  return `${fond()}<div class="page"><div class="preparer dossier"><div class="entete large"><button data-aller-a="preparer/${id}">Retour à la préparation</button>${titre(VOLETS[volet].nom)}<p>${html(depart)} vers ${html(destination)}</p></div>
  <nav class="filtre onglets large" aria-label="Dossier de vol">${liste.map((v) => `<button data-aller-a="dossier/${id}/${v}"${v === volet ? ' aria-current="page"' : ''}>${ico(VOLETS[v].icone)}${VOLETS[v].nom}</button>`).join('')}</nav>
  ${CONTENU[volet](d)}
  <div class="rang large">${suivant ? `<button class="principal" data-aller-a="dossier/${id}/${suivant}">Suite${NBSP}: ${VOLETS[suivant].nom}</button>` : `<button class="principal" data-aller-a="preparer/${id}">Revenir à la préparation</button>`}</div></div></div>`;
}
