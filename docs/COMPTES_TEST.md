# Comptes individuels — phase de test

État au 4 décembre 2026. Le projet indépendant `courses-famille-beta` est activé : formule gratuite Spark, connexion par e-mail et mot de passe, base Firestore Standard située à Zurich (`europe-west6`). Les règles de `firebase/firestore-beta.rules`, incluant les catégories partagées, sont publiées sur cette base de test.

[Ouvrir la bêta dans l’aperçu privé](https://courses-famille-apercu-20261127.cabs-9998.chatgpt.site/beta/).

Le Hub principal reste une démonstration locale. La page `beta/index.html` teste séparément les comptes et la synchronisation des priorités. Elle ne migre aucune donnée et ne connecte pas les modules historiques Courses, Repas, Budget ou Agenda. Le projet de production `courses-famille-b9169` reste inchangé.

## Se connecter et obtenir les accès

La configuration publique du projet de test est intégrée à `beta/config.js`. Il n’y a plus de paramètres Firebase à saisir. Le code valide la configuration avant de charger Firebase et exige exactement `courses-famille-beta` ; les identifiants connus de production sont refusés, y compris dans une configuration mélangée. Aucun identifiant d’administrateur ni mot de passe n’est intégré aux fichiers publiés.

1. Dans la bêta, choisir **Créer un compte**, puis saisir une adresse e-mail de test et un mot de passe personnel d’au moins huit caractères. Confirmer le mot de passe. Ne jamais transmettre ce mot de passe dans le chat.
2. Le compte donne accès à ses propres priorités **Général**. Le choix Papa / Maman dans le Hub ne constitue pas une connexion et ne confère aucun droit.
3. Un administrateur rattache ensuite le compte au foyer de test. Il accorde séparément l’espace **Pro** au compte de Papa autorisé.
4. Se connecter avec les comptes individuels sur les appareils concernés et vérifier le partage avec des priorités fictives.

Deux comptes fictifs provisoires ont servi aux vérifications distantes. Un premier compte familial a été créé par son propriétaire et autorisé pour le foyer de test et l'espace Pro. Le second compte familial reste à créer et à rattacher. L'inscription seule n'accorde ni l'accès au foyer ni l'espace Pro.

## Catégories partagées

Dans **Mes priorités de test → Options des catégories**, chaque membre actif du foyer peut créer une catégorie, renommer une catégorie existante et changer sa couleur. Les catégories initiales sont Famille, Factures, Lana, Logan, Maman et Papa.

Pour regrouper deux catégories, choisir **Modifier**, sélectionner la catégorie de destination et confirmer **Remplacer cette catégorie**. Les priorités conservent leur contenu et leur espace Famille, Général ou Pro ; leur étiquette et leur filtre utilisent alors la catégorie de destination. Le regroupement est définitif. Les anciens identifiants restent conservés pour éviter de perdre les associations, y compris sur les priorités privées des autres comptes.

Les noms et couleurs sont communs au foyer. Ils ne donnent aucun accès supplémentaire aux priorités personnelles ou professionnelles. Les catégories sont stockées sous `households/foyer-demo/categories` ; les comptes non membres ou révoqués ne peuvent pas les gérer.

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

- **34 tests automatisés réussis** : 28 scénarios de règles dans l'émulateur et 6 tests du modèle, dans [GitHub Actions](https://github.com/jeremyesposito05-alt/courses-famille/actions/runs/47314136041), sur le commit `10f36c9`. Ils couvrent les interdictions croisées, la révocation, les profils, la configuration et les catégories : création, modification, remplacement, cycles interdits et maintien des accès privés.
- **38 vérifications distantes réussies sur le projet de test**, dont 34 contrôles et 4 nettoyages : création, lecture, modification et suppression personnelles ; refus entre comptes ; accès Pro autorisé pour un compte et refusé pour l’autre ; partage familial dans les deux sens ; auteur initial protégé ; refus de l’auto-attribution des droits, des accès anonymes et de l’ancien schéma. Les tâches créées par ces essais ont été supprimées.
- Ces appels au serveur prouvent les accès réels avec les règles publiées. Ils ne prouvent pas, à eux seuls, la réception des changements en temps réel dans le navigateur.
- Navigateur : partage en direct entre deux sessions fictives, validation et réouverture répercutées sans actualisation, conservation après rechargement, espace Pro masqué pour le compte non autorisé et effacement à la déconnexion vérifiés. Formulaires et priorités sans débordement de page à 390 px ; aucune erreur JavaScript relevée. L'authentification des essais utilisait une fixture locale privée ; la création d'un compte depuis le formulaire et l'utilisation sur deux iPhone réels restent à valider.

- Le 4 décembre, les catégories ont été vérifiées entre deux sessions fictives : création par A, renommage et changement de couleur par B, remplacement par Famille, priorité privée de A conservée avec sa nouvelle étiquette et son filtre, et aucune exposition de cette priorité à B. La priorité fictive a été supprimée après l'essai. Aucune erreur JavaScript relevée. Le nouveau panneau a été inspecté sur ordinateur ; le réglage de largeur du navigateur n'ayant pas été appliqué, son affichage mobile reste à confirmer.

Les prochaines étapes sont la création et le rattachement du second compte familial, puis l'essai à deux appareils. La migration des données existantes, le fonctionnement hors ligne et l'assistant IA ne sont pas inclus dans cette activation.

## Recette à deux iPhone

1. Ouvrir la bêta privée dans Safari sur chacun des deux appareils. Si l’accès est bloqué avant l’écran « Mon compte de test », vérifier d’abord le partage du site, qui est indépendant du compte Firebase de bêta.
2. Se connecter avec deux comptes de test différents. Faire rattacher le second au foyer de test, sans lui donner l’espace Pro. Ne jamais partager les mots de passe ou inscrire des données réelles.
3. Créer une priorité fictive dans Famille sur A. Elle doit apparaître sans actualiser sur B. La cocher sur B et constater le changement sur A. Renommer une catégorie d’essai sur B et observer le nouveau nom sur A.
4. Créer un élément fictif dans Général sur chaque appareil : l’autre compte ne doit pas le voir. Vérifier que Pro est absent sur B. Tester déconnexion, rechargement et reprise après mise en veille. Nettoyer les éléments fictifs créés pour cet essai.

En local, l’interface se vérifie avec `python tests/beta-browser-smoke.py` (Playwright Python et Chromium, binaire sélectionnable avec `CHROMIUM`). Le script remplace le SDK par une simulation et interdit les requêtes externes : il teste les écrans et les messages, pas l’authentification réelle ni Safari.

**Avant toute bascule :** intégrer les fonctions par étapes sur un environnement indépendant, tester Courses, Repas, Agenda et Budget sur des données fictives et vérifier un retour arrière. Ne pas fusionner la branche d’aperçu dans `main`. Préparer et valider séparément la migration et ses sauvegardes. L’assistant texte/voix vient après la validation des comptes, des permissions et de la synchronisation.
