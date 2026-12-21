# Format des scénarios (version 1)

Un scénario est un fichier `scenarios/<id>.json`. `tests/exemple.js` en montre un complet et minimal.
Contrôle : `npm test`, ou `node tests/verifier.js --brouillon` tant que des sources sont « à vérifier ».

## Scénario

| Champ | Contenu |
|---|---|
| `format` | `1` |
| `id` | nom du fichier : minuscules, chiffres, tirets |
| `titre`, `resume`, `objectif`, `theme` | textes |
| `difficulte` | 1, 2 ou 3 |
| `duree_jeu_min` | temps de jeu estimé |
| `briefing` | `{ "texte", "limites": [limite, …] }`, 1 à 3 limites (voir plus bas) |
| `avion` | `{ "nom", "fictif": true, "conso_l_h" }` |
| `etat_initial` | `{ "heure": "14:05", "carburant_l": 60, "faits": { "prevenu": false } }` |
| `route.points` | au moins deux `{ "nom", "type", "position": [x, y] }` ; type : `depart`, `destination`, `deroutement`, `repere` |
| `sources` | `{ "<id>": { "titre", "url", "consulte": "AAAA-MM-JJ", "statut" } }` ; statut : `verifie` ou `a_verifier` (refusé en publication) |
| `alertes` | facultatif : `[{ "si", "texte", "sources" }]`, affichées tant que la condition est vraie |
| `depart` | id de la première étape |
| `etapes` | `{ "<id>": étape }` |

Les positions sont sur un schéma de 0 à 100 : x vers la droite, y vers le bas.

## Étape

| Champ | Contenu |
|---|---|
| `titre`, `texte`, `position` | obligatoires |
| `meteo` | facultatif : `{ "plafond_ft", "visibilite_m", "vent_kt" }`, chaque valeur facultative |
| `ambiance` | facultatif, pour le dessin : `{ "au_sol": true, "nuit": 0.4, "pluie": 0.5 }` ; nuit : 0,4 au coucher, 1 en pleine nuit |
| `observations` | facultatif : `[{ "type", "texte" }]` ; type : `visuel`, `instrument`, `radio`, `meteo`, `carte`, `passager` |
| `infos` | facultatif : `[{ "demande", "reponse" }]`, montrées si le joueur les demande, sans coût en temps |
| `bascules` | facultatif : `[{ "si", "vers" }]` ; à l'arrivée, la première condition vraie envoie vers une autre étape |
| `choix` **ou** `fin` | l'un des deux |

`fin` : `{ "issue": "bonne" | "mitigee" | "mauvaise", "lecons": ["…"] }`. L'issue est le résultat du vol, pas la qualité des décisions.

## Choix

| Champ | Contenu |
|---|---|
| `id`, `texte`, `vers` | obligatoires |
| `marge` | le jugement de la décision : `conservee`, `reduite`, `perdue` |
| `poursuit` | `true` si l'on continue vers la destination |
| `conseil` | l'explication pédagogique, affichée comme un conseil |
| `regles` | facultatif : `[{ "texte", "sources": ["<id>"] }]` ; une règle a toujours une source |
| `duree_min` | facultatif, 0 par défaut : avance l'heure et consomme le carburant |
| `conso_l_h` | facultatif : remplace la consommation pour ce choix (0 au sol) |
| `faits` | facultatif : `{ "prevenu": true }`, mémorise quelque chose |
| `si` | facultatif : le choix n'apparaît que si la condition est vraie |

## Limites personnelles

`{ "champ": "plafond_ft", "texte": "Je renonce à continuer si le plafond passe sous", "unite": "ft", "sens": "min", "valeurs": [1500, 2000, 3000] }`
Champs : `plafond_ft`, `visibilite_m`, `vent_kt`, `heure` (`"HH:MM"`, même jour, `unite` vide), `autonomie_min`. `sens` : `min` ou `max`.
L'heure et l'autonomie sont comparées à l'arrivée, la météo à la première décision qui franchit la limite.

## Conditions

`"si": [["carburant_l", "<", 20], ["prevenu", "=", true]]` : toutes doivent être vraies.
Variables : `heure` (`"HH:MM"`), `carburant_l`, `ecoule_min` et les `faits`. Opérateurs : `=`, `!=`, `<`, `<=`, `>`, `>=`.
Dans une condition, si le vol passe minuit, utilise `ecoule_min` : `heure` continue de compter au-delà de 24 h.

## Ce que le validateur refuse

Lien vers une étape ou une source inconnue, étape jamais atteinte, boucle sans fin, situation avec moins de deux choix ou seulement des choix à marge perdue, avion non fictif, code de terrain `LF..`, fréquence comme `123,450`, source « à vérifier » en publication. Il joue tous les parcours possibles.

`scenarios/index.json` liste les scénarios de l'accueil : `[{ "id", "titre", "resume", "theme", "difficulte", "duree_jeu_min" }]`.
