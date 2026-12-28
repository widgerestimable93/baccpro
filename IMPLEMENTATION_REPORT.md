# BACCPro 2.0 — état d’implémentation

Ce rapport distingue le code préparé et testé localement des fonctions qui demandent encore l’accès au projet Apps Script publié ou des services externes.

## Implémenté et testé localement

- Le profil conserve ou demande la série scolaire, la langue d’aide et le fuseau horaire, avec une migration additive pour les anciens comptes.
- Le catalogue de cours utilise `Courses`, `CourseProgress`, `CourseProgressDaily`, `CourseRecommendations` et `CourseGenerations`. Les cours restent en brouillon jusqu’à une publication explicite de l’administrateur.
- Le PWA contient l’accueil « Cours du jour », la bibliothèque paginée, le lecteur mobile, la progression et une reprise locale du dernier cours consulté.
- La progression se synchronise après une reconnexion et ne peut pas reculer ni annuler une leçon terminée.
- Les leçons peuvent relier jusqu’à 30 questions existantes de la même matière. Le démarrage passe par le moteur QCM existant et respecte son quota.
- Le moteur de recommandation reprend une leçon inachevée, cible les matières ayant des erreurs récentes et peut proposer l’ordre suivant dans la même série et matière.
- L’administration permet la rédaction manuelle, l’association de questions et la publication. Les champs de contenu sont rendus comme texte, sans exécuter du HTML.
- L’administration peut générer avec Claude un brouillon de cours depuis un support pédagogique saisi par l’admin. Le support n’est pas enregistré avec le cours; sa référence l’est. L’historique garde l’état, le cours lié, la taille du support et les suggestions de quiz.
- La génération reste réservée à un admin, limitée à trois demandes par admin sur 24 heures, et ne publie jamais automatiquement. Les suggestions passent une validation de forme avant d’être proposées à la relecture.
- Après relecture et confirmation, l’admin peut ajouter les cinq questions à la banque QCM partagée et les lier au cours. L’import réutilise une question identique, bloque un doublon avec des réponses différentes et évite une seconde insertion pour la même génération.
- Le bilan hebdomadaire agrège les scores, réponses détaillées, matières, cours démarrés/terminés, temps de quiz mesuré et questions à revoir. Il conserve un journal de consultation quotidien; le quiz hebdomadaire utilise seulement les IDs des cours consultés pendant la semaine et reste soumis au quota QCM actuel.

## Vérifications exécutées

- `node test_course_library.js` : création, publication, autorisations, migration additive, progression quotidienne, recommandation faible matière, reprise, suite ordonnée, génération simulée, limite de trois appels, import QCM, idempotence et agrégation hebdomadaire.
- `node test_course_ui.js` : suivi de lecture et fusion de progression hors ligne.
- `node test_learning_profile.js` : migrations et profil.
- `node test_daily_quota.js` : limites et idempotence du quiz.
- Analyse syntaxique de `Code.gs`, `CourseLibrary.gs` et des 7 scripts intégrés locaux. Sur les sources GitHub, les 11 scripts du PWA et les 7 scripts Admin ont aussi été analysés.

Ces tests utilisent des feuilles et des réponses simulées. Ils ne remplacent pas un essai sur le déploiement Apps Script et un compte élève réel.

## Implémenté mais non vérifié en production

- `CourseLibrary.gs`, la liste API, `getQuestions` avec IDs explicites et le fichier `Admin.html` doivent être présents dans le projet Apps Script actif.
- La génération IA utilise la propriété Apps Script `ANTHROPIC_API_KEY`; elle n’a pas encore été exécutée sur le déploiement réel. Le test local simule le fournisseur, vérifie les cinq questions proposées, le refus des admins non autorisés et le blocage de la quatrième génération en 24 heures.
- Les bilans hebdomadaires reposent sur la feuille `Scores` et le nouveau journal `CourseProgressDaily`. Le temps affiché correspond aux quiz enregistrés; la lecture n’est pas chronométrée. Les semaines antérieures à l’activation du journal de cours peuvent manquer des consultations, et les anciens détails de quiz tronqués restent incomplets.
- Le PWA et son service worker doivent être synchronisés et le déploiement GitHub Pages vérifié après la mise à jour.
- `ensureCourseSheets` doit être exécutée, puis une nouvelle version de l’application Web Apps Script doit être déployée.
- Le catalogue n’est pas encore rempli avec des leçons approuvées et relues par l’équipe pédagogique.

## Non implémenté

- Versionnement éditorial des cours et audit complet des modifications.
- Bibliothèque structurée en sous-sections enrichies, schémas et rendu de formules.
- Préférences de rappels et notifications programmées personnalisées.
- Téléchargement hors ligne Pro avec contrôle serveur du droit, durée de validité et conflits de synchronisation.
- Liaison de chaque résultat de quiz à la notion du cours et mesure d’un score pédagogique par leçon.

## Étape de validation nécessaire

Intégrer les fichiers au projet Apps Script réellement déployé, initialiser les feuilles, publier une version, puis tester les scénarios nouvel élève, reprise d’une leçon, cours suivant, quiz associé, changement de série et synchronisation après une coupure réseau.
