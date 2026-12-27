# Sillon

Un lecteur de musique personnel pour Mac et iPhone : coups de cœur, playlists, artistes, mix aléatoire et fichiers audio lisibles hors connexion. Gratuit, sans publicité ajoutée ni pistage.

Ce dépôt contient seulement l'application, **vide**. Chacun installe sa propre copie, avec ses propres clés, et y ajoute sa musique. Les titres, les playlists et les clés vont dans un dépôt privé que toi seul peux lire, jamais ici.

- [Ce que fait Sillon](#ce-que-fait-sillon)
- [Ce que Sillon ne fait pas](#ce-que-sillon-ne-fait-pas)
- [Installer sa propre copie](#installer-sa-propre-copie) (environ 20 minutes, une seule fois)
- [Ajouter sa musique](#ajouter-sa-musique)
- [Questions fréquentes](#questions-fréquentes)
- [Pour les développeurs](#pour-les-développeurs)

## Ce que fait Sillon

- Recherche dans tout YouTube, avec son API et son lecteur officiels
- Coups de cœur, playlists, écoutes et photos d'artistes synchronisés entre les appareils
- Pages Artistes et Albums, avec photos et pochettes. La photo de chaque artiste peut être changée
- **Nouveautés** : les albums et singles sortis depuis deux mois chez les artistes suivis, même ceux qui ne sont pas encore dans la bibliothèque. La discographie de chacun s'écoute aussi en entier
- Mix de 20 titres tirés des coups de cœur, ou autour d'un artiste ou d'un titre
- File d'attente : glisser un titre vers la droite l'ajoute à la file
- Import d'une liste de titres, d'un fichier CSV ou d'une playlist YouTube
- Envoi d'une playlist à un ami par un lien YouTube, qu'il ouvre sans compte ni installation (50 titres au plus)
- Page **Hors ligne** : tes fichiers MP3, M4A, FLAC ou WAV se lisent sans connexion, sans publicité et écran verrouillé. Un bouton du lecteur montre la vidéo du même titre
- Sur iPhone, bandeau de lecture réductible à une ligne et gestes habituels : maintenir un titre pour son menu, balayer le lecteur pour l'ouvrir ou changer de titre
- Mes écoutes (récentes et plus écoutées), minuteur d'arrêt, thème clair ou sombre, raccourcis clavier

## Ce que Sillon ne fait pas

- **Télécharger ou extraire l'audio de YouTube** (ou d'un autre service). Les [règles de YouTube](https://developers.google.com/youtube/terms/developer-policies) l'interdisent, même pour l'audio seul. Elles demandent aussi que la vidéo reste visible, sur au moins 200 × 200 pixels, tant qu'elle joue. Sur iPhone, un titre YouTube s'arrête donc quand l'écran se verrouille. Seuls les fichiers de la page **Hors ligne** continuent.
- **Enlever les publicités de YouTube.** Son lecteur en passe parfois avant un titre, et les règles de son API interdisent aux applications de les bloquer. Tes propres fichiers n'en ont pas.
- **Afficher les paroles.** Aucune source gratuite n'en a les droits. Un bouton ouvre une recherche sur Genius.

## Installer sa propre copie

Il faut un compte GitHub et un compte Google. Les deux clés sont gratuites et ne demandent **aucune carte bancaire**. Le plus simple est de tout faire sur un ordinateur, puis de passer à l'iPhone à la fin.

Dans la suite, remplace `ton-pseudo` par ton nom d'utilisateur GitHub.

### 1. Copier l'application

1. En haut de cette page, clique sur **Fork**, puis sur **Create fork**. Garde le nom `sillon`.
2. Dans ta copie, ouvre **Settings**, puis **Pages**.
3. Sous « Branch », choisis `main` et `/ (root)`, puis clique sur **Save**.
4. Attends une à deux minutes. Ton application est à l'adresse `https://ton-pseudo.github.io/sillon/`.

Ta copie est publique, comme l'original, mais elle ne contient que le code. N'y mets jamais une clé ni une liste de titres.

### 2. Créer le dépôt privé

C'est là que vont ta bibliothèque et ta clé YouTube.

1. Va sur [github.com/new](https://github.com/new).
2. Nomme le dépôt `sillon-donnees`.
3. Choisis **Private**. C'est important : Sillon refuse un dépôt public.
4. Clique sur **Create repository**. Il peut rester vide.

### 3. Créer la clé GitHub

Elle permet à Sillon de lire et d'écrire dans ce dépôt privé, et dans aucun autre.

1. Ouvre [la page de création d'une clé](https://github.com/settings/personal-access-tokens/new).
2. Donne-lui un nom (« Sillon ») et une durée (365 jours au plus).
3. Sous « Repository access », choisis **Only select repositories**, puis `sillon-donnees`.
4. Sous « Permissions », ajoute **Contents** et règle-le sur **Read and write**.
5. Clique sur **Generate token** et copie la clé. GitHub ne la montrera plus.

### 4. Créer la clé YouTube

Elle sert à chercher les titres. Google offre 100 recherches par jour.

1. Va sur [console.cloud.google.com](https://console.cloud.google.com/) et connecte-toi. Si Google propose un essai gratuit avec une carte bancaire, ignore-le : il n'est pas nécessaire.
2. En haut de la page, ouvre la liste des projets et crée un projet nommé « Sillon ».
3. Ouvre [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com) et clique sur **Activer**.
4. Ouvre [Identifiants](https://console.cloud.google.com/apis/credentials), puis **Créer des identifiants**, **Clé API**.
5. Limite la clé, pour que personne d'autre ne puisse s'en servir :
   - restriction d'application : **Sites Web**, avec l'adresse `https://ton-pseudo.github.io/*` ;
   - restriction d'API : **YouTube Data API v3** seulement.
6. Enregistre et copie la clé.

### 5. Relier l'ordinateur

1. Ouvre `https://ton-pseudo.github.io/sillon/`, puis **Réglages**.
2. Colle la clé GitHub. Le dépôt `ton-pseudo/sillon-donnees` est déjà rempli. Clique sur **Relier cet appareil**.
3. Colle la clé YouTube, puis clique sur **Enregistrer la clé**.

### 6. Installer l'application sur le Mac

- **Chrome** : clique sur l'icône d'installation, à droite de la barre d'adresse.
- **Safari** : menu **Fichier**, puis **Ajouter au Dock**. L'app installée a ses propres réglages : colle de nouveau la clé GitHub dedans.

### 7. Installer l'application sur l'iPhone

1. Sur le Mac, dans les réglages de Sillon, clique sur **Copier la clé**. Si les deux appareils utilisent le même compte Apple, la clé arrive aussi dans le presse-papiers de l'iPhone pendant deux minutes. Sinon, passe par ton gestionnaire de mots de passe.
2. Sur l'iPhone, ouvre `https://ton-pseudo.github.io/sillon/` dans **Safari**.
3. Touche **Partager** (dans le menu **•••** sur les iPhone récents), puis **Sur l'écran d'accueil**. Laisse « Ouvrir comme app web » activé.
4. Ouvre Sillon **depuis son icône**, puis **Réglages**. Colle la clé GitHub et touche **Relier cet appareil**. La clé YouTube et ta musique arrivent toutes seules.

La première fois, l'iPhone demande de toucher la vidéo elle-même pour lancer le son.

## Ajouter sa musique

Trois façons, dans **Réglages**, puis **Importer une liste** :

- **Coller une liste**, une ligne par titre : `Artiste - Titre`.
- **Choisir un fichier CSV** exporté d'un autre service. [TuneMyMusic](https://www.tunemymusic.com/) et [Soundiiz](https://soundiiz.com/) savent exporter depuis Deezer, Spotify ou Apple Music (leur version gratuite limite le nombre de titres). Si le fichier contient plusieurs playlists, Sillon les recrée.
- **Coller le lien d'une playlist YouTube** publique ou non répertoriée.

Pour chaque titre d'une liste, Sillon doit trouver la bonne vidéo. Dans **Réglages**, le bouton **Préparer maintenant** le fait à l'avance. Une recherche prépare souvent plusieurs titres, mais une grande bibliothèque peut demander quelques jours. Les titres dont la vidéo n'est pas sûre sont dans **À vérifier** : écoute, puis confirme, refuse ou supprime le titre.

### Écouter hors ligne

Tes propres fichiers audio s'ajoutent dans la page **Hors ligne**, sur chaque appareil : CD copiés, titres achetés à l'unité, titres offerts par les artistes.

- Un fichier qui porte le nom d'un titre de ta bibliothèque remplace sa vidéo tout seul.
- Sinon, ouvre le menu du titre, puis **Autres actions** et **Ajouter mon fichier audio**.
- Sur iPhone, les fichiers se choisissent dans l'app Fichiers. Ceux du Mac y sont s'ils sont dans iCloud Drive.

## Questions fréquentes

**Combien ça coûte ?** Rien. GitHub Pages, le dépôt privé et l'API YouTube sont gratuits à cet usage. Quand les 100 recherches du jour sont utilisées, YouTube refuse les suivantes jusqu'au lendemain (9 h, heure de Paris) sans rien facturer.

**Où vont mes données ?**

| Donnée | Où elle est gardée |
| --- | --- |
| Coups de cœur, playlists, écoutes, artistes suivis, photos choisies, clé YouTube | Ton dépôt GitHub privé et tes appareils reliés |
| Clé GitHub | Uniquement sur les appareils où tu l'as collée |
| Fichiers audio | Uniquement sur l'appareil où tu les as ajoutés |

En plus de GitHub, deux services répondent à l'app. YouTube reçoit les recherches et lit les vidéos. Le catalogue public d'Apple reçoit les noms des artistes suivis. Sillon n'a pas de serveur et n'envoie aucune statistique.

**D'où viennent les nouveautés ?** Du catalogue public d'Apple, gratuit, sans compte ni clé. Sillon y prend seulement des noms, des dates et des durées, et la musique vient de YouTube. Au début, il cherche chaque artiste une fois, ce qui prend environ 7 secondes par artiste. Ensuite, il regarde les sorties deux fois par jour, quand il est ouvert. Si deux artistes portent le même nom, « Ce n'est pas le bon artiste ? », en bas de la discographie, permet de choisir.

**La synchronisation s'est arrêtée.** La clé GitHub a sans doute expiré (au bout d'un an). Crée-en une nouvelle, puis utilise « Remplacer la clé GitHub » dans les réglages de chaque appareil.

**YouTube refuse la clé.** Vérifie que « YouTube Data API v3 » est activée et que l'adresse autorisée est bien celle de ton site, avec `/*` à la fin.

**Comment recevoir les nouvelles versions ?** Sur la page GitHub de ta copie, clique sur **Sync fork**, puis **Update branch**. L'app propose ensuite de se recharger (le bouton est aussi en haut des **Réglages**).

**Et sur Windows ou Android ?** L'app s'ouvre dans Chrome, mais elle n'a été conçue et essayée que pour Mac et iPhone.

## Pour les développeurs

Sans étape de compilation : HTML, CSS et modules JavaScript.

| Fichier | Rôle |
| --- | --- |
| `js/app.js`, `js/navigation.js`, `js/barre.js` | Démarrage, pages, retour en arrière, raccourcis |
| `js/lecteur.js`, `js/file.js` | Choix entre fichier et YouTube, file d'attente |
| `js/son.js`, `js/video.js` | Lecture des fichiers, lecture YouTube |
| `js/bibliotheque.js`, `js/fusion.js` | Titres, coups de cœur, playlists, écoutes, et leur fusion entre appareils |
| `js/synchro.js` | Lecture et envoi dans le dépôt privé |
| `js/youtube.js`, `js/association.js`, `js/associer.js` | Recherche, choix de la bonne vidéo, préparation des titres |
| `js/artistes.js`, `js/photos.js` | Artistes et albums déduits des titres, photos |
| `js/apple.js`, `js/nouveautes.js`, `js/disques.js` | Catalogue d'Apple, sorties des artistes suivis, écoute d'un disque |
| `js/mix.js`, `js/monmix.js` | Tirage des mix |
| `js/fichiers.js`, `js/etiquettes.js`, `js/importer.js` | Import des fichiers audio et des listes |
| `js/platine.js`, `js/disque.js`, `js/gestes.js`, `js/vues/` | Affichage |
| `sw.js`, `js/miseajour.js`, `js/secours.js` | Fonctionnement hors connexion, mises à jour |

La préparation cherche des playlists publiques où figurent plusieurs artistes de la bibliothèque : une recherche en rend 50, soit 1 000 à 2 500 vidéos, et lire leur contenu ne coûte presque rien. Sillon n'en garde que les vidéos qui correspondent sans aucun doute à un titre.

Après une modification :

```bash
npm test          # vérifie la logique (Node 20 ou plus, ffmpeg pour les fichiers audio)
npm run version   # met à jour sw.js, sinon les appareils gardent l'ancienne version
```

Les exemples des tests sont inventés.

## Licence

Le code est sous licence [MIT](LICENSE) : tu peux l'utiliser, le modifier et le partager, en gardant cette licence avec lui. La police a la sienne, dans `polices/LICENCE-OFL.txt`.

## Crédits

- Noms et dates des sorties : [API de recherche iTunes](https://performance-partners.apple.com/search-api) d'Apple
- Police [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) de Mathieu Triay, licence OFL
- Idée du calcul de ressemblance entre un titre et une vidéo : [spotDL](https://github.com/spotDL/spotify-downloader) (seul le principe est repris, sans le téléchargement)
