// La bibliothèque en mémoire : titres, coups de cœur, playlists, photos choisies et écoutes.
// Chaque changement est enregistré sur l'appareil puis signalé au reste de l'app.

import { lire, ecrire, ecrireEnPartant, modifier, reprendreCopie } from "./base.js";
import { bibliothequeVide, estActif, fusionner, serialiser, RECENTS_GARDES } from "./fusion.js";
import { identifiantTitre, normaliser, temporiser } from "./outils.js";

/** Événements : « coeur », « playlist », « titre », « artiste », « sorties », « ecoute », « fichier », « tout » (detail.id quand il existe). */
export const evenements = new EventTarget();

let donnees = bibliothequeVide();
let appareil = "";
const titreParVideo = new Map();
const texteDeRecherche = new Map();

function signaler(nom, id) {
  evenements.dispatchEvent(new CustomEvent(nom, { detail: { id } }));
}

/* ---------- Chargement et enregistrement ---------- */

export async function charger() {
  const enregistree = await lire("etat", "bibliotheque");
  if (enregistree) {
    donnees = fusionner(bibliothequeVide(), enregistree);
  }
  const copie = reprendreCopie("bibliotheque");
  if (copie) {
    donnees = fusionner(donnees, copie); // un changement fait juste avant la fermeture
    enregistrerBientot();
  }
  appareil = await lire("etat", "appareil");
  if (!appareil) {
    appareil = nomAppareil().toLowerCase() + "-" + Math.random().toString(36).slice(2, 6);
    await ecrire("etat", "appareil", appareil);
  }
  indexer();
}

/** « iPhone », « iPad » ou « Mac », pour les messages de synchronisation. */
export function nomAppareil() {
  const agent = navigator.userAgent;
  if (/iPhone/.test(agent)) {
    return "iPhone";
  }
  if (/iPad/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)) {
    return "iPad";
  }
  if (/Macintosh/.test(agent)) {
    return "Mac";
  }
  return "Appareil";
}

function indexer() {
  titreParVideo.clear();
  texteDeRecherche.clear();
  for (const id of Object.keys(donnees.titres)) {
    indexerTitre(id);
  }
}

function indexerTitre(id) {
  const titre = donnees.titres[id];
  texteDeRecherche.set(id, normaliser(titre.t + " " + titre.a + " " + (titre.al || "")));
  if (titre.yt && titre.yt.v) {
    titreParVideo.set(titre.yt.v, id);
  }
}

// Un court délai regroupe les changements qui se suivent. Il reste court : fermer l'app juste après
// un changement ne doit rien perdre.
let aEnregistrer = false;
let enregistrements = 0; // en cours
const enregistrerApresDelai = temporiser(enregistrer, 120);

function enregistrerBientot() {
  aEnregistrer = true;
  enregistrerApresDelai();
}

/** Fusionne avec ce qui est enregistré : une autre fenêtre de Sillon a pu y mettre ses propres changements. */
async function enregistrer() {
  aEnregistrer = false;
  enregistrements++;
  try {
    await modifier("etat", "bibliotheque", (enregistree) => (enregistree ? fusionner(enregistree, donnees) : donnees));
  } catch (erreur) {
    aEnregistrer = true;
    console.error("Enregistrement impossible", erreur);
    evenements.dispatchEvent(new CustomEvent("echec-enregistrement"));
  } finally {
    enregistrements--;
  }
}

/** La page se ferme : pas le temps de relire et de fusionner, on écrit directement ce qui n'est pas encore enregistré. */
export function enregistrerEnPartant() {
  if (aEnregistrer || enregistrements > 0) {
    aEnregistrer = false;
    ecrireEnPartant("bibliotheque", donnees);
  }
}

/** Reprend les changements faits dans une autre fenêtre de Sillon ouverte sur cet appareil. */
export async function relire() {
  const enregistree = await lire("etat", "bibliotheque");
  if (enregistree) {
    integrer(enregistree);
  }
}

function modifie(nom, id) {
  enregistrerBientot();
  signaler(nom, id);
  signaler("a-synchroniser");
}

/** Vrai si un des appareils de la personne a le fichier audio de ce titre. */
export function aUnFichier(element) {
  return Boolean(element.f && element.f.e);
}

/**
 * Ce qui part dans le dépôt privé. Les titres seulement écoutés depuis une recherche
 * (ni coup de cœur, ni playlist, ni fichier) restent sur l'appareil.
 */
export function donneesASynchroniser() {
  const utiles = new Set(Object.keys(donnees.coeurs));
  for (const playlist of Object.values(donnees.playlists)) {
    for (const id of Object.keys(playlist.entrees)) {
      utiles.add(id);
    }
  }
  const titres = {};
  for (const [id, element] of Object.entries(donnees.titres)) {
    if (utiles.has(id) || aUnFichier(element)) {
      titres[id] = element;
    }
  }
  return { ...donnees, titres };
}

/** Efface les titres écoutés une fois et jamais gardés, sauf ceux de « aGarder » (file de lecture…). */
export function oublierTitresInutiles(aGarder) {
  const utiles = donneesASynchroniser().titres;
  let oublies = 0;
  for (const id of Object.keys(donnees.titres)) {
    if (!utiles[id] && !aGarder.has(id)) {
      delete donnees.titres[id];
      oublies++;
    }
  }
  if (oublies > 0) {
    indexer();
    ecrire("etat", "bibliotheque", donnees).catch(() => {}); // sans fusion, qui les ferait revenir
  }
}

/** Bibliothèque complète sans les clés, pour la sauvegarde. */
export function donneesPourSauvegarde() {
  return { ...donneesASynchroniser(), reglages: {}, recherches: {} };
}

export function estVide() {
  return Object.keys(donnees.titres).length === 0 && Object.keys(donnees.playlists).length === 0;
}

/** Ajoute ce qui vient d'un autre appareil. Renvoie vrai si quelque chose a changé ici. */
export function integrer(autres) {
  const avant = serialiser(donnees);
  const resultat = fusionner(donnees, autres);
  if (serialiser(resultat) === avant) {
    return false;
  }
  donnees = resultat;
  indexer();
  enregistrerBientot();
  signaler("tout");
  return true;
}

/* ---------- Titres ---------- */

export function titre(id) {
  return donnees.titres[id];
}

export function titreDeLaVideo(videoId) {
  return titreParVideo.get(videoId) || null;
}

/** Ajoute un titre s'il n'existe pas encore et renvoie son identifiant. */
export function ajouterTitre({ t, a, al = "", d = 0 }, identifiant) {
  const id = identifiant || identifiantTitre(a, t);
  const existant = donnees.titres[id];
  if (!existant) {
    donnees.titres[id] = { t, a, al, d: Math.round(d) || 0, m: Date.now() };
    indexerTitre(id);
    modifie("titre", id);
  } else if (!existant.d && d) {
    existant.d = Math.round(d);
    existant.m = Date.now();
    modifie("titre", id);
  }
  return id;
}

/**
 * Ajoute toute une liste importée, avec un seul signal à la fin. « video » : identifiant YouTube déjà connu.
 * Renvoie les identifiants, dans l'ordre de la liste et sans doublon.
 */
export function ajouterTitres(liste) {
  const ids = new Set();
  const maintenant = Date.now();
  for (const { t, a, al = "", d = 0, video = "" } of liste) {
    const id = titreParVideo.get(video) || identifiantTitre(a, t);
    if (!donnees.titres[id]) {
      donnees.titres[id] = { t, a, al, d: Math.round(d) || 0, m: maintenant };
    }
    const element = donnees.titres[id];
    if (video && !(element.yt && element.yt.v)) {
      element.yt = { v: video, le: maintenant, m: maintenant, choix: 1 };
    }
    indexerTitre(id);
    ids.add(id);
  }
  enregistrerBientot();
  signaler("tout");
  return [...ids];
}

export function ajouterTitreYoutube({ t, a, d, video }) {
  const connu = titreParVideo.get(video);
  if (connu) {
    return connu;
  }
  let id = identifiantTitre(a, t);
  const existant = donnees.titres[id];
  if (existant && existant.yt && existant.yt.v && existant.yt.v !== video) {
    // Même titre, autre vidéo (un live par exemple) : c'est un titre à part.
    id = "y" + video;
  }
  ajouterTitre({ t, a, d }, id);
  definirVideo(id, video, { choisie: true });
  return id;
}

/** Corrige le nom, l'artiste ou l'album. L'identifiant ne change pas : playlists et écoutes sont gardées. */
export function modifierTitre(id, { t, a, al }) {
  const element = donnees.titres[id];
  Object.assign(element, { t, a, al, m: Date.now() });
  indexerTitre(id);
  modifie("titre", id);
}

export function estHorsMix(id) {
  return Boolean(donnees.titres[id] && donnees.titres[id].hm);
}

/** Un titre « hors mix » reste dans les listes, mais n'est plus tiré au hasard. */
export function basculerHorsMix(id) {
  const element = donnees.titres[id];
  if (element.hm) {
    delete element.hm;
  } else {
    element.hm = 1;
  }
  element.m = Date.now();
  modifie("titre", id);
  return estHorsMix(id);
}

/**
 * « note » : ressemblance entre 0 et 1. « choisie » : décidé par l'utilisateur, donc jamais remplacé
 * tout seul. « officielle » : version audio officielle, dont l'image est la pochette de l'album.
 */
export function definirVideo(id, video, { sure = true, choisie = false, note = 0, officielle = null } = {}) {
  const element = donnees.titres[id];
  const refusees = (element.yt && element.yt.non) || [];
  if (element.yt && element.yt.v) {
    titreParVideo.delete(element.yt.v);
  }
  element.yt = { v: video, le: Date.now(), m: Date.now() };
  if (!sure) {
    element.yt.doute = 1;
  }
  if (choisie) {
    element.yt.choix = 1;
  }
  if (note > 0) {
    element.yt.n = Math.round(note * 100) / 100;
  }
  if (officielle !== null) {
    element.yt.o = officielle ? 1 : 0;
  }
  const encoreRefusees = refusees.filter((autre) => autre !== video);
  if (encoreRefusees.length > 0) {
    element.yt.non = encoreRefusees;
  }
  titreParVideo.set(video, id);
  modifie("titre", id);
}

/** La vidéo ne peut pas être lue (supprimée, lecture interdite hors de YouTube) : on la retient pour ne plus la choisir. */
export function refuserVideo(id, video) {
  const element = donnees.titres[id];
  const refusees = new Set((element.yt && element.yt.non) || []);
  refusees.add(video);
  titreParVideo.delete(video);
  element.yt = { non: [...refusees].slice(-8), m: Date.now() };
  modifie("titre", id);
}

/** La recherche n'a rien donné : inutile de la refaire toute seule. Une écoute la relancera. */
export function marquerSansVideo(id) {
  const element = donnees.titres[id];
  element.yt = { ...(element.yt || {}), vide: 1, m: Date.now() };
  modifie("titre", id);
}

export function videosRefusees(id) {
  const element = donnees.titres[id];
  return (element && element.yt && element.yt.non) || [];
}

/** La personne a écouté et confirme : la vidéo n'est plus « à vérifier » et ne sera plus remplacée toute seule. */
export function validerVideo(id) {
  const element = donnees.titres[id];
  const video = { ...element.yt, choix: 1, m: Date.now() };
  delete video.doute;
  element.yt = video;
  modifie("titre", id);
}

/** Aucune vidéo ne convient et la personne le sait : le titre sort de la liste « à vérifier ». */
export function laisserSansVideo(id) {
  const element = donnees.titres[id];
  element.yt = { non: videosRefusees(id), vide: 1, vu: 1, m: Date.now() };
  modifie("titre", id);
}

/** Remet l'état d'avant, pour le bouton « Annuler ». */
export function remettreVideo(id, ancienne) {
  const element = donnees.titres[id];
  if (element.yt && element.yt.v) {
    titreParVideo.delete(element.yt.v);
  }
  element.yt = { ...(ancienne || {}), m: Date.now() };
  indexerTitre(id);
  modifie("titre", id);
}

/** Confirme que la vidéo existe toujours (YouTube demande de revérifier au moins tous les 30 jours). */
export function confirmerVideo(id, { sure = null, note = 0, officielle = null } = {}) {
  const element = donnees.titres[id];
  if (!element || !element.yt || !element.yt.v) {
    return;
  }
  element.yt = { ...element.yt, le: Date.now(), m: Date.now() };
  if (note > 0) {
    element.yt.n = Math.round(note * 100) / 100;
  }
  if (officielle !== null) {
    element.yt.o = officielle ? 1 : 0;
  }
  if (sure === true) {
    delete element.yt.doute;
  } else if (sure === false) {
    element.yt.doute = 1;
  }
  modifie("titre", id);
}

/** Empreinte vide : plus de fichier pour ce titre. */
export function definirFichier(id, empreinte) {
  if (donnees.titres[id]) {
    donnees.titres[id].f = { e: empreinte, m: Date.now() };
    modifie("fichier", id);
  }
}

export function tousLesTitres() {
  return Object.keys(donnees.titres);
}

/** Cherche dans la bibliothèque : tous les mots doivent être présents. */
export function chercher(requete, limite = 30) {
  const motsCherches = normaliser(requete).split(" ").filter((mot) => mot !== "");
  if (motsCherches.length === 0) {
    return [];
  }
  const actifs = titresUtilises();
  const trouves = [];
  for (const [id, texte] of texteDeRecherche) {
    if (actifs.has(id) && motsCherches.every((mot) => texte.includes(mot))) {
      trouves.push(id);
      if (trouves.length === limite) {
        break;
      }
    }
  }
  return trouves;
}

/** Vrai si le titre contient tous les mots cherchés (filtre d'une liste). */
export function correspond(id, requete) {
  const texte = texteDeRecherche.get(id) || "";
  return normaliser(requete).split(" ").every((mot) => texte.includes(mot));
}

/** Titres présents dans les coups de cœur, une playlist ou les fichiers importés. */
export function titresUtilises() {
  const resultat = new Set();
  for (const id of Object.keys(donnees.coeurs)) {
    if (estActif(donnees.coeurs[id])) {
      resultat.add(id);
    }
  }
  for (const playlist of Object.values(donnees.playlists)) {
    if (estActif(playlist)) {
      for (const id of playlist.ordre) {
        resultat.add(id);
      }
    }
  }
  for (const [id, element] of Object.entries(donnees.titres)) {
    if (aUnFichier(element)) {
      resultat.add(id);
    }
  }
  return resultat;
}

/* ---------- Coups de cœur ---------- */

export function estCoupDeCoeur(id) {
  return estActif(donnees.coeurs[id]);
}

export function basculerCoeur(id) {
  const maintenant = Date.now();
  if (estCoupDeCoeur(id)) {
    donnees.coeurs[id] = { le: donnees.coeurs[id].le, m: maintenant, x: 1 };
  } else {
    donnees.coeurs[id] = { le: maintenant, m: maintenant };
  }
  modifie("coeur", id);
  return estCoupDeCoeur(id);
}

function plusieursCoeursModifies(nombre) {
  if (nombre > 0) {
    enregistrerBientot();
    signaler("tout");
    signaler("a-synchroniser");
  }
  return nombre;
}

/** Ajoute plusieurs coups de cœur d'un coup, le premier de la liste en haut. Renvoie le nombre d'ajouts. */
export function ajouterCoeurs(ids) {
  const maintenant = Date.now();
  let ajoutes = 0;
  for (const id of ids) {
    if (!estCoupDeCoeur(id)) {
      donnees.coeurs[id] = { le: maintenant - ajoutes, m: maintenant };
      ajoutes++;
    }
  }
  return plusieursCoeursModifies(ajoutes);
}

export function retirerCoeurs(ids) {
  const maintenant = Date.now();
  const actifs = ids.filter(estCoupDeCoeur);
  for (const id of actifs) {
    donnees.coeurs[id] = { le: donnees.coeurs[id].le, m: maintenant, x: 1 };
  }
  return plusieursCoeursModifies(actifs.length);
}

/** Remet des coups de cœur retirés par erreur, avec leur date d'origine : ils retrouvent leur place. */
export function retablirCoeurs(ids) {
  const maintenant = Date.now();
  const retires = ids.filter((id) => donnees.coeurs[id] && donnees.coeurs[id].x);
  for (const id of retires) {
    donnees.coeurs[id] = { le: donnees.coeurs[id].le, m: maintenant };
  }
  return plusieursCoeursModifies(retires.length);
}

/** Coups de cœur, du plus récent au plus ancien. */
export function coupsDeCoeur() {
  const liste = [];
  for (const [id, coeur] of Object.entries(donnees.coeurs)) {
    if (estActif(coeur) && donnees.titres[id]) {
      liste.push({ id, le: coeur.le });
    }
  }
  liste.sort((a, b) => b.le - a.le || (a.id < b.id ? -1 : 1));
  return liste.map((element) => element.id);
}

export function dateCoeur(id) {
  return donnees.coeurs[id] ? donnees.coeurs[id].le : 0;
}

/* ---------- Playlists ---------- */

export function playlists() {
  const liste = [];
  for (const [id, playlist] of Object.entries(donnees.playlists)) {
    if (estActif(playlist)) {
      liste.push({ id, nom: playlist.nom, nombre: titresDePlaylist(id).length });
    }
  }
  liste.sort((a, b) => a.nom.localeCompare(b.nom, "fr", { sensitivity: "base", numeric: true }) || (a.id < b.id ? -1 : 1));
  return liste;
}

export function playlist(id) {
  const trouvee = donnees.playlists[id];
  return estActif(trouvee) ? trouvee : null;
}

export function titresDePlaylist(id) {
  const trouvee = playlist(id);
  if (!trouvee) {
    return [];
  }
  return trouvee.ordre.filter((idTitre) => estActif(trouvee.entrees[idTitre]) && donnees.titres[idTitre]);
}

export function creerPlaylist(nom, ids = []) {
  const maintenant = Date.now();
  const id = "p" + maintenant.toString(36) + Math.random().toString(36).slice(2, 6);
  donnees.playlists[id] = { nom, mNom: maintenant, m: maintenant, ordre: [], mOrdre: maintenant, entrees: {} };
  ajouterAPlaylist(id, ids);
  modifie("playlist", id);
  return id;
}

export function renommerPlaylist(id, nom) {
  donnees.playlists[id].nom = nom;
  donnees.playlists[id].mNom = Date.now();
  modifie("playlist", id);
}

export function supprimerPlaylist(id) {
  donnees.playlists[id].x = 1;
  donnees.playlists[id].m = Date.now();
  modifie("playlist", id);
}

export function retablirPlaylist(id) {
  delete donnees.playlists[id].x;
  donnees.playlists[id].m = Date.now();
  modifie("playlist", id);
}

/** Ajoute des titres à la fin. Renvoie le nombre de titres vraiment ajoutés. */
export function ajouterAPlaylist(idPlaylist, ids) {
  const cible = donnees.playlists[idPlaylist];
  const maintenant = Date.now();
  let ajoutes = 0;
  for (const id of ids) {
    if (!estActif(cible.entrees[id])) {
      cible.entrees[id] = { le: maintenant, m: maintenant };
      cible.ordre = cible.ordre.filter((autre) => autre !== id);
      cible.ordre.push(id);
      ajoutes++;
    }
  }
  if (ajoutes > 0) {
    cible.mOrdre = maintenant;
    modifie("playlist", idPlaylist);
  }
  return ajoutes;
}

export function retirerDePlaylist(idPlaylist, id) {
  const cible = donnees.playlists[idPlaylist];
  const maintenant = Date.now();
  const ancienne = cible.entrees[id];
  cible.entrees[id] = { le: ancienne ? ancienne.le : maintenant, m: maintenant, x: 1 };
  cible.ordre = cible.ordre.filter((autre) => autre !== id);
  cible.mOrdre = maintenant;
  modifie("playlist", idPlaylist);
}

/** Remet un titre à sa place après un retrait annulé. */
export function remettreDansPlaylist(idPlaylist, id, position) {
  const cible = donnees.playlists[idPlaylist];
  const maintenant = Date.now();
  cible.entrees[id] = { le: maintenant, m: maintenant };
  cible.ordre = cible.ordre.filter((autre) => autre !== id);
  cible.ordre.splice(position, 0, id);
  cible.mOrdre = maintenant;
  modifie("playlist", idPlaylist);
}

/** Retire un titre des coups de cœur, de toutes les playlists et des titres qui ont un fichier. Renvoie de quoi annuler. */
export function supprimerTitre(id) {
  const places = [];
  for (const playlist of playlists()) {
    const position = titresDePlaylist(playlist.id).indexOf(id);
    if (position >= 0) {
      places.push({ playlist: playlist.id, position });
      retirerDePlaylist(playlist.id, id);
    }
  }
  const coeur = estCoupDeCoeur(id);
  if (coeur) {
    retirerCoeurs([id]);
  }
  const fichier = aUnFichier(donnees.titres[id]) ? donnees.titres[id].f.e : "";
  if (fichier) {
    definirFichier(id, "");
  }
  modifie("titre", id);
  return { places, coeur, fichier };
}

export function retablirTitre(id, { places, coeur, fichier }) {
  for (const { playlist, position } of places) {
    remettreDansPlaylist(playlist, id, position);
  }
  if (coeur) {
    retablirCoeurs([id]);
  }
  if (fichier) {
    definirFichier(id, fichier);
  }
  modifie("titre", id);
}

export function reordonnerPlaylist(idPlaylist, nouvelOrdre) {
  donnees.playlists[idPlaylist].ordre = nouvelOrdre;
  donnees.playlists[idPlaylist].mOrdre = Date.now();
  modifie("playlist", idPlaylist);
}

/* ---------- Photos choisies pour les artistes ---------- */

/** { p: empreinte de l'image choisie, c: chaîne YouTube choisie }, ou un objet vide. */
export function choixPhoto(cleArtiste) {
  return donnees.artistes[cleArtiste] || {};
}

export function definirPhoto(cleArtiste, { p = "", c = "" }) {
  donnees.artistes[cleArtiste] = { ...donnees.artistes[cleArtiste], p, c, m: Date.now() };
  modifie("artiste", cleArtiste);
}

/** Chaîne trouvée toute seule pour la photo, ou « - » quand il n'y en a pas : l'autre appareil n'aura pas à la chercher. */
export function definirChaineTrouvee(cleArtiste, chaine) {
  const actuel = donnees.artistes[cleArtiste] || { p: "", c: "", m: 0 };
  donnees.artistes[cleArtiste] = { ...actuel, a: chaine, ma: Date.now() };
  modifie("artiste", cleArtiste);
}

export function artistesAvecPhoto() {
  return Object.keys(donnees.artistes);
}

/** Empreintes de toutes les images choisies. */
export function photosChoisies() {
  const resultat = new Set();
  for (const choix of Object.values(donnees.artistes)) {
    if (choix.p) {
      resultat.add(choix.p);
    }
  }
  return resultat;
}

/* ---------- Artistes suivis et sorties ---------- */

/** Suivre ou non les sorties d'un artiste. « nom » : pour un artiste qui n'est dans aucun titre de la bibliothèque. */
export function definirSuivi(cleArtiste, suivi, nom = "") {
  const actuel = donnees.artistes[cleArtiste] || { p: "", c: "", m: 0 };
  donnees.artistes[cleArtiste] = { ...actuel, s: suivi ? 1 : 0, n: nom || actuel.n || "", ms: Date.now() };
  modifie("artiste", cleArtiste);
}

/** Artistes que la personne a choisi de suivre elle-même : [{ cle, nom }]. */
export function suivisChoisis() {
  const resultat = [];
  for (const [cle, artiste] of Object.entries(donnees.artistes)) {
    if (artiste.s === 1) {
      resultat.push({ cle, nom: artiste.n || "" });
    }
  }
  return resultat;
}

/** Identifiants trouvés dans le catalogue d'Apple : Map(artiste -> identifiant, ou « - » s'il n'y est pas). */
export function definirIdentifiantsApple(identifiants) {
  for (const [cle, identifiant] of identifiants) {
    const actuel = donnees.artistes[cle] || { p: "", c: "", m: 0 };
    donnees.artistes[cle] = { ...actuel, i: identifiant, mi: Date.now() };
  }
  if (identifiants.size > 0) {
    modifie("sorties");
  }
}

/**
 * Sorties récentes, par identifiant : { n: nom, a: artiste, d: date, g: album, ep ou single, l: page chez Apple,
 * c: [artistes suivis], p: [{ t, a, d, yt }], le: date d'arrivée }.
 */
export function sorties() {
  return donnees.sorties;
}

/** Ajoute ou met à jour des sorties. Celles qui n'ont pas changé gardent leur date, pour ne rien envoyer d'inutile. */
export function definirSorties(nouvelles) {
  let change = false;
  for (const [id, sortie] of nouvelles) {
    const { m, ...actuelle } = donnees.sorties[id] || {};
    if (serialiser(actuelle) !== serialiser(sortie)) {
      donnees.sorties[id] = { ...sortie, m: Date.now() };
      change = true;
    }
  }
  if (change) {
    modifie("sorties");
  }
}

/* ---------- Écoutes ---------- */

/** « 2026-12 », dans l'heure de l'appareil. */
export function moisDe(date) {
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
}

/** Compte une écoute. L'envoi vers l'autre appareil attend : une écoute seule ne vaut pas une synchronisation. */
export function noterEcoute(id) {
  const mois = moisDe(new Date());
  if (!donnees.ecoutes[mois]) {
    donnees.ecoutes[mois] = {};
  }
  if (!donnees.ecoutes[mois][appareil]) {
    donnees.ecoutes[mois][appareil] = {};
  }
  const compte = donnees.ecoutes[mois][appareil];
  compte[id] = (compte[id] || 0) + 1;
  donnees.recents[id] = Date.now();
  const recents = ecoutesRecentes();
  for (const ancienne of recents.slice(RECENTS_GARDES)) {
    delete donnees.recents[ancienne.id];
  }
  enregistrerBientot();
  signaler("ecoute", id);
}

/** Dernières écoutes, la plus récente d'abord : [{ id, le }]. */
export function ecoutesRecentes() {
  const liste = [];
  for (const [id, le] of Object.entries(donnees.recents)) {
    if (donnees.titres[id]) {
      liste.push({ id, le });
    }
  }
  liste.sort((a, b) => b.le - a.le);
  return liste;
}

/** Nombre d'écoutes de chaque titre, tous appareils réunis, pour les mois acceptés par « garder ». */
export function ecoutesParTitre(garder = () => true) {
  const total = new Map();
  for (const [mois, appareils] of Object.entries(donnees.ecoutes)) {
    if (!garder(mois)) {
      continue;
    }
    for (const compte of Object.values(appareils)) {
      for (const [id, nombre] of Object.entries(compte)) {
        if (donnees.titres[id]) {
          total.set(id, (total.get(id) || 0) + nombre);
        }
      }
    }
  }
  return total;
}

/** Reprend la liste d'écoutes des premières versions, gardée à part sur l'appareil. */
export function reprendreAnciennesEcoutes(anciennes) {
  if (Object.keys(donnees.recents).length > 0) {
    return;
  }
  for (const { id, le } of anciennes) {
    const mois = moisDe(new Date(le));
    if (!donnees.ecoutes[mois]) {
      donnees.ecoutes[mois] = {};
    }
    if (!donnees.ecoutes[mois][appareil]) {
      donnees.ecoutes[mois][appareil] = {};
    }
    donnees.ecoutes[mois][appareil][id] = (donnees.ecoutes[mois][appareil][id] || 0) + 1;
    donnees.recents[id] = le;
  }
  enregistrerBientot();
}

/* ---------- Réglages synchronisés et compteur de recherches ---------- */

export function reglage(cle) {
  const element = donnees.reglages[cle];
  return element ? element.v : undefined;
}

export function definirReglage(cle, valeur) {
  donnees.reglages[cle] = { v: valeur, m: Date.now() };
  modifie("reglage", cle);
}

/** Le quota YouTube repart à zéro à minuit, heure de Californie. */
export function jourYoutube(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date);
}

export function recherchesDuJour() {
  const compte = donnees.recherches[jourYoutube()] || {};
  let total = 0;
  for (const nombre of Object.values(compte)) {
    total += nombre;
  }
  return total;
}

export function compterRecherche(nombre = 1) {
  const jour = jourYoutube();
  if (!donnees.recherches[jour]) {
    donnees.recherches[jour] = {};
  }
  donnees.recherches[jour][appareil] = (donnees.recherches[jour][appareil] || 0) + nombre;
  enregistrerBientot();
  signaler("recherches");
}

/** YouTube a répondu « quota épuisé » : on cale le compteur sur le maximum. */
export function marquerQuotaEpuise(maximum) {
  const manque = maximum - recherchesDuJour();
  if (manque > 0) {
    compterRecherche(manque);
  }
}
