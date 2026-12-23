// Écran « Vol libre » : choisir une route, des facteurs et leur force. Mêmes règles que ecrans.js : des données en entrée, du HTML en sortie.
import { cases } from './facteurs.js';

const NBSP = '\u00a0';
const choix = (champ, valeurs, actif) => valeurs.map(([v, nom]) => `<button data-libre="${champ}" data-valeur="${v}" aria-pressed="${v === actif}">${nom}</button>`).join('');
const rang = (id, contenu) => `<div class="rang" role="group" aria-labelledby="libre-${id}">${contenu}</div>`;
const bloc = (id, titre, contenu, aide = '') => `<section class="bloc"><h2 id="libre-${id}">${titre}</h2>${contenu}${aide ? `<p class="discret" style="margin-top:8px">${aide}</p>` : ''}</section>`;

// libre : { depart, destination, facteurs, force } ; terrains : [{ id, nom }]
export const volLibre = ({ libre, terrains }) => `<div class="fond ciel" data-moment="jour" data-temps="clair"></div><div class="page"><div class="preparer">
  <div class="entete large"><button data-aller-a="voler">Retour</button><h1 tabindex="-1">Vol libre</h1><p>Choisis ta route et ce qui va te compliquer la vie. Tu sais quoi, mais pas où ni quand.</p></div>
  ${bloc('depart', 'Départ', rang('depart', choix('depart', terrains.map((t) => [t.id, t.nom]), libre.depart)))}
  ${bloc('destination', 'Destination', rang('destination', choix('destination', terrains.filter((t) => t.id !== libre.depart).map((t) => [t.id, t.nom]), libre.destination)))}
  ${bloc('facteurs', 'Facteurs', cases(libre.facteurs), `Combine-les comme tu veux. Aucun${NBSP}: un vol calme.`)}
  ${bloc('force', 'Force', rang('force', choix('force', [[1, 'Léger'], [2, 'Moyen'], [3, 'Fort']], libre.force)), `Aucun hasard${NBSP}: les mêmes choix redonnent le même vol.`)}
  <div class="rang large"><button class="principal" data-aller-a="preparer/vol-libre">Préparer ce vol</button></div></div></div>`;
