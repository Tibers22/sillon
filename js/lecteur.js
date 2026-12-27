// Le lecteur : gère la file d'attente et choisit, pour chaque titre, le fichier de
// l'appareil s'il existe, sinon la vidéo YouTube.

import { lire as lireBase, ecrire, ecrireEnPartant, reprendreCopie } from "./base.js";
import * as bibliotheque from "./bibliotheque.js";
import * as fichiers from "./fichiers.js";
import * as associer from "./associer.js";
import * as youtube from "./youtube.js";
import * as son from "./son.js";
import * as video from "./video.js";
import * as ordre from "./file.js";
import { garderAllume } from "./ecran.js";
import { melanger } from "./mix.js";
import { temporiser } from "./outils.js";

/** Événements : « etat » (titre, lecture, file), « temps » (position) et « annonce » (un message pour la personne). */
export const evenements = new EventTarget();

export const etat = {
  file: [],
  index: -1,
  attente: 0, // titres ajoutés « à la file », placés juste après celui en cours (voir file.js)
  initial: [],
  ancre: -1,
  source: null, // « fichier » ou « youtube »
  statut: "arret", // arret, chargement, lecture, pause, attente (appui sur la vidéo), erreur
  publicite: false, // YouTube passe une publicité avant le titre (le statut reste « chargement »)
  message: "",
  position: 0,
  duree: 0,
  aleatoire: false,
  repeter: "non", // non, tout, un
  contexte: { type: "", nom: "" },
  volume: 1,
  arretEnFin: false, // minuteur : s'arrêter à la fin du titre en cours
};

const appareil = bibliotheque.nomAppareil();
const surMobile = appareil === "iPhone" || appareil === "iPad";

let demande = 0; // numéro de la dernière demande : une réponse en retard est ignorée
let echecsDeSuite = 0;
let suiteDuMix = null;
let ecouteNotee = false;
let suivantPrepare = null; // { place, ouvert } : prochain fichier déjà prêt
let rechercheAnticipee = 0;
let lisaitAvantMasquage = false;
let videoVoulue = ""; // titre dont la personne veut voir la vidéo alors que son fichier est sur l'appareil

function signaler(nom) {
  evenements.dispatchEvent(new Event(nom));
}

function changer(modifications) {
  if (modifications.statut) {
    etat.publicite = false;
  }
  Object.assign(etat, modifications);
  signaler("etat");
  memoriser();
  majVerrouEcran();
}

export function titreActuel() {
  return etat.index >= 0 ? etat.file[etat.index] : null;
}

/* ---------- Démarrage de l'app ---------- */

export async function installer(baliseSon, emplacementVideo) {
  son.installer(baliseSon);
  video.installer(emplacementVideo);
  brancherSon();
  brancherVideo();
  brancherEcranVerrouille();
  document.addEventListener("visibilitychange", surVisibilite);
  window.addEventListener("pagehide", () => ecrireEnPartant("lecture", aMemoriser()));

  bibliotheque.reprendreAnciennesEcoutes((await lireBase("etat", "ecoutes")) || []);
  const enregistree = await lireBase("etat", "lecture");
  const copie = reprendreCopie("lecture");
  const derniere = copie && (!enregistree || copie.le >= (enregistree.le || 0)) ? copie : enregistree;
  if (derniere && Array.isArray(derniere.file)) {
    const connu = (id) => Boolean(bibliotheque.titre(id));
    const titre = bibliotheque.titre(derniere.file[derniere.index]);
    if (titre) {
      const finDeFile = derniere.index + 1 + (derniere.attente || 0);
      const initial = (derniere.initial || derniere.ordreInitial || derniere.file).filter(connu);
      Object.assign(etat, {
        file: derniere.file.filter(connu),
        index: derniere.file.slice(0, derniere.index).filter(connu).length,
        attente: derniere.file.slice(derniere.index + 1, finDeFile).filter(connu).length,
        initial, ancre: derniere.ancre === undefined ? initial.indexOf(derniere.file[derniere.index]) : Math.min(derniere.ancre, initial.length - 1),
        position: derniere.position || 0, duree: titre.d || 0, statut: "pause",
        aleatoire: Boolean(derniere.aleatoire), repeter: derniere.repeter || "non", contexte: derniere.contexte || etat.contexte,
      });
    }
    etat.volume = derniere.volume === undefined ? 1 : derniere.volume;
    son.volume(etat.volume);
    video.volume(etat.volume);
  }
  signaler("etat");
}

const memoriser = temporiser(memoriserMaintenant, 1500);

function aMemoriser() {
  return {
    file: etat.file, index: etat.index, attente: etat.attente, initial: etat.initial, ancre: etat.ancre,
    position: etat.position, aleatoire: etat.aleatoire, repeter: etat.repeter, contexte: etat.contexte, volume: etat.volume,
    le: Date.now(),
  };
}

function memoriserMaintenant() {
  ecrire("etat", "lecture", aMemoriser()).catch((erreur) => console.warn("File de lecture non enregistrée", erreur));
}

/* ---------- Lancer un titre ---------- */

/** Vrai si ce titre peut être lu tout de suite, sans dépasser le quota ni avoir besoin du réseau. */
export function lisible(id) {
  if (fichiers.empreinteLocale(id)) {
    return true;
  }
  if (!navigator.onLine || (surMobile && document.visibilityState === "hidden")) {
    return false; // YouTube ne joue pas écran verrouillé
  }
  const titre = bibliotheque.titre(id);
  if (titre.yt && titre.yt.v) {
    return true;
  }
  if (titre.yt && titre.yt.vide) {
    return false; // déjà cherché sans succès
  }
  return youtube.clePresente() && youtube.recherchesRestantes() > 0;
}

/** Lance une liste à partir d'un titre. Avec dansLOrdre, la lecture aléatoire est désactivée. */
export function jouerListe(ids, index = 0, contexte = { type: "", nom: "" }, { dansLOrdre = false } = {}) {
  son.debloquer();
  if (dansLOrdre) {
    etat.aleatoire = false;
  }
  echecsDeSuite = 0;
  ordre.lancer(etat, ids, index, { aleatoire: etat.aleatoire && contexte.type !== "mix" });
  etat.contexte = contexte;
  return demarrer(etat.index);
}

/** Lance une liste en mode aléatoire, en commençant par un titre lisible. */
export function jouerEnAleatoire(ids, contexte) {
  son.debloquer();
  const tirage = melanger(ids);
  const premier = tirage.find((id) => lisible(id)) || tirage[0];
  echecsDeSuite = 0;
  ordre.lancer(etat, ids, ids.indexOf(premier), { aleatoire: true });
  Object.assign(etat, { contexte, aleatoire: true });
  return demarrer(etat.index);
}

/** Lance le titre qui se trouve à cette place dans la file. */
async function demarrer(place, depart = 0) {
  const numero = ++demande;
  const id = etat.file[place];
  const titre = bibliotheque.titre(id);
  if (!titre) {
    return;
  }
  const prepare = suivantPrepare && suivantPrepare.place === place ? suivantPrepare.ouvert : null;
  suivantPrepare = null;
  ordre.placer(etat, place); // tout de suite : la file vient peut-être de changer
  ecouteNotee = false;
  prolongerLeMix();
  if (videoVoulue !== id) {
    videoVoulue = "";
  }
  const empreinte = videoVoulue === id ? null : fichiers.empreinteLocale(id);

  try {
    if (empreinte) {
      video.arreter();
      // Quand le fichier est déjà prêt, rien n'attend ici : iOS exige un enchaînement immédiat
      // quand l'écran est verrouillé.
      const ouvert = prepare || (await fichiers.ouvrirFichier(empreinte));
      if (numero !== demande) {
        return;
      }
      const lecture = son.lire(ouvert.adresse, depart);
      changer({ source: "fichier", statut: "chargement", message: "", position: depart, duree: titre.d || 0 });
      decrireEcranVerrouille(titre, ouvert.pochette);
      await lecture;
      if (numero === demande) {
        echecsDeSuite = 0;
        preparerSuivant();
      }
      return;
    }

    son.arreter();
    effacerEcranVerrouille();
    const dejaTrouvee = titre.yt && titre.yt.v;
    if (!dejaTrouvee) {
      video.arreter(); // sinon la vidéo précédente continuerait pendant la recherche
    }
    changer({
      source: "youtube", statut: "chargement", position: depart, duree: titre.d || 0,
      message: dejaTrouvee ? "" : "Je cherche la vidéo…",
    });
    if (!navigator.onLine) {
      throw new youtube.ErreurYoutube("reseau", "Hors connexion : ce titre n'est pas sur cet appareil.");
    }
    const idVideo = dejaTrouvee || (await associer.videoPour(id));
    if (numero !== demande) {
      return;
    }
    if (etat.message !== "") {
      changer({ message: "" });
    }
    await video.lire(idVideo, depart);
  } catch (erreur) {
    if (numero === demande && erreur.name !== "AbortError") {
      echec(erreur);
    }
  }
}

/** Passe du fichier à la vidéo du même titre, ou l'inverse, au même endroit. Le titre suivant reprend son fichier. */
export function changerDeVersion() {
  const id = titreActuel();
  const dejaNotee = ecouteNotee;
  videoVoulue = videoVoulue === id ? "" : id;
  demarrer(etat.index, etat.position);
  ecouteNotee = dejaNotee; // c'est la même écoute
}

/** L'autre version proposée pour le titre en cours : « video » pour un fichier, « fichier » pour une vidéo, ou rien. */
export function autreVersion() {
  const id = titreActuel();
  if (!id || !fichiers.empreinteLocale(id)) {
    return "";
  }
  if (etat.source === "youtube") {
    return "fichier";
  }
  const { yt } = bibliotheque.titre(id);
  const trouvable = yt && (yt.v || yt.vide) ? Boolean(yt.v) : youtube.clePresente();
  return navigator.onLine && trouvable ? "video" : "";
}

function echec(erreur) {
  if (videoVoulue !== "" && videoVoulue === titreActuel()) {
    // La vidéo demandée ne marche pas : le fichier reprend.
    evenements.dispatchEvent(new CustomEvent("annonce", { detail: erreur.message }));
    changerDeVersion();
    return;
  }
  if (erreur.name === "NotAllowedError") {
    changer({ statut: "pause", message: "Appuie sur lecture pour lancer le son." });
    return;
  }
  video.arreter();
  echecsDeSuite++;
  changer({ statut: "erreur", message: erreur.message || "Ce titre ne peut pas être lu." });
  const raisonGenerale = ["reseau", "cle-absente", "cle-refusee"].includes(erreur.code);
  if (!raisonGenerale && echecsDeSuite < 4) {
    const numero = demande;
    setTimeout(function () {
      if (numero === demande) {
        suivant({ automatique: true });
      }
    }, 2500);
  }
}

/* ---------- Commandes ---------- */

export function basculer() {
  if (etat.index < 0) {
    return;
  }
  son.debloquer();
  if (etat.statut === "lecture" || etat.publicite) {
    if (etat.source === "fichier") {
      son.pause();
    } else {
      arreterVideo();
    }
    return;
  }
  if (etat.source === null || etat.statut === "erreur") {
    // Première lecture après l'ouverture de l'app : on reprend où on s'était arrêté.
    echecsDeSuite = 0;
    demarrer(etat.index, etat.statut === "erreur" ? 0 : etat.position);
    return;
  }
  if (etat.source === "fichier") {
    son.reprendre().catch(echec);
  } else {
    reprendreVideo();
  }
}

/** YouTube signale la pause d'une vidéo, mais pas celle d'une publicité. */
function arreterVideo() {
  video.pause();
  if (etat.publicite) {
    changer({ statut: "pause", message: "" });
  }
}

/** Dans un bandeau réduit, la vidéo en pause est cachée : elle redevient visible avant de jouer. */
function reprendreVideo() {
  changer({ statut: "chargement" });
  video.reprendre();
}

function trouverSuivant(depuis) {
  for (let i = depuis; i < etat.file.length; i++) {
    if (lisible(etat.file[i])) {
      return i;
    }
  }
  return -1;
}

export async function suivant({ automatique = false } = {}) {
  if (etat.index < 0) {
    return;
  }
  if (automatique && etat.arretEnFin) {
    arreterIci();
    return;
  }
  if (automatique && etat.repeter === "un") {
    demarrer(etat.index);
    return;
  }
  let prochain = trouverSuivant(etat.index + 1);
  if (prochain === -1 && etat.repeter === "tout") {
    prochain = trouverSuivant(0);
  }
  if (prochain === -1) {
    terminer(automatique);
    return;
  }
  demarrer(prochain);
}

/** Le minuteur demandait de s'arrêter après ce titre. */
function arreterIci() {
  demande++;
  son.pause();
  video.pause();
  changer({ arretEnFin: false, statut: "pause", position: 0, message: "" });
}

/** Met en pause, quel que soit le lecteur utilisé. */
export function mettreEnPause() {
  if (etat.statut === "lecture" || etat.statut === "chargement") {
    son.pause();
    arreterVideo();
  }
}

/** Baisse le son sans changer le réglage de la personne (minuteur). Sans effet sur iPhone, où iOS garde la main. */
export function attenuer(part) {
  son.volume(etat.volume * part);
  video.volume(etat.volume * part);
}

export function definirArretEnFin(oui) {
  changer({ arretEnFin: oui });
  preparerSuivant();
}

function terminer(automatique) {
  const resteDesTitres = etat.index < etat.file.length - 1;
  if (!automatique && !resteDesTitres) {
    return;
  }
  demande++;
  son.pause();
  video.pause();
  let message = "";
  if (resteDesTitres) {
    if (!navigator.onLine) {
      message = "Hors connexion : les titres suivants ne sont pas sur cet appareil.";
    } else if (document.visibilityState === "hidden") {
      message = "YouTube ne joue pas écran verrouillé. Appuie sur suivant pour continuer.";
    } else if (youtube.recherchesRestantes() === 0) {
      message = youtube.messageQuota();
    }
  }
  changer({ statut: "pause", position: 0, message });
}

export function precedent() {
  if (etat.index < 0) {
    return;
  }
  let cible = etat.index - 1;
  while (cible >= 0 && !lisible(etat.file[cible])) {
    cible--;
  }
  if (etat.position > 4 || cible < 0) {
    aller(0);
  } else {
    demarrer(cible);
  }
}

export function allerAuTitre(index) {
  son.debloquer();
  echecsDeSuite = 0;
  demarrer(index);
}

/** Va au titre qui a ce rang dans la liste lancée (le mix de l'accueil), où qu'il soit dans la file. */
export function allerAuRang(rang) {
  const id = etat.initial[rang];
  let place = etat.file.indexOf(id, etat.index + 1 + etat.attente);
  if (place === -1) {
    place = etat.file.lastIndexOf(id, etat.index);
  }
  if (place >= 0) {
    allerAuTitre(place);
  }
}

export function aller(secondes) {
  const cible = Math.max(0, Math.min(secondes, etat.duree || secondes));
  if (etat.source === "fichier") {
    son.aller(cible);
  } else if (etat.source === "youtube") {
    video.aller(cible);
  }
  etat.position = cible;
  signaler("temps");
  majPositionVerrouillee();
}

export function definirVolume(valeur) {
  son.volume(valeur);
  video.volume(valeur);
  changer({ volume: valeur });
}

export function basculerAleatoire() {
  if (etat.index >= 0) {
    ordre.changerAleatoire(etat, !etat.aleatoire);
  }
  changer({ aleatoire: !etat.aleatoire });
  preparerSuivant();
}

export function changerRepetition() {
  const suite = { non: "tout", tout: "un", un: "non" };
  changer({ repeter: suite[etat.repeter] });
  preparerSuivant();
}

/** Donne au lecteur la fonction qui tire les titres suivants d'un mix. */
export function definirSuiteDuMix(fonction) {
  suiteDuMix = fonction;
}

/** Un mix ne s'arrête pas : quand son dernier titre commence, on en tire d'autres. */
function prolongerLeMix() {
  const dernier = etat.index + etat.attente >= etat.file.length - 1;
  if (etat.contexte.type === "mix" && suiteDuMix && dernier) {
    ordre.prolonger(etat, suiteDuMix(etat.contexte, new Set(etat.file.slice(-60))));
  }
}

/* ---------- File d'attente ---------- */

/** Rien n'a encore été lancé : le titre se place dans le lecteur, en pause. */
function poser(ids) {
  ordre.lancer(etat, ids, 0);
  const titre = bibliotheque.titre(ids[0]);
  changer({ contexte: { type: "file", nom: "File d'attente" }, source: null, statut: "pause", position: 0, duree: titre.d || 0, message: "" });
}

function fileModifiee() {
  changer({});
  preparerSuivant();
}

export function lireEnsuite(id) {
  if (etat.index < 0) {
    poser([id]);
    return;
  }
  ordre.lireEnsuite(etat, id);
  fileModifiee();
}

/** Ajoute à la file, avant la suite de la liste en cours. Renvoie les titres ajoutés (sans ceux qui y étaient déjà). */
export function ajouterALaFile(ids) {
  if (etat.index < 0) {
    poser(ids);
    return ids;
  }
  const ajoutes = ordre.ajouter(etat, ids);
  fileModifiee();
  return ajoutes;
}

/** Annule un ajout qui vient d'être fait. */
export function annulerAjout(ids) {
  for (const id of ids) {
    const place = etat.file.indexOf(id, etat.index + 1);
    if (place >= 0 && place <= etat.index + etat.attente) {
      ordre.retirer(etat, place);
    }
  }
  fileModifiee();
}

export function retirerDeLaFile(place) {
  ordre.retirer(etat, place);
  fileModifiee();
}

/** Le titre quitte la bibliothèque : il quitte aussi la suite. S'il est en train de jouer, le suivant commence. */
export function oublier(id) {
  for (let place = etat.file.length - 1; place > etat.index; place--) {
    if (etat.file[place] === id) {
      ordre.retirer(etat, place);
    }
  }
  fileModifiee();
  if (titreActuel() === id && etat.statut !== "pause") {
    if (trouverSuivant(etat.index + 1) >= 0) {
      suivant();
    } else {
      mettreEnPause();
    }
  }
}

export function viderLaFile() {
  ordre.vider(etat);
  fileModifiee();
}

export function deplacerDansLaFile(de, vers) {
  ordre.deplacer(etat, de, vers, etat.aleatoire);
  fileModifiee();
}

/** Relance le titre en cours, dont la vidéo vient de changer. */
export function rejouer() {
  demarrer(etat.index);
}

/** L'utilisateur choisit une autre vidéo pour un titre. */
export function choisirVideo(id, idVideo) {
  bibliotheque.definirVideo(id, idVideo, { choisie: true });
  if (titreActuel() === id) {
    videoVoulue = fichiers.empreinteLocale(id) ? id : "";
    demarrer(etat.index, etat.source === "fichier" ? etat.position : 0);
  }
}

/* ---------- Préparer la suite ---------- */

/** Ouvre le prochain fichier à l'avance, pour enchaîner même écran verrouillé. */
async function preparerSuivant() {
  suivantPrepare = null;
  son.annoncerSuivant(false);
  if (etat.source !== "fichier" || etat.index < 0 || etat.arretEnFin) {
    return;
  }
  if (etat.repeter === "un") {
    son.boucler();
    return;
  }
  const numero = demande;
  let prochain = trouverSuivant(etat.index + 1);
  if (prochain === -1 && etat.repeter === "tout") {
    prochain = trouverSuivant(0);
  }
  if (prochain === -1 || !fichiers.empreinteLocale(etat.file[prochain])) {
    return; // rien après, ou un titre YouTube : on attend la fin normale
  }
  const empreinte = fichiers.empreinteLocale(etat.file[prochain]);
  const ouvert = await fichiers.ouvrirFichier(empreinte);
  if (numero !== demande) {
    return;
  }
  suivantPrepare = { place: prochain, ouvert };
  son.annoncerSuivant(true);
  fichiers.libererSauf([empreinte, fichiers.empreinteLocale(titreActuel())]);
}

/** Cherche la vidéo du titre suivant un peu avant la fin, pour éviter une attente. */
function anticiperRecherche() {
  const bientotFini = etat.duree > 0 && etat.duree - etat.position < 25;
  if (!bientotFini || rechercheAnticipee === demande || etat.repeter === "un" || etat.arretEnFin) {
    return;
  }
  rechercheAnticipee = demande;
  const prochain = trouverSuivant(etat.index + 1);
  if (prochain === -1) {
    return;
  }
  const id = etat.file[prochain];
  const titre = bibliotheque.titre(id);
  if (!fichiers.empreinteLocale(id) && !(titre.yt && titre.yt.v)) {
    associer.videoPour(id).catch(() => {});
  }
}

/* ---------- Événements des deux lecteurs ---------- */

function brancherSon() {
  son.evenements.addEventListener("lecture", () => changer({ statut: "lecture", message: "" }));
  son.evenements.addEventListener("pause", () => changer({ statut: "pause" }));
  son.evenements.addEventListener("temps", () => surTemps(son.position(), son.duree()));
  son.evenements.addEventListener("fin", () => suivant({ automatique: true }));
  son.evenements.addEventListener("enchainer", function () {
    if (suivantPrepare) {
      demarrer(suivantPrepare.place);
    } else {
      suivant({ automatique: true });
    }
  });
  son.evenements.addEventListener("erreur", () => echec(new Error("Ce fichier ne peut pas être lu sur cet appareil.")));
}

function brancherVideo() {
  video.evenements.addEventListener("lecture", function () {
    echecsDeSuite = 0;
    changer({ statut: "lecture", message: "" });
  });
  video.evenements.addEventListener("pause", () => changer({ statut: "pause" }));
  video.evenements.addEventListener("chargement", function () {
    if (etat.statut !== "lecture") {
      changer({ statut: "chargement" });
    }
  });
  video.evenements.addEventListener("publicite", function () {
    const message = "Publicité YouTube. Le titre suit.";
    if (!etat.publicite) {
      changer({ statut: "chargement", message, publicite: true });
    }
  });
  video.evenements.addEventListener("bloquee", () => changer({ statut: "attente", message: "Appuie sur la vidéo pour lancer la musique." }));
  video.evenements.addEventListener("temps", () => surTemps(video.position(), video.duree()));
  video.evenements.addEventListener("fin", () => suivant({ automatique: true }));
  video.evenements.addEventListener("erreur", (evenement) => videoIllisible(evenement.detail));
}

/** La vidéo est supprimée ou interdite hors de YouTube : on essaie la suivante dans les propositions. */
async function videoIllisible({ code, video: idVideo }) {
  const id = titreActuel();
  if (!id || etat.source !== "youtube") {
    return;
  }
  if (code === 153) {
    echec(new Error("YouTube refuse ce lecteur (erreur 153). Recharge l'app."));
    return;
  }
  bibliotheque.refuserVideo(id, idVideo);
  if (bibliotheque.videosRefusees(id).length > 4) {
    echec(new Error("Aucune vidéo lisible pour ce titre. Essaie « Changer de vidéo »."));
    return;
  }
  demarrer(etat.index, videoVoulue === id ? etat.position : 0);
}

function surTemps(position, duree) {
  etat.position = position;
  if (duree > 0) {
    if (Math.abs(duree - etat.duree) > 1) {
      etat.duree = duree;
      signaler("etat");
      majPositionVerrouillee();
    }
    etat.duree = duree;
  }
  signaler("temps");
  if (!ecouteNotee && (position > 30 || (etat.duree > 0 && position > etat.duree / 2))) {
    ecouteNotee = true;
    bibliotheque.noterEcoute(titreActuel());
  }
  anticiperRecherche();
}

/** Titres écoutés il y a peu, pour que le mix se répète moins. */
export function titresRecents() {
  return new Set(bibliotheque.ecoutesRecentes().map((ecoute) => ecoute.id));
}

/* ---------- iPhone : arrière-plan et écran ---------- */

function surVisibilite() {
  if (document.visibilityState === "hidden") {
    lisaitAvantMasquage = etat.source === "youtube" && (etat.statut === "lecture" || etat.statut === "chargement");
    memoriserMaintenant();
    if (surMobile) {
      preparerSuivant();
    }
    return;
  }
  // iOS met la vidéo en pause quand on quitte l'app : on la relance au retour.
  if (surMobile && lisaitAvantMasquage && etat.source === "youtube" && etat.statut !== "lecture") {
    reprendreVideo();
  }
  lisaitAvantMasquage = false;
  majVerrouEcran();
}

/** Pendant une vidéo (ou sa publicité), l'écran de l'iPhone reste allumé : s'il s'éteignait, YouTube s'arrêterait. */
function majVerrouEcran() {
  if (surMobile) {
    const enMarche = etat.statut === "lecture" || etat.statut === "chargement";
    garderAllume("video", etat.source === "youtube" && enMarche);
  }
}

/* ---------- Commandes de l'écran verrouillé et des touches du clavier ---------- */

function brancherEcranVerrouille() {
  if (!navigator.mediaSession) {
    return;
  }
  const actions = {
    play: () => basculerVers("lecture"),
    pause: () => basculerVers("pause"),
    previoustrack: () => precedent(),
    nexttrack: () => suivant(),
    seekto: (details) => aller(details.seekTime),
  };
  for (const [nom, action] of Object.entries(actions)) {
    try {
      navigator.mediaSession.setActionHandler(nom, action);
    } catch {
      // Cette commande n'existe pas dans ce navigateur.
    }
  }
}

function basculerVers(voulu) {
  if ((voulu === "lecture") !== (etat.statut === "lecture")) {
    basculer();
  }
}

function decrireEcranVerrouille(titre, pochette) {
  if (!navigator.mediaSession || !window.MediaMetadata) {
    return;
  }
  const image = pochette || new URL("icones/icone-512.png", document.baseURI).href;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: titre.t,
    artist: titre.a,
    album: titre.al || "",
    artwork: [{ src: image, sizes: "512x512", type: pochette ? "image/jpeg" : "image/png" }],
  });
}

function effacerEcranVerrouille() {
  if (navigator.mediaSession) {
    navigator.mediaSession.metadata = null;
  }
}

function majPositionVerrouillee() {
  if (etat.source !== "fichier" || !navigator.mediaSession || !navigator.mediaSession.setPositionState || !etat.duree) {
    return;
  }
  try {
    navigator.mediaSession.setPositionState({
      duration: etat.duree, position: Math.min(etat.position, etat.duree), playbackRate: 1,
    });
  } catch {
    // Position refusée par le navigateur : l'écran verrouillé se débrouille sans.
  }
}
