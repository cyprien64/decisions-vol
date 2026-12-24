// Dessins du dossier de vol, en SVG : plan d'un terrain et carte du temps prévu. Fonctions pures, couleurs dans v2.css.
// Tout est fictif, et c'est écrit dessus. Largeur de dessin : 300 unités, pour que les textes restent lisibles sur le plus petit iPhone.
import { borner, terrain, ventA } from './monde.js';
import { heureA } from './moteur.js';

const NBSP = '\u00a0';
const RAD = Math.PI / 180;
const html = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n = (v) => +v.toFixed(1);
const chemin = (pts, ferme = '') => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}${ferme}`;

// ---------- Plan d'un terrain ----------
const PLAN = { largeur: 300, hauteur: 290, cx: 150, cy: 140, par_m: 0.11, circuit: 54, depasse: 32 };

// Les deux sens d'une piste « 09/27 » : [{ nom: '09', cap: 90 }, { nom: '27', cap: 270 }]. Le second se déduit s'il manque.
export function sensPiste(qfu) {
  const [a, b] = String(qfu).split('/').map((s) => parseInt(s, 10));
  const oppose = ((a + 17) % 36) + 1;
  return [a, b || oppose].map((q) => ({ nom: String(q).padStart(2, '0'), cap: q * 10 }));
}

// Le circuit d'un sens de piste : décollage, vent traversier, vent arrière, base, finale. `cote` : 'gauche' ou 'droite'.
// Repère : [le long de l'axe, à droite de l'axe], origine au centre de la piste.
export function circuit(demiPiste, cote) {
  const l = demiPiste + PLAN.depasse;
  const d = cote === 'droite' ? PLAN.circuit : -PLAN.circuit;
  return [[demiPiste, 0], [l, 0], [l, d], [-l, d], [-l, 0], [-demiPiste, 0]];
}

export function planTerrain(t) {
  if (!t.piste?.qfu) return '';
  const { largeur, hauteur, cx, cy, par_m } = PLAN;
  const demi = (t.piste.long_m * par_m) / 2;
  const sens = sensPiste(t.piste.qfu);
  // Du repère de la piste (le long, à droite) vers l'écran, nord en haut
  const place = (cap) => ([l, d]) => {
    const [s, c] = [Math.sin(cap * RAD), Math.cos(cap * RAD)];
    return [cx + l * s + d * c, cy - l * c + d * s];
  };
  const texte = ([x, y], mot, classe = '') => `<text x="${n(x)}" y="${n(y + 4.5)}" text-anchor="middle"${classe && ` class="${classe}"`}>${mot}</text>`;
  const cote = t.circuit?.cote;
  const tours = !cote ? '' : sens.map(({ nom, cap }) => {
    const pts = circuit(demi, cote);
    const [x, y] = place(cap)([-demi * 0.72, pts[2][1]]); // flèche en vent arrière, qui se parcourt à l'envers de la piste
    return `<path class="tour" d="${chemin(pts.map(place(cap)))}"/><path class="fleche" transform="translate(${n(x)} ${n(y)}) rotate(${cap + 180})" d="M0-6 5 5-5 5z"/>`;
  }).join('');
  const noms = !cote ? '' : sens.map(({ nom, cap }) => texte(place(cap)([demi * 0.1, circuit(demi, cote)[2][1]]), `Circuit ${nom}`)).join('');
  const [bas, haut] = [place(sens[0].cap)([-demi, 0]), place(sens[0].cap)([demi, 0])];
  const seuils = sens.map(({ cap }) => { // les bandes blanches, à l'entrée de chaque sens
    const p = place(cap);
    return [-4, -1.4, 1.4, 4].map((d) => chemin([p([-demi + 3, d]), p([-demi + 10, d])])).join('');
  }).join('');
  const feux = !t.eclaire ? '' : [-9.5, 9.5].map((d) => { const p = place(sens[0].cap); return chemin([p([-demi, d]), p([demi, d])]); }).join('');
  const herbe = t.piste.revetement === 'herbe';
  const dit = `Plan du terrain fictif ${t.nom}. Piste ${sens.map((s) => s.nom).join('/')}, ${herbe ? 'en herbe' : 'en dur'}, ${t.piste.long_m} mètres.${cote ? ` Circuit à ${cote} pour les deux sens.` : ''}${t.eclaire ? ' Piste éclairée.' : ''}`;
  return `<figure class="planche plan"><svg viewBox="0 0 ${largeur} ${hauteur}" role="img" aria-label="${html(dit)}">
<g>${tours}</g><path class="piste${herbe ? ' herbe' : ''}" d="${chemin([bas, haut])}"/>
${herbe ? '' : `<path class="axe" d="${chemin([place(sens[0].cap)([-demi + 14, 0]), place(sens[0].cap)([demi - 14, 0])])}"/><path class="seuil" d="${seuils}"/>`}${feux && `<path class="feux" d="${feux}"/>`}
${sens.map(({ nom, cap }) => texte(place(cap)([-demi - 15, 0]), nom, 'qfu')).join('')}${noms}
<path class="nord" d="M20 40V14M14 22l6-9 6 9"/><text x="20" y="55" text-anchor="middle">N</text>
<path class="echelle" d="M12 270v6h${n(500 * par_m)}v-6"/><text x="${n(18 + 500 * par_m)}" y="277">500${NBSP}m</text>
<text x="290" y="277" text-anchor="end">Terrain fictif</text></svg></figure>`;
}

// ---------- Carte du temps prévu ----------
const SYMBOLES = { // dessinés autour de 0, 0
  RA: 'M-4-2h.1M4-2h.1M0 4h.1', DZ: 'M-3-3q3 2 0 6M4-3q3 2 0 6', BR: 'M-7-2.500H7M-7 2.500H7', FG: 'M-7-5H7M-7 0H7M-7 5H7',
  SH: 'M-6-4H6L0 6z', TS: 'M-5 7V-6H5L1 0 5 7M2 7h3V4',
};
const symboles = (temps) => Object.keys(SYMBOLES).filter((c) => String(temps ?? '').includes(c));

// Vent prévu, à la manière des cartes météo : la hampe va vers l'origine du vent, longue barbule 10 kt, courte 5 kt, triangle 50 kt.
export function barbules(kt) {
  let reste = Math.round(kt / 5) * 5;
  if (!reste) return { traits: '', triangles: '' };
  let y = -30;
  let [traits, triangles] = ['M0 0V-30', ''];
  for (; reste >= 50; reste -= 50, y += 8) triangles += `M0 ${y}l11 1-11 6z`;
  for (; reste >= 10; reste -= 10, y += 5) traits += `M0 ${y}l11-5`;
  if (reste) traits += `M0 ${y === -30 ? -25 : y}l6-2.700`;
  return { traits, triangles };
}

// Le bord en festons d'une zone. pts : points à l'écran.
export function festons(pts, pas = 11) {
  const aire = pts.reduce((s, [x, y], i) => { const [a, b] = pts[(i + 1) % pts.length]; return s + x * b - a * y; }, 0);
  let d = `M${n(pts[0][0])} ${n(pts[0][1])}`;
  pts.forEach(([x, y], i) => {
    const [a, b] = pts[(i + 1) % pts.length];
    const nb = Math.max(1, Math.round(Math.hypot(a - x, b - y) / pas));
    const r = n(Math.hypot(a - x, b - y) / nb / 1.8);
    for (let k = 1; k <= nb; k++) d += `A${r} ${r} 0 0 ${aire > 0 ? 1 : 0} ${n(x + ((a - x) * k) / nb)} ${n(y + ((b - y) * k) / nb)}`;
  });
  return `${d}z`;
}

// Les heures auxquelles la prévision a une carte, en minutes de mission.
export const heuresCartes = (mission) => [...new Set((mission.prevision.couches ?? []).map((c) => c.t_min))].sort((a, b) => a - b);

// La carte valable à t : les couches de la dernière heure de carte déjà atteinte. Ne lit jamais les masses ni le vent réels.
export function couchesA(mission, t) {
  const quand = heuresCartes(mission).filter((h) => h <= t).at(-1) ?? heuresCartes(mission)[0];
  return (mission.prevision.couches ?? []).filter((c) => c.t_min === quand);
}

// Un point de l'écran est-il dans une zone ?
export const dansZone = ([x, y], pts) => pts.reduce((dedans, [a, b], i) => {
  const [c, d] = pts[(i + 1) % pts.length];
  return (b > y) !== (d > y) && x < ((c - a) * (y - b)) / (d - b) + a ? !dedans : dedans;
}, false);
const centreDe = (pts) => [0, 1].map((i) => pts.reduce((s, p) => s + p[i], 0) / pts.length);
const pieds = (ft) => String(ft).replace(/\B(?=(\d{3})+$)/g, '\u202f');

export function carteTemps(mission, t = 0) {
  if (!mission.prevision.couches) return '';
  const { monde } = mission;
  const e = 300 / monde.largeur_nm;
  const H = n(monde.hauteur_nm * e);
  const P = ([x, y]) => [x * e, H - y * e];
  const couches = couchesA(mission, t).map((c, i) => ({ ...c, lettre: String.fromCharCode(65 + i),
    pts: c.zone.map(P).map(([x, y]) => [x <= 0 ? -14 : x >= 300 ? 314 : x, y <= 0 ? -14 : y >= H ? H + 14 : y]) })); // une zone qui touche le bord continue au-delà
  const instant = couches[0]?.t_min ?? t;
  const pris = [];
  const libre = (x, y, l, h) => x - l >= 2 && x + l <= 298 && y - h >= 2 && y + h <= H - 2
    && !pris.some(([a, b, c, d]) => Math.abs(x - a) < l + c && Math.abs(y - b) < h + d);
  const poser = (places, l, h) => { const p = places.find(([x, y]) => libre(x, y, l, h)); if (p) pris.push([...p, l, h]); return p; };

  const lieux = [mission.depart, mission.destination].map((id) => terrain(mission, id));
  const points = lieux.map((a) => P([a.x, a.y]));
  points.forEach(([x, y]) => pris.push([x, y, 6, 6]));
  const noms = lieux.map((a, i) => {
    const [x, y] = points[i];
    const l = a.nom.length * 3.7 + 3;
    const bord = borner(x, l + 3, 297 - l);
    const p = poser([[bord, y - 15], [bord, y + 15]], l, 7) ?? [bord, y - 15];
    return `<text x="${n(p[0])}" y="${n(p[1] + 4.5)}" text-anchor="middle">${html(a.nom)}</text>`;
  }).join('');
  const lettres = couches.map((c) => {
    const [x, y] = centreDe(c.pts);
    const l = 11 + symboles(c.temps).length * 9;
    // La pastille reste dans sa zone, si possible hors des autres, au plus près du centre.
    const places = [];
    for (let b = 14; b <= H - 14; b += 6) for (let g = 14; g <= 300 - 2 * l + 8; g += 6) {
      if (dansZone([g, b], c.pts)) places.push({ g, b, cout: couches.filter((o) => o !== c && dansZone([g, b], o.pts)).length * 1000 + Math.hypot(g - x, b - y) });
    }
    places.sort((u, v) => u.cout - v.cout);
    const [a, b] = poser(places.map((q) => [q.g + l - 11, q.b]), l, 11) ?? [borner(x, l + 3, 297 - l), borner(y, 14, H - 14)];
    const g = a - l + 11;
    return `<g class="repere"><circle cx="${n(g)}" cy="${n(b)}" r="10"/><text x="${n(g)}" y="${n(b + 4.7)}" text-anchor="middle">${c.lettre}</text>${symboles(c.temps).map((s, i) => `<path class="symbole" transform="translate(${n(g + 20 + i * 18)} ${n(b)})" d="${SYMBOLES[s]}"/>`).join('')}</g>`;
  }).join('');
  const vent = ventA(mission.prevision, instant);
  const { traits, triangles } = barbules(vent.kt);
  const vents = [[0.2, 0.2], [0.8, 0.2], [0.2, 0.85], [0.8, 0.85], [0.5, 0.5], [0.5, 0.15], [0.5, 0.88]].map(([x, y]) => poser([[x * 300, y * H]], 17, 17)).filter(Boolean).slice(0, 4)
    .map(([x, y]) => (traits || triangles
      ? `<g transform="translate(${n(x)} ${n(y)}) rotate(${Math.round(vent.dir)}) translate(0 15)"><path class="barbule" d="${traits}"/><path class="pointe" d="${triangles}"/></g>`
      : `<circle class="barbule" cx="${n(x)}" cy="${n(y)}" r="6"/>`)).join('');
  const heure = heureA(mission, instant * 60).replace(':', `${NBSP}h${NBSP}`);
  const direction = String(Math.round(vent.dir / 10) * 10 || 360).padStart(3, '0');
  const dit = `Carte fictive du temps prévu à ${heure} UTC, de ${lieux[0].nom} à ${lieux[1].nom}. ${couches.length ? `${couches.length} zone${couches.length > 1 ? 's' : ''} de nuages, détaillée${couches.length > 1 ? 's' : ''} dans le tableau.` : 'Aucune couche de nuages prévue.'}`;
  return `<figure class="planche temps-prevu"><svg viewBox="0 0 300 ${H}" role="img" aria-label="${html(dit)}">
${monde.reperes?.filter((r) => r.type === 'cote').map((r) => `<path class="cote" d="${chemin(r.points.map(P))}"/>`).join('') ?? ''}
${couches.map((c) => `<path class="zone ${html(c.quantite)}" d="${festons(c.pts)}"/>`).join('')}
<path class="trait-route" d="${chemin(points)}"/>${points.map(([x, y]) => `<circle class="lieu" cx="${n(x)}" cy="${n(y)}" r="4"/>`).join('')}${vents}${noms}${lettres}</svg>
${couches.length ? `<table><thead><tr><th scope="col">Zone</th><th scope="col">Nuages</th><th scope="col">Base</th><th scope="col">Sommet</th><th scope="col">Temps</th></tr></thead><tbody>${couches.map((c) => `<tr><th scope="row">${c.lettre}</th><td>${html(c.quantite)}</td><td>${pieds(c.base_ft)}</td><td>${pieds(c.sommet_ft)}</td><td>${html(c.temps ?? '')}</td></tr>`).join('')}</tbody></table>` : '<p>Aucune couche de nuages prévue.</p>'}
<figcaption>Prévision fictive pour ${heure} UTC. Altitudes en pieds. Vent à 2${'\u202f'}500${NBSP}ft${NBSP}: ${traits || triangles ? `${direction}° ${Math.round(vent.kt)}${NBSP}kt` : 'calme'}.</figcaption></figure>`;
}
