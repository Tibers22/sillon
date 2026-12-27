// Démarrage de Sillon : chargement des données, navigation entre les pages, raccourcis clavier.

import { appliquer as appliquerTheme } from "./theme.js";
import * as bibliotheque from "./bibliotheque.js";
import * as fichiers from "./fichiers.js";
import * as lecteur from "./lecteur.js";
import * as monmix from "./monmix.js";
import * as synchro from "./synchro.js";
import * as miseajour from "./miseajour.js";
import * as associer from "./associer.js";
import * as platine from "./platine.js";
import * as photos from "./photos.js";
import * as gestes from "./gestes.js";
import { lire, ecouterEffacement } from "./base.js";
import { creer, icone, annoncer, feuilleOuverte } from "./interface.js";
import { actualiserCoeurs, actualiserLignes, actualiserTitre } from "./composants.js";
import { vueAccueil } from "./vues/accueil.js";
import { vueRecherche, vuePlaylistYoutube, vueArtisteYoutube } from "./vues/recherche.js";
import { vueBibliotheque, vueCoeurs, vuePlaylist, vueFichiers, pageIntrouvable, nouvellePlaylist } from "./vues/listes.js";
import { vueArtistes, vueArtiste } from "./vues/artistes.js";
import { vueAlbums, vueAlbum } from "./vues/albums.js";
import { vueEcoutes } from "./vues/ecoutes.js";
import { vueAVerifier } from "./vues/verifier.js";
import { vueImporter } from "./vues/importer.js";
import { vueReglages } from "./vues/reglages.js";

appliquerTheme();

const contenu = document.getElementById("contenu");
let vue = null;
let routeActuelle = "";
const defilements = new Map();

/* ---------- Pages ---------- */

const PAGES = [
  { adresse: "#/", nom: "Accueil", icone: "accueil" },
  { adresse: "#/recherche", nom: "Recherche", icone: "recherche" },
  { adresse: "#/bibliotheque", nom: "Bibliothèque", icone: "bibliotheque", surTelephone: true },
  { adresse: "#/coeurs", nom: "Coups de cœur", icone: "coeur", surOrdinateur: true },
  { adresse: "#/artistes", nom: "Artistes", icone: "artiste", surOrdinateur: true },
  { adresse: "#/albums", nom: "Albums", icone: "album", surOrdinateur: true },
  { adresse: "#/ecoutes", nom: "Mes écoutes", icone: "horloge", surOrdinateur: true },
  { adresse: "#/fichiers", nom: "Fichiers", icone: "appareil", surOrdinateur: true },
  { adresse: "#/reglages", nom: "Réglages", icone: "reglages" },
];

function creerVue(route) {
  const morceaux = route.replace(/^#\/?/, "").split("/");
  const [page, argument, precision, nom] = morceaux;
  if (page === "") {
    return vueAccueil();
  }
  if (page === "recherche") {
    return vueRecherche();
  }
  if (page === "bibliotheque") {
    return vueBibliotheque();
  }
  if (page === "coeurs") {
    return vueCoeurs();
  }
  if (page === "playlist") {
    return vuePlaylist(argument);
  }
  if (page === "artistes") {
    return vueArtistes();
  }
  if (page === "artiste") {
    return vueArtiste(decodeURIComponent(argument || ""));
  }
  if (page === "albums") {
    return vueAlbums();
  }
  if (page === "album") {
    return vueAlbum(decodeURIComponent(argument || ""));
  }
  if (page === "ecoutes") {
    return vueEcoutes();
  }
  if (page === "importer") {
    return vueImporter();
  }
  if (page === "fichiers") {
    return vueFichiers();
  }
  if (page === "reglages") {
    return vueReglages();
  }
  if (page === "a-verifier") {
    return vueAVerifier();
  }
  if (page === "youtube" && argument === "playlist") {
    return vuePlaylistYoutube(precision);
  }
  if (page === "youtube" && argument === "artiste") {
    return vueArtisteYoutube(precision, decodeURIComponent(nom || "Artiste"));
  }
  return pageIntrouvable("");
}

function naviguer() {
  const route = location.hash || "#/";
  if (route === routeActuelle) {
    return;
  }
  if (route === "#contenu") {
    // Lien « Aller au contenu » : on reste sur la même page.
    history.replaceState(null, "", routeActuelle);
    contenu.focus();
    return;
  }
  defilements.set(routeActuelle, window.scrollY);
  platine.refermerSansRetour();
  if (vue && vue.detruire) {
    vue.detruire();
  }
  const premiere = routeActuelle === "";
  routeActuelle = route;
  vue = creerVue(route);
  contenu.replaceChildren(vue.noeud);
  document.title = vue.titre === "Accueil" ? "Sillon" : vue.titre + " | Sillon";
  window.scrollTo(0, defilements.get(route) || 0);
  if (!premiere) {
    contenu.focus({ preventScroll: true });
  }
  if (vue.surOuverture) {
    vue.surOuverture();
  }
  rendreNavigation();
}

function rendreNavigation() {
  const nav = document.getElementById("nav-pages");
  nav.replaceChildren(...PAGES.map(function (page) {
    const active = page.adresse === routeActuelle
      || (page.adresse === "#/recherche" && routeActuelle.startsWith("#/youtube/"))
      || (page.adresse === "#/reglages" && /^#\/(a-verifier|importer)/.test(routeActuelle))
      || (page.adresse === "#/artistes" && routeActuelle.startsWith("#/artiste/"))
      || (page.adresse === "#/albums" && routeActuelle.startsWith("#/album/"))
      || (page.surTelephone && /^#\/(coeurs|playlist|fichiers|artiste|album|ecoutes)/.test(routeActuelle));
    return creer("li", { classe: (page.surTelephone ? "sur-telephone " : "") + (page.surOrdinateur ? "sur-ordinateur" : "") },
      creer("a", { href: page.adresse, "aria-current": active ? "page" : null }, icone(page.icone), creer("span", { texte: page.nom })));
  }));

  const liste = document.getElementById("nav-playlists");
  liste.replaceChildren(...bibliotheque.playlists().map((playlist) => creer("li", {},
    creer("a", { href: "#/playlist/" + playlist.id, "aria-current": routeActuelle === "#/playlist/" + playlist.id ? "page" : null },
      creer("span", { classe: "tronque", texte: playlist.nom }), creer("span", { classe: "nombre", texte: String(playlist.nombre) })))));
}

/* ---------- Événements ---------- */

function transmettre(type, id) {
  if (type === "tout" && vue && vue.reessayer && vue.reessayer()) {
    // La page demandée n'existait pas encore : la bibliothèque vient d'arriver.
    routeActuelle = "";
    naviguer();
    return;
  }
  if (vue && vue.surEvenement) {
    vue.surEvenement(type, id);
  }
}

function brancherEvenements() {
  for (const type of ["coeur", "playlist", "titre", "artiste", "ecoute", "fichier", "tout", "reglage", "recherches"]) {
    bibliotheque.evenements.addEventListener(type, function (evenement) {
      const id = evenement.detail.id;
      if (type === "coeur") {
        actualiserCoeurs(id);
      }
      if (type === "titre") {
        actualiserTitre(id);
      }
      if (type === "playlist" || type === "tout") {
        rendreNavigation();
      }
      transmettre(type, id);
    });
  }
  bibliotheque.evenements.addEventListener("echec-enregistrement", function () {
    annoncer("Sillon n'arrive plus à enregistrer sur cet appareil. Libère de la place.");
  });
  fichiers.evenements.addEventListener("changement", () => transmettre("fichier"));
  associer.evenements.addEventListener("preparation", () => transmettre("preparation"));
  photos.evenements.addEventListener("photo", (evenement) => photos.actualiser(evenement.detail.cle));
  monmix.evenements.addEventListener("changement", () => transmettre("lecteur"));

  let titrePrecedent = null;
  lecteur.evenements.addEventListener("etat", function () {
    const id = lecteur.titreActuel();
    if (id !== titrePrecedent) {
      titrePrecedent = id;
      actualiserLignes();
    }
    transmettre("lecteur");
  });
  lecteur.evenements.addEventListener("temps", () => transmettre("temps"));

  let syncEnErreur = false;
  synchro.evenements.addEventListener("changement", function () {
    const enErreur = synchro.etat.statut === "erreur";
    document.body.classList.toggle("synchro-en-erreur", enErreur);
    if (enErreur && !syncEnErreur && routeActuelle !== "#/reglages") {
      annoncer("La synchronisation est bloquée.", { libelle: "Voir pourquoi", faire: () => { location.hash = "#/reglages"; } });
    }
    if (synchro.etat.statut === "ok" || enErreur) {
      syncEnErreur = enErreur;
    }
  });

  window.addEventListener("hashchange", naviguer);
  window.addEventListener("online", surConnexion);
  window.addEventListener("offline", surConnexion);
  window.addEventListener("pagehide", bibliotheque.enregistrerEnPartant);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      bibliotheque.relire().catch(() => {});
    }
  });
  ecouterEffacement();
  document.addEventListener("keydown", surTouche);
  document.getElementById("nouvelle-playlist").addEventListener("click", nouvellePlaylist);
  gestes.installer(contenu);
}

function surConnexion() {
  document.body.classList.toggle("hors-ligne", !navigator.onLine);
  actualiserLignes();
}

/** Raccourcis du Mac : espace, flèches, L (cœur), / (recherche). */
function surTouche(evenement) {
  const cible = evenement.target;
  const enSaisie = cible.closest("input:not([type=range]):not([type=checkbox]), textarea, select");
  if (enSaisie || feuilleOuverte() || evenement.metaKey || evenement.ctrlKey || evenement.altKey) {
    return;
  }
  const surBouton = cible.closest("button, a, summary, input");
  if (evenement.key === " " && !surBouton) {
    evenement.preventDefault();
    lecteur.basculer();
  } else if (evenement.key === "ArrowRight" && evenement.shiftKey) {
    lecteur.suivant();
  } else if (evenement.key === "ArrowLeft" && evenement.shiftKey) {
    lecteur.precedent();
  } else if (evenement.key === "ArrowRight" && !surBouton) {
    lecteur.aller(lecteur.etat.position + 10);
  } else if (evenement.key === "ArrowLeft" && !surBouton) {
    lecteur.aller(lecteur.etat.position - 10);
  } else if (evenement.key.toLowerCase() === "l" && lecteur.titreActuel()) {
    bibliotheque.basculerCoeur(lecteur.titreActuel());
  } else if (evenement.key === "/") {
    evenement.preventDefault();
    location.hash = "#/recherche";
    setTimeout(() => document.querySelector(".recherche input").focus(), 50);
  } else if (evenement.key === "Escape" && platine.estOuverte()) {
    platine.fermer();
  }
}

/* ---------- Démarrage ---------- */

async function demarrer() {
  await bibliotheque.charger();
  await fichiers.charger();
  await monmix.charger();
  await photos.charger();
  const emplacementVideo = platine.installer();
  await lecteur.installer(document.getElementById("son"), emplacementVideo);

  const aGarder = new Set([...lecteur.etat.file, ...lecteur.titresRecents(), ...monmix.etat.ids]);
  bibliotheque.oublierTitresInutiles(aGarder);

  brancherEvenements();
  surConnexion();
  await synchro.charger();
  naviguer();
  document.body.classList.add("pret");

  miseajour.evenements.addEventListener("prete", function () {
    annoncer("Une nouvelle version de Sillon est prête.", { libelle: "Recharger", faire: miseajour.appliquer, duree: 20000 });
  });
  miseajour.installer();

  await synchro.synchroniser();

  const preparation = await lire("etat", "preparation");
  const active = preparation === undefined ? bibliotheque.nomAppareil() === "Mac" : preparation;
  associer.activerPreparation(active);
  await associer.verifierVieillesVideos().catch((erreur) => console.warn("Vérification des vidéos", erreur));
  photos.completer();
}

demarrer().catch(function (erreur) {
  console.error(erreur);
  contenu.replaceChildren(creer("div", { classe: "page" }, creer("h1", { texte: "Sillon ne démarre pas" }),
    creer("p", { texte: "Recharge la page. Si le problème continue, vérifie que la navigation privée est désactivée." }),
    creer("p", { classe: "secondaire", texte: String(erreur && erreur.message) })));
});
