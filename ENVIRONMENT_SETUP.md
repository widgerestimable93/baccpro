# BACCPro — configuration d’environnement

## Configuration requise pour les cours

Le module de cours s’appuie sur le Google Apps Script et le Google Sheet déjà utilisés par BACCPro. Il ne demande pas de nouvelle clé API.

1. Ajouter `CourseLibrary.gs` au projet Apps Script.
2. Ajouter les méthodes élève à `API_WHITELIST` : `getCourseOfDay`, `getPublishedCourses`, `getCourseDetail`, `saveCourseProgress`, `getCourseQuiz`, `getWeeklyLearningReview` et `getWeeklyReviewQuiz`.
3. Dans `getQuestions(params)`, intégrer la branche de sélection par `questionIds` décrite dans `docs/COURSE_OF_DAY_SETUP.md`.
4. Remplacer la page Admin par la version du dépôt et conserver la page élève synchronisée avec GitHub Pages.
5. Exécuter `ensureCourseSheets` une fois. Vérifier que les feuilles `Courses`, `CourseProgress`, `CourseProgressDaily`, `CourseRecommendations` et `CourseGenerations` sont présentes avant d’ouvrir les fonctions.
6. Déployer une nouvelle version de l’application Web Apps Script.
7. Depuis l’administration, rédiger puis publier les premières leçons. Pour créer un parcours, saisir des numéros d’ordre croissants dans une même série et une même matière.

## Secrets et services externes

- Ne jamais placer un jeton, mot de passe ou clé API dans `Index.html`, `Admin.html`, GitHub Pages ou un commit.
- Les secrets du backend restent dans **Apps Script → Paramètres du projet → Propriétés du script**.
- La génération de cours réutilise `ANTHROPIC_API_KEY` depuis les Propriétés du script. La clé ne doit jamais être copiée dans l’interface, GitHub ou un message.
- La génération envoie à Anthropic le texte de support fourni par l’administrateur; elle peut entraîner des frais selon le compte et l’usage. Ne pas y coller de données personnelles, confidentielles ou protégées sans autorisation.
- Chaque admin a une limite de trois demandes par période de 24 heures. Les résultats sont créés comme brouillons et ne sont jamais publiés automatiquement.
- Les quiz IA restent des suggestions jusqu’à l’action explicite « Ajouter les questions vérifiées à la banque QCM ». Cette action ajoute les questions à la banque partagée, lie leurs IDs au cours et refuse les doublons conflictuels. Le test local simule Claude; un appel réel et la facturation n’ont pas été vérifiés.

## Mise à jour du PWA

Le dépôt public sert `index.html` et `sw.js` via GitHub Pages. Après mise à jour, fermer/réouvrir le PWA ou recharger la page en ligne pour laisser le nouveau cache s’installer.

## Contrôles après configuration

- Un utilisateur sans série reçoit une demande de compléter son profil.
- Un brouillon n’apparaît pas dans le catalogue élève.
- Un élève ne reçoit que les cours `ALL` ou ceux de sa série.
- Une leçon commencée réapparaît comme cours à reprendre.
- Après une leçon terminée, un ordre supérieur de la même série et matière devient la suite proposée.
- Un cours avec des questions liées ouvre le quiz existant; aucun identifiant d’admin ou secret ne passe au navigateur.
- Le bilan hebdomadaire ne compte que les activités enregistrées; la durée affichée est le temps de quiz mesuré, pas la lecture. Le quiz de révision reprend des questions liées aux cours consultés pendant la période et passe par le quota QCM normal.
- Hors ligne, le dernier cours déjà ouvert peut être relu et la progression en attente se synchronise au retour du réseau.

L’accès Apps Script et le déploiement réel restent à vérifier avec le propriétaire du projet.
