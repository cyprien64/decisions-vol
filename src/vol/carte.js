// Carte animée du vol, sur canvas. Aucune règle de jeu ici : elle dessine un état et signale les gestes.
// Fluidité (Safari) : le décor et les nuages sont dessinés une fois dans des images, puis déplacés ; ni flou ni ombre.
import { masseA, terrain } from './monde.js';
import { imageNuage, imageSol } from './textures.js';

const RAD = Math.PI / 180;
const ZOOM = { min: 0.6, max: 40 }; // pixels par NM
const COULEURS = { // nom de variable CSS, puis couleur de secours
  terre: ['--carte-terre', '#dfe6cf'], champ: ['--carte-champ', '#cddab0'], bois: ['--carte-bois', '#9dbb8c'], relief: ['--carte-relief', '#c9b98a'], eau: ['--carte-eau', '#a9c4d1'],
  route: ['--carte-route', '#a01278'], ville: ['--carte-ville', '#b9b3a8'], chemin: ['--carte-chemin', '#c9b48a'],
  halo: ['--carte-halo', '#f3f6ea'], encre: ['--encre', '#15242b'], panneau: ['--panneau', '#ffffff'], piste: ['--carte-piste', '#15242b'],
  nuage: ['--carte-nuage', '#f4f7f9'], brume: ['--carte-brume', '#dfe3e4'], orage: ['--carte-orage', '#4b4f66'], eclair: ['--carte-eclair', '#f2b705'],
  nuit: ['--carte-nuit', '#0a1430'],
};

export function creerCarte(canvas, mission, { auTerrain = () => {}, auGeste = () => {} } = {}) {
  const { monde } = mission;
  const ctx = canvas.getContext('2d');
  const camera = { x: monde.largeur_nm / 2, y: monde.hauteur_nm / 2, k: 4 };
  let marges = { haut: 0, bas: 0, gauche: 0, droite: 0 }; // place prise par les panneaux flottants
  let suivi = true;
  let mode = 'route';
  let taille = { l: 0, h: 0, dpr: 1 };
  let couleurs = {};
  let sol = null; // image du terrain, pour toute la mission
  let decor = null; // { image, x, y, k } : décor déjà dessiné
  let dernier = null;

  const lirePalette = () => {
    const style = getComputedStyle(canvas);
    couleurs = Object.fromEntries(Object.entries(COULEURS).map(([n, [css, secours]]) => [n, style.getPropertyValue(css).trim() || secours]));
    // light-dark() et autres valeurs calculées : le navigateur les résout sur une vraie propriété.
    const sonde = document.createElement('i');
    sonde.hidden = true;
    canvas.after(sonde);
    for (const n of Object.keys(couleurs)) { sonde.style.color = ''; sonde.style.color = couleurs[n]; couleurs[n] = getComputedStyle(sonde).color || COULEURS[n][1]; }
    sonde.remove();
    decor = null;
    sol = null;
    nuages.clear();
  };

  // ---------- Repères ----------
  const centre = () => ({
    x: (marges.gauche + taille.l - marges.droite) / 2, y: (marges.haut + taille.h - marges.bas) / 2,
  });
  const versEcran = (p, c = centre()) => [c.x + (p.x - camera.x) * camera.k, c.y - (p.y - camera.y) * camera.k];

  function cadrer() {
    if (mode === 'suivi') { camera.k = Math.max(camera.k, 7); return; }
    const points = mission.monde.terrains;
    const [x0, x1] = [Math.min(...points.map((p) => p.x)), Math.max(...points.map((p) => p.x))];
    const [y0, y1] = [Math.min(...points.map((p) => p.y)), Math.max(...points.map((p) => p.y))];
    const l = Math.max(80, taille.l - marges.gauche - marges.droite - 70);
    const h = Math.max(80, taille.h - marges.haut - marges.bas - 80);
    camera.k = Math.min(l / Math.max(1, x1 - x0), h / Math.max(1, y1 - y0));
    camera.x = (x0 + x1) / 2;
    camera.y = (y0 + y1) / 2;
  }

  // ---------- Décor : une image plus grande que l'écran, refaite seulement quand on en sort ou qu'on zoome ----------
  function dessinerDecor() {
    const l = Math.ceil(taille.l * 1.5);
    const h = Math.ceil(taille.h * 1.5);
    const image = decor?.image ?? document.createElement('canvas');
    image.width = l * taille.dpr;
    image.height = h * taille.dpr;
    const c = image.getContext('2d');
    c.scale(taille.dpr, taille.dpr);
    const { k } = camera;
    const px = (x) => l / 2 + (x - camera.x) * k;
    const py = (y) => h / 2 - (y - camera.y) * k;
    c.fillStyle = couleurs.terre;
    c.fillRect(0, 0, l, h);
    sol ??= imageSol(monde, couleurs);
    c.imageSmoothingQuality = 'high';
    c.drawImage(sol.image, px(sol.x0), py(sol.y1), sol.l_nm * k, sol.h_nm * k);
    const ligne = (points) => {
      const q = prolonger(points).map(([x, y]) => [px(x), py(y)]);
      c.beginPath();
      c.moveTo(...q[0]);
      for (let i = 1; i < q.length - 1; i++) c.quadraticCurveTo(...q[i], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2);
      c.lineTo(...q.at(-1));
    };
    c.lineCap = 'round';
    for (const r of monde.reperes ?? []) {
      if (r.type === 'cote') { // la mer est du côté le plus proche du bord
        const ouest = r.points[0][0] < monde.largeur_nm / 2;
        ligne(r.points);
        const bord = px(ouest ? -500 : monde.largeur_nm + 500);
        c.lineTo(px(r.points.at(-1)[0]), py(monde.hauteur_nm + 500));
        c.lineTo(bord, py(monde.hauteur_nm + 500));
        c.lineTo(bord, py(-500));
        c.lineTo(px(r.points[0][0]), py(-500));
        c.fillStyle = couleurs.eau;
        c.fill();
      } else if (r.type === 'riviere' || r.type === 'route') {
        ligne(r.points);
        c.strokeStyle = r.type === 'riviere' ? couleurs.eau : couleurs.chemin;
        c.lineWidth = r.type === 'riviere' ? 3 : 2;
        c.stroke();
      } else if (r.type === 'ville') {
        const [[x, y]] = r.points;
        c.fillStyle = couleurs.ville;
        for (const [dx, dy, t] of [[-6, -3, 7], [2, -6, 6], [1, 2, 8], [-7, 5, 5]]) c.fillRect(px(x) + dx, py(y) + dy, t, t);
      }
      if (r.nom && (r.type === 'ville' || r.type === 'riviere')) {
        const [x, y] = r.points[Math.floor(r.points.length / 2)];
        ecrire(c, r.nom, px(x) + 12, py(y) + 4, { taille: 11, aligne: 'left', alpha: 0.75, gras: '' });
      }
    }
    decor = { image, x: camera.x, y: camera.y, k, l, h };
  }

  // Une rivière qui touche le bord du monde continue au-delà.
  function prolonger(points) {
    const auBord = ([x, y]) => x <= 0 || y <= 0 || x >= monde.largeur_nm || y >= monde.hauteur_nm;
    const loin = ([ax, ay], [bx, by]) => { const d = Math.hypot(bx - ax, by - ay) || 1; return [bx + ((bx - ax) / d) * 300, by + ((by - ay) / d) * 300]; };
    return [...(auBord(points[0]) ? [loin(points[1], points[0])] : []), ...points, ...(auBord(points.at(-1)) ? [loin(points.at(-2), points.at(-1))] : [])];
  }

  function ecrire(c, texte, x, y, { taille: t = 13, aligne = 'center', alpha = 1, gras = '600 ' } = {}) {
    c.globalAlpha = alpha;
    c.font = `${gras}${t}px system-ui, -apple-system, sans-serif`;
    c.textAlign = aligne;
    c.lineJoin = 'round';
    c.lineWidth = 3.5;
    c.strokeStyle = couleurs.halo;
    c.strokeText(texte, x, y);
    c.fillStyle = couleurs.encre;
    c.fillText(texte, x, y);
    c.globalAlpha = 1;
  }

  // ---------- Nuages : une image par masse, mise à l'échelle ----------
  const nuages = new Map();
  function nuage(masse, numero) {
    if (!nuages.has(numero)) {
      const [couleur, opacite] = { orage: [couleurs.orage, 0.92], brouillard: [couleurs.brume, 0.8], visi: [couleurs.brume, 0.6] }[masse.type] ?? [couleurs.nuage, 0.88];
      nuages.set(numero, imageNuage(couleur, numero * 17 + 3, opacite));
    }
    return nuages.get(numero);
  }

  // En vol, on ne voit que les nuages proches : une petite image autour de l'avion. Au débriefing (toutVoir), toute la météo réelle.
  const voile = document.createElement('canvas');
  function peindreMasses(c, etat, versPixel, largeur, hauteur) {
    for (const [i, m] of (monde.masses ?? []).entries()) {
      const q = masseA(m, etat.t);
      if (q.force <= 0) continue;
      const [px, py] = versPixel(q);
      const r = m.rayon_nm * camera.k * 1.3;
      if (px + r < 0 || py + r < 0 || px - r > largeur || py - r > hauteur) continue;
      c.globalAlpha = q.force;
      c.drawImage(nuage(m, i), px - r, py - r, 2 * r, 2 * r);
      if (m.type !== 'orage') continue;
      const e = Math.max(10, Math.min(22, r / 3));
      c.fillStyle = couleurs.eclair;
      c.beginPath();
      for (const [a, b] of [[0.1, -1], [-0.6, 0.15], [-0.05, 0.15], [-0.25, 1], [0.6, -0.25], [0.05, -0.25]]) c.lineTo(px + a * e, py + b * e);
      c.fill();
    }
    c.globalAlpha = 1;
  }
  function dessinerNuages(etat, toutVoir) {
    if (!monde.masses?.length) return;
    if (toutVoir) { peindreMasses(ctx, etat, (p) => versEcran(p), taille.l, taille.h); return; }
    const portee_nm = Math.max(6, Math.min(25, (etat.meteo.visi_m / 1852) * 2.5));
    const r = Math.min(portee_nm * camera.k, Math.max(taille.l, taille.h));
    const n = Math.min(400, Math.ceil(2 * r)); // les nuages sont flous : inutile de les dessiner en grand
    const e = n / (2 * r);
    if (voile.width !== n) voile.width = voile.height = n;
    const c = voile.getContext('2d');
    c.setTransform(e, 0, 0, e, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, 2 * r, 2 * r);
    peindreMasses(c, etat, (p) => [r + (p.x - etat.x) * camera.k, r - (p.y - etat.y) * camera.k], 2 * r, 2 * r);
    const f = c.createRadialGradient(r, r, r * 0.5, r, r, r);
    f.addColorStop(0, '#000');
    f.addColorStop(1, 'transparent');
    c.globalCompositeOperation = 'destination-in';
    c.fillStyle = f;
    c.fillRect(0, 0, 2 * r, 2 * r);
    const [x, y] = versEcran(etat);
    ctx.drawImage(voile, x - r, y - r, 2 * r, 2 * r);
  }

  // ---------- Éléments mobiles ----------
  function dessinerTerrains(etat) {
    for (const t of monde.terrains) {
      const [x, y] = versEcran(t);
      if (x < -60 || y < -30 || x > taille.l + 60 || y > taille.h + 30) continue;
      const vise = t.id === etat.cible;
      if (vise) {
        ctx.strokeStyle = couleurs.route;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x, y, 17, 0, 7);
        ctx.stroke();
      }
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((Number.parseInt(t.piste.qfu ?? '09', 10) * 10 - 90) * RAD);
      ctx.fillStyle = couleurs.panneau;
      ctx.fillRect(-13, -5.5, 26, 11);
      ctx.fillStyle = etat.fermes.includes(t.id) ? couleurs.ville : couleurs.piste;
      ctx.fillRect(-11, -3.5, 22, 7);
      ctx.restore();
      if (etat.fermes.includes(t.id)) {
        ctx.strokeStyle = couleurs.route;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x - 8, y - 8); ctx.lineTo(x + 8, y + 8); ctx.moveTo(x + 8, y - 8); ctx.lineTo(x - 8, y + 8);
        ctx.stroke();
      }
      ecrire(ctx, t.nom, x, y + 31);
    }
  }

  function tracer(points, tirets) {
    if (points.length < 2) return;
    ctx.beginPath();
    for (const p of points) ctx.lineTo(...versEcran(p));
    ctx.setLineDash(tirets);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function dessinerAvion(etat) {
    const [x, y] = versEcran(etat);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = couleurs.panneau;
    ctx.strokeStyle = couleurs.route;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, 7);
    ctx.fill();
    ctx.stroke();
    ctx.rotate(etat.cap * RAD);
    ctx.fillStyle = couleurs.route;
    ctx.fill(AVION);
    ctx.restore();
  }

  // trajet : points déjà parcourus. toutVoir : débriefing.
  function dessiner(etat, { trajet = [], toutVoir = false } = {}) {
    dernier = { etat, options: { trajet, toutVoir } };
    if (!taille.l) return;
    const cache = etat.pannes?.includes('position') && !toutVoir;
    if (suivi && mode === 'suivi' && !cache) { camera.x = etat.x; camera.y = etat.y; }
    const dx = (decor ? decor.x - camera.x : 0) * camera.k;
    const dy = (decor ? decor.y - camera.y : 0) * camera.k;
    const c = centre();
    const horsDecor = !decor || (decor.k !== camera.k && !gestes.size) || camera.k / decor.k > 2 || camera.k / decor.k < 0.67
      || Math.abs(dx) + Math.abs(c.x - taille.l / 2) > taille.l * 0.24 || Math.abs(dy) + Math.abs(c.y - taille.h / 2) > taille.h * 0.24;
    if (horsDecor) dessinerDecor();
    const e = camera.k / decor.k;
    ctx.setTransform(taille.dpr, 0, 0, taille.dpr, 0, 0);
    ctx.fillStyle = couleurs.terre;
    ctx.fillRect(0, 0, taille.l, taille.h);
    ctx.drawImage(decor.image, c.x + (decor.x - camera.x) * camera.k - (decor.l * e) / 2, c.y - (decor.y - camera.y) * camera.k - (decor.h * e) / 2, decor.l * e, decor.h * e);

    dessinerNuages(etat, toutVoir);
    if (etat.nuit > 0) {
      ctx.globalAlpha = 0.5 * etat.nuit;
      ctx.fillStyle = couleurs.nuit;
      ctx.fillRect(0, 0, taille.l, taille.h);
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = couleurs.route;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = 2;
    const cible = etat.cible ?? (etat.phase === 'sol' && !toutVoir ? mission.destination : null);
    if (cible && !cache) tracer([etat, terrain(mission, cible)], [7, 6]);
    ctx.lineWidth = 3.5;
    if (!cache) tracer([...trajet, etat], []);
    dessinerTerrains(etat);
    if (!cache) dessinerAvion(etat);
  }
  const redessiner = () => { if (dernier) dessiner(dernier.etat, dernier.options); };

  // ---------- Gestes : glisser, pincer, molette, toucher un terrain ----------
  const gestes = new Map();
  let bouge = 0;
  const ecart = () => { const [a, b] = [...gestes.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  function zoomer(facteur, x, y) {
    const c = centre();
    const k = Math.min(ZOOM.max, Math.max(ZOOM.min, camera.k * facteur));
    if (mode !== 'suivi' || !suivi) { // garde le point touché sous le doigt
      camera.x += (x - c.x) * (1 / camera.k - 1 / k);
      camera.y -= (y - c.y) * (1 / camera.k - 1 / k);
    }
    camera.k = k;
    if (mode === 'route') mode = 'libre';
  }
  const position = (ev) => { const r = canvas.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
  const ecouteurs = {
    pointerdown(ev) {
      canvas.setPointerCapture?.(ev.pointerId);
      gestes.set(ev.pointerId, position(ev));
      if (gestes.size === 1) bouge = 0;
    },
    pointermove(ev) {
      const avant = gestes.get(ev.pointerId);
      if (!avant) return;
      const p = position(ev);
      const d = gestes.size === 2 ? ecart() : 0;
      bouge += Math.hypot(p.x - avant.x, p.y - avant.y);
      gestes.set(ev.pointerId, p);
      if (gestes.size === 2 && d > 0) {
        const [a, b] = [...gestes.values()];
        zoomer(ecart() / d, (a.x + b.x) / 2, (a.y + b.y) / 2);
      } else if (gestes.size === 1 && bouge > 8) {
        suivi = false;
        mode = 'libre';
        camera.x -= (p.x - avant.x) / camera.k;
        camera.y += (p.y - avant.y) / camera.k;
        auGeste();
      }
      redessiner();
    },
    pointerup(ev) {
      const p = gestes.get(ev.pointerId);
      gestes.delete(ev.pointerId);
      if (p && !gestes.size && bouge <= 8) {
        const proche = monde.terrains.map((t) => { const [x, y] = versEcran(t); return { t, d: Math.hypot(x - p.x, y - p.y) }; }).sort((a, b) => a.d - b.d)[0];
        if (proche.d < 30) auTerrain(proche.t.id);
      }
      redessiner();
    },
    pointercancel(ev) { gestes.delete(ev.pointerId); redessiner(); },
    wheel(ev) {
      ev.preventDefault();
      const p = position(ev);
      zoomer(Math.exp(-ev.deltaY * 0.002), p.x, p.y);
      redessiner();
    },
  };
  for (const [nom, f] of Object.entries(ecouteurs)) canvas.addEventListener(nom, f, { passive: false });
  canvas.style.touchAction = 'none';

  function mesurer() {
    const l = canvas.clientWidth;
    const h = canvas.clientHeight;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1); // au-delà, le coût dépasse le gain
    if (!l || !h || (l === taille.l && h === taille.h && dpr === taille.dpr)) return;
    taille = { l, h, dpr };
    canvas.width = Math.round(l * dpr);
    canvas.height = Math.round(h * dpr);
    decor = null;
    if (mode === 'route') cadrer();
    redessiner();
  }
  const observateur = new ResizeObserver(mesurer);
  observateur.observe(canvas);
  const sombre = matchMedia('(prefers-color-scheme: dark)');
  const changerTheme = () => { lirePalette(); redessiner(); };
  sombre.addEventListener('change', changerTheme);
  lirePalette();
  mesurer();

  return {
    dessiner,
    // 'route' : tous les terrains ; 'suivi' : l'avion reste au centre.
    cadrer(nouveau) { mode = nouveau; suivi = true; cadrer(); redessiner(); },
    placer(nouvelles) { marges = { ...marges, ...nouvelles }; decor = null; if (mode === 'route') cadrer(); redessiner(); },
    zoomer(facteur) { const c = centre(); zoomer(facteur, c.x, c.y); redessiner(); },
    changerTheme,
    mode: () => mode,
    detruire() {
      observateur.disconnect();
      sombre.removeEventListener('change', changerTheme);
      for (const [nom, f] of Object.entries(ecouteurs)) canvas.removeEventListener(nom, f);
    },
  };
}

// Avion vu de dessus, nez vers le haut, centré.
const AVION = typeof Path2D === 'undefined' ? null
  : new Path2D('M0-13C1.500-13 2-10 2-7V-3L12 2V4.500L2 2.500 1.500 8 5 10.500V12L0 11-5 12V10.500L-1.500 8-2 2.500-12 4.500V2L-2-3V-7C-2-10-1.500-13 0-13Z');
