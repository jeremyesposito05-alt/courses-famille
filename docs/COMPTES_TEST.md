# Comptes individuels — phase de test

État au 30 novembre 2026. Le projet indépendant `courses-famille-beta` est activé : formule gratuite Spark, connexion par e-mail et mot de passe, base Firestore Standard située à Zurich (`europe-west6`). Les règles de `firebase/firestore-beta.rules` sont publiées sur cette base de test.

[Ouvrir la bêta dans l’aperçu privé](https://courses-famille-apercu-20261127.cabs-9998.chatgpt.site/beta/).

Le Hub principal reste une démonstration locale. La page `beta/index.html` teste séparément les comptes et la synchronisation des priorités. Elle ne migre aucune donnée et ne connecte pas les modules historiques Courses, Repas, Budget ou Agenda. Le projet de production `courses-famille-b9169` reste inchangé.

## Se connecter et obtenir les accès

La configuration publique du projet de test est intégrée à `beta/config.js`. Il n’y a plus de paramètres Firebase à saisir. Le code valide la configuration avant de charger Firebase et exige exactement `courses-famille-beta` ; les identifiants connus de production sont refusés, y compris dans une configuration mélangée. Aucun identifiant d’administrateur ni mot de passe n’est intégré aux fichiers publiés.

1. Dans la bêta, choisir **Créer un compte**, puis saisir une adresse e-mail de test et un mot de passe personnel d’au moins huit caractères. Confirmer le mot de passe. Ne jamais transmettre ce mot de passe dans le chat.
2. Le compte donne accès à ses propres priorités **Général**. Le choix Papa / Maman dans le Hub ne constitue pas une connexion et ne confère aucun droit.
3. Un administrateur rattache ensuite le compte au foyer de test. Il accorde séparément l’espace **Pro** au compte de Papa autorisé.
4. Se connecter avec les comptes individuels sur les appareils concernés et vérifier le partage avec des priorités fictives.

Deux comptes fictifs provisoires ont servi aux vérifications distantes. Aucun compte réel de la famille n’est encore provisionné. L’inscription seule n’accorde ni l’accès au foyer ni l’espace Pro.

## Droits côté serveur

| Espace | Emplacement | Autorisation |
|---|---|---|
| Famille | `households/foyer-demo/tasks` | Membre actif du foyer |
| Général | `users/UID/tasks` | Propriétaire du compte |
| Pro | `users/UID/workTasks` | Propriétaire avec un profil `workEnabled: true` |

Depuis un accès administrateur de confiance au projet de test, créer pour chaque compte autorisé :

- `households/foyer-demo/members/UID`, avec `active` de type booléen à `true` pour rattacher le compte au foyer ;
- `users/UID`, avec `workEnabled` de type booléen à `true` uniquement pour le compte de Papa autorisé, et à `false` pour les autres comptes.

Les clients peuvent lire uniquement leur propre profil et leur propre document d’appartenance. Ils ne peuvent ni les créer, ni les modifier, ni les supprimer, ni les énumérer. Le nom affiché et l’adresse e-mail ne remplacent pas ces autorisations. Mettre `active` ou `workEnabled` à `false` retire le droit correspondant.

La page écoute les droits et ferme l’espace concerné en cas de révocation. Elle efface l’affichage à la déconnexion et ignore les retours tardifs d’une ancienne session. Le cache Firestore reste en mémoire et les résultats ne sont présentés qu’après validation du serveur. Une connexion réseau est requise. La session d’authentification est limitée à l’onglet ; le code ne conserve aucun mot de passe.

## Vérifications réalisées et limites

- **25 tests automatisés réussis** : 21 scénarios de règles dans l’émulateur et 4 tests du modèle, dans [GitHub Actions](https://github.com/jeremyesposito05-alt/courses-famille/actions/runs/46192531682), sur le commit `c2b2990`. Ils couvrent notamment les interdictions croisées, la révocation, les profils, les catégories et la validation de la configuration.
- **38 vérifications distantes réussies sur le projet de test**, dont 34 contrôles et 4 nettoyages : création, lecture, modification et suppression personnelles ; refus entre comptes ; accès Pro autorisé pour un compte et refusé pour l’autre ; partage familial dans les deux sens ; auteur initial protégé ; refus de l’auto-attribution des droits, des accès anonymes et de l’ancien schéma. Les tâches créées par ces essais ont été supprimées.
- Ces appels au serveur prouvent les accès réels avec les règles publiées. Ils ne prouvent pas, à eux seuls, la réception des changements en temps réel dans le navigateur.
- Navigateur : partage en direct entre deux sessions fictives, validation et réouverture répercutées sans actualisation, conservation après rechargement, espace Pro masqué pour le compte non autorisé et effacement à la déconnexion vérifiés. Formulaires et priorités sans débordement de page à 390 px ; aucune erreur JavaScript relevée. L'authentification des essais utilisait une fixture locale privée ; la création d'un compte depuis le formulaire et l'utilisation sur deux iPhone réels restent à valider.

Les prochaines étapes sont la création des comptes individuels de test, l’attribution administrative des droits, puis l’essai à deux appareils. La migration des données existantes, le fonctionnement hors ligne et l’assistant IA ne sont pas inclus dans cette activation.
