// Écran « Vol libre » : choisir une route, des facteurs et leur force. Mêmes règles que ecrans.js : des données en entrée, du HTML en sortie.
import { ico } from './ecrans.js';

const NBSP = '\u00a0';
const FACTEURS = [
  ['vent', 'Vent de face', 'vent'], ['carburant', 'Carburant', 'carburant'], ['plafond', 'Plafond bas', 'plafond'], ['visibilite', 'Mauvaise visibilité', 'visibilite'],
  ['brouillard', 'Brouillard', 'visibilite'], ['orage', 'Orage', 'orage'], ['nuit', 'Nuit qui tombe', 'coucher'], ['panne', 'Panne électrique', 'vigilance'],
  ['piste', 'Piste fermée', 'terrain'], ['orientation', 'Position perdue', 'cap'], ['passagers', 'Passager malade', 'passagers'], ['fatigue', 'Fatigue', 'moi'],
];
const choix = (attribut, valeurs, actifs) => valeurs.map(([v, nom, icone]) => `<button data-libre="${attribut}" data-valeur="${v}" aria-pressed="${actifs.includes(v)}">${icone ? `<span style="display:flex;gap:8px;align-items:center">${ico(icone)}${nom}</span>` : nom}</button>`).join('');
const bloc = (id, titre, contenu, aide = '') => `<section class="bloc"><h2 id="libre-${id}">${titre}</h2><div class="rang" role="group" aria-labelledby="libre-${id}">${contenu}</div>${aide ? `<p class="discret" style="margin-top:8px">${aide}</p>` : ''}</section>`;

// libre : { depart, destination, facteurs, force } ; terrains : [{ id, nom }]
export const volLibre = ({ libre, terrains }) => `<div class="fond ciel" data-moment="jour" data-temps="clair"></div><div class="page"><div class="preparer">
  <div class="entete large"><button data-aller-a="voler">Retour</button><h1 tabindex="-1">Vol libre</h1><p>Choisis ta route et ce qui va te compliquer la vie. Tu sais quoi, mais pas où ni quand.</p></div>
  ${bloc('depart', 'Départ', choix('depart', terrains.map((t) => [t.id, t.nom]), [libre.depart]))}
  ${bloc('destination', 'Destination', choix('destination', terrains.filter((t) => t.id !== libre.depart).map((t) => [t.id, t.nom]), [libre.destination]))}
  ${bloc('facteurs', 'Facteurs', choix('facteurs', FACTEURS, libre.facteurs), `Combine-les comme tu veux. Aucun${NBSP}: un vol calme.`)}
  ${bloc('force', 'Force', choix('force', [[1, 'Léger'], [2, 'Moyen'], [3, 'Fort']], [libre.force]), `Aucun hasard${NBSP}: les mêmes choix redonnent le même vol.`)}
  <div class="rang large"><button class="principal" data-aller-a="preparer/vol-libre">Préparer ce vol</button></div></div></div>`;
