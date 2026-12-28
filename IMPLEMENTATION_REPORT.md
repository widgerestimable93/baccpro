# BACCPro 2.0 — état d’implémentation

Ce rapport distingue le code préparé et testé localement des fonctions qui demandent encore l’accès au projet Apps Script publié ou des services externes.

## Implémenté et testé localement

- Le profil conserve ou demande la série scolaire, la langue d’aide et le fuseau horaire, avec une migration additive pour les anciens comptes.
- Le catalogue de cours utilise les feuilles `Courses`, `CourseProgress`, `CourseRecommendations` et `CourseGenerations`. Les cours restent en brouillon jusqu’à une publication explicite de l’administrateur.
- Le PWA contient l’accueil « Cours du jour », la bibliothèque paginée, le lecteur mobile, la progression et une reprise locale du dernier cours consulté.
- La progression se synchronise après une reconnexion et ne peut pas reculer ni annuler une leçon terminée.
- Les leçons peuvent relier jusqu’à 30 questions existantes de la même matière. Le démarrage passe par le moteur QCM existant et respecte son quota.
- Le moteur de recommandation reprend une leçon inachevée, cible les matières ayant des erreurs récentes et peut proposer l’ordre suivant dans la même série et matière.
- L’administration permet la rédaction manuelle, l’association de questions et la publication. Les champs de contenu sont rendus comme texte, sans exécuter du HTML.
- L’administration peut générer avec Claude un brouillon de cours depuis un support pédagogique saisi par l’admin. Le support n’est pas enregistré avec le cours; sa référence l’est. L’historique garde l’état, le cours lié, la taille du support et les suggestions de quiz.
- La génération reste réservée à un admin, limitée à trois demandes par admin sur 24 heures, et ne publie jamais automatiquement. Les suggestions passent une validation de forme avant d’être proposées à la relecture.
- Après relecture et confirmation, l’admin peut ajouter les cinq questions à la banque QCM partagée et les lier au cours. L’import réutilise une question identique, bloque un doublon avec des réponses différentes et évite une seconde insertion pour la même génération.

## Vérifications exécutées

- `node test_course_library.js` : création, publication, autorisations, migration additive, recommandation faible matière, reprise, suite ordonnée, génération simulée, limite de trois appels, import QCM et idempotence.
- `node test_course_ui.js` : suivi de lecture et fusion de progression hors ligne.
- `node test_learning_profile.js` : migrations et profil.
- `node test_daily_quota.js` : limites et idempotence du quiz.
- Analyse syntaxique de `Code.gs`, `CourseLibrary.gs` et des 7 scripts intégrés locaux. Sur les sources GitHub, les 11 scripts du PWA et les 7 scripts Admin ont aussi été analysés.

Ces tests utilisent des feuilles et des réponses simulées. Ils ne remplacent pas un essai sur le déploiement Apps Script et un compte élève réel.

## Implémenté mais non vérifié en production

- `CourseLibrary.gs`, la liste API, `getQuestions` avec IDs explicites et le fichier `Admin.html` doivent être présents dans le projet Apps Script actif.
- La génération IA utilise la propriété Apps Script `ANTHROPIC_API_KEY`; elle n’a pas encore été exécutée sur le déploiement réel. Le test local simule le fournisseur, vérifie les cinq questions proposées, le refus des admins non autorisés et le blocage de la quatrième génération en 24 heures.
- `ensureCourseSheets` doit être exécutée, puis une nouvelle version de l’application Web Apps Script doit être déployée.
- La page GitHub et son service worker v15 sont publiés; le comportement avec le cache d’un appareil réel reste à contrôler.
- Le catalogue n’est pas encore rempli avec des leçons approuvées et relues par l’équipe pédagogique.

## Non implémenté

- Versionnement éditorial des cours et audit complet des modifications.
- Bibliothèque structurée en sous-sections enrichies, schémas et rendu de formules.
- Récapitulation hebdomadaire et quiz de révision hebdomadaire.
- Préférences de rappels et notifications programmées personnalisées.
- Téléchargement hors ligne Pro avec contrôle serveur du droit, durée de validité et conflits de synchronisation.
- Liaison de chaque résultat de quiz à la notion du cours et mesure d’un score pédagogique par leçon.

## Étape de validation nécessaire

Intégrer les fichiers au projet Apps Script réellement déployé, initialiser les feuilles, publier une version, puis tester les scénarios nouvel élève, reprise d’une leçon, cours suivant, quiz associé, changement de série et synchronisation après une coupure réseau.

