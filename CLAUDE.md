# Décisions en vol : règles communes

Site statique, JS sans framework ni étape de build, pour s'entraîner à décider en VFR. Périmètre : `docs/PERIMETRE-V1.md`. Sources : `docs/SOURCES.md`.

| Équipe | À elle | Ne fait pas |
|---|---|---|
| Pilotage | périmètre, `scenarios/*.json` (contenu), `docs/SOURCES.md`, `CLAUDE.md`, ordre des fusions, échanges avec Cyprien | pas de moteur ni de style |
| Technique | moteur, format et validateur, stockage, hors ligne, tests, CI, publication | pas de textes ni de couleurs |
| Expérience utilisateur | parcours, structure des écrans (`index.html`), textes d'interface, accessibilité | pas de calcul ni de style |
| Graphisme | `style.css`, thème clair/sombre, icônes, illustrations | pas de textes ni de logique |
| Audit (plus tard) | vérifie tout, ouvre des issues | ne modifie jamais le code |

- Français simple, dans l'interface comme dans les réponses.
- Une branche et une petite PR par sujet, `<équipe>/<sujet>`. Tests passés avant l'envoi. Personne ne fusionne sa propre PR ; la fusion attend le oui de Cyprien.
- UX fixe les noms de classes et d'identifiants HTML ; Graphisme s'appuie dessus.
- Jamais de donnée aéronautique inventée, jamais de secret dans le dépôt.
- Économie de tokens : lectures ciblées, pas de sous-agents, un message entre fils seulement si ça débloque quelqu'un.
- Chaque PR dit ce qui a été vérifié. Personne ne pousse directement sur `main` après le commit initial.
- Commit : `git -c user.email=322521137+cyprien64@users.noreply.github.com -c user.name=cyprien64 commit`. N'envoie pas l'e-mail de Cyprien à un service extérieur.
- Tests : `npm test`. Il joue tous les parcours de chaque scénario et refuse une source « à vérifier ».
