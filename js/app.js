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
import * as disques from "./disques.js";
import * as nouveautes from "./nouveautes.js";
import * as gestes from "./gestes.js";
import { situer } from "./navigation.js";
import { creerBarre } from "./barre.js";
import { lire, ecouterEffacement } from "./base.js";
import { creer, icone, annoncer, feuilleOuverte } from "./interface.js";
import { actualiserCoeurs, actualiserLignes, actualiserTitre } from "./composants.js";
import { pluriel } from "./outils.js";
import { vueAccueil } from "./vues/accueil.js";
import { vueRecherche, vuePlaylistYoutube, vueArtisteYoutube } from "./vues/recherche.js";
import { vueBibliotheque, vueCoeurs, vuePlaylist, pageIntrouvable, nouvellePlaylist } from "./vues/listes.js";
import { vueHorsLigne } from "./vues/horsligne.js";
import { vueArtistes, vueArtiste } from "./vues/artistes.js";
import { vueAlbums, vueAlbum } from "./vues/albums.js";
import { vueEcoutes } from "./vues/ecoutes.js";
import { vueNouveautes, vueSortie, vueDiscographie, vueSuivis } from "./vues/nouveautes.js";
import { vueAVerifier } from "./vues/verifier.js";
import { vueImporter } from "./vues/importer.js";
import { vueReglages } from "./vues/reglages.js";

appliquerTheme();

const contenu = document.getElementById("contenu");
let vue = null;
let routeActuelle = "";
let rangActuel = 0;
const defilements = new Map(); // rang dans l'historique, ou adresse d'un onglet -> défilement

history.scrollRestoration = "manual";

/* ---------- Pages ---------- */

const PAGES = [
  { adresse: "#/", nom: "Accueil", icone: "accueil" },
  { adresse: "#/recherche", nom: "Recherche", icone: "recherche" },
  { adresse: "#/bibliotheque", nom: "Bibliothèque", icone: "bibliotheque", surTelephone: true },
  { adresse: "#/nouveautes", nom: "Nouveautés", icone: "nouveautes", surOrdinateur: true },
  { adresse: "#/coeurs", nom: "Coups de cœur", icone: "coeur", surOrdinateur: true },
  { adresse: "#/artistes", nom: "Artistes", icone: "artiste", surOrdinateur: true },
  { adresse: "#/albums", nom: "Albums", icone: "album", surOrdinateur: true },
  { adresse: "#/ecoutes", nom: "Mes écoutes", icone: "horloge", surOrdinateur: true },
  { adresse: "#/fichiers", nom: "Hors ligne", icone: "appareil", surOrdinateur: true },
  { adresse: "#/reglages", nom: "Réglages", icone: "reglages" },
];

// Pages secondaires : où mène « retour » quand il n'y a pas de page précédente. Sur le Mac, celles
// qui sont dans la colonne de gauche n'en ont pas besoin.
const SECONDAIRES = [
  { route: /^#\/(nouveautes|coeurs|artistes|albums|ecoutes|fichiers)$/, parent: "#/bibliotheque", telephone: true },
  { route: /^#\/(sortie|suivis)/, parent: "#/nouveautes" },
  { route: /^#\/discographie\//, parent: "#/artistes" },
  { route: /^#\/playlist\//, parent: "#/bibliotheque" },
  { route: /^#\/artiste\//, parent: "#/artistes" },
  { route: /^#\/album\//, parent: "#/albums" },
  { route: /^#\/(a-verifier|importer)/, parent: "#/reglages" },
  { route: /^#\/youtube\//, parent: "#/recherche" },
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
  if (page === "nouveautes") {
    return vueNouveautes();
  }
  if (page === "sortie") {
    return vueSortie(argument);
  }
  if (page === "discographie") {
    return vueDiscographie(decodeURIComponent(argument || ""), decodeURIComponent(precision || ""));
  }
  if (page === "suivis") {
    return vueSuivis();
  }
  if (page === "importer") {
    return vueImporter();
  }
  if (page === "fichiers") {
    return vueHorsLigne();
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

/** Les longues listes s'affichent par morceaux : il faut d'abord assez de lignes pour descendre jusque-là. */
function retrouverPlace(place) {
  const liste = contenu.querySelector(".zone-liste .liste");
  if (liste && liste.afficherJusqua && place > 0) {
    liste.afficherJusqua(Math.ceil((place + window.innerHeight) / 60));
  }
  window.scrollTo(0, place);
}

function naviguer() {
  const route = location.hash || "#/";
  if (route === routeActuelle) {
    return;
  }
  if (route === "#contenu") {
    // Lien « Aller au contenu » : on reste sur la même page.
    history.replaceState({ rang: rangActuel }, "", routeActuelle);
    contenu.focus();
    return;
  }
  defilements.set(rangActuel, window.scrollY);
  defilements.set(routeActuelle, window.scrollY);
  platine.refermerSansRetour();
  if (vue && vue.detruire) {
    vue.detruire();
  }
  const premiere = routeActuelle === "";
  const { rang, nouvelle } = situer(premiere);
  rangActuel = rang;
  routeActuelle = route;
  vue = creerVue(route);
  const secondaire = SECONDAIRES.find((page) => page.route.test(route));
  contenu.replaceChildren(...(secondaire ? [creerBarre(secondaire.parent, secondaire.telephone)] : []), vue.noeud);
  contenu.classList.toggle("avec-barre", Boolean(secondaire));
  contenu.classList.toggle("barre-telephone", Boolean(secondaire && secondaire.telephone));
  document.title = vue.titre === "Accueil" ? "Sillon" : vue.titre + " | Sillon";
  // En revenant sur ses pas ou sur un onglet, on retrouve sa place. Une page qu'on vient d'ouvrir commence en haut.
  const place = nouvelle ? (secondaire ? 0 : defilements.get(route)) : defilements.get(rang);
  retrouverPlace(place || 0);
  if (!premiere) {
    contenu.focus({ preventScroll: true });
  }
  if (vue.surOuverture) {
    vue.surOuverture();
  }
  rendreNavigation();
}

/** Toucher l'onglet de la page déjà affichée remonte en haut. */
function remonter(evenement) {
  if (evenement.currentTarget.getAttribute("href") === routeActuelle) {
    evenement.preventDefault();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

function rendreNavigation() {
  const nav = document.getElementById("nav-pages");
  const nouvelles = nouveautes.nombreDeNouvelles();
  nav.replaceChildren(...PAGES.map(function (page) {
    const active = page.adresse === routeActuelle
      || (page.adresse === "#/recherche" && routeActuelle.startsWith("#/youtube/"))
      || (page.adresse === "#/reglages" && /^#\/(a-verifier|importer)/.test(routeActuelle))
      || (page.adresse === "#/artistes" && /^#\/(artiste|discographie)\//.test(routeActuelle))
      || (page.adresse === "#/albums" && routeActuelle.startsWith("#/album/"))
      || (page.adresse === "#/nouveautes" && /^#\/(sortie|suivis)/.test(routeActuelle))
      || (page.surTelephone && /^#\/(nouveautes|sortie|suivis|discographie|coeurs|playlist|fichiers|artiste|album|ecoutes)/.test(routeActuelle));
    // Sur le Mac, le nombre de nouveautés. Sur l'iPhone, un point sur « Bibliothèque », qui y mène.
    const duNeuf = (page.adresse === "#/nouveautes" || page.surTelephone) && nouvelles > 0;
    return creer("li", { classe: (page.surTelephone ? "sur-telephone " : "") + (page.surOrdinateur ? "sur-ordinateur" : "") },
      creer("a", { href: page.adresse, "aria-current": active ? "page" : null, onclick: remonter }, icone(page.icone), creer("span", { texte: page.nom }),
        duNeuf ? creer("span", { classe: "nombre", title: "Depuis ta dernière visite", texte: page.surTelephone ? pluriel(nouvelles, "nouveauté") : nouvelles }) : null));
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
  for (const type of ["coeur", "playlist", "titre", "artiste", "sorties", "ecoute", "fichier", "tout", "reglage", "recherches"]) {
    bibliotheque.evenements.addEventListener(type, function (evenement) {
      const id = evenement.detail.id;
      if (type === "coeur") {
        actualiserCoeurs(id);
      }
      if (type === "titre" || type === "fichier") {
        actualiserTitre(id);
      }
      if (["playlist", "sorties", "tout", "reglage"].includes(type)) {
        rendreNavigation();
      }
      transmettre(type, id);
    });
  }
  bibliotheque.evenements.addEventListener("echec-enregistrement", function () {
    annoncer("Sillon n'arrive plus à enregistrer sur cet appareil. Libère de la place.");
  });
  fichiers.evenements.addEventListener("changement", () => transmettre("fichier"));
  bibliotheque.evenements.addEventListener("tout", fichiers.signaler);
  associer.evenements.addEventListener("preparation", () => transmettre("preparation"));
  nouveautes.evenements.addEventListener("changement", () => transmettre("nouveautes"));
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
  const etaitHorsLigne = document.body.classList.contains("hors-ligne");
  document.body.classList.toggle("hors-ligne", !navigator.onLine);
  actualiserLignes();
  if (!navigator.onLine && !etaitHorsLigne) {
    const nombre = fichiers.titresLocaux().length;
    annoncer("Tu es hors connexion.", nombre > 0 && routeActuelle !== "#/fichiers"
      ? { libelle: "Écouter hors ligne", faire: () => { location.hash = "#/fichiers"; } } : null);
  }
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
  await nouveautes.charger();
  const emplacementVideo = platine.installer();
  await lecteur.installer(document.getElementById("son"), emplacementVideo);

  const aGarder = new Set([...lecteur.etat.file, ...lecteur.titresRecents(), ...monmix.etat.ids, ...fichiers.titresLocaux()]);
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
  disques.reprendreVieillesVideos();
  await associer.verifierVieillesVideos().catch((erreur) => console.warn("Vérification des vidéos", erreur));
  photos.completer();
  nouveautes.completer();
  window.addEventListener("online", () => nouveautes.completer()); // sans effet si le dernier passage est récent
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      nouveautes.completer();
    }
  });
}

demarrer().catch(function (erreur) {
  console.error(erreur);
  contenu.replaceChildren(creer("div", { classe: "page" }, creer("h1", { texte: "Sillon ne démarre pas" }),
    creer("p", { texte: "Recharge la page. Si le problème continue, vérifie que la navigation privée est désactivée." }),
    creer("p", { classe: "secondaire", texte: String(erreur && erreur.message) })));
});
