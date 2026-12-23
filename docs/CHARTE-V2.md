# Charte de la version 2 : « Carte + ciel »

La carte occupe tout l'écran. Les panneaux flottent dessus. Le ciel sert de fond aux chiffres et aux pages.
Fichiers : `v2.css`, `src/carte-rendu.js`, `src/ciel.js`, `icones.svg`, `icons/`, `fonts/hanken-grotesk.woff2`.

## Règles

- **Bleu** : ce qu'on peut toucher. **Magenta** : la route sur la carte, rien d'autre. **Vert, ambre, rouge** : les marges, au débriefing seulement, toujours avec une icône et un mot.
- En vol, aucune couleur ne dit si un choix est bon ou mauvais.
- Le ciel montre la pire information connue. Sans donnée récente, il reste neutre.
- Texte : 11 px minimum, contraste 4,5 au moins. Boutons : 44 px au moins.
- Pas de flou ni d'ombre recalculés pendant le mouvement.

## Ciel

`ciel({ minute, coucher_min, nuit_min, lever_min, meteo })` rend `{ moment, temps }`, à poser en `data-moment` et `data-temps` sur un élément `.ciel`.
`meteo` = `{ plafond_ft, visi_m, orage, pluie }`, ce que le pilote sait, ou `null`. `plafond_ft: null` veut dire « pas de plafond ».

## Carte

```js
import { creerFond, creerMasse, dessinerCarte } from './carte-rendu.js';
const fond = creerFond(monde, theme, (x, y) => solA(monde, { x, y })); // une fois par mission et par thème
const sprites = (monde.masses ?? []).map((m) => creerMasse(m, theme)); // une fois aussi
dessinerCarte(ctx, { x, y, echelle, largeur, hauteur }, {             // à chaque image
  monde, fond, theme, trajet, route, cible, avion: { x, y, cap, hauteur_ft }, visi_m, couvert, soir, nuit,
  masses: sprites.map((sprite, i) => ({ sprite, ...masseA(monde.masses[i], t) })),
});
```

- `theme` : `'clair'` ou `'sombre'`. `echelle` : pixels par NM. Le nord est en haut.
- Passer l'altitude du moteur (`solA`) : la couleur du relief dit alors la même chose que le calcul.
- Le canvas suit `devicePixelRatio` ; appliquer `ctx.setTransform` avant d'appeler `dessinerCarte`.
- Attendre `document.fonts.ready` avant la première image.
- Le cercle en pointillé montre la visibilité. Le bord irrégulier des nuages est décoratif : le rayon reste celui du moteur.
- La carte montre les nuages reçus dans `masses`. Pilotage décide lesquels le pilote peut voir.

## Écrans

- Page : `<div class="fond ciel">` fixe derrière, puis `<main class="page">` avec un `.entete`, puis les `.bloc`.
- Vol : `.vol` contient `.carte > canvas`, les `.terrain` (boutons transparents posés sur la carte), puis les `.panneau`.
- Chiffres : `.panneau.ciel.chiffres`, avec l'unité dans `<small>`. Trois grands (`.chiffre-fort`), trois petits.
- Icônes : `<svg aria-hidden="true"><use href="icones.svg#i-nom"/></svg>`.
- Facteurs d'une mission : `<ul class="facteurs"><li>icône + mot</li></ul>`. Une seule teinte pour tous : la pastille informe, elle ne juge pas.
- Facteurs du vol libre : `<div class="cases"><label><input type="checkbox">icône<span>mot</span></label></div>`.
- Icônes des facteurs : `i-vent`, `i-carburant`, `i-plafond`, `i-visibilite`, `i-orage`, `i-brouillard`, `i-nuit`, `i-panne`, `i-passagers`, `i-fatigue`, `i-piste`, `i-orientation`.
- Sur la carte, les noms de terrains passent avant les villes et les sommets, qui se décalent ou s'effacent.

## Dossier de vol

`dossier.css` habille tout le dossier. Elle se charge à son ouverture, après `v2.css`, et doit être dans la liste `SITE` de `outils/publier.js`.

`src/vol/planches.js` rend du HTML prêt à poser dans un `.bloc`. Les couleurs suivent le thème toutes seules.

- `planTerrain(terrain)` : piste orientée selon `piste.qfu`, à la même échelle pour tous les terrains, seuils, balisage si `eclaire`, circuit si `circuit.cote`. Le côté vaut pour les deux sens : « gauche » donne donc un circuit de chaque côté de la piste. Le circuit n'est pas à l'échelle. Un NOTAM n'apparaît jamais sur le plan : c'est au pilote de le lire.
- `carteTemps(mission, t)` : zones de `prevision.couches`, route et vent de `prevision.vent`. Elle ne lit ni les masses ni le vent réels. Le tableau dessous garde les codes bruts, à décoder par l'écran.
- `heuresCartes(mission)` : les heures qui ont une carte. Toutes les couches d'un même `t_min` forment une carte complète, qui remplace la précédente. Une zone qui dure doit être répétée à chaque heure.
- `prevision.couches` absent : pas de carte (`''`). Liste vide : « Aucune couche de nuages prévue ».
