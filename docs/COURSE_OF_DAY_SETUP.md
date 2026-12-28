# Cours du jour — intégration Apps Script

## Sources

- `CourseLibrary.gs` contient le schéma et les fonctions serveur du catalogue.
- `Code.gs` existant contient le pont JSONP `API_WHITELIST`.
- `Index.html` contient la carte de recommandation, le lecteur et la bibliothèque élève.
- `Admin.html` contient la gestion des cours et la publication manuelle.

## Installation des feuilles

Dans le projet Apps Script, ajouter le fichier `CourseLibrary.gs`, puis lancer une seule fois `ensureCourseSheets` depuis l’éditeur. Cette fonction crée les feuilles `Courses`, `CourseProgress`, `CourseProgressDaily`, `CourseRecommendations` et `CourseGenerations` avec leurs en-têtes, et peut être relancée sans effacer les lignes existantes.

## Raccord JSONP requis

Dans `Code.gs`, dans l’objet `API_WHITELIST`, ajouter les entrées suivantes après `getOfflineQuestions` :

```javascript
  getCourseOfDay: getCourseOfDay,
  getPublishedCourses: getPublishedCourses,
  getCourseDetail: getCourseDetail,
  saveCourseProgress: saveCourseProgress,
  getCourseQuiz: getCourseQuiz,
  getWeeklyLearningReview: getWeeklyLearningReview,
  getWeeklyReviewQuiz: getWeeklyReviewQuiz,
```

Les fonctions `adminListCourses`, `adminSaveCourse`, `adminSetCourseStatus`, `adminGenerateCourse`, `adminListCourseGenerations`, `adminGetCourseGeneration` et `adminImportCourseQuiz` sont appelées par `google.script.run` depuis la page Admin et ne passent pas par le pont JSONP.

## Génération de cours par IA

L’admin fournit un support pédagogique vérifié (100 à 10 000 caractères) et sa référence. Le code appelle Anthropic côté serveur avec `ANTHROPIC_API_KEY` provenant des Propriétés du script. Trois demandes par admin sont permises sur 24 h. Le résultat est enregistré comme brouillon uniquement. Les cinq suggestions de quiz sont conservées dans l’historique pour relecture. Après vérification, l’admin peut cliquer « Ajouter les questions vérifiées à la banque QCM » : le serveur les ajoute avec `addQuestion` puis lie leurs IDs au cours. L’import est idempotent, bloque les énoncés en conflit et retire les nouvelles questions si l’association échoue. Évite d’envoyer des données personnelles ou confidentielles. Les appels Anthropic peuvent entraîner des frais. Le test local utilise une réponse simulée; aucun appel réel n’a été effectué.

Le moteur de quiz doit aussi accepter la sélection explicite par identifiants. Dans `getQuestions(params)`, juste après le bloc `questionId` existant et avant les filtres par matière/niveau, ajouter :

```javascript
if (Array.isArray(params.questionIds) && params.questionIds.length) {
  var requestedIds = params.questionIds.map(clean).filter(Boolean);
  var uniqueIds = [];
  requestedIds.forEach(function(id) { if (uniqueIds.indexOf(id) < 0) uniqueIds.push(id); });
  if (uniqueIds.length > 30) return err('Un quiz de cours est limité à 30 questions.', 'COURSE_QUIZ_LIMIT');
  if (uniqueIds.length !== requestedIds.length) return err('La liste du quiz contient des doublons.', 'COURSE_QUIZ_DUPLICATE');
  var byId = {};
  allQs.forEach(function(q) { byId[q.id] = q; });
  var courseQuestions = [];
  for (var i = 0; i < uniqueIds.length; i++) {
    if (!byId[uniqueIds[i]]) return err('Une question liée au cours est introuvable.', 'COURSE_QUIZ_QUESTION');
    courseQuestions.push(byId[uniqueIds[i]]);
  }
  courseQuestions = _enrichWithLeitner(courseQuestions, uid);
  return _startQuizWithDailyLimit_(uid, userIsPremium, params.requestId, courseQuestions, 0);
}
```

Le formulaire admin accepte une liste d’IDs séparés par virgule. À l’enregistrement, chaque question doit exister et appartenir à la matière du cours; un quiz est limité à 30 questions.

## Bilan hebdomadaire

La feuille `CourseProgressDaily` conserve une ligne par utilisateur, cours et date locale. Les fonctions `getWeeklyLearningReview` et `getWeeklyReviewQuiz` calculent le bilan et préparent un quiz à partir des cours consultés sur la semaine sélectionnée. Le quiz sélectionne jusqu’à dix questions liées et ajuste le niveau conseillé avec les résultats de la semaine. Le démarrage repasse par `getQuestions` et son quota QCM habituel.

Pour que les réponses et l’exactitude soient calculées correctement, `submitQuiz` doit conserver le détail complet des réponses dans la feuille `Scores` (jusqu’à 30 réponses), sans tronquer le JSON à 500 caractères. Les anciennes lignes tronquées restent signalées comme incomplètes. Le temps de lecture n’est pas mesuré; le bilan affiche seulement la durée des quiz sauvegardés. Les semaines antérieures à la création de `CourseProgressDaily` ne peuvent pas reconstruire toutes les consultations.

## Premier contenu

Ouvrir le panneau admin, choisir « Cours du jour », remplir au minimum le titre, le chapitre, les objectifs, le contenu et le résumé, puis enregistrer. Le cours reste en brouillon jusqu’au clic sur « Publier ». Ajouter au moins un cours publié par série avant de tester un compte élève.

Le contenu est du texte brut. Les balises HTML sont affichées comme du texte et ne sont jamais exécutées. Pour la version créole, renseigner le champ créole; sinon l’application montre le contenu français.

## Règles actuelles

- Une session valide et une série SVT, SMP ou SES sont nécessaires.
- Le cours du jour est stable pour le même élève jusqu’au changement de sa date locale.
- Les cours publiés pour `ALL` sont accessibles aux trois séries.
- Les recommandations reprennent d’abord une leçon commencée. En l’absence de reprise, elles ciblent une matière avec des questions ratées dans les 180 derniers jours. Sinon, après une leçon terminée, elles proposent le prochain ordre disponible dans la même série et la même matière; l’ordre doit être strictement croissant. Sans suite ordonnée, elles choisissent parmi les cours non terminés.
- La lecture enregistre des paliers de progression sans diminuer un progrès déjà sauvegardé; le bouton de fin valide 100 %.
- Une leçon peut associer jusqu’à 30 IDs de questions existantes de la même matière. Le bouton « Quiz du cours » appelle `getCourseQuiz` avec l’identifiant du cours; le serveur relit les IDs publiés et réutilise le quota, le mélange et le moteur QCM actuel.
- La progression terminée ne peut pas être rétrogradée par un appel ultérieur « commencé ».
- Hors ligne, le dernier cours consulté est lisible si son contenu est déjà en cache; les changements de progression sont gardés localement en attente de synchronisation.
- L’API Apps Script doit être redéployée pour rendre ces fonctions accessibles depuis le PWA. Le code source seul ne met pas à jour le déploiement actif.

## Vérification avant déploiement

1. Lancer `node work/baccpro-sources/test_course_library.js`.
2. Dans Apps Script, exécuter `ensureCourseSheets` et confirmer le résultat dans le journal.
3. Créer un brouillon admin; vérifier qu’il n’apparaît pas côté élève.
4. Publier le brouillon; vérifier la carte du cours, la bibliothèque, la lecture et l’enregistrement terminé.
5. Vérifier qu’un profil d’une autre série ne voit pas le cours.
6. Vérifier les états profil incomplet, aucun cours publié et réseau indisponible.
7. Avant d’actualiser le déploiement de production, relire les changements et utiliser une nouvelle version Apps Script.
