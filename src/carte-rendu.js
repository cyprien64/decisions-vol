// Dessin de la carte de vol sur canvas. Aucune règle de vol ici : on dessine ce qu'on reçoit.
// Unités du monde : NM, y vers le nord. Unités de l'écran : pixels CSS (le contexte est déjà mis à l'échelle du dpr).
// Coûteux une seule fois : creerFond() et creerMasse(). À chaque image : seulement des copies et quelques traits.
export const PALETTES = {
  clair: {
    niveaux: [[0, [212, 226, 184]], [600, [220, 227, 182]], [900, [228, 216, 164]], [1500, [214, 184, 134]], [2500, [186, 148, 110]], [4500, [236, 232, 226]]],
    foret: [150, 186, 132], mer: '#8fc3e0', merBord: '#d3e9f2', eau: '#5fa6d0', ville: '#b9aeb0', villeBord: '#8d8186', route: '#ffffff',
    encre: '#0c1b2a', halo: 'rgba(255,255,255,.88)', prevue: '#27435c', suivie: '#b3127f', suivieBord: '#ffffff', herbe: '#a5e59a', disque: '#ffffff', terrain: '#0a4d9e',
    nuage: [255, 255, 255], nuageBas: [150, 162, 176], ombre: 'rgba(16,34,52,', brume: [236, 239, 238], orage: [62, 66, 92], pluie: 'rgba(38,70,120,.55)', cercle: 'rgba(12,27,42,.45)', soir: 'rgba(214,96,62,.15)',
  },
  sombre: {
    niveaux: [[0, [31, 50, 52]], [400, [36, 55, 53]], [900, [54, 62, 54]], [1500, [80, 76, 62]], [2500, [108, 96, 80]], [4500, [168, 164, 160]]],
    foret: [24, 46, 42], mer: '#0d2740', merBord: '#1d4260', eau: '#2f6d95', ville: '#5a5560', villeBord: '#7d7684', route: '#66727a',
    encre: '#f1f6fb', halo: 'rgba(10,20,30,.85)', prevue: '#b9cbdb', suivie: '#ff7ccb', suivieBord: '#14202c', herbe: '#b4f0a8', disque: '#e4eef8', terrain: '#1f6fc4',
    nuage: [186, 200, 214], nuageBas: [104, 118, 134], ombre: 'rgba(0,0,0,', brume: [150, 160, 166], orage: [96, 92, 140], pluie: 'rgba(150,190,240,.6)', cercle: 'rgba(241,246,251,.45)', soir: 'rgba(104,64,150,.2)',
  },
};
const POLICE = '"Hanken Grotesk",system-ui,sans-serif';
const MARGE = 50; // NM dessinés autour du monde, pour ne jamais voir de bord
const FIN = 5; // pixels par NM du fond

const lisser = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const hasard = (x, y) => { const n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); const m = Math.imul(n ^ (n >>> 13), 1274126177); return ((m ^ (m >>> 16)) >>> 0) / 4294967296; };
function bruit(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = lisser(x - i), v = lisser(y - j);
  const a = hasard(i, j), b = hasard(i + 1, j), c = hasard(i, j + 1), d = hasard(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// Altitude du sol par défaut ; Technique passe la sienne, pour que la couleur dise la même chose que le moteur.
export const altitudeSimple = (monde) => (x, y) => monde.relief.reduce((h, r) => {
  const d = Math.hypot(x - r.x, y - r.y) / r.rayon_nm;
  return d < 1 ? Math.max(h, r.sommet_ft * Math.cos((d * Math.PI) / 2) ** 2) : h;
}, 150);
export function teinte(niveaux, ft) {
  const n = niveaux.findIndex(([h]) => h > ft);
  if (n === 0) return niveaux[0][1];
  if (n < 0) return niveaux.at(-1)[1];
  const [h0, a] = niveaux[n - 1], [h1, b] = niveaux[n], t = (ft - h0) / (h1 - h0);
  return a.map((c, i) => c + (b[i] - c) * t);
}
const toile = (l, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(l); c.height = Math.ceil(h); return c; };

// Relief ombré (lumière au nord-ouest), forêts et parcelles. La couleur suit l'altitude exacte ; le grain et les crêtes sont décoratifs.
export function creerFond(monde, theme = 'clair', altitude = altitudeSimple(monde)) {
  const p = PALETTES[theme], L = (monde.largeur_nm + 2 * MARGE) * FIN, H = (monde.hauteur_nm + 2 * MARGE) * FIN;
  const c = toile(L, H), ctx = c.getContext('2d'), img = ctx.createImageData(L, H), d = img.data;
  const force = theme === 'clair' ? 1 : 0.8, h = new Float32Array(L * H), forme = new Float32Array(L * H);
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < L; i++, k++) {
    const x = i / FIN - MARGE, y = monde.hauteur_nm + MARGE - j / FIN;
    h[k] = altitude(x, y);
    const crete = 1 - Math.abs(2 * bruit(x / 3.2 + 40, y / 3.2 + 40) - 1), detail = bruit(x * 1.1, y * 1.1);
    forme[k] = h[k] + (crete * 0.5 + detail * 0.14) * Math.max(0, h[k] - 200) + bruit(x / 6, y / 6) * 120;
  }
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < L; i++, k++) {
    const x = i / FIN - MARGE, y = monde.hauteur_nm + MARGE - j / FIN;
    const dx = forme[i ? k - 1 : k] - forme[i < L - 1 ? k + 1 : k], dy = forme[j ? k - L : k] - forme[j < H - 1 ? k + L : k];
    const ombre = Math.max(-0.3, Math.min(0.16, (-dx - dy) * 0.0011)) * force; // versants nord-ouest clairs, sud-est sombres
    let [r, v, b] = teinte(p.niveaux, h[k]);
    const u = x * 0.8 + y * 0.6, w = y * 0.8 - x * 0.6; // axes tournés : pas de quadrillage visible
    const bois = bruit(u / 6 + 90, w / 6 + 11) * 0.45 + bruit(u / 2 + 7, w / 2) * 0.33 + bruit(u * 1.6, w * 1.6 + 30) * 0.22;
    const f = Math.max(0, Math.min(1, (bois - 0.585) * 16)) * (h[k] > 2600 ? 0 : 0.62);
    r += (p.foret[0] - r) * f; v += (p.foret[1] - v) * f; b += (p.foret[2] - b) * f;
    // parcelles : petites cellules légèrement plus claires ou plus foncées, en plaine seulement
    const cy = Math.floor(w * 0.9), cx = Math.floor(u * 0.6 + hasard(cy, 5) * 3);
    const champ = (hasard(cx, cy) - 0.5) * 0.075 * (1 - f) * Math.max(0, 1 - h[k] / 1200);
    const m = 1 + ombre + champ;
    d[k * 4] = r * m; d[k * 4 + 1] = v * m; d[k * 4 + 2] = b * (m - champ * 1.2); d[k * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// Une masse nuageuse, calculée une fois puis déplacée. type : plafond, visi, brouillard, orage.
// Plus le plafond est bas, plus la couche est serrée et grise. Le bord irrégulier est décoratif : le rayon reste celui du moteur.
export function creerMasse(m, theme = 'clair') {
  const p = PALETTES[theme], e = 5, N = Math.ceil(m.rayon_nm * 2.3 * e), c = toile(N, N), ctx = c.getContext('2d'), img = ctx.createImageData(N, N), d = img.data;
  const gx = (m.x * 7.3 + 100) % 97, gy = (m.y * 5.1 + 100) % 89, voile = m.type === 'brouillard' || m.type === 'visi', orage = m.type === 'orage';
  const bas = Math.max(0, Math.min(1, (3000 - (m.plafond_ft ?? 3000)) / 2200)), dens = new Float32Array(N * N), rayons = new Float32Array(N * N);
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
    const x = i / e, y = j / e, r = Math.hypot(i - N / 2, j - N / 2) / (m.rayon_nm * e);
    const u = x * 0.8 + y * 0.6 + gx, w = y * 0.8 - x * 0.6 + gy;
    const n = bruit(u / 5, w / 5) * 0.46 + bruit(u / 2.2, w / 2.2) * 0.28 + bruit(u, w) * 0.16 + bruit(u * 2.2, w * 2.2) * 0.1;
    rayons[k] = r; dens[k] = n - (orage ? 0.2 : voile ? 0.1 : 0.46 - 0.24 * bas) - Math.max(0, r - 0.55) * 1.05;
  }
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
    const v = dens[k]; if (v <= 0) continue;
    const a = voile ? Math.min(0.8, v * 1.9) * (m.type === 'brouillard' ? 1 : 0.65) : Math.min(1, v * 7) * (orage ? 0.94 : 0.8 + 0.1 * bas);
    const q = i > 2 && j > 2 ? v - dens[k - 3 - 3 * N] : 0; // positif sur le bord éclairé
    let t = voile ? p.brume : p.nuage.map((x, z) => x + (p.nuageBas[z] - x) * Math.max(0, Math.min(1, 0.12 + 0.62 * bas + v * 0.5 - q * 5)));
    if (orage) { const f = Math.max(0, Math.min(1, (0.86 - rayons[k]) * 2.6)) * Math.max(0.35, Math.min(1, 0.9 - q * 5)); t = t.map((x, z) => x + (p.orage[z] - x) * f); }
    d[k * 4] = t[0]; d[k * 4 + 1] = t[1]; d[k * 4 + 2] = t[2]; d[k * 4 + 3] = a * 255;
  }
  ctx.putImageData(img, 0, 0);
  let ombre = null;
  if (!voile) { ombre = toile(N, N); const o = ombre.getContext('2d'); o.drawImage(c, 0, 0); o.globalCompositeOperation = 'source-in'; o.fillStyle = `${p.ombre}1)`; o.fillRect(0, 0, N, N); }
  return { image: c, ombre, taille_nm: N / e, type: m.type, rayon_nm: m.rayon_nm };
}

const AVION = 'M0-17c-1.500 0-2.300 2-2.300 5v5.500L-17-1.200v3.900l14.700-1.300.7 9.600-5.400 2.700v2.600L0 15.300l7 1v-2.600l-5.400-2.700.7-9.600L17 2.700v-3.900L2.300-6.500V-12c0-3-.8-5-2.300-5z';
const VERRIERE = 'M-1.300-8.500h2.600l.5 5h-3.600z';
const ECLAIR = 'M2-9-6 2h5l-2 8 9-12H1z';
let formes; const forme = () => (formes ??= { avion: new Path2D(AVION), verriere: new Path2D(VERRIERE), eclair: new Path2D(ECLAIR) });

// vue : { x, y } centre en NM, echelle en px par NM, largeur et hauteur en px CSS.
export function projeter(vue, x, y) { return [vue.largeur / 2 + (x - vue.x) * vue.echelle, vue.hauteur / 2 - (y - vue.y) * vue.echelle]; }
export function deprojeter(vue, px, py) { return [vue.x + (px - vue.largeur / 2) / vue.echelle, vue.y - (py - vue.hauteur / 2) / vue.echelle]; }

function courbe(ctx, pts) {
  ctx.beginPath(); ctx.moveTo(...pts[0]);
  for (let i = 1; i < pts.length - 1; i++) ctx.quadraticCurveTo(...pts[i], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  ctx.lineTo(...pts.at(-1));
}
const prolonger = (pts) => {
  const loin = ([x, y], [a, b]) => { const d = Math.hypot(x - a, y - b) || 1; return [x + ((x - a) / d) * MARGE * 2, y + ((y - b) / d) * MARGE * 2]; };
  return pts.length < 2 ? pts : [loin(pts[0], pts[1]), ...pts, loin(pts.at(-1), pts.at(-2))];
};
// Un cadre [gauche, haut, droite, bas] en touche-t-il un autre ?
export const seTouchent = (a, cadres) => cadres.some((b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]);
// Un texte lisible sur tout : contour de la couleur du fond, puis lettres.
function ecrire(ctx, p, texte, x, y, { taille = 13, gras = 700, alignement = 'center', couleur = p.encre } = {}) {
  ctx.font = `${gras} ${taille}px ${POLICE}`; ctx.textAlign = alignement; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.strokeStyle = p.halo; ctx.lineWidth = 4; ctx.strokeText(texte, x, y); ctx.fillStyle = couleur; ctx.fillText(texte, x, y);
}

// s : { monde, fond, theme, masses:[{sprite,x,y,force}], trajet:[[x,y]], route:[[x,y]], cible:[x,y]|null,
//       avion:{x,y,cap,hauteur_ft}|null, visi_m, couvert:0..1, soir:0..1, nuit:0..1 }
export function dessinerCarte(ctx, vue, s) {
  const p = PALETTES[s.theme], P = (q) => projeter(vue, q[0], q[1]), { echelle: e, largeur: L, hauteur: H } = vue, f = forme();
  const m = s.monde, nuit = s.nuit ?? 0, voile = s.theme === 'sombre' ? 0.42 : 0.74;
  const [fx, fy] = P([-MARGE, m.hauteur_nm + MARGE]);
  ctx.imageSmoothingEnabled = true;
  // Au-delà du fond (carte dézoomée sur un écran haut), son image en miroir : aucun bord visible.
  const fl = (s.fond.width / FIN) * e, fh = (s.fond.height / FIN) * e;
  for (let j = Math.floor(-fy / fh); fy + j * fh < H; j++) for (let i = Math.floor(-fx / fl); fx + i * fl < L; i++) {
    const mi = i % 2 ? -1 : 1, mj = j % 2 ? -1 : 1;
    ctx.save(); ctx.translate(fx + (i + (mi < 0 ? 1 : 0)) * fl, fy + (j + (mj < 0 ? 1 : 0)) * fh); ctx.scale(mi, mj); ctx.drawImage(s.fond, 0, 0, fl, fh); ctx.restore();
  }

  // Eau
  for (const r of m.reperes) {
    const pts = prolonger(r.points).map(P);
    if (r.type === 'cote') {
      const [a, b] = [r.points[0], r.points.at(-1)], vertical = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]);
      const bord = vertical ? (a[0] < m.largeur_nm / 2 ? -9 : 9) * 100 : (a[1] < m.hauteur_nm / 2 ? -9 : 9) * 100;
      courbe(ctx, pts);
      ctx.strokeStyle = p.merBord; ctx.lineWidth = 9; ctx.stroke();
      const z = [r.points.at(-1), r.points[0]].map(([x, y]) => (vertical ? [x + bord, y] : [x, y + bord]));
      const [u, w] = [P(z[0]), P(z[1])];
      ctx.lineTo(u[0], pts.at(-1)[1]); ctx.lineTo(w[0], pts[0][1]); if (!vertical) { ctx.lineTo(pts[0][0], w[1]); }
      ctx.closePath(); ctx.fillStyle = p.mer; ctx.fill();
    } else if (r.type === 'riviere') {
      courbe(ctx, pts); ctx.lineCap = 'round'; ctx.strokeStyle = p.eau; ctx.lineWidth = Math.max(2.5, e * 0.42); ctx.stroke();
    } else if (r.type === 'route' || r.type === 'voie_ferree') {
      courbe(ctx, pts); ctx.strokeStyle = p.villeBord; ctx.lineWidth = 3.5; ctx.stroke(); ctx.strokeStyle = p.route; ctx.lineWidth = 1.8;
      ctx.setLineDash(r.type === 'route' ? [] : [6, 5]); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  // Villes : pâtés de maisons
  const villes = m.reperes.filter((r) => r.type === 'ville' || r.type === 'village');
  const quartiers = (r, dessiner) => {
    const [x, y] = P(r.points[0]), n = r.type === 'ville' ? 26 : 9, t = Math.max(3, e * 0.42);
    for (let i = 0; i < n; i++) { const q = Math.sqrt(hasard(i, 3)) * t * (r.type === 'ville' ? 4.4 : 2.6), a = hasard(i, 9) * 6.283; dessiner(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.8, t * (0.6 + 0.6 * hasard(i, 1)), i); }
  };
  for (const r of villes) { ctx.fillStyle = p.ville; ctx.strokeStyle = p.villeBord; ctx.lineWidth = 0.8; quartiers(r, (x, y, t) => { ctx.fillRect(x - t / 2, y - t / 2, t, t * 0.8); ctx.strokeRect(x - t / 2, y - t / 2, t, t * 0.8); }); }

  // Lumière : soir chaud, puis nuit bleue, lampes au-dessus
  if (s.soir > 0) { ctx.globalAlpha = s.soir; ctx.fillStyle = p.soir; ctx.fillRect(0, 0, L, H); ctx.globalAlpha = 1; }
  if (nuit > 0) { ctx.fillStyle = `rgba(6,12,36,${voile * nuit})`; ctx.fillRect(0, 0, L, H); }

  // Nuages : ombre au sol décalée, puis la masse
  for (const n of s.masses ?? []) {
    const c = n.sprite.taille_nm * e, [x, y] = P([n.x, n.y]);
    if (x + c / 2 < 0 || x - c / 2 > L || y + c / 2 < 0 || y - c / 2 > H) continue;
    const alpha = (n.force ?? 1) * (1 - 0.5 * nuit), dec = Math.min(12, e * 1.3);
    if (n.sprite.ombre) { ctx.globalAlpha = 0.2 * alpha; ctx.drawImage(n.sprite.ombre, x - c / 2 + dec * 0.7, y - c / 2 + dec, c, c); }
    ctx.globalAlpha = alpha;
    ctx.drawImage(n.sprite.image, x - c / 2, y - c / 2, c, c);
    if (n.sprite.type === 'orage') {
      const R = n.sprite.rayon_nm * e; ctx.strokeStyle = p.pluie; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath();
      for (let i = 0; i < 46; i++) { const q = Math.sqrt(hasard(i, 21)) * R * 0.78, a = hasard(i, 22) * 6.283, u = x + Math.cos(a) * q, w = y + Math.sin(a) * q; ctx.moveTo(u, w); ctx.lineTo(u - 4, w + 12); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  if (s.couvert > 0) { ctx.fillStyle = `rgba(${p.nuageBas.join(',')},${0.3 * s.couvert})`; ctx.fillRect(0, 0, L, H); }

  // Voile au-delà de ce que le pilote voit, quand la visibilité baisse
  if (s.avion && s.visi_m) {
    const [x, y] = P([s.avion.x, s.avion.y]), r = (s.visi_m / 1852) * e, flou = Math.max(0, Math.min(1, (9000 - s.visi_m) / 6000));
    if (flou > 0) {
      const g = ctx.createRadialGradient(x, y, r * 0.7, x, y, r * 1.5), t = p.brume.join(',');
      g.addColorStop(0, `rgba(${t},0)`); g.addColorStop(1, `rgba(${t},${0.62 * flou})`); ctx.fillStyle = g; ctx.fillRect(0, 0, L, H);
    }
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.strokeStyle = nuit > 0.5 ? 'rgba(241,246,251,.45)' : p.cercle; ctx.lineWidth = 1.2; ctx.setLineDash([2, 5]); ctx.stroke(); ctx.setLineDash([]);
  }
  // La nuit, l'encre passe au clair quel que soit le thème
  const q = nuit > 0.45 ? { ...p, encre: '#f1f6fb', halo: 'rgba(6,12,30,.8)', prevue: '#c7d6e6', suivie: '#ff7ccb', suivieBord: '#0b1430' } : p;
  if (nuit > 0.2) {
    ctx.fillStyle = `rgba(255,214,140,${Math.min(1, nuit * 1.2)})`;
    for (const r of villes) quartiers(r, (x, y, t, i) => { ctx.fillRect(x, y, 2, 2); if (i % 2) ctx.fillRect(x + t * 0.5, y - t * 0.3, 1.6, 1.6); });
  }

  // Trajets
  const ligne = (pts) => { ctx.beginPath(); pts.forEach((a, i) => (i ? ctx.lineTo(...P(a)) : ctx.moveTo(...P(a)))); };
  ctx.lineCap = ctx.lineJoin = 'round';
  if (s.route?.length > 1) { ligne(s.route); ctx.strokeStyle = q.halo; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = q.prevue; ctx.lineWidth = 2; ctx.setLineDash([2, 6]); ctx.stroke(); ctx.setLineDash([]); }
  if (s.cible && s.avion) { ligne([[s.avion.x, s.avion.y], s.cible]); ctx.strokeStyle = q.suivieBord; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = q.suivie; ctx.lineWidth = 3; ctx.setLineDash([9, 7]); ctx.stroke(); ctx.setLineDash([]); }
  if (s.trajet?.length > 1) { ligne(s.trajet); ctx.strokeStyle = q.suivieBord; ctx.lineWidth = 8; ctx.stroke(); ctx.strokeStyle = q.suivie; ctx.lineWidth = 4.5; ctx.stroke(); }

  // Noms et symboles
  // Les noms de terrains passent d'abord. Les autres se décalent, puis s'effacent s'il n'y a pas la place.
  const pris = [];
  const [ax, ay] = s.avion ? P([s.avion.x, s.avion.y]) : [-999, -999];
  const cadre = (texte, x, y, taille, gras) => { ctx.font = `${gras} ${taille}px ${POLICE}`; const l = ctx.measureText(texte).width / 2 + 4; return [x - l, y - taille * 0.7, x + l, y + taille * 0.7]; };
  const noms = m.terrains.map((t) => { // au-dessus du terrain, ou dessous quand l'avion cache la place
    const [x, y] = P([t.x, t.y]), dessus = cadre(t.nom, x, y - 26, 14, 700);
    const bas = seTouchent(dessus, [[ax - 20, ay - 20, ax + 20, ay + 20]]) && ay <= y + 4;
    pris.push([x - 17, y - 17, x + 17, y + 17], bas ? cadre(t.nom, x, y + 35, 14, 700) : dessus);
    return bas ? 35 : -26;
  });
  for (const n of s.masses ?? []) if (n.sprite.type === 'orage') { const [x, y] = P([n.x, n.y]); pris.push([x - 16, y - 16, x + 16, y + 16]); }
  if (s.avion) pris.push([ax - 20, ay - 20, ax + 20, ay + 20]);
  const nommer = (texte, x, places, gras) => {
    for (const y of places) {
      const c = cadre(texte, x, y, 12, gras);
      if (!seTouchent(c, pris)) { pris.push(c); ecrire(ctx, q, texte, x, y, { taille: 12, gras }); return; }
    }
  };
  for (const r of m.relief) {
    const [x, y] = P([r.x, r.y]);
    ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x + 6, y + 5); ctx.lineTo(x - 6, y + 5); ctx.closePath(); ctx.fillStyle = q.encre; ctx.strokeStyle = q.halo; ctx.lineWidth = 3; ctx.stroke(); ctx.fill();
    nommer(`${String(r.sommet_ft).replace(/\B(?=(\d{3})+$)/g, '\u202f')} ft`, x, [y + 16, y - 16], 600);
  }
  for (const r of villes) { const [x, y] = P(r.points[0]), d = Math.max(20, e * 2.6); nommer(r.nom, x, [y + d, y - d], 500); }
  for (const [i, t] of m.terrains.entries()) {
    const [x, y] = P([t.x, t.y]), cap = (parseInt(t.piste.qfu, 10) * 10 * Math.PI) / 180, choisi = s.cible && s.cible[0] === t.x && s.cible[1] === t.y;
    ctx.beginPath(); ctx.arc(x, y, 10, 0, 6.2832); ctx.fillStyle = choisi ? q.suivie : p.terrain; ctx.strokeStyle = p.disque; ctx.lineWidth = 5; ctx.stroke(); ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.rotate(cap); ctx.fillStyle = p.terrain; ctx.fillRect(-4.5, -16, 9, 32); ctx.fillStyle = t.piste.revetement === 'herbe' ? p.herbe : '#fff'; ctx.fillRect(-2.5, -14, 5, 28); ctx.restore();
    if (nuit > 0.45 && t.piste.revetement !== 'herbe') { ctx.beginPath(); ctx.arc(x, y, 19, 0, 6.2832); ctx.strokeStyle = 'rgba(255,214,140,.9)'; ctx.lineWidth = 2; ctx.setLineDash([1.5, 5]); ctx.stroke(); ctx.setLineDash([]); }
    ecrire(ctx, q, t.nom, x, y + noms[i], { taille: 14 });
  }
  for (const n of s.masses ?? []) if (n.sprite.type === 'orage') {
    const [x, y] = P([n.x, n.y]); ctx.save(); ctx.translate(x, y); ctx.beginPath(); ctx.arc(0, 0, 15, 0, 6.2832); ctx.fillStyle = '#23263f'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fill(f.eclair); ctx.restore();
  }
  if (s.avion) {
    const [x, y] = P([s.avion.x, s.avion.y]), h = Math.min(16, 3 + (s.avion.hauteur_ft ?? 0) / 220), a = (s.avion.cap * Math.PI) / 180, k = e < 5 ? 0.85 : 1.35; // plus petit sur les cartes réduites
    const poser = (u, w) => { ctx.save(); ctx.translate(u, w); ctx.rotate(a); ctx.scale(k, k); };
    poser(x + h * 0.7, y + h); ctx.fillStyle = 'rgba(8,18,30,.3)'; ctx.fill(f.avion); ctx.restore();
    poser(x, y); ctx.lineJoin = 'round'; ctx.strokeStyle = '#0c1b2a'; ctx.lineWidth = 3; ctx.stroke(f.avion); ctx.fillStyle = '#fff'; ctx.fill(f.avion); ctx.fillStyle = '#1b6fc2'; ctx.fill(f.verriere); ctx.restore();
    if (nuit > 0.45) for (const [dx, c] of [[-23, '#ff5a4f'], [23, '#4fe08a']]) { ctx.beginPath(); ctx.arc(x + Math.cos(a) * dx, y + Math.sin(a) * dx, 2.6, 0, 6.2832); ctx.fillStyle = c; ctx.fill(); }
  }
}
