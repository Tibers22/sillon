// Relier un titre de la bibliothèque à sa vidéo YouTube, et préparer les titres à l'avance.
//
// Une recherche coûte cher (100 par jour). Chacune rapporte donc beaucoup de vidéos, et Sillon
// regarde si d'autres titres de la bibliothèque s'y trouvent aussi.

import { lire, ecrire } from "./base.js";
import * as bibliotheque from "./bibliotheque.js";
import * as youtube from "./youtube.js";
import * as photos from "./photos.js";
import { empreinteLocale } from "./fichiers.js";
import { clesDuTitre } from "./artistes.js";
import { garderAllume } from "./ecran.js";
import { meilleure, classer, noter, SEUIL_POSSIBLE, SEUIL_SUR } from "./association.js";
import { compacter, listeArtistes, nomsDeGroupes, sansInvites } from "./outils.js";

export const evenements = new EventTarget();
const enCours = new Map();
let passage = Promise.resolve(0); // dernier examen des autres vidéos trouvées par une recherche

/**
 * « Provided to YouTube by » figure dans la description de chaque version audio officielle.
 * L'ajouter fait remonter ces versions, celle du titre et celles d'autres titres de l'artiste.
 */
export function requetePour(titre) {
  return (titre.a.replaceAll(",", " ") + " " + sansInvites(titre.t) + ' "Provided to YouTube by"').replace(/\s+/g, " ").trim();
}

/** Renvoie l'identifiant de la vidéo à lire. Coûte une recherche la première fois. */
export async function videoPour(id) {
  const titre = bibliotheque.titre(id);
  if (titre.yt && titre.yt.v) {
    return titre.yt.v;
  }
  if (!enCours.has(id)) {
    enCours.set(id, trouver(id).finally(() => enCours.delete(id)));
  }
  return enCours.get(id);
}

async function trouver(id) {
  if (disques.has(id)) {
    await relierDisque(id);
    const { yt } = bibliotheque.titre(id);
    if (yt && yt.v) {
      return yt.v;
    }
  }
  const titre = bibliotheque.titre(id);
  const videos = await youtube.chercherVideos(requetePour(titre), 50);
  const choix = meilleure(titre, videos, bibliotheque.videosRefusees(id));
  if (choix) {
    bibliotheque.definirVideo(id, choix.video.id, { sure: choix.sure, note: choix.video.note, officielle: youtube.estOfficielle(choix.video) });
  } else {
    bibliotheque.marquerSansVideo(id);
  }
  // Le reste du travail attend que la lecture soit lancée.
  passage = new Promise((resoudre) => setTimeout(resoudre, 300)).then(() => relierAuPassage(videos));
  photos.reconnaitre(videos);
  if (!choix) {
    throw new youtube.ErreurYoutube("introuvable", "Aucune vidéo YouTube ne correspond à « " + titre.t + " ». Essaie « Changer de vidéo ».");
  }
  return choix.video.id;
}

/* ---------- Titres d'un même disque ---------- */

const TITRES_MINIMUM = 4; // en dessous, chercher le disque ne ferait rien gagner
const LISTES_LUES = 3;
const disques = new Map(); // titre -> { ids, nom, artiste, recherche }

/** Ces titres sont sur le même disque : la première écoute le cherche en entier, au lieu de chercher chaque titre. */
export function reunir(ids, nom, artiste) {
  if (ids.length >= TITRES_MINIMUM && !ids.every((id) => disques.has(id))) {
    const disque = { ids, nom, artiste, recherche: null };
    for (const id of ids) {
      disques.set(id, disque);
    }
  }
}

/** Relie les titres du disque où se trouve celui-ci. Coûte une recherche, une seule fois. */
function relierDisque(id) {
  const disque = disques.get(id);
  if (!disque.recherche) {
    disque.recherche = chercherDisque(disque).catch(function (erreur) {
      disque.recherche = null; // plus de connexion ou plus de quota : à refaire plus tard
      throw erreur;
    });
  }
  return disque.recherche;
}

async function chercherDisque({ ids, nom, artiste }) {
  const voulu = compacter(sansInvites(nom));
  const listes = await youtube.chercherPlaylists(artiste + " " + nom + " album");
  for (const liste of listes.filter((element) => compacter(element.nom).includes(voulu)).slice(0, LISTES_LUES)) {
    const restants = ids.filter((id) => !(bibliotheque.titre(id).yt || {}).v);
    if (restants.length === 0) {
      return;
    }
    let videos = [];
    try {
      videos = await youtube.videosDePlaylist(liste.id);
    } catch (erreur) {
      if (erreur.code !== "introuvable") {
        throw erreur;
      }
    }
    for (const id of restants) {
      const choix = meilleure(bibliotheque.titre(id), videos, bibliotheque.videosRefusees(id));
      if (choix && choix.sure) {
        bibliotheque.definirVideo(id, choix.video.id, { note: choix.video.note, officielle: youtube.estOfficielle(choix.video) });
      }
    }
    photos.reconnaitre(videos);
  }
}

/** Vidéos proposées pour « Changer de vidéo », la plus ressemblante d'abord. Celles déjà refusées passent en dernier. */
export async function propositions(id) {
  const titre = bibliotheque.titre(id);
  const videos = await youtube.chercherVideos(requetePour(titre), 50);
  const refusees = bibliotheque.videosRefusees(id);
  const classees = classer(titre, videos);
  const nouvelles = classees.filter((video) => !refusees.includes(video.id));
  const ecartees = classees.filter((video) => refusees.includes(video.id));
  return [...nouvelles, ...ecartees].slice(0, 20);
}

const RESSEMBLANCE_MINIMALE = 0.3; // en dessous, ce n'est même pas la peine de le faire écouter

/**
 * La personne a refusé une vidéo : on lui propose la suivante, toujours « à vérifier ».
 * La recherche déjà faite est réutilisée ; sinon elle en coûte une. Renvoie faux s'il n'y a plus rien.
 */
export async function proposerUneAutre(id) {
  const refusees = bibliotheque.videosRefusees(id);
  const suivante = (await propositions(id)).find((video) => !refusees.includes(video.id) && video.note >= RESSEMBLANCE_MINIMALE);
  if (!suivante) {
    bibliotheque.marquerSansVideo(id);
    return false;
  }
  bibliotheque.definirVideo(id, suivante.id, { sure: false, note: suivante.note, officielle: youtube.estOfficielle(suivante) });
  return true;
}

/* ---------- Titres trouvés au passage ---------- */

/** Rend la main un instant, pour que l'app reste fluide pendant un long calcul. */
function respirer() {
  return new Promise(function (resoudre) {
    const canal = new MessageChannel();
    canal.port1.onmessage = resoudre;
    canal.port2.postMessage(null);
  });
}

/**
 * Relie les autres titres qui se trouvent parmi ces vidéos, seulement quand il n'y a aucun doute.
 * Un titre déjà relié change de vidéo si celle-ci est nettement meilleure (l'audio officiel au lieu
 * d'un clip avec une longue introduction). Renvoie le nombre de titres nouvellement reliés.
 */
export async function relierAuPassage(videos) {
  const textes = videos.map((video) => compacter(video.chaine + " " + video.titre));
  let relies = 0;
  let depuis = performance.now();
  for (const id of bibliotheque.titresUtilises()) {
    if (performance.now() - depuis > 30) {
      await respirer();
      depuis = performance.now();
    }
    const titre = bibliotheque.titre(id);
    const yt = (titre && titre.yt) || {};
    if (!titre || yt.choix || yt.n >= 0.95) {
      continue;
    }
    const noms = listeArtistes(titre.a).map(compacter).filter((nom) => nom !== "");
    const candidates = videos.filter((video, i) => noms.some((nom) => textes[i].includes(nom)));
    if (candidates.length === 0) {
      continue;
    }
    const choix = meilleure(titre, candidates, bibliotheque.videosRefusees(id));
    if (!choix || !choix.sure || choix.video.id === yt.v) {
      continue;
    }
    if (!yt.v) {
      relies++;
    } else if (choix.video.note < (yt.n || 0.8) + 0.08) {
      continue;
    }
    bibliotheque.definirVideo(id, choix.video.id, { note: choix.video.note, officielle: youtube.estOfficielle(choix.video) });
  }
  return relies;
}

/* ---------- Préparation à l'avance ---------- */

// Sans préparation, chaque titre jamais écouté coûte une recherche au moment de l'écoute.
//
// Chercher titre par titre serait long. Sillon cherche donc d'abord des playlists publiques où
// figurent plusieurs artistes de la bibliothèque : une seule recherche en donne 50, soit 1 000 à
// 2 500 vidéos, et lire leur contenu ne coûte presque rien. Il n'en garde que les vidéos qui
// correspondent sans aucun doute à un titre. Les titres qui restent sont cherchés un par un.

export const RESERVE = 40; // recherches toujours laissées à la personne, sauf si elle décide de les utiliser

let suite = () => null;

/** Ce qui se prépare une fois tous les titres et toutes les photos trouvés : « prochaine() » renvoie une tâche d'une recherche, ou null. */
export function definirSuite(prochaine) {
  suite = prochaine;
}

const PAUSE = 4000;
const PAUSE_MANUELLE = 800;
const UNITES_PAR_LOT = 250; // coût maximum d'une recherche de playlists, contenu compris
const RENDEMENT_MINIMUM = 1.5; // titres reliés par recherche ; en dessous, chercher titre par titre vaut mieux

let active = false;
let manuelle = null; // { reserve } quand la personne a appuyé sur « Préparer maintenant »
let enPause = false; // elle a appuyé sur « Arrêter »
let occupee = false;
let minuteur = null;

export const preparation = { enMarche: false, manuelle: false, message: "", relies: 0, photos: 0, reserveAtteinte: false };

/** Titres ni préparés, ni cherchés sans succès, ni présents sur l'appareil. */
export function titresAPreparer() {
  const resultat = [];
  for (const id of bibliotheque.titresUtilises()) {
    const titre = bibliotheque.titre(id);
    if (titre && !(titre.yt && (titre.yt.v || titre.yt.vide)) && !empreinteLocale(id)) {
      resultat.push(id);
    }
  }
  return resultat;
}

/** Où en est la bibliothèque : titres prêts à être lus, et titres sans vidéo ou avec une vidéo douteuse. */
export function bilan() {
  const resultat = { total: 0, prets: 0, aVerifier: [] };
  for (const id of bibliotheque.titresUtilises()) {
    const titre = bibliotheque.titre(id);
    if (!titre) {
      continue;
    }
    const yt = titre.yt || {};
    const surAppareil = Boolean(empreinteLocale(id));
    resultat.total++;
    if (surAppareil || yt.v) {
      resultat.prets++;
    }
    if (!surAppareil && ((yt.vide && !yt.vu) || (yt.v && yt.doute))) {
      resultat.aVerifier.push(id);
    }
  }
  return resultat;
}

function programmer(delai) {
  clearTimeout(minuteur);
  minuteur = setTimeout(etapeSuivante, delai);
}

/* Une seule fenêtre prépare à la fois, sinon deux fenêtres ouvertes dépenseraient les mêmes recherches :
   la dernière affichée, puis celle qui reste quand elle se ferme. */

const VERROU = "sillon-preparation";
let aLaMain = !("locks" in navigator);
let demandee = false;
let attendSonTour = false;
let suivie = false;

function garderLaMain() {
  demandee = false;
  attendSonTour = false;
  aLaMain = true;
  pistes = null; // l'autre fenêtre a pu en essayer d'autres
  bibliotheque.relire().catch(() => {}).then(reprendre);
  return new Promise(() => {}); // jusqu'à la fermeture de la page, ou jusqu'à ce qu'une autre fenêtre la prenne
}

function perdreLaMain(erreur) {
  demandee = false;
  if (erreur.name !== "AbortError") {
    aLaMain = true; // pas de verrou ici : on prépare quand même
    return;
  }
  aLaMain = false;
  if (!manuelle) {
    annoncer(false, "");
  }
  if (!attendSonTour) {
    attendSonTour = true;
    navigator.locks.request(VERROU, garderLaMain).catch(perdreLaMain);
  }
}

function prendreLaMain() {
  if (!aLaMain && !demandee) {
    demandee = true;
    navigator.locks.request(VERROU, { steal: true }, garderLaMain).catch(perdreLaMain);
  }
}

function suivreLesFenetres() {
  suivie = true;
  if (aLaMain) {
    return;
  }
  prendreLaMain();
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      prendreLaMain();
    }
  });
}

/** Préparation automatique, quand l'app est ouverte. */
export function activerPreparation(oui) {
  if (!suivie) {
    suivreLesFenetres();
  }
  active = oui;
  enPause = false;
  if (manuelle) {
    return;
  }
  clearTimeout(minuteur);
  if (active) {
    programmer(3000);
  } else {
    annoncer(false, "");
  }
}

/** Bouton « Préparer maintenant » : enchaîne les recherches jusqu'à la réserve, ou jusqu'à la dernière avec reserve: 0. */
export function preparerMaintenant({ reserve = RESERVE } = {}) {
  manuelle = { reserve };
  enPause = false;
  prendreLaMain();
  preparation.relies = 0;
  preparation.reserveAtteinte = false;
  garderAllume("preparation", true);
  annoncer(true, "");
  if (!occupee) {
    programmer(0);
  }
}

/** Arrête aussi la préparation automatique, jusqu'à la prochaine ouverture de l'app. */
export function arreterPreparation() {
  enPause = true;
  terminerManuelle("Préparation arrêtée.");
}

function terminerManuelle(message, { reserveAtteinte = false } = {}) {
  manuelle = null;
  preparation.reserveAtteinte = reserveAtteinte;
  garderAllume("preparation", false);
  annoncer(false, message);
}

/** Des titres ou une clé viennent d'arriver : inutile d'attendre le prochain passage. */
function reprendre() {
  if (active && aLaMain && !enPause && !manuelle && !occupee) {
    programmer(3000);
  }
}
bibliotheque.evenements.addEventListener("tout", reprendre);
bibliotheque.evenements.addEventListener("reglage", reprendre);

function annoncer(enMarche, message) {
  preparation.enMarche = enMarche;
  preparation.manuelle = Boolean(manuelle);
  preparation.message = message;
  evenements.dispatchEvent(new Event("preparation"));
}

async function etapeSuivante() {
  if (occupee || (!manuelle && (!active || enPause || !aLaMain))) {
    return;
  }
  occupee = true;
  let attente = manuelle ? PAUSE_MANUELLE : PAUSE;
  try {
    // L'onglet peut rester en arrière-plan : la préparation continue. (Sur iPhone, iOS la met en pause.)
    const reserve = manuelle ? manuelle.reserve : RESERVE;
    const restants = titresAPreparer();
    // Quand tous les titres sont prêts, les recherches servent aux photos qui manquent encore.
    const sansPhoto = restants.length === 0 ? photos.artistesAChercher() : [];
    preparation.photos = sansPhoto.length;
    const autre = restants.length === 0 && sansPhoto.length === 0 ? suite() : null;
    if (restants.length === 0 && sansPhoto.length === 0 && !autre) {
      attente = 10 * 60000;
      suspendre("Tous tes titres sont préparés.", "");
    } else if (!navigator.onLine || !youtube.clePresente()) {
      attente = 30000;
      suspendre(navigator.onLine ? "Ajoute d'abord ta clé YouTube." : "Pas de connexion : réessaie plus tard.", "");
    } else if (youtube.recherchesRestantes() <= reserve) {
      attente = 10 * 60000;
      const message = "La suite reprendra à " + youtube.heureDuRetour() + ", quand YouTube rendra des recherches.";
      suspendre(youtube.recherchesRestantes() === 0 ? youtube.messageQuota() : "", message, { reserveAtteinte: youtube.recherchesRestantes() > 0 });
    } else {
      annoncer(true, "");
      if (restants.length > 0) {
        preparation.relies += await preparerUnLot(restants);
      } else if (sansPhoto.length > 0) {
        await photos.chercherParNom(sansPhoto[0]);
      } else {
        await autre();
      }
    }
  } catch (erreur) {
    attente = erreur.code === "quota" ? 10 * 60000 : 60000;
    suspendre(erreur.message, erreur.message);
  }
  occupee = false;
  if (manuelle) {
    annoncer(true, "");
  }
  if (manuelle || (active && !enPause && aLaMain)) {
    programmer(attente);
  }
}

/** Rien à faire pour l'instant : la préparation manuelle s'arrête, l'automatique attend. */
function suspendre(messageManuel, messageAutomatique, options) {
  if (manuelle) {
    terminerManuelle(messageManuel, options);
  } else {
    annoncer(false, messageAutomatique);
  }
}

/* ---------- Choix de la recherche la plus utile ---------- */

// Ce qui a déjà été tenté, pour ne pas refaire la même recherche :
// pistes.ensemble[artiste] et pistes.album[artiste] = nombre de titres qui restaient après l'essai.
// pistes.rendements = titres reliés par les dernières recherches à trois artistes.
let pistes = null;

async function chargerPistes() {
  if (pistes === null) {
    pistes = (await lire("etat", "pistes")) || { ensemble: {}, album: {}, rendements: [] };
  }
}

function grouperParArtiste(restants) {
  const groupes = new Map();
  for (const id of restants) {
    const titre = bibliotheque.titre(id);
    const cle = clesDuTitre(titre)[0] || "";
    if (!groupes.has(cle)) {
      groupes.set(cle, { cle, nom: nomsDeGroupes(titre.a)[0] || "", ids: [] });
    }
    groupes.get(cle).ids.push(id);
  }
  return [...groupes.values()].sort((a, b) => b.ids.length - a.ids.length);
}

/** Vrai si cette recherche a déjà été faite et que l'artiste n'a pas de nouveaux titres depuis. */
function dejaTente(methode, groupe) {
  const reste = pistes[methode][groupe.cle];
  return reste !== undefined && groupe.ids.length <= reste;
}

function moyenne(nombres) {
  let total = 0;
  for (const nombre of nombres) {
    total += nombre;
  }
  return total / nombres.length;
}

/** Dépense une recherche, là où elle devrait rapporter le plus de titres. Renvoie le nombre de titres reliés. */
async function preparerUnLot(restants) {
  await chargerPistes();
  const groupes = grouperParArtiste(restants);
  if ((await youtube.unitesRestantes()) > UNITES_PAR_LOT) {
    // 1. Trois artistes dans la même recherche : les playlists qui les réunissent contiennent aussi leurs voisins.
    const nouveaux = groupes.filter((groupe) => groupe.cle !== "" && !dejaTente("ensemble", groupe));
    const derniers = pistes.rendements.slice(-4);
    const rentable = derniers.length < 3 || moyenne(derniers) >= RENDEMENT_MINIMUM;
    if (nouveaux.length >= 3 && (nouveaux[2].ids.length >= 2 || rentable)) {
      const trio = choisirTrio(nouveaux);
      const relies = await explorerPlaylists(trio.map((groupe) => groupe.nom).join(" "), "ensemble", trio);
      if (trio[2].ids.length < 2) {
        pistes.rendements = [...derniers, relies].slice(-4);
        await ecrire("etat", "pistes", pistes);
      }
      return relies;
    }
    // 2. Les albums d'un artiste dont il reste plusieurs titres.
    const seul = groupes.find((groupe) => groupe.cle !== "" && groupe.ids.length >= 3 && !dejaTente("album", groupe));
    if (seul) {
      return explorerPlaylists(seul.nom + " album", "album", [seul]);
    }
  }
  // 3. Un titre précis.
  return preparerUnTitre(groupes[0].ids[0]);
}

/** Les trois artistes qui ont le plus de titres. À un seul titre chacun, trois titres aimés à la même période. */
function choisirTrio(groupes) {
  if (groupes[2].ids.length >= 2) {
    return groupes.slice(0, 3);
  }
  const plusieurs = groupes.filter((groupe) => groupe.ids.length >= 2);
  const parDate = groupes.filter((groupe) => groupe.ids.length < 2);
  parDate.sort((a, b) => bibliotheque.dateCoeur(b.ids[0]) - bibliotheque.dateCoeur(a.ids[0]));
  return [...plusieurs, ...parDate].slice(0, 3);
}

async function explorerPlaylists(requete, methode, groupes) {
  const avant = titresAPreparer().length;
  const videos = await youtube.videosDeListes(await youtube.chercherListes(requete));
  await relierAuPassage(videos);
  photos.reconnaitre(videos);
  const restants = new Map(grouperParArtiste(titresAPreparer()).map((groupe) => [groupe.cle, groupe.ids.length]));
  for (const groupe of groupes) {
    pistes[methode][groupe.cle] = restants.get(groupe.cle) || 0;
  }
  await ecrire("etat", "pistes", pistes);
  return Math.max(0, avant - titresAPreparer().length);
}

async function preparerUnTitre(id) {
  const avant = titresAPreparer().length;
  try {
    await videoPour(id);
  } catch (erreur) {
    if (erreur.code !== "introuvable") {
      throw erreur;
    }
  }
  await passage;
  return Math.max(0, avant - titresAPreparer().length);
}

/* ---------- Vérification régulière ---------- */

/**
 * YouTube demande de revérifier au moins tous les 30 jours les vidéos enregistrées.
 * On en profite pour recalculer leur ressemblance : une vidéo mal choisie est écartée.
 */
export async function verifierVieillesVideos() {
  if (!navigator.onLine || !youtube.clePresente()) {
    return;
  }
  const limite = Date.now() - 25 * 24 * 3600 * 1000;
  const anciennes = [];
  for (const id of bibliotheque.tousLesTitres()) {
    const yt = bibliotheque.titre(id).yt || {};
    if (yt.v && (yt.le < limite || (!yt.n && !yt.choix) || yt.o === undefined)) {
      anciennes.push(id);
    }
  }
  for (let i = 0; i < anciennes.length && i < 1000; i += 50) {
    const lot = anciennes.slice(i, i + 50);
    const videos = await youtube.detailsVideos(lot.map((id) => bibliotheque.titre(id).yt.v));
    const parId = new Map(videos.map((video) => [video.id, video]));
    for (const id of lot) {
      const titre = bibliotheque.titre(id);
      const video = parId.get(titre.yt.v);
      if (video && titre.yt.choix) {
        // Choisie par la personne : elle n'est écartée que si elle a disparu de YouTube.
        bibliotheque.confirmerVideo(id, { officielle: youtube.estOfficielle(video) });
        continue;
      }
      const note = video ? noter(titre, video) : 0;
      if (note < SEUIL_POSSIBLE) {
        bibliotheque.refuserVideo(id, titre.yt.v);
      } else {
        bibliotheque.confirmerVideo(id, { sure: note >= SEUIL_SUR, note, officielle: youtube.estOfficielle(video) });
      }
    }
  }
}
