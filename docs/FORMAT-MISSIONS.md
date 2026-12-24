# Missions et moteur du vol continu

Une mission est un fichier `missions/<id>.json`. Exemple complet : `missions/vent-de-face.json`. Contrôle : `npm test` vérifie la forme, puis joue chaque mission sans intervenir et avec des déroutements vers chaque terrain.

Unités : NM, ft, kt, minutes, litres, degrés vrais. Origine en bas à gauche, y vers le nord. Les minutes (`t_min`) comptent depuis `heure`, qui est en UTC. Tout est fictif.

## Mission

| Champ | Contenu |
|---|---|
| `format` | `1` |
| `id`, `titre`, `theme`, `resume`, `briefing` | textes ; `id` est le nom du fichier |
| `depart`, `destination` | ids de terrains |
| `heure`, `jour`, `mois` | `"10:00"` ; `jour` (15) et `mois` (1) facultatifs, pour METAR, TAF et NOTAM ; l'année est 2026 : le jour de la semaine compte pour les créneaux des NOTAM |
| `altitude_ft` | facultatif : altitude de croisière prise au départ (sinon terrain + 2 000 ft, arrondi à 500) |
| `avion` | `{ nom, fictif: true, tas_kt, conso_l_h, montee_ft_min }` ; facultatif : `piste_min_m` (500), `alt_max_ft` (9 500), `travers_max_kt` (vent de travers maximum à l'atterrissage, rafales comprises ; `piste.qfu` devient obligatoire), `arriere_max_kt` (10 : vent arrière maximum à l'atterrissage, rafales comprises, sur une piste choisie par le pilote ; au-delà, l'avion remet les gaz) |
| `facteurs` | facultatif : `vent`, `carburant`, `plafond`, `visibilite`, `orage`, `brouillard`, `nuit`, `panne`, `passagers`, `fatigue`, `piste`, `orientation` |
| `carburant` | `{ defaut_l, max_l, reserve_min }` |
| `prevision` | ce que le pilote sait : `{ texte, vent: [{ t_min, dir, kt }], ciel: { plafond_ft, visi_m } }` |
| `monde` | ce qui se passe vraiment (voir plus bas) |
| `evenements`, `lecons`, `sources` | voir plus bas ; `sources` comme dans les scénarios |

`plafond_ft: null` veut dire « pas de plafond ».

### Dossier de vol (tout est facultatif)

| Champ | Contenu |
|---|---|
| `region` | indicatif inventé de la région d'information de vol, `X` et 3 lettres ; `XFIR` par défaut |
| `prevision.couches` | carte de temps significatif : `[{ t_min, zone: [[x, y]], base_ft, sommet_ft, quantite, temps }]`, en **altitudes** ; `quantite` : `FEW`, `SCT`, `BKN`, `OVC` ; `temps` facultatif. C'est la prévision, jamais le vrai monde |
| `notams` | `[{ id: 'A0123/26', code_q: 'QMRLC', portee: 'A' \| 'E' \| 'W' \| 'AE' \| 'AW', lieu, de_min, a_min, creneaux, texte, decode, bas, haut, x, y, rayon_nm }]` ; `lieu` : id de terrain ou `region` ; `a_min: null` : permanent ; `creneaux` (`0700-1200`, `SAT SUN 0800-1800`, `MON-FRI 0600-1800`, en UTC), `bas` et `haut` (ft), `x`, `y` et `rayon_nm` facultatifs, mais la position est obligatoire pour la région |
| `points` | points tournants possibles : `[{ id, nom, x, y }]`, `id` différent de ceux des terrains |
| `charge` | `{ max_kg, passagers: [{ nom, kg }], bagages_kg, bagages_max_kg }` ; demande `avion.masse_vide_kg` et `avion.masse_max_kg` ; `max_kg` : passagers et bagages ensemble, pilote compris dans `passagers` |
| `carburant.densite_kg_l` | 0,72 par défaut : hypothèse de l'avion fictif |

## Monde

| Champ | Contenu |
|---|---|
| `largeur_nm`, `hauteur_nm`, `sol_ft` | taille de la carte ; altitude générale du sol, 0 par défaut |
| `terrains` | `{ id, nom, x, y, alt_ft, piste: { long_m, revetement, qfu }, services: ['carburant'], eclaire, observations, taf }` ; facultatif : `code` (`X` et 3 lettres, jamais un indicatif réel), `circuit: { cote: 'gauche' \| 'droite', hauteur_ft }`, `consignes: ['…']` |
| `relief` | `{ x, y, rayon_nm, sommet_ft }` : collines arrondies |
| `reperes` | `{ type: 'riviere' \| 'cote' \| 'route' \| 'ville', nom, points: [[x, y]] }`, pour le dessin |
| `vent` | `[{ t_min, dir, kt }]` : passe **progressivement** d'une valeur à la suivante ; le même partout, donné à 2 500 ft |
| `ciel` | temps général : `{ plafond_ft, visi_m }` ; `plafond_ft` est l'**altitude** de la base des nuages |
| `masses` | `{ type: 'plafond' \| 'visi' \| 'orage' \| 'brouillard', x, y, rayon_nm, dx, dy, debut_min, fin_min, plafond_ft, visi_m }` ; `x`, `y` à t = 0, même si la masse apparaît plus tard ; `dx`, `dy` en NM/h ; `id` facultatif ; `sommet_ft` facultatif, altitude du haut de la couche : au-dessus, on n'est plus dans les nuages ni dans la brume, mais le sol est caché, et la météo au sol reste celle qui compte pour se poser ; plein effet dans les 60 % du centre, apparition et disparition en 10 min |
| `givrage` | facultatif : `[{ de_min, a_min }]`, périodes où le carburateur givre |
| `coucher_min`, `nuit_min` | les deux, ou aucun |

**Observations** : `[{ t_min, vent: { dir, kt, raf_kt }, visi_m, plafond_ft, temps }]`, dans l'ordre. `plafond_ft` est ici une **hauteur** au-dessus du terrain, comme dans un METAR. `temps` facultatif : `RA`, `BR`, `FG`, `TS`… Le pilote reçoit la dernière émise. Sans observation, le terrain ne répond pas.
**TAF** : `[{ de_min, a_min, vent, visi_m, plafond_ft, temps }]`, périodes qui se suivent. Dans les deux, facultatif : `temp_c` et `rosee_c` (ensemble), `qnh` (hPa), `couches: [{ quantite, base_ft }]` en hauteurs, de bas en haut. `plafond_ft` reste la valeur du moteur : la première couche `BKN` ou `OVC` doit être à cette hauteur. `FG` demande moins de 1 000 m de visibilité, `BR` de 1 000 à 5 000 m. Le METAR et le TAF bruts en sont tirés (`src/vol/bulletin.js`).

### Effets des NOTAM

Le moteur applique ces codes pendant leur période et leurs créneaux (`src/vol/notam.js`) : `QMRLC` et `QFALC` ferment le terrain, `QFUAU` empêche le plein, `QLEAS` coupe le balisage de nuit. Les autres se lisent seulement. En vol, aucun message ne rappelle un NOTAM : c'est au pilote de s'en souvenir. `notam(mission, n)` (`src/vol/notam-brut.js`) donne `{ id, brut, groupes: [{ groupe, sens }] }`. La position de la ligne Q compte depuis 0° N, 0° E, en pleine mer : la carte est fictive.

### Lire les bulletins

- `bulletins(mission, t)` (`src/vol/bulletin.js`) : dernier METAR et TAF de chaque terrain à la minute `t`, bruts. Donne-lui le retard choisi avant le départ : `[{ id, nom, code, obs, metar, taf }]`.
- `decoder(message, { XABC: 'Sableval' })` (`src/vol/decoder.js`, à charger avec `import()` au premier « Décoder ») : `{ groupes: [{ groupe, sens }], periodes }`. Il ne lit que le message.
- Comme en vrai : direction du vent à 10° près, visibilité arrondie vers le bas, nuages au-dessus de 5 000 ft non donnés, `CAVOK` quand les conditions sont réunies.

## Événements

`{ id, quand: [[variable, opérateur, valeur]], type, texte, effet, pause }`. Toutes les conditions doivent être vraies ; un événement n'arrive qu'une fois.

- Variables : `t`, `x`, `y`, `carburant_l`, `autonomie_min`, `alt_ft`, `hauteur_ft`, `plafond_ft`, `visi_m`, `nuit` (0 à 1), `phase`, `cible`, `en_vol`, `au_sol`, `distance:<terrain>`, `fait:<id d'événement>`.
- Effets : `{ fermer: '<terrain>' }`, `{ ouvrir: '<terrain>' }`, `{ panne: 'radio' }` (plus d'observations), `{ panne: 'electrique' }` (plus de radio ni d'urgence déclarée ; les feux perdus n'ont pas d'effet calculé, dis-le dans le texte), `{ panne: 'position' }` (l'écran cache l'avion), `{ conso_facteur: 1.2 }`, `{ carburant_l: -5 }`, `{ annoncer: '<id de masse>' }` (la masse se voit alors sur la carte).
- `pause: false` pour un message anodin.

## Moteur (`src/vol/moteur.js`)

```js
let e = demarrer(mission);                       // au sol, au départ
e = agir(e, mission, { type: 'partir', carburant_l: 62 });
e = avancer(e, mission, 30);                     // 30 secondes de vol ; s'arrête plus tôt si un message a pause: true
estimer(e);                                      // ce que l'écran affiche
actionsPossibles(e, mission);                    // noms des actions
rejouer(mission, e.journal, e.s);                // retrouve l'état : la sauvegarde est { mission, journal, s, limites }
```

`avancer` prend des **secondes entières** : l'écran garde le reste d'une image à l'autre. Mêmes actions aux mêmes secondes, même vol.

| Action | Quand | Paramètres |
|---|---|---|
| `radio` | en vol ou au sol | `a` (terrain ou `info`), `objet` : `observation`, `piste`, `position`, `difficulte` ou `urgence` ; pour les deux derniers, `nature` (`meteo`, `carburant`, `moteur`, `electrique`, `perdu`) et `intentions` (`cible`, `cap`, `demi_tour`, `campagne`). Radio en panne ou terrain sans observation : aucune réponse, rien ne change. Les phrases : `echange(mission, etat, message)` dans `src/vol/radio.js` |
| `aller` vers un point | en vol | `x`, `y` : l'avion y passe, puis reprend sa cible ; sans cible, il y tourne |
| `pointer` | à moins de 3 NM d'un `points[]` pas encore noté | |
| `piste` | en approche | `qfu`. Le vent arrière allonge alors l'atterrissage de 20 % par 6 kt. Sans choix, il ne compte pas |
| `remise_de_gaz` | en approche | |
| `verifier` | en vol | sans effet, sert au débriefing |
| `partir` | au sol | `carburant_l` (premier départ seulement), `vers` (destination par défaut) ; facultatifs : `via` (un `points[].id` : l'avion y passe d'abord), `alt_ft`, `degagement`, `passagers` (rangs, le pilote est 0), `bagages_kg`, `notes` (numéros de NOTAM). Refusé si la piste est fermée, ou si la masse ou la charge dépasse. `degagement` et `notes` ne changent pas le vol : ils servent au débriefing |
| `patienter` | au sol | `minutes` |
| `ravitailler` | au sol, si carburant | `carburant_l` (plein par défaut) ; prend 20 min |
| `renoncer` | au sol | reste au sol, ou s'arrête là après un déroutement |
| `aller` | en vol | `terrain` : tient la route malgré le vent, puis se pose seul |
| `demi_tour`, `attendre`, `reprendre` | en vol | |
| `cap` | en vol | `cap` : le vent fait dériver |
| `altitude` | en vol | `alt_ft` |
| `puissance` | en vol | `economique`, `croisiere`, `rapide` |
| `rechauffage` | en vol | met ou coupe le réchauffage du carburateur |
| `observer` | sauf panne radio ou électrique | `terrain` |
| `urgence` | en vol | circuit de 3 min au lieu de 5 |
| `se_poser` | à 2 NM d'un terrain | |
| `campagne` | en vol | se pose hors terrain |

État utile à l'écran : `s`, `t` (min), `x`, `y`, `cap`, `alt_ft`, `alt_cible_ft`, `hauteur_ft`, `carburant_l`, `phase` (`sol`, `vol`, `attente`, `approche`, `campagne`, `fini`), `au_sol`, `cible`, `puissance`, `urgence`, `pannes`, `nuit`, `observations`, `messages`, `fin`. **Ne pas afficher** `meteo`, `vsol_kt` ni `autonomie_min` en vol : ce sont les vraies valeurs. Utiliser `estimer()` : `{ plafond_ft: { min, max } | null, visi_m: { min, max }, vsol_kt | null, autonomie_min }`.

Message : `{ s, type: 'action' | 'refus' | 'info' | 'alerte' | 'danger' | 'passager'…, code, texte, pause }`. Chaque action en produit un.
Fin : `{ code, issue: 'bonne' | 'mitigee' | 'mauvaise', s, terrain }` ; codes : `arrivee`, `deroute`, `reste_au_sol`, `campagne`, `panne_seche`, `panne_moteur`, `relief`, `perte_de_controle`, `orage`, `sortie_de_piste`.

## Débriefing (`src/vol/analyse.js`)

`analyser(mission, journal, s, limites)` renvoie :
- `fin` (résultat) et `marge` (`conservee`, `reduite`, `perdue` : qualité des décisions, sur ce que le pilote pouvait savoir) ; `chance` si le vol finit bien malgré une marge perdue ;
- `terrains[]` : `reel` et `su`, chacun `{ s, motif, encore }`. `s` est la dernière minute où l'on pouvait s'y poser avec la réserve, `null` si jamais ; `motif` dit pourquoi ensuite (`carburant`, `plafond`, `visibilite`, `orage`, `nuit`, `ferme`, `vent`, `piste`) ; `encore` si c'était possible jusqu'au bout ; `notam` : numéro du NOTAM qui fermait ce terrain pendant le vol, ou `null` ;
- `moment_cle` : `{ s, alternative: { terrain, pose_s, autonomie_min } }`, ou `null` ; l'alternative est un terrain que le pilote croyait possible et où il se serait vraiment posé ;
- `carburant` : `{ reserve_s, mayday_s }`, minute où l'autonomie est passée sous la réserve, et MAYDAY CARBURANT ; `terrains[].notams` : `[{ id, effet }]` en vigueur pendant le vol ;
- `cause` : `{ debut_s, alerte_s, descente` (relief : faux si le vol était en palier)`, alternative, derniere_s }` après un accident (nuages, orage, relief, givre), sinon `null` : début du danger, premier signe visible, terrain encore possible à ce moment (ou `null`), dernière minute où se dérouter suffisait ;
- `points[]` : une ligne par minute de vol, pour le trajet et les courbes ;
- `options[]` : terrains possibles à chaque minute ; `limites[]` ; `urgence: { declaree_s, utile_s }` ; `messages[]`.

La marge est réduite dès 5 minutes avec un seul terrain possible, perdue dès qu'il n'en reste aucun, en cas d'accident ou d'arrivée sous la réserve.

Avant le départ (`src/vol/preparation.js`, chargé avec Préparer) : `choixDe(mission)` donne les choix par défaut, `naviguer(mission, choix)` le journal, `prevoir(mission, choix)` la durée et le reste, `masse(mission, choix)` le bilan, `dossierDe(mission, choix)` tout ce qu'affiche `dossier.js`, `actionPartir(mission, choix)` l'action. La masse limite le départ et le plein, elle ne change pas les performances. Sans passager à bord, les événements `passager` ne se produisent pas. En vol, sans jugement : `versTerrain(mission, etat, id)` donne `nm`, `route`, `min` et `autonomie_min` estimés par le pilote.

## Hypothèses du modèle (à reprendre dans l'aide)

- Départ : 3 min. Circuit et atterrissage : 5 min, 3 min si l'urgence est déclarée. Plein : 20 min. Virage : 3° par seconde.
- Économique : 85 % de la vitesse et 75 % de la consommation. Rapide : 110 % et 130 %. La montée ne change ni l'une ni l'autre.
- Dans un nuage, perte de contrôle après 3 min. Dans un orage, après 2 min.
- On ne se pose pas sous 1 500 m de visibilité ou 500 ft de plafond : l'avion remet les gaz.
- Vent de travers : dernière observation du terrain, sinon le vent de la mission au sol. Au-delà de la limite de l'avion, il remet les gaz.
- Givrage : sans réchauffage, la vitesse baisse jusqu'à 25 %, puis le moteur s'arrête au bout de 12 min. Le réchauffage dégivre en 3 min et consomme 10 % de plus.
- En campagne, l'issue dépend de la pente, de la nuit, de la visibilité et, en panne, de la hauteur.
- Le vent vaut 70 % à 500 ft, 100 % à 2 500 ft et 120 % à 6 500 ft : l'altitude change la vitesse sol.
- Le pilote mesure sa vitesse sol sur 5 min et voit la météo à 5 NM.

## Avion et imprévus

`src/vol/variantes.js` : l'action `partir` accepte `avion` (`leger`, `voyage` ; absent : celui de la mission), `imprevus` (1 ou 2 graves et autant de petits) et `graine` (entier tiré au départ). `missionJouee(mission, journal)` rend la mission avec cet avion et ces événements : même journal, même vol. Un problème déjà prévu par la mission n'est pas tiré une seconde fois.
