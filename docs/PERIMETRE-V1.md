# Simulateur de décisions en vol : périmètre de la v1

**But** : entraîner un pilote privé VFR à décider tôt (continuer, se dérouter, faire demi-tour, renoncer), puis à comprendre les conséquences.
**Dépôt** : `cyprien64/decisions-vol`. Rien ne va dans le dépôt Aéro Météo.
**Usage** : iPhone d'abord (Safari), puis Mac. Site statique, sans compte, sans serveur, utilisable hors ligne.

## Dans la v1
1. Accueil : liste des scénarios (thème, durée, difficulté, déjà fait ou non).
2. Partie : situation, observations, heure et autonomie visibles, 2 à 4 choix par étape. Pas de retour en arrière pendant la partie.
3. Après chaque choix : la suite de l'histoire, sans dire tout de suite si c'était « bon ».
4. Débriefing : chemin suivi, jugement et explication de chaque choix, meilleure alternative, sources cliquables, bouton Rejouer.
5. Progression gardée sur l'appareil (localStorage).
6. Cinq scénarios : plafond qui baisse, vent de face et carburant, terrain fermé, nuit qui approche, pression des passagers.

## Hors v1
Compte en ligne, carte réelle, météo réelle, éditeur de scénarios, chronomètre, performances D112/R3000 (aucun manuel fourni).

## Règles de contenu
- Terrains, avion et météo **fictifs**, et annoncés comme tels. Aucun code OACI, fréquence ou performance réels.
- Toute règle citée a une source officielle (SERA, Part-NCO, AIP/SIA, BEA) relue par Pilotage. Sinon : « à vérifier », et le scénario ne sort pas avec.
- Distinguer **la règle** (sourcée) et **le conseil** (jugement pédagogique, affiché comme tel).
- Un choix légal peut être risqué : le jugement porte sur les marges, pas seulement sur la légalité.
- Mention visible : entraînement, ne remplace ni l'instructeur ni les documents officiels.

## Terminé quand
Les 5 scénarios se jouent jusqu'au bout par tous les chemins, le validateur passe, aucun défilement horizontal à 375 px, contraste AA, zéro erreur console, fonctionnement hors ligne vérifié, relecture par l'Audit.
