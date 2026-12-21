// Dessins de l'interface, en SVG. Les fonctions renvoient du HTML ; les textes des scénarios y sont échappés.
const CODES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const echapper = (texte) => String(texte).replace(/[&<>"']/g, (c) => CODES[c]);

export const ico = (nom) => `<svg class="icone" aria-hidden="true"><use href="icones.svg#i-${nom}"/></svg>`;

// Réglages de l'image, de 0 à 1. Illustration : la valeur exacte reste toujours écrite. Sans valeur : beau temps.
const borne = (v) => Math.max(0, Math.min(1, v)).toFixed(2);
export const reglages = ({ plafond_ft = 3000, visibilite_m = 10000 } = {}, { nuit = 0, pluie = 0 } = {}) =>
  `--plafond:${borne((plafond_ft - 500) / 2500)};--visi:${borne((visibilite_m - 1000) / 9000)};--nuit:${borne(nuit)};--pluie:${borne(pluie)}`;

// svg : contenu de scenes/vue.svg. Une seule vue par écran (identifiants internes).
export const vuePoste = (svg, etape, classe = '') => {
  const classes = ['vue', etape.ambiance?.au_sol ? 'au-sol' : '', classe].filter(Boolean).join(' ');
  return svg.replace('class="vue"', `class="${classes}" style="${reglages(etape.meteo, etape.ambiance)}"`);
};

const AVION = 'M9 0c0-1-1-1.6-2.500-1.600H2.500L-1-9h-2.200l1.400 7.400h-3.400L-7-4h-1.600L-7.500 0-8.600 4H-7l1.800-2.400h3.400L-3.200 9H-1L2.500 1.600h4C8 1.600 9 1 9 0z';
const DECOR = '<path class="relief" d="M250 0C262 30 300 62 340 66S392 92 400 96V0z"/><path class="bois" d="M60 98c18-16 52-10 60 6s-14 30-38 26-36-20-22-32zM300 118c14-10 40-6 44 6s-20 20-36 16-18-14-8-22z"/><path class="eau" d="M-5 74C50 66 90 82 140 74S190 100 170 125 160 160 165 175"/>';
const placer = ([x, y]) => [x * 4, y * 1.65];

// points : route.points du scénario ; trajet : positions déjà parcourues, la dernière est celle de l'avion.
export function carte(points, trajet) {
  const p = points.map((q) => ({ ...q, xy: placer(q.position) }));
  const t = trajet.map(placer);
  const [x, y] = t.at(-1);
  const [a, b] = t.findLast(([u, v]) => u !== x || v !== y) ?? [x - 1, y];
  const cap = Math.round((Math.atan2(y - b, x - a) * 180) / Math.PI);
  const ligne = (liste) => `M${liste.map((q) => q.join(' ')).join('L')}`;
  const prevue = p.filter((q) => q.type !== 'deroutement').map((q) => q.xy);
  const ici = p.find((q) => q.xy[0] === x && q.xy[1] === y);
  const terrain = (q) => {
    const [u, v] = q.xy;
    const piste = q.type === 'repere' ? '' : `<rect class="piste" x="${u - 13}" y="${v - 4}" width="26" height="8" rx="1.5" transform="rotate(-25 ${u} ${v})"/>`;
    const ancre = u < 50 ? 'start' : u > 350 ? 'end' : 'middle';
    const dx = ancre === 'start' ? Math.max(4, u - 24) : ancre === 'end' ? Math.min(396, u + 24) : u;
    return `${piste}<text x="${dx}" y="${v > 90 ? Math.min(160, v + 31) : Math.max(14, v - 21)}" text-anchor="${ancre}">${echapper(q.nom)}</text>`;
  };
  const description = `Schéma de la route : ${p.map((q) => q.nom).join(', ')}. Avion : ${ici ? ici.nom : 'en route'}.`;
  return `<svg class="carte" viewBox="0 0 400 165" role="img" aria-label="${echapper(description)}">${DECOR}
<path class="prevue" d="${ligne(prevue)}"/><path class="suivie" d="${ligne(t)}"/>${p.map(terrain).join('')}
<g class="avion" transform="translate(${x} ${y}) rotate(${cap})"><circle r="13"/><path d="${AVION}"/></g></svg>`;
}
