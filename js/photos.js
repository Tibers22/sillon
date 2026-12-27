// Photos des artistes.
//
// Par défaut : celle de la chaîne YouTube de l'artiste. Sillon la trouve grâce aux vidéos déjà reliées
// à ses titres, sinon à l'adresse de la chaîne, sinon avec une recherche quand tous les titres sont prêts.
// La personne peut la remplacer par n'importe quelle image, qui va alors dans le dépôt privé pour
// arriver aussi sur ses autres appareils. Sans photo, l'artiste garde son étiquette de disque.

import { lire, ecrire } from "./base.js";
import * as bibliotheque from "./bibliotheque.js";
import * as artistes from "./artistes.js";
import * as youtube from "./youtube.js";
import * as synchro from "./synchro.js";
import { creer, etiquette, icone } from "./interface.js";
import { compacter, espacer, nomsDeGroupes } from "./outils.js";

const DUREE = 25 * 24 * 3600 * 1000; // YouTube demande de rafraîchir ses données avant 30 jours
const VIDEOS_EXAMINEES = 6;
const ADRESSES_PAR_PASSAGE = 200; // une unité chacune, sur les 10 000 du jour
const ABONNES_MINIMUM = 200; // en dessous, une chaîne qui porte le nom de l'artiste peut être celle de n'importe qui

/** Événement « photo » (detail.cle) : la photo de cet artiste a changé. */
export const evenements = new EventTarget();

// cle -> { c: chaîne, petite, grande: adresses de sa photo, le: date, vues: nombre de vidéos déjà examinées, adresse: 1 si « @nom » a été essayé }
let automatiques = {};
let enLigne = new Set(); // empreintes des images déjà dans le dépôt privé
const choisies = new Map(); // empreinte -> adresse interne de l'image
let recherche = null;
let echange = null;

function signaler(cle) {
  evenements.dispatchEvent(new CustomEvent("photo", { detail: { cle } }));
}

export async function charger() {
  automatiques = (await lire("etat", "photos")) || {};
  enLigne = new Set((await lire("etat", "photosEnLigne")) || []);
  for (const empreinte of bibliotheque.photosChoisies()) {
    await ouvrirImage(empreinte);
  }
  const bientot = espacer(completer, 4000); // les photos arrivent aussi pendant une longue préparation
  for (const type of ["titre", "artiste", "tout", "reglage"]) {
    bibliotheque.evenements.addEventListener(type, bientot);
  }
  synchro.evenements.addEventListener("changement", function () {
    if (synchro.etat.statut === "ok") {
      echanger();
    }
  });
}

/** Rend l'image choisie affichable tout de suite. Renvoie faux si elle n'est pas (encore) sur cet appareil. */
async function ouvrirImage(empreinte) {
  if (!choisies.has(empreinte)) {
    const image = await lire("fichiers", "photo-" + empreinte);
    if (!image) {
      return false;
    }
    choisies.set(empreinte, URL.createObjectURL(image));
  }
  return true;
}

/** Adresse de la photo, ou une chaîne vide. « grande » : pour la page de l'artiste. */
export function adresse(cle, grande = false) {
  const choix = bibliotheque.choixPhoto(cle);
  if (choix.p && choisies.has(choix.p)) {
    return choisies.get(choix.p);
  }
  const photo = automatiques[cle];
  if (photo && photo.petite) {
    return grande ? photo.grande : photo.petite;
  }
  return "";
}

export function estPersonnalisee(cle) {
  const choix = bibliotheque.choixPhoto(cle);
  return Boolean(choix.p || choix.c);
}

/** Chaîne YouTube de l'artiste, si on la connaît. */
export function chaineConnue(cle) {
  const photo = automatiques[cle];
  return (photo && photo.c) || "";
}

/* ---------- Affichage ---------- */

/** Photo ronde de l'artiste, ou son étiquette de disque s'il n'a pas de photo. */
export function portrait(cle, nom, { grande = false } = {}) {
  const source = adresse(cle, grande);
  let element;
  if (source) {
    element = creer("img", { classe: "etiquette portrait", src: source, alt: "", loading: "lazy", decoding: "async", draggable: "false" });
    element.addEventListener("error", function () {
      element.replaceWith(marquer(etiquette(nom), cle, nom, grande)); // hors connexion, par exemple
    }, { once: true });
  } else {
    element = etiquette(nom);
  }
  return marquer(element, cle, nom, grande);
}

function marquer(element, cle, nom, grande) {
  element.dataset.portrait = cle;
  element.dataset.nom = nom;
  if (grande) {
    element.dataset.grande = "1";
  }
  return element;
}

/** Photo de l'artiste principal d'un titre. */
export function portraitDuTitre(titre) {
  const nom = nomsDeGroupes(titre.a)[0] || titre.a || "";
  return portrait(artistes.cleArtiste(nom), nom);
}

/** Image d'une playlist : ses quatre premiers artistes, ou le premier s'ils sont moins de quatre. */
export function mosaique(ids) {
  const noms = new Map();
  for (const id of ids) {
    const nom = nomsDeGroupes(bibliotheque.titre(id).a)[0] || "";
    const cle = artistes.cleArtiste(nom);
    if (nom !== "" && !noms.has(cle)) {
      noms.set(cle, nom);
    }
    if (noms.size === 4) {
      break;
    }
  }
  const complete = noms.size === 4;
  const cases = [...noms].slice(0, complete ? 4 : 1).map(([cle, nom]) => portrait(cle, nom));
  return creer("span", { classe: "mosaique" + (complete ? "" : " seule"), "aria-hidden": "true" }, cases.length > 0 ? cases : icone("bibliotheque"));
}

/** Remplace partout à l'écran la photo d'un artiste qui vient de changer. */
export function actualiser(cle) {
  for (const ancien of document.querySelectorAll('[data-portrait="' + CSS.escape(cle) + '"]')) {
    ancien.replaceWith(portrait(cle, ancien.dataset.nom, { grande: ancien.dataset.grande === "1" }));
  }
}

/* ---------- Photos automatiques ---------- */

/** Vidéos à regarder pour trouver la chaîne de l'artiste : d'abord les versions audio officielles. */
function videosDe(artiste) {
  const officielles = [];
  const autres = [];
  for (const id of artiste.titres) {
    const video = bibliotheque.titre(id).yt;
    if (video && video.v) {
      (video.o === 1 ? officielles : autres).push(video.v);
    }
  }
  return [...officielles, ...autres].slice(0, VIDEOS_EXAMINEES);
}

const MOTS_AJOUTES = /(vevo|officiel|officielle|official|music|musique|tv|channel|chaine)$/;

/** « Ora - Topic », « OraVEVO » et « Ora Officiel TV » portent le nom d'Ora. */
function porteLeNom(cle, chaine) {
  const nom = chaine.replace(/ - Topic$/, "");
  if (artistes.cleArtiste(nom) === cle) {
    return true;
  }
  let reste = compacter(nom);
  while (MOTS_AJOUTES.test(reste)) {
    reste = reste.replace(MOTS_AJOUTES, "");
    if (reste === cle) {
      return true;
    }
  }
  return false;
}

/** « OraAuthentique » et « Ora 7 » commencent par le nom d'Ora. Assez sûr pour une chaîne qui a publié un de ses titres. */
function commenceParLeNom(cle, chaine) {
  const mots = chaine.replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2").split(/[\s_.-]+/);
  let debut = "";
  for (const mot of mots) {
    debut += compacter(mot);
    if (debut === cle) {
      return true;
    }
  }
  return false;
}

/** La chaîne la plus présente parmi ces vidéos. Chaîne vide s'il n'y en a pas. */
function chaineLaPlusPresente(videos) {
  const compte = new Map();
  for (const video of videos) {
    compte.set(video.idChaine, (compte.get(video.idChaine) || 0) + 1);
  }
  const classees = [...compte.entries()].sort((a, b) => b[1] - a[1]);
  return classees.length > 0 ? classees[0][0] : "";
}

/** La chaîne qui porte le nom de l'artiste et sur laquelle se trouvent le plus de ses titres. */
function chaineDe(cle, videos) {
  return chaineLaPlusPresente(videos.filter((video) => porteLeNom(cle, video.chaine)))
    || chaineLaPlusPresente(videos.filter((video) => commenceParLeNom(cle, video.chaine)));
}

/** Chaîne choisie par la personne, ou trouvée toute seule. */
function chaineRetenue(cle) {
  const { c, a } = bibliotheque.choixPhoto(cle);
  const connue = automatiques[cle] || {};
  return c || (a !== "-" && a) || connue.c || "";
}

/** Artistes de la bibliothèque, et ceux que la personne suit sans avoir de titre d'eux. */
function artistesAvecPortrait() {
  const liste = artistes.listeArtistes();
  const connus = new Set(liste.map(({ cle }) => cle));
  const suivis = bibliotheque.suivisChoisis().filter(({ cle }) => !connus.has(cle));
  return [...liste, ...suivis.map(({ cle, nom }) => ({ cle, nom, titres: [] }))];
}

/** Artistes dont on ne connaît ni photo ni chaîne. */
function artistesSansChaine() {
  return artistesAvecPortrait().filter((artiste) => !bibliotheque.choixPhoto(artiste.cle).p && !chaineRetenue(artiste.cle));
}

/**
 * Les vidéos lues pour préparer des titres viennent aussi d'artistes encore sans photo :
 * leur chaîne est alors connue sans rien dépenser.
 */
export function reconnaitre(videos) {
  const parArtiste = new Map();
  for (const video of videos) {
    if (youtube.estOfficielle(video)) {
      const cle = artistes.cleArtiste(video.chaine.replace(/ - Topic$/, ""));
      parArtiste.set(cle, [...(parArtiste.get(cle) || []), video]);
    }
  }
  for (const { cle } of artistesSansChaine()) {
    if (parArtiste.has(cle)) {
      bibliotheque.definirChaineTrouvee(cle, chaineLaPlusPresente(parArtiste.get(cle)));
    }
  }
}

/** Cherche les photos qui manquent ou qui datent. Environ 25 unités de quota pour 250 artistes, aucune recherche. */
export function completer() {
  if (!recherche) {
    recherche = chercherPhotos()
      .catch((erreur) => console.warn("Photos des artistes", erreur))
      .finally(() => { recherche = null; });
  }
  return recherche;
}

async function chercherPhotos() {
  if (!navigator.onLine || !youtube.clePresente()) {
    return;
  }
  const maintenant = Date.now();
  const parChaine = new Map(); // chaîne -> artistes dont on veut la photo
  const inconnus = [];
  function demander(chaine, cle) {
    if (!parChaine.has(chaine)) {
      parChaine.set(chaine, []);
    }
    parChaine.get(chaine).push(cle);
  }

  for (const artiste of artistesAvecPortrait()) {
    const connue = automatiques[artiste.cle] || {};
    const chaine = chaineRetenue(artiste.cle);
    if (chaine) {
      if (connue.c !== chaine || maintenant - connue.le >= DUREE) {
        demander(chaine, artiste.cle);
      }
      continue;
    }
    const videos = videosDe(artiste);
    if (videos.length > (connue.vues || 0)) {
      inconnus.push({ cle: artiste.cle, videos });
    }
  }

  // 1. La chaîne qui a publié les titres déjà reliés.
  const ids = new Set(inconnus.flatMap((inconnu) => inconnu.videos));
  const details = new Map((await youtube.detailsVideos([...ids])).map((video) => [video.id, video]));
  for (const { cle, videos } of inconnus) {
    automatiques[cle] = { ...automatiques[cle], vues: videos.length };
    const chaine = chaineDe(cle, videos.map((id) => details.get(id)).filter(Boolean));
    if (chaine) {
      demander(chaine, cle);
    }
  }

  // 2. Sinon, celle dont l'adresse est le nom de l'artiste, si elle a un public et parle de musique.
  const aEssayer = artistesSansChaine().filter(({ cle }) => !(automatiques[cle] || {}).adresse && ![...parChaine.values()].flat().includes(cle));
  await youtube.enParallele(aEssayer.slice(0, ADRESSES_PAR_PASSAGE), async function ({ cle, nom }) {
    const adresse = compacter(nom);
    const chaine = adresse.length >= 3 ? await youtube.chaineParAdresse(adresse) : null;
    automatiques[cle] = { ...automatiques[cle], adresse: 1 };
    if (chaine && chaine.musique && chaine.abonnes >= ABONNES_MINIMUM && porteLeNom(cle, chaine.nom)) {
      bibliotheque.definirChaineTrouvee(cle, chaine.id);
      demander(chaine.id, cle);
    }
  }).catch((erreur) => console.warn("Adresses des artistes", erreur)); // les photos déjà trouvées sont gardées quand même

  const photos = await youtube.photosDeChaines([...parChaine.keys()]);
  for (const [chaine, cles] of parChaine) {
    for (const cle of cles) {
      const { petite, grande } = photos[chaine] || {};
      automatiques[cle] = { ...automatiques[cle], c: chaine, petite, grande, le: maintenant };
      signaler(cle);
    }
  }
  if (inconnus.length > 0 || aEssayer.length > 0 || parChaine.size > 0) {
    await ecrire("etat", "photos", automatiques);
  }
}

/** Artistes pour qui il ne reste qu'à dépenser une recherche. */
export function artistesAChercher() {
  return artistesSansChaine().filter(({ cle }) => bibliotheque.choixPhoto(cle).a !== "-" && (automatiques[cle] || {}).adresse);
}

/** Cherche la chaîne d'un artiste par son nom. Coûte une recherche. */
export async function chercherParNom({ cle, nom }) {
  const chaines = await youtube.chercherChaines(nom);
  const bonne = chaines.find((chaine) => chaine.musique && porteLeNom(cle, chaine.nom));
  bibliotheque.definirChaineTrouvee(cle, bonne ? bonne.id : "-");
  await completer();
}

/* ---------- Photos choisies par la personne ---------- */

async function calculerEmpreinte(image) {
  const resume = new Uint8Array(await crypto.subtle.digest("SHA-256", await image.arrayBuffer()));
  let texte = "";
  for (let i = 0; i < 12; i++) {
    texte += resume[i].toString(16).padStart(2, "0");
  }
  return texte;
}

/** Utilise une image de la personne (déjà carrée, en JPEG). */
export async function choisirImage(cle, image) {
  const empreinte = await calculerEmpreinte(image);
  await ecrire("fichiers", "photo-" + empreinte, image);
  await ouvrirImage(empreinte);
  bibliotheque.definirPhoto(cle, { p: empreinte });
  signaler(cle);
  echanger();
}

/** Utilise la photo d'une autre chaîne YouTube. */
export async function choisirChaine(cle, chaine) {
  const photos = await youtube.photosDeChaines([chaine]);
  if (!photos[chaine]) {
    throw new Error("Cette chaîne n'a pas de photo.");
  }
  automatiques[cle] = { c: chaine, ...photos[chaine], le: Date.now() };
  await ecrire("etat", "photos", automatiques);
  bibliotheque.definirPhoto(cle, { c: chaine });
  signaler(cle);
}

export function remettrePhotoAutomatique(cle) {
  delete automatiques[cle];
  bibliotheque.definirPhoto(cle, {});
  signaler(cle);
  completer();
}

/** Envoie dans le dépôt privé les images choisies ici, et reçoit celles choisies sur un autre appareil. */
function echanger() {
  if (!echange && synchro.etat.relie && navigator.onLine) {
    echange = echangerImages()
      .catch((erreur) => console.warn("Échange des photos", erreur)) // nouvel essai à la prochaine synchronisation
      .finally(() => { echange = null; });
  }
}

async function echangerImages() {
  const avant = enLigne.size;
  const recues = new Set();
  for (const empreinte of bibliotheque.photosChoisies()) {
    const chemin = "photos/" + empreinte + ".jpg";
    if (choisies.has(empreinte)) {
      if (!enLigne.has(empreinte)) {
        await synchro.envoyerFichier(chemin, await lire("fichiers", "photo-" + empreinte));
        enLigne.add(empreinte);
      }
      continue;
    }
    const image = await synchro.lireFichier(chemin);
    if (image) {
      await ecrire("fichiers", "photo-" + empreinte, image);
      await ouvrirImage(empreinte);
      enLigne.add(empreinte);
      recues.add(empreinte);
    }
  }
  if (enLigne.size !== avant) {
    await ecrire("etat", "photosEnLigne", [...enLigne]);
  }
  for (const cle of bibliotheque.artistesAvecPhoto()) {
    if (recues.has(bibliotheque.choixPhoto(cle).p)) {
      signaler(cle);
    }
  }
}
