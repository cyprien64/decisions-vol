// Le ciel des panneaux. Il montre toujours la pire information connue, et reste neutre sans donnée récente.
// Rend deux mots, à poser en data-moment et data-temps sur un élément .ciel ; les couleurs sont dans v2.css.
// meteo : { plafond_ft (null = pas de plafond), visi_m, orage, pluie } ou null si rien de récent.
export function ciel({ minute, lever_min = -Infinity, coucher_min, nuit_min, meteo }) {
  const moment = minute >= nuit_min || minute < lever_min - 30 ? 'nuit' : minute >= coucher_min - 45 ? 'soir' : minute < lever_min + 30 ? 'soir' : 'jour';
  return { moment, temps: tempsDuCiel(meteo) };
}
export function tempsDuCiel(m) {
  if (!m) return 'neutre';
  if (m.orage) return 'orage';
  if (m.pluie) return 'pluie';
  if (m.visi_m < 5000) return 'brume';
  if (m.plafond_ft != null && m.plafond_ft <= 3000) return 'couvert';
  if (m.visi_m === undefined || m.plafond_ft === undefined) return 'neutre';
  return m.plafond_ft === null && m.visi_m >= 10000 ? 'clair' : 'nuages';
}
