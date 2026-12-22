// Images calculées une seule fois : sol ombré (champs, bois, relief) et nuages. Toujours les mêmes pour une mission.
import { solA } from './monde.js';

const hasard = (x, y, g) => { // de 0 à 1, sans état
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(g, 2147483647);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
function bruit(x, y, g) {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  let [u, v] = [x - i, y - j];
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const haut = hasard(i, j, g) + (hasard(i + 1, j, g) - hasard(i, j, g)) * u;
  const bas = hasard(i, j + 1, g) + (hasard(i + 1, j + 1, g) - hasard(i, j + 1, g)) * u;
  return haut + (bas - haut) * v;
}
const fractal = (x, y, g) => bruit(x, y, g) * 0.55 + bruit(x * 2.1, y * 2.1, g + 1) * 0.3 + bruit(x * 4.3, y * 4.3, g + 2) * 0.15;
const rgb = (css) => (css.match(/[\d.]+/g) ?? [128, 128, 128]).slice(0, 3).map(Number);
const toile = (l, h) => { const c = document.createElement('canvas'); c.width = l; c.height = h; return c; };

// Le sol autour du monde aussi, pour que l'écran soit rempli en portrait. Renvoie { image, x0, y1, l_nm, h_nm }.
export function imageSol(monde, couleurs) {
  const marge = Math.max(monde.largeur_nm, monde.hauteur_nm) * 0.9;
  const l_nm = monde.largeur_nm + 2 * marge;
  const h_nm = monde.hauteur_nm + 2 * marge;
  const e = Math.min(6, 1300 / Math.max(l_nm, h_nm)); // points par NM
  const l = Math.round(l_nm * e);
  const h = Math.round(h_nm * e);
  const image = toile(l, h);
  const c = image.getContext('2d');
  const donnees = c.createImageData(l, h);
  const [terre, champ, bois, relief] = [couleurs.terre, couleurs.champ, couleurs.bois, couleurs.relief].map(rgb);
  const sommet = Math.max(1500, ...(monde.relief ?? []).map((r) => r.sommet_ft));
  const hauteurs = new Float32Array(l * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < l; i++) {
      const p = { x: i / e - marge, y: monde.hauteur_nm + marge - j / e };
      hauteurs[j * l + i] = solA(monde, p) + fractal(p.x * 0.22 + 90, p.y * 0.22 + 90, 7) * (170 + solA(monde, p) * 0.3);
    }
  }
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < l; i++) {
      const n = j * l + i;
      const x = i / e;
      const y = j / e;
      const alt = hauteurs[n];
      const pente = hauteurs[n] - hauteurs[Math.max(0, j - 1) * l + Math.max(0, i - 1)]; // lumière du nord-ouest
      const lumiere = Math.max(-0.2, Math.min(0.1, pente * 0.0007 * e));
      const parcelle = hasard(Math.floor(x * 0.8 + bruit(x * 0.5, y * 0.5, 3) * 2), Math.floor(y * 1.1 + bruit(x * 0.4, y * 0.4, 4) * 2), 5);
      const foret = Math.max(0, Math.min(1, (fractal(x * 0.16, y * 0.16, 11) - 0.56) * 14));
      const haut = Math.max(0, Math.min(1, (alt - 350) / sommet)) ** 0.8;
      for (let k = 0; k < 3; k++) {
        let v = terre[k] + (champ[k] - terre[k]) * parcelle * 0.9;
        v += (bois[k] - v) * foret * 0.75;
        v += (relief[k] - v) * haut * 0.85;
        donnees.data[n * 4 + k] = v * (1 + lumiere);
      }
      donnees.data[n * 4 + 3] = 255;
    }
  }
  c.putImageData(donnees, 0, 0);
  return { image, x0: -marge, y1: monde.hauteur_nm + marge, l_nm, h_nm };
}

export function imageNuage(couleur, graine, opacite) {
  const n = 220;
  const image = toile(n, n);
  const c = image.getContext('2d');
  const donnees = c.createImageData(n, n);
  const base = rgb(couleur);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const [x, y] = [i / n, j / n];
      const d = Math.hypot(x - 0.5, y - 0.5) * 2;
      const f = fractal(x * 6, y * 6, graine);
      const a = Math.max(0, Math.min(1, (0.8 - d + (f - 0.5) * 0.9) * 2.2)) * Math.min(1, Math.max(0, (1 - d) * 8));
      const clair = 1 + (fractal(x * 9 + 3, y * 9 + 3, graine + 5) - 0.5) * 0.35;
      const q = (j * n + i) * 4;
      for (let k = 0; k < 3; k++) donnees.data[q + k] = base[k] * clair;
      donnees.data[q + 3] = 255 * a * opacite;
    }
  }
  c.putImageData(donnees, 0, 0);
  return image;
}
