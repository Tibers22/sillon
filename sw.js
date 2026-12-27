// Garde l'app sur l'appareil pour qu'elle s'ouvre sans connexion.
//
// VERSION et FICHIERS sont écrits par « npm run version » : à relancer après chaque
// modification, sinon les appareils gardent l'ancienne version.

const VERSION = "0d4ef0a81a96";
const FICHIERS = [
  "css/style.css",
  "icones/icone-180.png",
  "icones/icone-192.png",
  "icones/icone-512.png",
  "icones/icone-masque-512.png",
  "icones/icone.svg",
  "index.html",
  "js/app.js",
  "js/apple.js",
  "js/artistes.js",
  "js/association.js",
  "js/associer.js",
  "js/barre.js",
  "js/base.js",
  "js/bibliotheque.js",
  "js/composants.js",
  "js/disque.js",
  "js/disques.js",
  "js/ecran.js",
  "js/etiquettes.js",
  "js/fichiers.js",
  "js/file.js",
  "js/fusion.js",
  "js/gestes.js",
  "js/importer.js",
  "js/interface.js",
  "js/lecteur.js",
  "js/minuteur.js",
  "js/miseajour.js",
  "js/mix.js",
  "js/monmix.js",
  "js/navigation.js",
  "js/nouveautes.js",
  "js/outils.js",
  "js/photos.js",
  "js/platine.js",
  "js/secours.js",
  "js/son.js",
  "js/synchro.js",
  "js/theme.js",
  "js/verification.js",
  "js/video.js",
  "js/vues/accueil.js",
  "js/vues/albums.js",
  "js/vues/artistes.js",
  "js/vues/choixvideo.js",
  "js/vues/details.js",
  "js/vues/ecoutes.js",
  "js/vues/filtrable.js",
  "js/vues/horsligne.js",
  "js/vues/importer.js",
  "js/vues/listes.js",
  "js/vues/nouveautes.js",
  "js/vues/photo.js",
  "js/vues/recherche.js",
  "js/vues/reglages.js",
  "js/vues/verifier.js",
  "js/youtube.js",
  "manifest.json",
  "polices/bricolage-grotesque.woff2",
];

const CACHE = "sillon-" + VERSION;

self.addEventListener("install", function (evenement) {
  evenement.waitUntil((async function () {
    // La nouvelle version attend ensuite que la personne accepte de recharger, ou qu'elle ferme l'app :
    // la remplacer pendant qu'une page se charge mélangerait les fichiers de deux versions.
    const cache = await caches.open(CACHE);
    await cache.addAll(FICHIERS.map((fichier) => new Request(fichier, { cache: "reload" })));
  })());
});

self.addEventListener("message", function (evenement) {
  if (evenement.data === "activer") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", function (evenement) {
  evenement.waitUntil((async function () {
    // D'autres apps du même compte partagent cette adresse : on n'efface que les anciens Sillon.
    for (const nom of await caches.keys()) {
      if (nom.startsWith("sillon-") && nom !== CACHE) {
        await caches.delete(nom);
      }
    }
    await self.clients.claim();
  })());
});

/** Une autre app du même compte peut vider le cache : on remet alors les fichiers manquants. */
async function completer() {
  const cache = await caches.open(CACHE);
  for (const fichier of FICHIERS) {
    if (!(await cache.match(fichier))) {
      await cache.add(new Request(fichier, { cache: "reload" })).catch(() => {});
    }
  }
}

self.addEventListener("fetch", function (evenement) {
  const requete = evenement.request;
  const adresse = new URL(requete.url);
  const portee = new URL(self.registration.scope);
  const estUnFichierDeLApp = adresse.origin === portee.origin && adresse.pathname.startsWith(portee.pathname);
  if (requete.method !== "GET" || !estUnFichierDeLApp) {
    return; // YouTube et GitHub : jamais gardés en cache
  }
  if (requete.mode === "navigate") {
    evenement.respondWith((async function () {
      const page = await (await caches.open(CACHE)).match("index.html");
      return page || fetch(requete);
    })());
    evenement.waitUntil(completer());
    return;
  }
  evenement.respondWith((async function () {
    const garde = await (await caches.open(CACHE)).match(requete, { ignoreSearch: true });
    return garde || fetch(requete);
  })());
});
