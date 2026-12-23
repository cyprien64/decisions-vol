# Architecture

Site statique en modules JavaScript, sans framework, sans dépendance et sans étape de compilation. Tests : `npm test` (Node seul).

| Fichier | Rôle |
|---|---|
| `src/moteur.js` | règles du jeu, fonctions pures |
| `src/partie.js` | partie en cours, infos ouvertes, reprise, débriefing : c'est lui que l'écran utilise |
| `src/dessins.js` | `ico`, `vuePoste`, `carte` et `echapper` ; les dessins viennent de Graphisme |
| `src/ecrans.js` | écrans : données en entrée, HTML en sortie (UX) |
| `src/app.js` | navigation, sauvegarde, événements |
| `src/valider.js` | contrôle des scénarios (tests seulement, jamais chargé par la page) |
| `src/stockage.js` | progression dans `localStorage` |
| `sw.js` | hors ligne ; ne supprime que les caches `decisions-vol-` car l'origine est partagée avec d'autres sites |
| `outils/publier.js` | prépare `_site` et la liste des fichiers hors ligne |
| `tests/navigateur.mjs` | joue chaque vol dans Chromium et WebKit |
| `tests/verifier.js` | contrôle des scénarios publiés et du poids (60 Ko compressés au plus) |

## Utiliser une partie

```js
let p = nouvelle(scenario, { plafond_ft: 2000 });   // limites choisies au briefing
const v = ecranVol(scenario, p);   // étape, heure, autonomie, alertes, choix, fini, infos_ouvertes, meteo_avant, trajet
p = consulter(p, 0);               // ouvre la première info
p = decider(p, idChoix);
const d = debriefing(scenario, p); // arrivee, decisions, moment_cle, marge, chance, limites
p = rejouerDepuis(p, 1);           // garde la décision 0, rejoue à partir de la 1
```

- `p` se sauvegarde tel quel après chaque action ; `restaurer(scenario, p)` renvoie `null` si le scénario a changé.
- `ecranVol().choix` contient aussi la marge et le conseil : ne pas les afficher avant le débriefing.
- `decisions[i]` : `etape`, `heure`, `choix`, `alternatives` (choix à la meilleure marge possible à ce moment, liste vide si c'est le cas du choix fait), `infos_non_ouvertes`.
- `moment_cle` : numéro de la première décision à marge perdue, sinon à marge réduite, sinon `null`.
- `chance` : `true` quand le vol finit bien malgré une marge perdue.
- `limites[i]` : `franchie`, `valeur`, `decision` et `poursuit`.
- Les décisions sont numérotées à partir de 0.

## Version 2 : le vol continu

`index.html` et `v2.css` portent le simulateur ; `decisions.html` et `style.css` gardent les cinq histoires de la version 1.

| Fichier | Rôle |
|---|---|
| `src/vol/monde.js`, `moteur.js`, `analyse.js`, `bulletin.js` | règles du vol, débriefing, METAR et TAF ; fonctions pures (`docs/FORMAT-MISSIONS.md`) |
| `src/vol/app.js` | navigation (`#voler`, `#preparer/<id>`, `#vol`, `#debriefing/<n>`), boucle de temps, gestes, pause au verrouillage |
| `src/vol/ecrans.js` | HTML et textes, à partir de données (Expérience utilisateur) |
| `src/vol/carte.js` | cadrage, gestes, ce que le pilote voit ; le dessin est dans `src/carte-rendu.js` (Graphisme) |
| `src/vol/facteurs.js` | noms, pastilles et cases des facteurs |
| `src/vol/progression.js` | progression par facteur ; identifiant d'un vol libre, `libre:<carte>:<facteurs>:<force>:<sens>` : il suffit à refaire la mission |
| `src/vol/libre.js` | `creerVolLibre(carte, { depart, destination, heure, facteurs, force })` : mission fabriquée, sans hasard |
| `src/vol/carnet.js` | sauvegarde, clé `simulateur-decisions:v2` |
| `missions/index.json` | menu des missions |

`node outils/apercu.js` produit tout le site en un seul fichier, sans requête réseau. `node tests/jouer-v2.mjs` joue un vol complet dans un navigateur et prend une image de chaque écran ; les images de Safari sont jointes aux tests GitHub (`captures-safari`).
