# Publicité dans baccPRO (Android)

L’intégration ajoute une bannière AdMob native, réservée à l’accueil et au tableau de bord. La bannière est masquée pendant les quiz, les corrections, les résultats, la connexion et les écrans d’abonnement. Les comptes Pro ne voient pas la bannière. Aucun paiement ou avantage financier n’est promis aux élèves.

## Configuration

Les builds `debug` utilisent uniquement les identifiants de test officiels Google. Ils ne génèrent aucun revenu.

Les identifiants BaccPRO sont les valeurs par défaut du build `release`. Pour les gérer hors du code, configure ces secrets GitHub Actions; ils remplaceront les valeurs par défaut:

- `ADMOB_APP_ID`: identifiant de l’application AdMob, au format `ca-app-pub-...~...`.
- `ADMOB_BANNER_UNIT_ID`: identifiant du bloc bannière, au format `ca-app-pub-.../...`.

Pour une compilation locale, les mêmes valeurs peuvent être transmises à Gradle avec `-PADMOB_APP_ID=... -PADMOB_BANNER_UNIT_ID=...` ou via les variables d’environnement correspondantes.

Le SDK UMP demande l’information de consentement au lancement et n’autorise les requêtes publicitaires que lorsque `canRequestAds()` le permet. Le lien « Confidentialité des annonces » apparaît dans les paramètres lorsque Google indique que des options de confidentialité sont requises.

## Publication et limites

Avant l’activation en production, configurer dans AdMob le message de consentement, les paramètres de traitement des données et une politique de confidentialité qui décrit les données réellement collectées par l’application et ses fournisseurs. La disponibilité et le remplissage des annonces dépendent aussi des services Google sur l’appareil et du compte AdMob.

L’app utilise Google Mobile Ads SDK 23.6.0 pour conserver la compatibilité Android API 21. Cette branche du SDK est dépréciée et son service publicitaire est prévu jusqu’au 30 juin 2027; une migration sera nécessaire avant cette date. L’augmentation de `compileSdk` à 34 est requise par cette version.
