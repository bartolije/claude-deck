# Changelog

## 0.6.0

- `config.json` mal écrit (une virgule en trop…) : tes réglages ne sont plus remplacés par ceux par défaut, l'appli te prévient et garde les précédents. Un fichier modifié à la main est relu avec tous les éditeurs.
- Mises à jour : la nouvelle version est revérifiée juste avant d'être installée ; abîmée, elle est jetée et l'ancienne reste en place.
- Reprendre une session déjà ouverte l'affiche au lieu de la lancer une deuxième fois.
- Liens `claude-deck://new` : le dossier et le prompt sont montrés, et l'ouverture confirmée.
- Le raccourci global et le compteur masqué de la barre des menus sont bien appliqués au démarrage.
- Si l'affichage plante, il se recharge et les sessions continuent ; après un arrêt brutal, elles sont proposées en reprise.
- « Rapatrier » revérifie que la session est au repos après ta confirmation.
- « Nouvelle demande » : le prompt ne reste plus dans le terminal une fois Claude terminé, et les motifs `\S`, `\D`… des règles sont respectés.
- Moins de processeur utilisé en continu.
- Electron 45, mode renforcé de macOS et contrôle d'intégrité de l'appli.

## 0.5.0

- **Nouvelle demande** (`⌘N`) : le prompt choisit le modèle et l'effort (règles `routes` de `config.json`, corrigeables avant de lancer).
- Liens `claude-deck://` pour ouvrir Claude Deck depuis une autre appli : `claude-deck://resume?session=<id>` reprend une conversation, `claude-deck://new?cwd=<dossier>&q=<prompt>` ouvre une nouvelle session avec le prompt pré-rempli, jamais envoyé tout seul.

## 0.4.1

- Merge requests citées avec leur projet (`groupe/projet!8045`, « See merge request … ») cliquables depuis n'importe quel dossier, même hors d'un dépôt git : l'adresse GitLab vient du dépôt de la session ou du modèle de secours des réglages.
- Liste des projets Jira plus longue acceptée (une trentaine de préfixes était refusée).

## 0.4.0

- Tickets Jira (`PROJ-1234`) et merge requests (`!8045`, `!MR8045`, `MR!8045`) cliquables dans le terminal, d'un ⌘-clic comme les liens. Une merge request s'ouvre sur le dépôt git du dossier de la session (GitLab, ou la pull request sur GitHub), sans rien régler. Pour Jira : modèle d'URL avec `{key}` et préfixes des projets dans Réglages › Terminal › Liens.
- Plus d'erreur « An object could not be cloned » à chaque nouvelle session.
- Electron 44.10.1 (correctifs de sécurité).

## 0.3.2

- Jauge de contexte juste avec les modèles à 1 M de jetons (Opus 5.5, Fable 5.1…). Faute d'information récente de la barre d'état, la jauge supposait une fenêtre de 200 000 jetons : la plupart des sessions affichaient 100 % alors qu'elles en étaient à 15-50 %. La taille de fenêtre transmise par Claude Code est maintenant retenue pour chaque session et chaque modèle.

## 0.3.1

- Un seul clic suffit pour passer d'une conversation à l'autre. Quand une session tournait, la liste était redessinée jusqu'à une fois par seconde, et le clic se perdait si le rafraîchissement tombait entre l'appui et le relâchement. Même correction pour les compteurs, le forfait, les bandeaux et l'en-tête de la session.

## 0.3.0

- Réglages dans l'appli (⌘,), enregistrés aussitôt : démarrage avec la session, compteur de la barre des menus, badge du Dock, notifications avec ou sans son, mises à jour, commandes de session, police et affichage du terminal.
- Raccourcis modifiables (clic puis la combinaison, doublons signalés) et raccourci global pour afficher Claude Deck depuis n'importe quelle appli.
- Onglet Autorisations : état des accès macOS (dossiers protégés, accès complet au disque, micro, contrôle de Terminal, notifications), demandes en un clic et ouverture de la bonne page des Réglages système.

## 0.2.0

- Jauge de contexte sur chaque session : part de la fenêtre utilisée (orange dès 70 %, rouge dès 90 %), dans la liste et l'en-tête.
- Ce que Claude fait en ce moment sous chaque session en cours (« Bash · npm test », « Edit · main.js »), avec la durée et le nombre d'actions du tour.
- Branche git de la session.
- Forfait Claude en bas de la barre latérale : session de 5 h et semaine, comme /usage, avec l'heure de remise à zéro.
- Barre d'état « pont » (à activer) : pourcentages en direct après chaque réponse de Claude, et ligne « Contexte · Session · Semaine » dans tes terminaux.
- Vue Statistiques (⇧⌘U) : rythme de consommation, historique des pourcentages, activité sur 30 jours, répartition par dossier.
- Signature avec une identité stable : macOS garde les autorisations de l'appli d'une mise à jour à l'autre (après une dernière demande avec cette version), et les mises à jour doivent porter cette même signature.

## 0.1.2

- Un clic sur une session « terminée » la marque comme lue, y compris pour les sessions qui tournent dans Terminal (plus besoin de « Marquer comme lue »).
- Une session affichée à l'écran au moment où elle termine est directement considérée comme lue.

## 0.1.1

- Plus de demande d'accès au trousseau au lancement : l'option de chiffrement des cookies est retirée (l'appli n'en utilise aucun, et la demande serait revenue après chaque mise à jour).
- La copie de travail produite par `npm run package` n'apparaît plus dans Spotlight ni le Launchpad, pour ne pas lancer la mauvaise copie.

## 0.1.0

Première version publique.

- Toutes les sessions Claude Code de la machine dans une seule fenêtre, avec leur statut en couleur : en attente de toi, terminée, en cours, au repos, fermée.
- Terminaux intégrés (xterm.js + node-pty) qui lancent ta commande habituelle dans un zsh de login.
- Sessions lancées dans Terminal.app ou iTerm2 : affichage du bon onglet, ou rapatriement dans l'appli.
- Conversations passées : aperçu des échanges, reprise en un clic (ou en copie avec `--fork-session`).
- Recherche dans les titres, les prompts et les réponses de Claude ; archivage avec annulation.
- Notifications, badge du Dock et compteur dans la barre des menus.
- Défilement à la molette comme Terminal.app ; rendu classique de Claude en option (historique et barre de défilement).
- Mises à jour automatiques signées depuis les releases GitHub.
