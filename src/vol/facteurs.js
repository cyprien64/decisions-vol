// Les facteurs d'un vol : nom affiché et icône, pour les cartes de mission et le vol libre.
export const ico = (nom) => `<svg class="icone" aria-hidden="true"><use href="icones.svg#i-${nom}"/></svg>`;
export const NOMS_FACTEURS = {
  vent: 'Vent', carburant: 'Carburant', plafond: 'Plafond bas', visibilite: 'Visibilité', brouillard: 'Brouillard', orage: 'Orage',
  nuit: 'Nuit', panne: 'Panne', piste: 'Piste fermée', orientation: 'Orientation', passagers: 'Passagers', fatigue: 'Fatigue',
};
export const pastilles = (facteurs = []) => (facteurs.length ? `<ul class="facteurs" aria-label="Facteurs">${facteurs.map((f) => `<li>${ico(f)}${NOMS_FACTEURS[f]}</li>`).join('')}</ul>` : '');
export const cases = (coches) => `<div class="cases" role="group" aria-labelledby="libre-facteurs">${Object.entries(NOMS_FACTEURS).map(([f, nom]) => `<label><input type="checkbox" data-facteur="${f}"${coches.includes(f) ? ' checked' : ''}>${ico(f)}<span>${nom}</span></label>`).join('')}</div>`;
