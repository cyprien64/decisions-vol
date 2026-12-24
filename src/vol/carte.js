// Carte du vol : cadrage, gestes et choix de ce que le pilote voit. Le dessin lui-même est dans src/carte-rendu.js (Graphisme).
import { creerFond, creerMasse, dessinerCarte, projeter } from '../carte-rendu.js';
import { borner, distance, masseA, obscurite, solA, terrain } from './monde.js';

const ZOOM = { min: 1.5, max: 40 }; // pixels par NM
const ECHELLE_SUIVI = { petit: 6, grand: 9 };
const sombre = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
const SANS_MARGE = { haut: 0, bas: 0, gauche: 0, droite: 0 };
const theme = () => (sombre?.matches ? 'sombre' : 'clair');

// Le fond coûte environ une demi-seconde : il est fait une fois par mission et par thème.
const fonds = new Map();
export function preparerFond(mission) {
  const cle = `${mission.id}/${theme()}/${JSON.stringify(mission.monde.masses ?? [])}`;
  if (!fonds.has(cle)) {
    fonds.clear(); // une seule image en mémoire : l'iPhone en a peu
    fonds.set(cle, {
      fond: creerFond(mission.monde, theme(), (x, y) => solA(mission.monde, { x, y })),
      sprites: (mission.monde.masses ?? []).map((m) => creerMasse(m, theme())),
    });
  }
  return fonds.get(cle);
}

// En vol, on ne voit que les masses dans le cercle de visibilité, plus celles qu'un bulletin reçu ou la radio a annoncées.
// Renvoie 0 à 1 : la masse apparaît peu à peu, sur 2 NM. Au débriefing, on les voit toutes.
const LOCAL_NM = 10; // une observation vaut autour de son terrain
export function masseVue(masse, position, etat, visi_m, terrains = []) {
  if (etat.annonces?.includes(masse.id)) return 1;
  const signalee = terrains.some((t) => {
    const o = etat.observations?.[t.id];
    return o && (o.plafond_ft !== null || o.visi_m < 10000 || o.temps) && distance(position, t) < LOCAL_NM + masse.rayon_nm;
  });
  return signalee ? 1 : borner((visi_m / 1852 - (distance(position, etat) - masse.rayon_nm)) / 2, 0, 1);
}

export function creerCarte(canvas, mission, { boutons = [], toutVoir = false, via = null, auToucher = null, auGeste = () => {} } = {}) {
  const { monde } = mission;
  const ctx = canvas.getContext('2d');
  const camera = { x: monde.largeur_nm / 2, y: monde.hauteur_nm / 2, k: 4 };
  let places = { suivi: SANS_MARGE, route: SANS_MARGE }; // place prise par les panneaux flottants, selon le cadrage
  let mode = 'route'; // route : tous les terrains ; suivi : l'avion au centre ; libre : le doigt a déplacé la carte
  let taille = { l: 0, h: 0, dpr: 1 };
  let dernier = null;

  let marges = SANS_MARGE;
  const centre = () => ({ x: (marges.gauche + taille.l - marges.droite) / 2, y: (marges.haut + taille.h - marges.bas) / 2 });
  const vue = () => {
    const c = centre();
    return {
      x: camera.x - (c.x - taille.l / 2) / camera.k, y: camera.y + (c.y - taille.h / 2) / camera.k,
      echelle: camera.k, largeur: taille.l, hauteur: taille.h,
    };
  };

  function cadrer() {
    marges = places[mode] ?? marges;
    if (mode === 'suivi') { camera.k = taille.l >= 820 ? ECHELLE_SUIVI.grand : ECHELLE_SUIVI.petit; return; }
    const xs = monde.terrains.map((p) => p.x);
    const ys = monde.terrains.map((p) => p.y);
    const l = Math.max(80, taille.l - marges.gauche - marges.droite - 90);
    const h = Math.max(60, taille.h - marges.haut - marges.bas - 90);
    camera.k = Math.min(l / Math.max(1, Math.max(...xs) - Math.min(...xs)), h / Math.max(1, Math.max(...ys) - Math.min(...ys)));
    camera.x = (Math.min(...xs) + Math.max(...xs)) / 2;
    camera.y = (Math.min(...ys) + Math.max(...ys)) / 2;
  }

  // etat : celui du moteur, ou un point du débriefing. visi_m et couvert : ce que le pilote estime.
  function dessiner(etat, { trajet = [], visi_m = 10000, couvert = 0 } = {}) {
    dernier = [etat, { trajet, visi_m, couvert }];
    if (!taille.l) return;
    const perdu = etat.pannes?.includes('position') && !toutVoir;
    if (mode === 'suivi' && !perdu) { camera.x = etat.x; camera.y = etat.y; }
    const { fond, sprites } = preparerFond(mission);
    const v = vue();
    const lieu = etat.cible ? terrain(mission, etat.cible) : null;
    const nuit = obscurite(monde, etat.t);
    const coucher = monde.coucher_min ?? Infinity;
    ctx.setTransform(taille.dpr, 0, 0, taille.dpr, 0, 0);
    dessinerCarte(ctx, v, {
      monde, fond, theme: theme(), nuit, couvert, visi_m: toutVoir ? null : visi_m,
      soir: borner((etat.t - coucher + 45) / 45, 0, 1) * (1 - nuit),
      trajet: perdu ? [] : [...trajet.map((p) => [p.x, p.y]), ...(toutVoir ? [] : [[etat.x, etat.y]])],
      route: [terrain(mission, mission.depart), via, terrain(mission, mission.destination)].filter(Boolean).map((p) => [p.x, p.y]),
      cible: etat.point ? [etat.point.x, etat.point.y] : lieu && [lieu.x, lieu.y],
      avion: perdu ? null : etat,
      masses: sprites.map((sprite, i) => {
        const m = masseA(monde.masses[i], etat.t);
        return { sprite, ...m, force: toutVoir ? m.force : m.force * masseVue(monde.masses[i], m, etat, visi_m, monde.terrains) };
      }).filter((m) => m.force > 0),
    });
    for (const id of etat.fermes ?? []) { // croix : piste annoncée fermée
      const t = terrain(mission, id);
      const [x, y] = projeter(v, t.x, t.y);
      for (const [couleur, epaisseur] of [['#fff', 7], ['#0c1b2a', 3.5]]) {
        ctx.strokeStyle = couleur;
        ctx.lineWidth = epaisseur;
        ctx.beginPath();
        ctx.moveTo(x - 10, y - 10); ctx.lineTo(x + 10, y + 10); ctx.moveTo(x + 10, y - 10); ctx.lineTo(x - 10, y + 10);
        ctx.stroke();
      }
    }
    for (const b of boutons) {
      const t = terrain(mission, b.dataset.terrain);
      const [x, y] = projeter(v, t.x, t.y);
      b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    }
  }
  const redessiner = () => { if (dernier) dessiner(...dernier); };

  // ---------- Gestes : glisser, pincer, molette ----------
  const doigts = new Map();
  let bouge = 0;
  const ecart = () => { const [a, b] = [...doigts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  function zoomer(facteur, x, y) {
    const c = centre();
    const k = borner(camera.k * facteur, ZOOM.min, ZOOM.max);
    if (mode !== 'suivi') { // garde le point touché sous le doigt
      camera.x += (x - c.x) * (1 / camera.k - 1 / k);
      camera.y -= (y - c.y) * (1 / camera.k - 1 / k);
      mode = 'libre';
    }
    camera.k = k;
  }
  const position = (ev) => { const r = canvas.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
  const lacher = (ev) => { doigts.delete(ev.pointerId); };
  const ecouteurs = {
    pointerdown(ev) {
      canvas.setPointerCapture?.(ev.pointerId);
      doigts.set(ev.pointerId, position(ev));
      if (doigts.size === 1) bouge = 0;
    },
    pointermove(ev) {
      const avant = doigts.get(ev.pointerId);
      if (!avant) return;
      const p = position(ev);
      const d = doigts.size === 2 ? ecart() : 0;
      bouge += Math.hypot(p.x - avant.x, p.y - avant.y);
      doigts.set(ev.pointerId, p);
      if (d > 0) {
        const [a, b] = [...doigts.values()];
        zoomer(ecart() / d, (a.x + b.x) / 2, (a.y + b.y) / 2);
      } else if (doigts.size === 1 && bouge > 8) {
        mode = 'libre';
        camera.x -= (p.x - avant.x) / camera.k;
        camera.y += (p.y - avant.y) / camera.k;
      } else return;
      auGeste();
      redessiner();
    },
    pointerup(ev) {
      const p = position(ev);
      if (doigts.size === 1 && bouge <= 8) auToucher?.({ x: camera.x + (p.x - centre().x) / camera.k, y: camera.y - (p.y - centre().y) / camera.k });
      lacher(ev);
    },
    pointercancel: lacher,
    wheel(ev) {
      ev.preventDefault();
      const p = position(ev);
      zoomer(Math.exp(-ev.deltaY * 0.002), p.x, p.y);
      auGeste();
      redessiner();
    },
  };
  if (!toutVoir) for (const [nom, f] of Object.entries(ecouteurs)) canvas.addEventListener(nom, f, { passive: false });

  function mesurer() {
    const l = canvas.clientWidth;
    const h = canvas.clientHeight;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1); // au-delà, le coût dépasse le gain
    if (!l || !h || (l === taille.l && h === taille.h && dpr === taille.dpr)) return;
    taille = { l, h, dpr };
    canvas.width = Math.round(l * dpr);
    canvas.height = Math.round(h * dpr);
    if (mode !== 'libre') cadrer();
    redessiner();
  }
  const observateur = new ResizeObserver(mesurer);
  observateur.observe(canvas);
  sombre?.addEventListener('change', redessiner);
  mesurer();

  return {
    dessiner,
    cadrer(nouveau) { mode = nouveau; cadrer(); redessiner(); },
    placer(nouvelles) { places = nouvelles; if (mode !== 'libre') cadrer(); redessiner(); },
    mode: () => mode,
    detruire() { observateur.disconnect(); sombre?.removeEventListener('change', redessiner); },
  };
}
