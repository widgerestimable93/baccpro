# Vidéothèque baccPRO — intégration

## État des fichiers

- `index.html` ajoute recherche, filtres matière/série/chapitre/type/durée, pagination, favoris locaux, reprise des fichiers uploadés et lecteur YouTube/HLS au clic.
- `apps-script/VideoLibrary.gs` crée la feuille `Videos`, filtre les brouillons côté serveur, protège l’administration par session/role et gère les opérations vidéo.
- `apps-script/Admin.html` est la copie de l’Admin.html fourni avec le panneau de gestion vidéo ajouté.
- `apps-script/AdminVideoLibrary.html` est le composant seul, utile pour comparaison ou intégration manuelle.
- Les vidéos restent chez leur fournisseur, jamais dans Sheets. L’upload direct utilise TUS vers Cloudflare Stream. Le backend confirme la vidéo et la laisse en brouillon jusqu’à `readyToStream`.

## Installation Apps Script

1. Ajoutez un nouveau fichier `VideoLibrary.gs` au projet et collez `apps-script/VideoLibrary.gs`.
2. Remplacez `Admin.html` avec `apps-script/Admin.html` ou appliquez le composant `apps-script/AdminVideoLibrary.html` à votre copie.
3. Dans `Code.gs`, ajoutez ces deux entrées à `API_WHITELIST` pour la lecture publique depuis GitHub Pages :

```js
getVideos: getVideos,
getVideoById: getVideoById,
```

Les opérations `getAdminVideos`, `addVideo`, `updateVideo`, `setVideoStatus`, `deleteVideo`, `initializeVideoUpload`, `completeVideoUpload` et `cancelVideoUpload` sont appelées directement par HtmlService; ne les ajoutez pas au pont JSONP.

4. Dans **Paramètres du projet → Propriétés du script**, créez `VIDEO_CF_ACCOUNT_ID` et `VIDEO_CF_API_TOKEN`. Le jeton Cloudflare doit avoir uniquement la permission **Stream Write**. Ne partagez pas le jeton et ne le mettez pas dans HTML, GitHub ou Sheets.
5. Propriétés optionnelles : `VIDEO_MAX_FILE_BYTES` (défaut 524288000 octets, soit 500 Mio) et `VIDEO_MAX_DURATION_SECONDS` (défaut 3600 secondes). Une durée maximale est réservée pendant l’expiration du lien d’envoi; choisissez une limite adaptée à la longueur réelle des cours.
6. Autorisez les appels `UrlFetchApp` si Apps Script le demande. Enregistrez puis déployez une nouvelle version de la Web App. La feuille `Videos` et ses en-têtes sont créés au premier appel.

## Stockage et facturation

Le mode YouTube n’ajoute pas de frais de stockage à baccPRO. Pour les fichiers, Cloudflare Stream facture environ **5 USD par 1 000 minutes stockées par mois** et **1 USD par 1 000 minutes livrées**; ingress et encodage inclus. Exemple indicatif : 100 minutes conservées et 1 000 minutes regardées coûtent environ 1,50 USD/mois. Tarifs consultés le 16 décembre 2026; ils peuvent évoluer. [Tarifs officiels Stream](https://developers.cloudflare.com/stream/pricing/).

L’envoi TUS reprend les interruptions réseau avec le même fichier et le même onglet; l’interface conserve aussi temporairement l’URL de reprise pour un rechargement de page. Les uploads >200 Mo doivent utiliser TUS selon la [documentation Cloudflare](https://developers.cloudflare.com/stream/uploading-videos/resumable-uploads/). Le player HTML5 lit le manifeste HLS avec HLS.js (CDN version 1.7.5); les manifestes sont demandés à Stream à la lecture. La progression de visionnage des fichiers est locale à l’appareil; YouTube ne fournit pas ici de progression intégrée.

## Vérifications

- Contrôles locaux : syntaxe des scripts HTML et Apps Script; test isolé du rôle admin, du rejet d’un faux MP4, de la création du lien TUS, de l’enregistrement YouTube publié et du masquage d’un brouillon.
- Formats YouTube reconnus : liens `watch`, `youtu.be` et Shorts.
- Contrôles à faire après configuration : véritable envoi TUS et reprise réseau, encodage Cloudflare, lecture sur Android et vérification du site avec l’API Apps Script déployée.

Les appels directs à Cloudflare et les essais sur l’appareil réel restent à faire avec les identifiants Stream du propriétaire et après le déploiement Apps Script. La page publique dépend aussi de l’ajout des deux fonctions de lecture dans `API_WHITELIST`.

