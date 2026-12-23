// Explique un METAR ou un TAF brut, groupe par groupe. Ne lit que le message : ce qui est affiché en est donc tiré, jamais du moteur.
// Chargé seulement quand le pilote touche « Décoder ».
const NBSP = '\u00a0';
const nombre = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '\u202f');
const QUANTITE = {
  FEW: 'Quelques nuages, 1 à 2 huitièmes du ciel', SCT: 'Nuages épars, 3 à 4 huitièmes du ciel',
  BKN: 'Nuages fragmentés, 5 à 7 huitièmes du ciel', OVC: 'Ciel couvert, 8 huitièmes',
};
const TEMPS = {
  MI: 'mince', BC: 'en bancs', SH: 'averses', TS: 'orage', FZ: 'qui givre',
  DZ: 'bruine', RA: 'pluie', SN: 'neige', GR: 'grêle', BR: 'brume', FG: 'brouillard', HZ: 'brume sèche', FU: 'fumée', SQ: 'grains',
};
const moment = (jour, h, m) => `le ${Number(jour)} à ${h}${NBSP}h${m ? `${NBSP}${m}` : ''} UTC`;
const majuscule = (t) => t[0].toUpperCase() + t.slice(1);

function temps(brut) {
  const [, force, codes] = brut.match(/^([+-]|VC)?((?:[A-Z]{2})+)$/) ?? [];
  const mots = codes?.match(/../g).map((c) => TEMPS[c]);
  if (!mots?.every(Boolean)) return null;
  return majuscule(`${mots.join(', ')}${{ '+': ', fort', '-': ', faible', VC: ', au voisinage' }[force] ?? ''}`);
}

// Chaque règle : forme du groupe, puis [explication, valeurs lues].
const REGLES = [
  [/^METAR$/, () => ['Observation du terrain, faite à l’heure indiquée.', { type: 'METAR' }]],
  [/^TAF$/, () => ['Prévision pour le terrain et ses abords.', { type: 'TAF' }]],
  [/^(\d\d)(\d\d)(\d\d)Z$/, ([, j, h, m], { type }) => [`${type === 'TAF' ? 'Émis' : 'Observé'} ${moment(j, h, m)}.`, { emis: `${j}${h}${m}` }]],
  [/^(\d\d)(\d\d)\/(\d\d)(\d\d)$/, ([, j, h, k, i]) => [`Valable du ${Number(j)} à ${h}${NBSP}h au ${Number(k)} à ${i}${NBSP}h UTC.`, { de: j + h, a: k + i }]],
  [/^FM(\d\d)(\d\d)(\d\d)$/, ([, j, h, m]) => [`${majuscule(`à partir du ${Number(j)} à ${h}${NBSP}h${NBSP}${m} UTC`)}, tout ce qui précède est remplacé par ce qui suit.`, { depuis: `${j}${h}${m}` }]],
  [/^00000KT$/, () => ['Vent calme.', { vent: { dir: 0, kt: 0 } }]],
  [/^(\d{3})(\d\d)(?:G(\d\d))?KT$/, ([, dir, kt, raf]) => [`Vent venant du ${dir}°, ${Number(kt)}${NBSP}kt${raf ? `, rafales à ${Number(raf)}${NBSP}kt` : ''}.`, { vent: { dir: Number(dir), kt: Number(kt), ...(raf && { raf_kt: Number(raf) }) } }]],
  [/^CAVOK$/, () => [`Visibilité d’au moins 10${NBSP}km, pas de nuage sous 5${NBSP}000${NBSP}ft, ni cumulonimbus, ni temps significatif.`, { visi_m: 10000, couches: [] }]],
  [/^(\d{4})$/, ([, v]) => (v === '9999' ? [`Visibilité de 10${NBSP}km ou plus.`, { visi_m: 10000 }] : [`Visibilité${NBSP}: ${nombre(Number(v))}${NBSP}m.`, { visi_m: Number(v) }])],
  [/^NSC$/, () => [`Pas de nuage sous 5${NBSP}000${NBSP}ft, ni cumulonimbus.`, { couches: [] }]],
  [/^(FEW|SCT|BKN|OVC)(\d{3})(CB)?$/, ([, q, b, cb]) => [`${QUANTITE[q]}, base à ${nombre(b * 100)}${NBSP}ft au-dessus du terrain${['BKN', 'OVC'].includes(q) ? '. C’est un plafond' : ''}${cb ? '. Cumulonimbus, donc nuage d’orage' : ''}.`, { couche: { quantite: q, base_ft: b * 100, ...(cb && { cb: true }) } }]],
  [/^(M?)(\d\d)\/(M?)(\d\d)$/, ([, s, t, u, r]) => [`Température ${s ? '−' : ''}${Number(t)}${NBSP}°C, point de rosée ${u ? '−' : ''}${Number(r)}${NBSP}°C.`, { temp_c: (s ? -1 : 1) * t, rosee_c: (u ? -1 : 1) * r }]],
  [/^Q(\d{4})$/, ([, q]) => [`QNH${NBSP}: ${Number(q)}${NBSP}hPa.`, { qnh: Number(q) }]],
];

// noms : { XABC: 'Sableval' }. Renvoie { groupes: [{ groupe, sens }], periodes: [valeurs] } ; sens vaut null pour un groupe inconnu.
export function decoder(message, noms = {}) {
  const periodes = [{ couches: [] }];
  const groupes = message.replace(/=$/, '').split(' ').map((brut, i) => {
    if (i === 1) { periodes[0].code = brut; return { groupe: brut, sens: `${noms[brut] ?? 'Terrain'}. Indicatif fictif.` }; }
    for (const [forme, dire] of REGLES) {
      const m = brut.match(forme);
      if (!m) continue;
      const [dit, { couche, ...valeurs }] = dire(m, periodes[0]);
      if (valeurs.depuis) periodes.push({ couches: [] });
      Object.assign(periodes.at(-1), valeurs);
      if (couche) periodes.at(-1).couches.push(couche);
      return { groupe: brut, sens: dit };
    }
    const dit = temps(brut);
    if (dit) periodes.at(-1).temps = brut;
    return { groupe: brut, sens: dit && `${dit}.` };
  });
  return { groupes, periodes };
}
