# Comptes individuels — phase de test

Le Hub principal reste une démonstration locale. L’écran `beta/index.html` est séparé et n’effectue aucune connexion Firebase avant validation explicite d’une configuration de test. Le nom du projet doit contenir `test`, `dev`, `demo` ou `beta`. Les identifiants connus de production sont refusés, y compris dans une configuration mélangée. Ne jamais utiliser de données réelles dans cette étape.

## Droits côté serveur

| Espace | Emplacement | Autorisation |
|---|---|---|
| Famille | households/foyer-demo/tasks | Membre actif du foyer |
| Général | users/UID/tasks | Propriétaire du compte |
| Pro | users/UID/workTasks | Propriétaire ET profil workEnabled = true |

Les documents `users/UID` et `households/foyer-demo/members/UID` sont attribués par un administrateur. Aucun client ne peut les créer, les modifier, les supprimer ou les énumérer. Seule la lecture de son propre profil/membership est autorisée. Le profil de Papa doit recevoir `workEnabled: true`, celui de Maman `false`. Le nom affiché n’accorde aucun droit.

La page écoute les droits en temps réel. À leur révocation, elle ferme l’espace concerné. Elle efface l’affichage à la déconnexion et ignore les retours tardifs d’une ancienne session. Le cache Firestore reste en mémoire ; les résultats en cache ne sont pas présentés avant validation du serveur. Une connexion réseau est requise dans cette bêta. La session d’authentification est limitée à l’onglet, aucun mot de passe n’est conservé par le code.

## Activation sur le projet séparé

1. Créer un nouveau projet Firebase de test, sans sélectionner `courses-famille-b9169` et sans activer de facturation.
2. Créer une application Web et une base Firestore compatible avec ces règles. Configurer la connexion e-mail/mot de passe. `firebase.test.json` est une préparation ; il ne sélectionne aucun projet et n’a pas été déployé.
3. Exécuter les tests dans l’émulateur puis déployer les règles uniquement sur le projet de test explicitement identifié.
4. Créer deux comptes fictifs dans Authentication. Attribuer les profils et appartenances au foyer depuis un accès administrateur de confiance.
5. Configurer la page bêta avec les paramètres Web publics du projet de test et `foyer-demo`. Tester sur deux navigateurs ou téléphones distincts.
6. Vérifier ajout/validation partagés, isolement Général, refus de lecture/écriture Pro par Maman et révocation des droits. La réussite de tests locaux ne prouve pas que les règles ont été correctement déployées en ligne.

## Vérifications

- Validation locale : `node --test --test-isolation=none tests/beta-model.test.mjs` — 4 tests réussis le 28 novembre 2026.
- Formulaire de configuration : refus de l’identifiant de production vérifié dans le navigateur, sans chargement Firebase ; aucun débordement à 390 px.
- Règles : 21 scénarios réussis dans l'émulateur le 28 novembre 2026, dont synchronisation entre comptes, interdictions croisées, révocation, profils et catégories. Les 4 tests de validation ont également réussi dans [GitHub Actions](https://github.com/jeremyesposito05-alt/courses-famille/actions/runs/46192531682), sur le commit `c2b2990`.
- La synchronisation entre deux iPhone et l’authentification distante ne sont pas encore validées.

L'écran de configuration est publié dans l'aperçu privé indépendant : [ouvrir la bêta](https://courses-famille-apercu-20261127.cabs-9998.chatgpt.site/beta/). Le projet Firebase de test reste à créer après connexion Google ; aucun compte distant n'est encore activé.

Références de conception : [persistance de session Firebase](https://firebase.google.com/docs/auth/web/auth-state-persistence) et [tests des règles dans l’émulateur](https://firebase.google.com/docs/firestore/security/test-rules-emulator).
