// La platine : le lecteur affiché à droite (Mac) ou en bas (iPhone).
//
// La même platine sert partout ; seul le style change. Le lecteur YouTube n'est jamais
// déplacé dans la page, car cela couperait la musique.

import * as bibliotheque from "./bibliotheque.js";
import * as artistes from "./artistes.js";
import * as lecteur from "./lecteur.js";
import * as minuteur from "./minuteur.js";
import { Disque } from "./disque.js";
import { allerA, definirFermeture } from "./navigation.js";
import { portraitDuTitre } from "./photos.js";
import { confirmer, refuser } from "./verification.js";
import { balayer, bloquerLeClic } from "./gestes.js";
import { creer, icone, boutonIcone, insecables, ouvrirMenu, demanderTexte, annoncer } from "./interface.js";
import { boutonCoeur, choisirPlaylist, menuTitre, ouvrirParoles, rendreTriable, voirArtiste } from "./composants.js";
import { formaterPosition, formaterDuree, pluriel } from "./outils.js";

const SUITE_AFFICHEE = 40;
const HAUTEUR_VIDEO = 200; // YouTube demande au moins 200 × 200 pixels pendant la lecture
const HAUTEUR_PRISE = 26;
const CLE_BANDEAU = "sillon-bandeau";
const elements = {};
let bandeau = lireBandeau(); // { petit, aGauche }
let disque = null;
let glisse = false; // la personne déplace le curseur de lecture
let titreAffiche = null;

export function installer() {
  const platine = document.getElementById("platine");
  elements.platine = platine;
  elements.video = creer("div", { classe: "scene-video" });
  disque = new Disque();
  elements.scene = creer("div", { classe: "scene" }, elements.video, disque.element);
  // Petit bandeau sur iPhone : la vidéo flotte au-dessus, et cette prise la fait passer d'un côté à l'autre.
  elements.prise = creer("button", { type: "button", classe: "scene-prise", "aria-label": "Déplacer la vidéo de l'autre côté", onclick: () => changerBandeau({ aGauche: !bandeau.aGauche }) });
  rendreDeplacable(elements.prise);
  elements.photo = creer("span", { classe: "platine-photo", "aria-hidden": "true" });

  elements.titre = creer("span", { classe: "platine-titre" });
  elements.artiste = creer("span", { classe: "platine-artiste" });
  elements.textes = creer("button", { type: "button", classe: "platine-textes", "aria-label": "Ouvrir le lecteur", onclick: ouvrir }, elements.titre, elements.artiste);
  // Sur grand écran et dans le lecteur ouvert, le nom de l'artiste mène à sa page.
  elements.lienArtiste = creer("button", { type: "button", classe: "platine-lien tronque", onclick: (evenement) => voirArtiste(lecteur.titreActuel(), evenement.currentTarget) });
  elements.message = creer("p", { classe: "platine-message", role: "status" });

  elements.curseur = creer("input", {
    type: "range", min: 0, max: 1000, value: 0, step: 1, "aria-label": "Position dans le titre",
    oninput: function () {
      glisse = true;
      const secondes = (elements.curseur.value / 1000) * lecteur.etat.duree;
      elements.position.textContent = formaterPosition(secondes);
      colorierCurseur(elements.curseur);
    },
    onchange: function () {
      glisse = false;
      lecteur.aller((elements.curseur.value / 1000) * lecteur.etat.duree);
    },
  });
  elements.position = creer("span", { texte: "0:00" });
  elements.duree = creer("span");
  const avance = creer("div", { classe: "avance" }, elements.curseur, creer("div", { classe: "temps" }, elements.position, elements.duree));

  elements.aleatoire = boutonIcone("aleatoire", "Lecture aléatoire", lecteur.basculerAleatoire, { "aria-pressed": "false" });
  elements.precedent = boutonIcone("precedent", "Titre précédent", lecteur.precedent);
  elements.precedent.classList.add("bouton-precedent");
  elements.lire = boutonIcone("lire", "Lire", lecteur.basculer);
  elements.lire.classList.add("bouton-lire");
  elements.suivant = boutonIcone("suivant", "Titre suivant", () => lecteur.suivant());
  elements.repeter = boutonIcone("repeter", "Répéter", lecteur.changerRepetition, { "aria-pressed": "false" });
  elements.aleatoire.classList.add("secondaire-quai");
  elements.repeter.classList.add("secondaire-quai");
  const commandes = creer("div", { classe: "commandes" }, elements.aleatoire, elements.precedent, elements.lire, elements.suivant, elements.repeter);
  elements.taille = boutonIcone("descendre", "Réduire le bandeau", () => changerBandeau({ petit: !bandeau.petit }));
  elements.taille.classList.add("bouton-taille");

  elements.actions = creer("div", { classe: "platine-actions" });
  elements.arret = creer("p", { classe: "secondaire petit platine-arret", hidden: true });
  elements.doute = creer("div", { classe: "platine-doute", hidden: true });
  elements.volume = creer("input", {
    type: "range", min: 0, max: 100, value: 100, "aria-label": "Volume",
    oninput: function () {
      colorierCurseur(elements.volume);
      lecteur.definirVolume(elements.volume.value / 100);
    },
  });
  const volume = creer("div", { classe: "volume" }, icone("volume"), elements.volume);

  // Ce que la personne a ajouté à la file, puis la suite de la liste en cours.
  elements.file = creer("ol", { classe: "liste suite" });
  elements.teteFile = creer("div", { classe: "section-tete" }, creer("h2", { texte: "Dans la file" }),
    creer("button", { type: "button", classe: "bouton-texte", texte: "Vider", onclick: viderLaFile }));
  elements.suite = creer("ol", { classe: "liste suite" });
  elements.titreSuite = creer("h2", { classe: "tronque" });
  elements.teteSuite = creer("div", { classe: "section-tete" }, elements.titreSuite,
    boutonIcone("points", "Actions pour la file", menuDeLaFile));
  elements.resteSuite = creer("p", { classe: "secondaire" });
  const suite = creer("div", { classe: "platine-suite" }, elements.teteFile, elements.file, elements.teteSuite, elements.suite, elements.resteSuite);
  rendreTriable(elements.file, function (de, vers) {
    const premier = lecteur.etat.index + 1;
    lecteur.deplacerDansLaFile(premier + de, premier + vers);
  });
  rendreTriable(elements.suite, function (de, vers) {
    const premier = lecteur.etat.index + 1 + lecteur.etat.attente;
    lecteur.deplacerDansLaFile(premier + de, premier + vers);
  });

  elements.contexte = creer("button", { type: "button", classe: "platine-contexte tronque", onclick: voirContexte });
  const tete = creer("div", { classe: "platine-tete" }, boutonIcone("descendre", "Réduire le lecteur", fermer), elements.contexte);

  const corps = creer("div", { classe: "platine-corps" }, elements.photo, elements.textes, elements.lienArtiste, elements.message, elements.doute, avance, commandes, elements.taille, elements.actions, elements.arret, volume, suite);
  platine.append(tete, elements.scene, elements.prise, corps);

  // Au doigt, comme ailleurs : vers le haut pour ouvrir, vers le bas pour réduire, sur le côté pour changer de titre.
  const surLeBandeau = (action) => () => { if (!estOuverte()) { action(); } };
  balayer(corps, {
    haut: surLeBandeau(ouvrir), bas: surLeBandeau(() => changerBandeau({ petit: true })),
    gauche: surLeBandeau(() => lecteur.suivant()), droite: surLeBandeau(lecteur.precedent),
  });
  balayer(tete, { bas: fermer });

  lecteur.evenements.addEventListener("annonce", (evenement) => annoncer(evenement.detail));
  lecteur.evenements.addEventListener("etat", rendre);
  lecteur.evenements.addEventListener("temps", rendreTemps);
  minuteur.evenements.addEventListener("changement", rendre);
  setInterval(rendreArret, 20000);
  definirFermeture(function (ensuite) {
    if (!estOuverte()) {
      return false;
    }
    window.addEventListener("popstate", ensuite, { once: true });
    fermer();
    return true;
  });
  window.addEventListener("popstate", function () {
    if (estOuverte() && !(history.state && history.state.platine)) {
      platine.classList.remove("ouverte");
      document.body.classList.remove("platine-ouverte");
    }
  });
  window.matchMedia("(min-width: 900px)").addEventListener("change", function () {
    refermerSansRetour();
    rendre();
  });
  new ResizeObserver(mesurer).observe(platine);
  window.addEventListener("resize", mesurer);
  return elements.video;
}

/* ---------- Taille du bandeau (iPhone) ---------- */

function lireBandeau() {
  try {
    return { petit: false, aGauche: false, ...JSON.parse(localStorage.getItem(CLE_BANDEAU)) };
  } catch {
    return { petit: false, aGauche: false };
  }
}

function changerBandeau(choix) {
  bandeau = { ...bandeau, ...choix };
  try {
    localStorage.setItem(CLE_BANDEAU, JSON.stringify(bandeau));
  } catch {
    // Le choix vaut jusqu'à la fermeture de l'app.
  }
  rendreBandeau();
}

/**
 * « fin » : une seule ligne, toujours pour un fichier, au choix pour une vidéo. Tant qu'une vidéo joue,
 * elle reste visible à la taille minimum : elle flotte au-dessus. En pause, il ne reste que la ligne.
 */
function rendreBandeau() {
  const video = lecteur.etat.source === "youtube";
  const enPause = lecteur.etat.statut === "pause" || lecteur.etat.statut === "erreur";
  const fin = !video || bandeau.petit;
  elements.platine.classList.toggle("fin", fin);
  elements.platine.classList.toggle("flottante", video && fin && !enPause);
  elements.platine.classList.toggle("a-gauche", bandeau.aGauche);
  elements.taille.hidden = !video;
  const libelle = fin ? "Agrandir le bandeau" : "Réduire le bandeau";
  if (elements.taille.title !== libelle) {
    elements.taille.replaceChildren(icone(fin ? "monter" : "descendre"));
    elements.taille.title = libelle;
    elements.taille.setAttribute("aria-label", libelle);
  }
  mesurer();
}

/** La prise suit le doigt avec la vidéo, qui se range ensuite du côté le plus proche. */
function rendreDeplacable(prise) {
  prise.addEventListener("pointerdown", function (depart) {
    const libre = window.innerWidth - HAUTEUR_VIDEO;
    let distance = 0;
    prise.setPointerCapture(depart.pointerId);
    function bouger(evenement) {
      const voulue = evenement.clientX - depart.clientX;
      distance = bandeau.aGauche ? Math.max(0, Math.min(libre, voulue)) : Math.min(0, Math.max(-libre, voulue));
      elements.platine.style.setProperty("--decalage", distance + "px");
    }
    function finir() {
      prise.removeEventListener("pointermove", bouger);
      prise.removeEventListener("pointerup", finir);
      prise.removeEventListener("pointercancel", finir);
      elements.platine.style.removeProperty("--decalage");
      if (Math.abs(distance) > 8) {
        bloquerLeClic(prise);
      }
      if (Math.abs(distance) > libre / 2) {
        changerBandeau({ aGauche: !bandeau.aGauche });
      }
    }
    prise.addEventListener("pointermove", bouger);
    prise.addEventListener("pointerup", finir);
    prise.addEventListener("pointercancel", finir);
  });
}

/** Hauteur prise en bas de l'écran : les listes, menus et messages s'arrêtent au-dessus. */
function mesurer() {
  const surTelephone = !window.matchMedia("(min-width: 900px)").matches;
  const platine = elements.platine;
  const visible = !platine.hidden && !estOuverte();
  const flottante = platine.classList.contains("flottante") ? HAUTEUR_VIDEO + HAUTEUR_PRISE : 0;
  const hauteur = surTelephone && visible ? platine.offsetHeight + flottante : 0;
  document.documentElement.style.setProperty("--quai", hauteur + "px");
  document.documentElement.style.setProperty("--bas-de-scene", elements.scene.getBoundingClientRect().bottom + "px");
}

export function estOuverte() {
  return elements.platine.classList.contains("ouverte");
}

function ouvrir() {
  if (window.matchMedia("(min-width: 900px)").matches || estOuverte()) {
    return;
  }
  elements.platine.classList.add("ouverte");
  document.body.classList.add("platine-ouverte");
  history.pushState({ platine: true }, "");
  rendreSuite();
  mesurer();
}

export function fermer() {
  if (estOuverte()) {
    history.back(); // l'événement popstate referme la platine
  }
}

/** Referme sans toucher à l'historique (quand on change de page). */
export function refermerSansRetour() {
  elements.platine.classList.remove("ouverte");
  document.body.classList.remove("platine-ouverte");
}

function colorierCurseur(curseur) {
  const part = (curseur.value - curseur.min) / (curseur.max - curseur.min);
  curseur.style.setProperty("--part", part * 100 + "%");
}

function rendre() {
  const jeu = lecteur.etat;
  const id = lecteur.titreActuel();
  const titre = id ? bibliotheque.titre(id) : null;
  elements.platine.hidden = !titre && !window.matchMedia("(min-width: 900px)").matches;
  elements.platine.classList.toggle("sans-titre", !titre);
  elements.platine.dataset.source = jeu.source === "youtube" ? "youtube" : "disque";
  if (!titre) {
    elements.titre.textContent = "Rien en lecture";
    elements.artiste.textContent = "Choisis un titre ou lance le mix.";
    elements.actions.replaceChildren();
    elements.actions.dataset.cle = "";
    elements.lienArtiste.textContent = "";
    disque.definir([{ id: "sillon", t: "Sillon", a: "Sillon", d: 200 }]);
    mesurer();
    return;
  }

  elements.titre.textContent = titre.t;
  elements.artiste.textContent = titre.a || "Artiste inconnu";
  elements.lienArtiste.textContent = titre.a || "Artiste inconnu";
  elements.lienArtiste.disabled = !titre.a || !bibliotheque.titresUtilises().has(id);
  elements.contexte.textContent = jeu.contexte.nom || "";
  elements.contexte.disabled = adresseDuContexte() === "";
  elements.message.textContent = insecables(jeu.message);
  elements.message.hidden = jeu.message === "";
  elements.platine.classList.toggle("a-toucher", jeu.statut === "attente");

  const enLecture = jeu.statut === "lecture" || jeu.publicite;
  const enCharge = jeu.statut === "chargement" && !jeu.publicite;
  const cle = jeu.publicite ? "publicite" : jeu.statut;
  if (elements.lire.dataset.etat !== cle) {
    elements.lire.dataset.etat = cle;
    elements.lire.replaceChildren(icone(enLecture ? "pause" : "lire"));
    elements.lire.setAttribute("aria-label", enLecture ? "Mettre en pause" : "Lire");
    elements.lire.title = enLecture ? "Mettre en pause" : "Lire";
    elements.lire.classList.toggle("charge", enCharge);
  }
  elements.aleatoire.setAttribute("aria-pressed", String(jeu.aleatoire));
  elements.repeter.setAttribute("aria-pressed", String(jeu.repeter !== "non"));
  elements.repeter.classList.toggle("un-seul", jeu.repeter === "un");
  const libelles = { non: "Répéter", tout: "Répéter toute la liste", un: "Répéter ce titre" };
  elements.repeter.setAttribute("aria-label", libelles[jeu.repeter]);
  elements.repeter.title = libelles[jeu.repeter];

  if (titreAffiche !== id) {
    titreAffiche = id;
    disque.definir([{ id, ...titre }]);
    elements.photo.replaceChildren(portraitDuTitre(titre));
  }
  rendreActions(id, titre);
  elements.volume.value = Math.round(jeu.volume * 100);
  colorierCurseur(elements.volume);
  rendreTemps();
  rendreSuite();
  rendreBandeau();
}

function rendreActions(id, titre) {
  const surYoutube = lecteur.etat.source === "youtube";
  const doute = surYoutube && Boolean(titre.yt && titre.yt.v && titre.yt.doute);
  const autre = lecteur.autreVersion();
  const cle = [id, doute, autre, minuteur.estActif()].join();
  if (elements.actions.dataset.cle === cle) {
    return;
  }
  elements.actions.dataset.cle = cle;
  elements.actions.replaceChildren(
    boutonCoeur(id),
    boutonIcone("plus", "Ajouter à une playlist", (evenement) => choisirPlaylist([id], evenement.currentTarget)),
    boutonIcone("paroles", "Chercher les paroles", () => ouvrirParoles(id)),
    boutonIcone("lune", "Minuteur d'arrêt", ouvrirMinuteur, { "aria-pressed": String(minuteur.estActif()) }),
    autre === "video" ? boutonIcone("video", "Voir la vidéo", lecteur.changerDeVersion) : "",
    autre === "fichier" ? boutonIcone("appareil", "Revenir à mon fichier, sans publicité", lecteur.changerDeVersion) : "",
    boutonIcone("points", "Actions pour ce titre", (evenement) => menuTitre(id, evenement.currentTarget, { depuisLecteur: true })));
  rendreArret();

  elements.doute.hidden = !doute;
  if (doute) {
    elements.doute.replaceChildren(
      creer("p", { texte: "Est-ce la bonne vidéo ?" }),
      creer("button", { type: "button", classe: "bouton", texte: "Oui", onclick: () => confirmer(id) }),
      creer("button", { type: "button", classe: "bouton", texte: "Non", onclick: () => refuser(id) }));
  }
}

/* ---------- D'où vient ce qui joue ---------- */

/** Page de la playlist, de l'album ou de l'artiste en cours. Vide s'il n'y en a pas. */
function adresseDuContexte() {
  const { type, id } = lecteur.etat.contexte;
  const pages = { coeurs: "#/coeurs", fichiers: "#/fichiers", ailleurs: "#/fichiers", recents: "#/ecoutes", top: "#/ecoutes", nouveautes: "#/nouveautes", verifier: "#/a-verifier", mix: "#/" };
  if (type === "playlist") {
    return bibliotheque.playlist(id) ? "#/playlist/" + id : "";
  }
  if (type === "artiste" || type === "invite") {
    return artistes.artiste(id) ? artistes.adresseArtiste(id) : "";
  }
  if (type === "album") {
    return artistes.album(id) ? artistes.adresseAlbum(id) : "";
  }
  if (type === "disque") {
    return "#/sortie/" + id;
  }
  return pages[type] || "";
}

function voirContexte() {
  allerA(adresseDuContexte());
}

/* ---------- Minuteur ---------- */

function ouvrirMinuteur(evenement) {
  const durees = [[15, "15 minutes"], [30, "30 minutes"], [45, "45 minutes"], [60, "1 heure"]];
  ouvrirMenu(evenement.currentTarget, "Arrêter la musique dans", [
    ...durees.map(([minutes, libelle]) => ({ icone: "horloge", libelle, faire: () => minuteur.programmer(minutes) })),
    { icone: "suivant", libelle: "À la fin de ce titre", faire: minuteur.finDuTitre },
    minuteur.estActif() ? { icone: "fermer", libelle: "Annuler le minuteur", faire: minuteur.annuler } : null,
  ]);
}

function rendreArret() {
  const texte = minuteur.description();
  elements.arret.hidden = texte === "";
  elements.arret.textContent = texte;
}

/* ---------- File d'attente ---------- */

function viderLaFile() {
  lecteur.viderLaFile();
  annoncer("File vidée.");
}

function menuDeLaFile(evenement) {
  ouvrirMenu(evenement.currentTarget, "File de lecture", [
    { icone: "bibliotheque", libelle: "Enregistrer comme playlist", faire: enregistrerLaFile },
    lecteur.etat.attente > 0 ? { icone: "corbeille", libelle: "Vider la file", faire: viderLaFile } : null,
  ]);
}

/** Le titre en cours et ce qui suit, 200 titres au plus. */
async function enregistrerLaFile() {
  const ids = [...new Set(lecteur.etat.file.slice(lecteur.etat.index, lecteur.etat.index + 200))];
  const nom = await demanderTexte({ titre: "Enregistrer la file", libelle: "Nom de la playlist", valeur: lecteur.etat.contexte.nom, bouton: "Enregistrer" });
  if (nom) {
    bibliotheque.creerPlaylist(nom, ids);
    annoncer("« " + nom + " » créée avec " + pluriel(ids.length, "titre") + ".");
  }
}

function rendreTemps() {
  const jeu = lecteur.etat;
  const part = jeu.duree > 0 ? Math.min(1, jeu.position / jeu.duree) : 0;
  if (!glisse) {
    elements.curseur.value = Math.round(part * 1000);
    elements.position.textContent = formaterPosition(jeu.position);
    colorierCurseur(elements.curseur);
  }
  elements.curseur.setAttribute("aria-valuetext", formaterPosition(jeu.position) + " sur " + formaterPosition(jeu.duree));
  elements.duree.textContent = formaterDuree(jeu.duree);
  if (jeu.source !== "youtube") {
    disque.avancer(jeu.index >= 0 ? 0 : -1, part, jeu.statut === "lecture");
  }
}

let suiteAffichee = "";

function rendreSuite() {
  const jeu = lecteur.etat;
  const cachee = !window.matchMedia("(min-width: 900px)").matches && !estOuverte();
  if (cachee) {
    return;
  }
  const debutFile = jeu.index + 1;
  const debutSuite = debutFile + jeu.attente;
  const ajoutes = jeu.file.slice(debutFile, debutSuite);
  const suivants = jeu.file.slice(debutSuite, debutSuite + SUITE_AFFICHEE);
  const cle = debutFile + "|" + ajoutes.join() + "|" + suivants.join() + "|" + jeu.contexte.nom;
  if (cle === suiteAffichee) {
    return;
  }
  suiteAffichee = cle;
  elements.teteFile.hidden = ajoutes.length === 0;
  elements.file.replaceChildren(...ajoutes.map((id, i) => ligneSuite(id, debutFile + i)));
  const reste = jeu.file.length - debutSuite - suivants.length;
  elements.teteSuite.hidden = suivants.length === 0;
  const nomme = jeu.contexte.nom && jeu.contexte.type !== "file";
  elements.titreSuite.replaceChildren(nomme ? "Ensuite : " : "Ensuite",
    nomme ? creer("button", { type: "button", classe: "lien-contexte", texte: jeu.contexte.nom, onclick: voirContexte, disabled: adresseDuContexte() === "" }) : "");
  elements.suite.replaceChildren(...suivants.map((id, i) => ligneSuite(id, debutSuite + i)));
  elements.resteSuite.textContent = reste > 0 ? "et " + pluriel(reste, "autre titre", "autres titres") : "";
}

function ligneSuite(id, place) {
  const titre = bibliotheque.titre(id);
  return creer("li", { classe: "ligne" },
    creer("button", { type: "button", classe: "ligne-principal", onclick: () => lecteur.allerAuTitre(place) },
      creer("span", { classe: "ligne-etiquette" }, portraitDuTitre(titre)),
      creer("span", { classe: "ligne-textes" },
        creer("span", { classe: "ligne-titre" }, creer("span", { classe: "tronque", texte: titre.t })),
        creer("span", { classe: "ligne-artiste tronque", texte: titre.a }))),
    boutonIcone("fermer", "Retirer « " + titre.t + " » de la file", () => lecteur.retirerDeLaFile(place)),
    creer("span", { classe: "poignee", "aria-hidden": "true" }, icone("poignee")));
}
