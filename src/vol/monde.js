// Le monde d'une mission à un instant donné : vent, nuages, visibilité, relief. Fonctions pures.
// Unités : NM, ft, kt, minutes, degrés vrais (0 = nord). Origine en bas à gauche, y vers le nord.
const RAD = Math.PI / 180;
const RAMPE_MIN = 10; // une masse apparaît et disparaît en 10 minutes
const SANS_PLAFOND_FT = 10000; // hauteur d'où descendent les nuages d'une masse quand le ciel est dégagé
const CERCLE_TERRAIN_NM = 3; // le sol rejoint l'altitude du terrain dans ce rayon

export const borner = (v, min, max) => Math.min(max, Math.max(min, v));
const entre = (a, b, f) => a + (b - a) * f;
const doux = (f) => { const x = borner(f, 0, 1); return x * x * (3 - 2 * x); };
export const angle = (a) => ((a % 360) + 360) % 360;
// Écart signé de a vers b, de -180 à 180.
export const ecartAngle = (a, b) => angle(b - a + 180) - 180;
export const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
export const route = (a, b) => angle(Math.atan2(b.x - a.x, b.y - a.y) / RAD);
export const terrain = (mission, id) => mission.monde.terrains.find((t) => t.id === id);

// Vecteur vers lequel souffle le vent (« dir » est sa provenance, comme dans un METAR).
const versVecteur = ({ dir, kt }) => ({ x: -kt * Math.sin(dir * RAD), y: -kt * Math.cos(dir * RAD) });

// Plus faible près du sol, plus fort en altitude : 70 % à 500 ft, 100 % à 2 500 ft, 120 % à 6 500 ft.
const partAltitude = (alt_ft) => (alt_ft < 2500 ? entre(0.7, 1, borner((alt_ft - 500) / 2000, 0, 1)) : entre(1, 1.2, borner((alt_ft - 2500) / 4000, 0, 1)));

// Les vents de la mission sont donnés à 2 500 ft.
export function ventA(monde, t, alt_ft = 2500) {
  const v = monde.vent;
  const i = v.findIndex((p) => p.t_min > t);
  let w;
  if (i === 0) w = versVecteur(v[0]);
  else if (i < 0) w = versVecteur(v.at(-1));
  else {
    const [a, b] = [versVecteur(v[i - 1]), versVecteur(v[i])];
    const f = (t - v[i - 1].t_min) / (v[i].t_min - v[i - 1].t_min);
    w = { x: entre(a.x, b.x, f), y: entre(a.y, b.y, f) };
  }
  const f = partAltitude(alt_ft);
  w = { x: w.x * f, y: w.y * f };
  return { ...w, kt: Math.hypot(w.x, w.y), dir: angle(Math.atan2(-w.x, -w.y) / RAD) };
}

// Cap et vitesse sol pour suivre une route malgré le vent. null si le vent est trop fort pour avancer.
export function tenirRoute(routeVoulue, vp_kt, vent) {
  const u = { x: Math.sin(routeVoulue * RAD), y: Math.cos(routeVoulue * RAD) };
  const travers = vent.x * u.y - vent.y * u.x;
  if (Math.abs(travers) >= vp_kt) return null;
  const vsol_kt = Math.sqrt(vp_kt ** 2 - travers ** 2) + vent.x * u.x + vent.y * u.y;
  if (vsol_kt < 5) return null;
  return { cap: angle(routeVoulue - Math.asin(travers / vp_kt) / RAD), vsol_kt };
}

export function vitesseSol(cap, vp_kt, vent) {
  const x = vp_kt * Math.sin(cap * RAD) + vent.x;
  const y = vp_kt * Math.cos(cap * RAD) + vent.y;
  return { x, y, kt: Math.hypot(x, y) };
}

// Position et force (0 à 1) d'une masse. x, y sont donnés à t = 0.
export function masseA(m, t) {
  const debut = m.debut_min ?? -Infinity;
  const fin = m.fin_min ?? Infinity;
  const force = Math.min(borner((t - debut) / RAMPE_MIN, 0, 1), borner((fin - t) / RAMPE_MIN, 0, 1));
  return { x: m.x + ((m.dx ?? 0) * t) / 60, y: m.y + ((m.dy ?? 0) * t) / 60, force };
}

// alt_ft : altitude de celui qui regarde ; sans elle, la météo est celle du sol (atterrissage, observation).
// Au-dessus du sommet d'une masse (sommet_ft), on n'est plus dedans : couche = true, elle cache le sol.
// base_ft : altitude de la base des nuages. plafond_ft : hauteur de cette base au-dessus du sol.
export function meteoA(monde, p, t, alt_ft = -Infinity) {
  const ciel_ft = monde.ciel.plafond_ft ?? Infinity; // null : pas de plafond
  let base_ft = ciel_ft;
  let visi_m = monde.ciel.visi_m;
  let orage = false;
  let couche = false;
  for (const m of monde.masses ?? []) {
    const c = masseA(m, t);
    const f = c.force * doux((1 - distance(c, p) / m.rayon_nm) / 0.4); // plein effet dans les 60 % du centre
    if (f === 0) continue;
    if (m.sommet_ft !== undefined && alt_ft > m.sommet_ft) { couche ||= f > 0.5; continue; }
    const base = m.plafond_ft === undefined ? Infinity : entre(Math.min(ciel_ft, SANS_PLAFOND_FT), m.plafond_ft, f);
    if (base < (m.sommet_ft ?? Infinity)) base_ft = Math.min(base_ft, base); // au bord, la couche s'amincit jusqu'à disparaître
    if (m.visi_m !== undefined) visi_m = Math.min(visi_m, monde.ciel.visi_m * (m.visi_m / monde.ciel.visi_m) ** f);
    if (m.type === 'orage' && f > 0.5) orage = true;
  }
  const sol_ft = solA(monde, p);
  return { base_ft, plafond_ft: Math.max(0, base_ft - sol_ft), visi_m, orage, couche, sol_ft };
}

export function solA(monde, p) {
  let sol = monde.sol_ft ?? 0;
  for (const r of monde.relief ?? []) {
    const f = 1 - (distance(r, p) / r.rayon_nm) ** 2;
    if (f > 0) sol = Math.max(sol, entre(monde.sol_ft ?? 0, r.sommet_ft, f * f));
  }
  for (const t of monde.terrains) {
    const d = distance(t, p);
    if (d < CERCLE_TERRAIN_NM) sol = entre(t.alt_ft, sol, doux(d / CERCLE_TERRAIN_NM));
  }
  return sol;
}

// 0 = jour, 1 = nuit. coucher_min et nuit_min sont comptés depuis le début de la mission.
export const obscurite = (monde, t) => (monde.nuit_min === undefined ? 0
  : borner((t - monde.coucher_min) / (monde.nuit_min - monde.coucher_min), 0, 1));

// La même mission, telle que la prévision l'annonce : c'est ce que le pilote sait avant de partir.
export const prevue = (mission) => ({
  ...mission, monde: { ...mission.monde, vent: mission.prevision.vent, ciel: mission.prevision.ciel, masses: [] },
});

// Vent au sol d'un terrain : la dernière observation émise, sinon le vent de la mission près du sol.
export function ventSol(mission, lieu, t) {
  const o = derniereObservation(lieu, t);
  return o ? o.vent : ventA(mission.monde, t, 0);
}
// Composante de travers sur la piste, rafales comprises. 0 si l'orientation de la piste n'est pas donnée.
export function travers(lieu, vent) {
  const qfu = Number.parseInt(lieu.piste.qfu, 10);
  return Number.isFinite(qfu) ? Math.abs(Math.max(vent.kt, vent.raf_kt ?? 0) * Math.sin((vent.dir - qfu * 10) * RAD)) : 0;
}

// Dernière observation émise par un terrain, ou null. La vraie valeur à l'instant n'est jamais donnée.
export const derniereObservation = (lieu, t) => (lieu.observations ?? []).filter((o) => o.t_min <= t).at(-1) ?? null;
