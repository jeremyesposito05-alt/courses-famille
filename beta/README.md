# Bêta des comptes et des priorités partagées

État au 30 novembre 2026. Cette page indépendante utilise exclusivement le projet `courses-famille-beta`. Firebase Authentication par e-mail et mot de passe est activé ; Firestore Standard est hébergé à Zurich (`europe-west6`), sur la formule gratuite Spark. Les règles de `firebase/firestore-beta.rules` sont publiées sur ce projet de test.

La procédure de connexion, les droits administratifs et les résultats détaillés sont dans [COMPTES_TEST.md](../docs/COMPTES_TEST.md). L’adresse de l’aperçu privé est [la page bêta](https://courses-famille-apercu-20261127.cabs-9998.chatgpt.site/beta/).

## Fonctionnement

- `config.js` contient les seuls paramètres Web publics du projet de test. Le chargement exige exactement `courses-famille-beta` après validation de la configuration. Aucun formulaire de configuration n’est nécessaire.
- L’utilisateur peut créer son compte ou se connecter avec son e-mail et son mot de passe. L’inscription ne crée ni profil de droits ni appartenance au foyer.
- **Général** utilise `users/{uid}/tasks` et reste privé au compte connecté.
- **Famille** utilise `households/foyer-demo/tasks` et exige un document `households/foyer-demo/members/{uid}` avec `active: true`.
- **Pro** utilise `users/{uid}/workTasks` et exige un profil `users/{uid}` avec `workEnabled: true`. Ce droit est réservé au compte de Papa autorisé.
- Seul un administrateur attribue les profils et appartenances. Le client ne peut pas s’octroyer des droits.
- Les priorités peuvent être ajoutées, filtrées, terminées, rouvertes et supprimées. Le code reçoit les changements par abonnements Firestore et masque les résultats non validés par le serveur.
- La session est limitée à l’onglet et le cache reste en mémoire. L’affichage privé est effacé à la déconnexion.

## Vérification

Les règles et le modèle ont passé **25 tests automatisés** dans [GitHub Actions](https://github.com/jeremyesposito05-alt/courses-famille/actions/runs/46192531682). Deux comptes fictifs ont ensuite passé **38 vérifications distantes**, dont 34 contrôles et 4 nettoyages, sur la base de test : partage familial, isolement personnel et Pro, protection des droits et refus des accès non autorisés.

Le partage en direct, les changements de statut entre deux sessions fictives, la conservation après rechargement, les droits visibles et la déconnexion sont vérifiés dans le navigateur. L'affichage à 390 px ne déborde pas et aucune erreur JavaScript n'a été relevée. Les sessions étaient authentifiées par une fixture locale privée. La création d'un compte depuis le formulaire et l'essai sur deux iPhone réels restent à réaliser.

## Périmètre

Le Hub reste une démonstration locale distincte. Cette bêta ne migre pas les anciennes données et ne synchronise pas les modules historiques Courses, Repas, Budget ou Agenda. Aucun compte réel de la famille n’est encore provisionné : chaque personne doit créer son compte de test, puis recevoir ses droits administratifs. Utiliser uniquement des priorités fictives à ce stade.

La production `courses-famille-b9169` reste inchangée. L’accès hors ligne, une éventuelle migration réversible et la connexion de l’assistant IA nécessiteront des étapes séparées.
