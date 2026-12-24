// Le débriefing. Même règle qu'ecrans.js : des données en entrée, du HTML en sortie. Chargé à son ouverture, avec analyse.js.
import { FINS, NATURES, aLieu, badge, codeFin, duree, fond, heure, html, pieds, titre, titreFin } from './ecrans.js';

const NBSP = '\u00a0';
const POSE = ['arrivee', 'deroute', 'retour', 'campagne'];
const CAUSES = { perte_de_controle: 'Entrée dans les nuages', orage: 'Entrée dans l’orage', relief: 'Début de la descente vers le relief', panne_moteur: 'Début du givrage', sortie_de_piste: '' };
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

// Ce que le pilote avait décidé avant de partir, face à ce qui s'est passé. Des faits, pas de note.
// journal : les actions du pilote ; un vol enregistré avant la version 2.1 n'a pas de notes, donc pas de bloc
// b.terrains[].notams : [{ id, effet }], actifs pendant le vol ; à défaut, notam : celui qui fermait la piste
const EFFETS = { ferme: (t) => `fermait ${html(t)}`, sans_carburant: (t) => `annonçait qu’il n’y avait pas de carburant ${aLieu(t)}`, sans_balisage: (t) => `annonçait le balisage en panne ${aLieu(t)}` };
// prevue(point) : heure prévue à un point de repère, « HH:MM »
export function preparation({ mission, b, nomDe, journal = [], hA, prevue, variantes = [] }) {
  const partir = journal.find((a) => a.type === 'partir');
  if (!partir?.notes) return '';
  const { via, alt_ft, degagement, notes } = partir;
  // Un NOTAM n'est cité que s'il touchait un terrain visé, ou si le pilote l'avait gardé : sinon, ce serait un reproche injuste.
  const vises = new Set([mission.destination, degagement, b.fin.terrain, ...journal.map((a) => a.terrain ?? a.vers)]);
  const cites = b.terrains.flatMap((t) => (t.notams ?? (t.notam ? [{ id: t.notam, effet: 'ferme' }] : [])).filter((n) => EFFETS[n.effet] && (vises.has(t.id) || notes.includes(n.id))).map((n) => ({ ...n, nom: t.nom })));
  const pointes = (b.messages ?? []).filter((m) => m.code === 'pointer').map((m) => ({ m, p: mission.points.find((p) => m.texte.includes(`à ${p.nom} :`)) })).filter((x) => x.p);
  const notes_heures = pointes.map(({ m, p }) => `${html(p.nom)}${NBSP}: prévu à ${heure(prevue(p))}, noté à ${heure(hA(m.s))}.`);
  if (via && !pointes.some(({ p }) => p.id === via)) notes_heures.push(`Tu n’as pas noté l’heure ${aLieu(mission.points.find((p) => p.id === via).nom)}.`);
  return `<section class="bloc"><h2>Ta préparation</h2><ul>${[
    ...variantes,
    `Route ${via ? `par ${html(mission.points.find((p) => p.id === via).nom)}` : 'directe'}${alt_ft ? `, à ${pieds(alt_ft)}` : ''}.`,
    !degagement ? 'Tu es parti sans choisir de terrain de dégagement.' : `Dégagement prévu${NBSP}: ${html(nomDe(degagement))}.${b.fin.terrain === degagement ? ' C’est là que tu t’es posé.' : ''}`,
    ...notes_heures,
    ...cites.map((n) => `Le NOTAM ${html(n.id)} ${EFFETS[n.effet](n.nom)}. ${notes.includes(n.id) ? 'Il était dans tes notes.' : 'Il n’était pas dans tes notes.'}`),
  ].map((l) => `<li>${l}</li>`).join('')}</ul></section>`;
}
// Un appel radio dans la liste des décisions. m : message « radio:… » du moteur
function appel(m, nomDe) {
  const objet = m.code.slice('radio:'.length);
  const nature = NATURES.find(([id]) => id === m.nature)?.[1].toLowerCase();
  const dit = { observation: () => `météo demandée ${aLieu(nomDe(m.a))}`, piste: () => `état de la piste demandé ${aLieu(nomDe(m.a))}`, position: () => 'position annoncée', difficulte: () => `PAN PAN, ${nature}`, urgence: () => `MAYDAY, ${nature}` }[objet]();
  return `Radio, ${dit}.${m.recu ? '' : ' Pas de réponse.'}`;
}
const decision = (m, nomDe) => (m.code?.startsWith('radio:') ? appel(m, nomDe) : html(m.texte.replace(/ : \d\d:\d\d\.$/, '.')));
// Le passage sous la réserve finale, et ce que le pilote en a dit. Un vol d'avant la version 2.1 n'avait pas ce message.
function reserveFinale({ reserve_s = null, mayday_s = null } = {}, { h, reserve_min, journal = [] }) {
  if (reserve_s === null) return '';
  const passage = `À ${h(reserve_s)}, ton autonomie est passée sous la réserve finale de ${reserve_min}${NBSP}min.`;
  if (!journal.some((a) => a.type === 'partir' && a.notes)) return `<p>${passage}</p>`;
  return `<p>${passage} ${mayday_s === null ? 'MAYDAY CARBURANT n’a pas été dit.' : `Tu as dit MAYDAY CARBURANT à ${h(mayday_s)}.`}</p><p class="discret">Ce message se dit dès que le calcul donne moins que la réserve finale à l’atterrissage, sur le terrain sûr le plus proche (SERA.11012 b).</p>`;
}
// Posé avec le vent dans le dos, sur une piste choisie par le pilote. Moins de 3 kt : vent presque nul, rien à dire.
const dosAuVent = (b, nomDe) => b.atterrissages.filter((a) => a.arriere_kt >= 3 && a.mieux !== a.qfu && !(b.fin.code === 'sortie_de_piste' && a === b.atterrissages.at(-1)))
  .map((a) => `<p>Tu t’es posé ${aLieu(nomDe(a.terrain))}, piste ${html(a.qfu)}, avec ${a.arriere_kt}${NBSP}kt de vent arrière. La piste ${html(a.mieux)} était face au vent.</p>`).join('');
// Sortie d'une piste assez longue sans vent : la cause est le vent arrière.
function causeSortie(b) {
  const a = b.atterrissages.at(-1);
  if (b.fin.code !== 'sortie_de_piste' || !a || a.arriere_kt <= 0 || a.sans_vent_m > a.piste_m) return null;
  return `Avec ${a.arriere_kt} kt de vent arrière, il fallait ${a.necessaire_m} m pour s’arrêter. La piste ${a.qfu} en fait ${a.piste_m}. La piste ${a.mieux} était face au vent.`;
}
// b : analyser() ; hA(s) : heure "HH:MM" ; nomDe(id) ; reserve_min : réserve de la mission ; siParti : fin du vol sans intervenir, si le pilote a renoncé
export function debriefer({ mission, b, hA, nomDe, reserve_min, limite_min, siParti, ciel, journal, prevue, variantes }) {
  const code = codeFin(b.fin, b.points.length > 1);
  const [t, resultat] = FINS[code](nomDe(b.fin.terrain), b.fin.issue);
  const texte = causeSortie(b) ?? resultat;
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
  const { debut_s = null, alerte_s = null, derniere_s = null, alternative = null } = b.cause ?? {};
  const possible = (s, a) => `<p>À ${h(s)}, tu pouvais encore aller ${aLieu(nomDe(a.terrain))}${NBSP}: posé à ${h(a.pose_s)}, avec ${duree(a.autonomie_min)} d’autonomie.</p>`;
  const [debut, finVol] = [b.points[0].s, arrivee.s];
  const part = (x) => (x.encore ? 100 : x.s === null ? 0 : Math.max(2, ((x.s - debut) / (finVol - debut)) * 100));
  const dit = (x) => (x.encore ? 'jusqu’à la fin' : x.s === null ? 'jamais' : `jusqu’à ${h(x.s)}`);
  return `${fond(ciel)}<div class="page"><div class="debrief">
  <div class="entete large">${titre(t)}<p>${html(texte)}</p>${POSE.includes(code) ? `<p class="gros">${duree(arrivee.autonomie_min)}</p><p>d’autonomie restante. Ta réserve de ${limite_min}${NBSP}min est ${arrivee.autonomie_min >= limite_min ? 'respectée' : 'entamée'}.</p>` : ''}${accident && CAUSES[b.fin.code] && debut_s !== null ? `<p class="gros">${h(debut_s)}</p><p>${b.fin.code === 'relief' && !b.cause.descente ? 'Vol trop bas vers le relief' : CAUSES[b.fin.code]}.</p>` : ''}</div>
  <section class="bloc"><h2>${accident ? 'Ce qui restait possible' : 'La dernière occasion sûre'}</h2><p>${badge(b.marge)}</p>${accident ? '' : `<p><strong>${occasion}</strong></p>`}
    ${accident && alerte_s !== null ? `<p><strong>Premier signe visible à ${h(alerte_s)}.</strong></p>` : ''}${accident ? (alternative && alerte_s !== null ? possible(alerte_s, alternative) : '') + (derniere_s !== null ? `<p>Te dérouter suffisait jusqu’à ${h(derniere_s)}.</p>` : '') : alt ? possible(b.moment_cle.s, alt) : ''}
    ${dosAuVent(b, nomDe)}
    ${reserveFinale(b.carburant, { h, reserve_min, journal })}
    ${b.chance ? '<p>Tu es arrivé, mais la chance a compté autant que tes décisions.</p>' : ''}
    <details${accident || b.terrains.every((x) => x.su.encore) ? '' : ' open'}><summary>Terrain par terrain</summary><ul class="occasions">${b.terrains.map((x) => `<li>${html(x.nom)}${NBSP}: <strong>${dit(x.su)}</strong>${!x.su.encore && x.su.motif ? `, ${MOTIFS[x.su.motif]}` : ''}<div class="piste"><i style="width:${part(x.su).toFixed(0)}%"></i></div>${dit(x.reel) !== dit(x.su) ? `<small class="discret">Avec le vrai temps, que tu ne pouvais pas connaître${NBSP}: ${dit(x.reel)}.</small>` : ''}</li>`).join('')}</ul></details></section>
  <section class="bloc"><h2>Revoir le vol</h2><div class="relecture"><canvas id="carte-relecture" role="img" aria-label="Trajet du vol"></canvas></div>
    <input type="range" id="relire" min="0" max="${b.points.length - 1}" value="${b.points.length - 1}" aria-label="Minute du vol"><p id="relire-texte" aria-live="polite"></p><button data-do="rejouer">Rejouer à partir d’ici</button></section>
  ${preparation({ mission, b, nomDe, journal, hA, prevue, variantes })}
  ${lecons}
  <section class="bloc"><h2>Le détail du vol</h2>
  ${courbe(b.points, 'autonomie_min', { nom: 'Ton autonomie', format: duree, reference: { valeur: limite_min, texte: `ta limite de ${limite_min}${NBSP}min` } })}
  ${courbe(b.points.filter((p) => p.phase === 'vol'), 'vsol_kt', { nom: 'Ta vitesse sol', format: (v) => `${v}${NBSP}kt`, reference: { valeur: mission.avion.tas_kt, texte: `ta vitesse sans vent, ${mission.avion.tas_kt}${NBSP}kt` } })}
  <details><summary>Tes décisions</summary><ul>${b.messages.filter((m) => m.type === 'action' || m.code?.startsWith('radio:')).map((m) => `<li>${h(m.s)}${NBSP}: ${decision(m, nomDe)}</li>`).join('')}</ul></details></section>
  ${suite}</div></div>`;
}
