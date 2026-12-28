# BACCPro — configuration d’environnement

## Configuration requise pour les cours

Le module de cours s’appuie sur le Google Apps Script et le Google Sheet déjà utilisés par BACCPro. Il ne demande pas de nouvelle clé API.

1. Ajouter `CourseLibrary.gs` au projet Apps Script.
2. Ajouter les cinq méthodes élève à `API_WHITELIST` : `getCourseOfDay`, `getPublishedCourses`, `getCourseDetail`, `saveCourseProgress` et `getCourseQuiz`.
3. Dans `getQuestions(params)`, intégrer la branche de sélection par `questionIds` décrite dans `docs/COURSE_OF_DAY_SETUP.md`.
4. Remplacer la page Admin par la version du dépôt et conserver la page élève synchronisée avec GitHub Pages.
5. Exécuter `ensureCourseSheets` une fois. Vérifier que les trois feuilles sont présentes avant d’ouvrir la fonction élève.
6. Déployer une nouvelle version de l’application Web Apps Script.
7. Depuis l’administration, rédiger puis publier les premières leçons. Pour créer un parcours, saisir des numéros d’ordre croissants dans une même série et une même matière.

## Secrets et services externes

- Ne jamais placer un jeton, mot de passe ou clé API dans `Index.html`, `Admin.html`, GitHub Pages ou un commit.
- Les secrets du backend restent dans **Apps Script → Paramètres du projet → Propriétés du script**.
- Le code Apps Script existant utilise la propriété `ANTHROPIC_API_KEY` pour ses fonctions IA déjà présentes. La génération de cours IA n’est pas encore implémentée; ne pas supposer que cette propriété suffit à la configurer.
- Aucun fournisseur IA, aucune clé et aucun coût de génération ne sont ajoutés par le module de cours actuel.

## Mise à jour du PWA

Le dépôt public sert `index.html` et `sw.js` via GitHub Pages. Le service worker du module de cours est en cache `baccpro-shell-v15`. Après mise à jour, fermer/réouvrir le PWA ou recharger la page en ligne pour laisser le nouveau cache s’installer.

## Contrôles après configuration

- Un utilisateur sans série reçoit une demande de compléter son profil.
- Un brouillon n’apparaît pas dans le catalogue élève.
- Un élève ne reçoit que les cours `ALL` ou ceux de sa série.
- Une leçon commencée réapparaît comme cours à reprendre.
- Après une leçon terminée, un ordre supérieur de la même série et matière devient la suite proposée.
- Un cours avec des questions liées ouvre le quiz existant; aucun identifiant d’admin ou secret ne passe au navigateur.
- Hors ligne, le dernier cours déjà ouvert peut être relu et la progression en attente se synchronise au retour du réseau.

L’accès Apps Script et le déploiement réel restent à vérifier avec le propriétaire du projet.

