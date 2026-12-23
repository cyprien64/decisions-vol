// Un dossier de vol d'exemple, tout fictif : il sert aux tests et à la page de mise en forme. Les valeurs du jeu viendront de la mission.
const TAS = 100;
const CONSO = 30;
const vent = { dir: 260, kt: 12 };
const rad = (d) => (d * Math.PI) / 180;
function branche(vers, a, b) {
  const nm = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const route = (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI + 360) % 360;
  const ecart = rad(vent.dir - route);
  const derive = Math.asin((vent.kt * Math.sin(ecart)) / TAS);
  const vsol_kt = TAS * Math.cos(derive) - vent.kt * Math.cos(ecart);
  const min = (nm / vsol_kt) * 60;
  return { vers, nm, route, cap: route + derive * 180 / Math.PI, vsol_kt, min, carburant_l: (min / 60) * CONSO };
}
const branches = [branche('Aigrefond', [102, 60], [72, 52]), branche('Montclair-le-Haut', [72, 52], [22, 30])];
const somme = (champ) => branches.reduce((s, b) => s + b[champ], 0);
const g = (texte) => texte.trim().split('\n').map((l) => { const [groupe, sens] = l.split(' | '); return { groupe: groupe.trim(), sens }; });
const carte = '<svg viewBox="0 0 320 180" role="img" aria-label="Carte du temps prévu"><path d="M10 60q60-40 130-10t150 0v90H10z" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="8 5"/><text x="90" y="100" fill="currentColor" font-size="15">BKN 040/070</text></svg>';
const plan = '<svg viewBox="0 0 320 160" role="img" aria-label="Plan de la piste 07/25"><path d="M50 95 270 65" stroke="currentColor" stroke-width="12"/><text x="20" y="120" fill="currentColor" font-size="15">07</text><text x="280" y="60" fill="currentColor" font-size="15">25</text></svg>';

export const DOSSIER = {
  meteo: {
    bulletins: [
      { nom: 'Brévanne', code: 'XBRV', metar: 'METAR XBRV 151300Z 26008KT 9999 SCT025 BKN036 11/05 Q1016=', metar_groupes: g(`
        XBRV | Terrain : Brévanne
        151300Z | Observé le 15 à 13 h 00 UTC
        26008KT | Vent du 260°, 8 kt
        9999 | Visibilité de 10 km ou plus
        SCT025 | Nuages épars, base à 2 500 ft au-dessus du terrain
        BKN036 | Ciel fragmenté, base à 3 600 ft au-dessus du terrain
        11/05 | Température 11 °C, point de rosée 5 °C
        Q1016 | QNH 1016 hPa`), taf: 'TAF XBRV 151100Z 1512/1521 26012KT 9999 BKN036=', taf_groupes: g(`
        1512/1521 | Valable du 15 à 12 h au 15 à 21 h UTC
        26012KT | Vent du 260°, 12 kt
        9999 | Visibilité de 10 km ou plus
        BKN036 | Ciel fragmenté, base à 3 600 ft au-dessus du terrain`) },
      { nom: 'Montclair-le-Haut', code: 'XMCH', metar: 'METAR XMCH 151300Z 26008KT 9999 BKN031 08/06 Q1015=', metar_groupes: g('BKN031 | Ciel fragmenté, base à 3 100 ft au-dessus du terrain\n08/06 | Température 8 °C, point de rosée 6 °C'), taf: null },
    ],
    carte: { svg: carte, legende: 'BKN 040/070 : ciel fragmenté, base à 4 000 ft et sommet à 7 000 ft.', validite: '15:00' },
    vents: [{ alt_ft: 1500, dir: 260, kt: 10 }, { alt_ft: 2500, dir: 260, kt: 12 }, { alt_ft: 4500, dir: 260, kt: 13 }, { alt_ft: 6500, dir: 260, kt: 14 }],
  },
  notams: [
    { id: 'B0412/26', retenu: false, brut: 'B0412/26 NOTAMN\nQ) XFIR/QFUAU/IV/BO/A/000/999\nA) XSOB B) 2612150600 C) 2612201800\nE) CARBURANT NON DISPONIBLE', groupes: g('A) XSOB | Terrain : Saint-Orens-du-Bois\nB) 2612150600 | Début : 15 décembre 2026 à 06 h 00 UTC\nC) 2612201800 | Fin : 20 décembre 2026 à 18 h 00 UTC\nE) | Pas de carburant sur ce terrain') },
    { id: 'B0398/26', retenu: true, brut: 'B0398/26 NOTAMN\nQ) XFIR/QOBCE/V/M/AE/000/012\nA) XBRV B) 2612010000 C) 2701312359\nE) GRUE DE CHANTIER 2 NM AU NORD DU TERRAIN\nF) SFC G) 900FT AMSL', groupes: g('A) XBRV | Terrain : Brévanne\nE) | Une grue est dressée à 2 NM au nord du terrain\nF) SFC G) 900FT AMSL | Du sol à 900 ft d’altitude') },
  ],
  terrains: [
    { nom: 'Montclair-le-Haut', code: 'XMCH', role: 'Destination', alt_ft: 900, nm: 85.4, route: 249, pistes: [{ qfu: '07/25', long_m: 900, revetement: 'dur' }], circuit: { cote: 'gauche', hauteur_ft: 1000 }, services: ['carburant'], eclaire: false, consignes: ['Relief au nord-est du terrain.', 'Ne pas survoler le village.'], plan },
    { nom: 'Saint-Orens-du-Bois', code: 'XSOB', alt_ft: 300, nm: 52, route: 220, pistes: [{ qfu: '12/30', long_m: 750, revetement: 'herbe' }], services: [], eclaire: false },
  ],
  navigation: {
    branches, alt_ft: 2500, vent,
    total: { nm: somme('nm'), min: somme('min'), carburant_l: somme('carburant_l'), reste_l: 60 - somme('carburant_l'), reste_min: ((60 - somme('carburant_l')) / CONSO) * 60 },
    choix: { via: 'aigrefond', points: [{ id: 'aigrefond', nom: 'Aigrefond' }], alt_ft: 2500, altitudes: [1500, 2500, 3500, 4500], degagement: null, degagements: [{ id: 'storens', nom: 'Saint-Orens-du-Bois', nm: 41 }] },
  },
  masse: { vide_kg: 600, passagers: [{ nom: 'Toi', kg: 80, a_bord: true, impose: true }, { nom: 'Jeanne', kg: 78, a_bord: true }, { nom: 'Andréa', kg: 65, a_bord: false }], bagages_kg: 10, bagages_max_kg: 40, litres: 60, max_l: 75, carburant_kg: 43, total_kg: 811, max_kg: 900 },
};
