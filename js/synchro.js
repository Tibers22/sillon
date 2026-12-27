// Synchronisation entre appareils par un dépôt GitHub privé.
//
// La bibliothèque est un seul fichier, bibliotheque.json. Chaque appareil lit la version
// en ligne, la fusionne avec la sienne, puis envoie le résultat si quelque chose a changé.
// Les photos d'artistes choisies par la personne sont à côté, dans le dossier « photos ».
// La clé GitHub est enregistrée uniquement sur l'appareil où elle a été collée.

import { lire, ecrire, effacer } from "./base.js";
import * as bibliotheque from "./bibliotheque.js";
import { fusionner, serialiser, lireBibliotheque, bibliothequeVide } from "./fusion.js";

const API = "https://api.github.com";
const FICHIER = "bibliotheque.json";
const DELAI_ENVOI = 5000;
const INTERVALLE_LECTURE = 60000;
const DELAI_ECOUTES = 20 * 60000; // les écoutes seules ne méritent pas un envoi par titre

export const etat = {
  relie: false,
  statut: "absente", // absente, encours, ok, attente, erreur
  message: "",
  derniere: 0,
};
export const evenements = new EventTarget();

let jeton = "";
let depot = "";
let etag = "";
let sha = null;
let derniereDistante = null;
let minuteurEnvoi = null;
let enCours = null;
let aRefaire = false;
let dernierEnvoi = 0;

function changerStatut(statut, message = "") {
  etat.statut = statut;
  etat.message = message;
  if (statut === "ok") {
    etat.derniere = Date.now();
  }
  evenements.dispatchEvent(new Event("changement"));
}

/** « exemple.github.io » donne « exemple/sillon-donnees » : rien n'est écrit en dur dans le code. */
export function depotParDefaut() {
  const correspondance = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i);
  return correspondance ? correspondance[1] + "/sillon-donnees" : "";
}

/** Page GitHub de cette copie de Sillon, où se trouve le guide d'installation. Chaîne vide ailleurs que sur GitHub Pages. */
export function adresseDuGuide() {
  const compte = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i);
  const depotDeLApp = location.pathname.split("/")[1];
  return compte && depotDeLApp ? "https://github.com/" + compte[1] + "/" + depotDeLApp + "#readme" : "";
}

export async function charger() {
  const reglages = (await lire("etat", "synchro")) || {};
  jeton = reglages.jeton || "";
  depot = reglages.depot || depotParDefaut();
  etat.relie = jeton !== "" && depot !== "";
  if (etat.relie) {
    changerStatut("attente");
  }
  bibliotheque.evenements.addEventListener("a-synchroniser", programmerEnvoi);
  window.addEventListener("online", () => synchroniser());
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      synchroniser();
    } else if (minuteurEnvoi !== null) {
      // L'app passe en arrière-plan : on envoie tout de suite ce qui attendait.
      synchroniser();
    }
  });
  setInterval(function () {
    if (document.visibilityState === "visible") {
      synchroniser();
    }
  }, INTERVALLE_LECTURE);
}

export function depotActuel() {
  return depot;
}

/** La clé enregistrée ici, pour la coller sur un autre appareil. */
export function cleActuelle() {
  return jeton;
}

/** Vérifie la clé, puis l'enregistre sur cet appareil. */
export async function relier(nouveauJeton, nouveauDepot) {
  const jetonPropre = nouveauJeton.trim();
  const depotPropre = nouveauDepot.trim().replace(/^https:\/\/github\.com\//, "").replace(/\/$/, "");
  if (!/^[\w.-]+\/[\w.-]+$/.test(depotPropre)) {
    throw new Error("Écris le dépôt sous la forme nom/depot.");
  }
  const reponse = await appeler("/repos/" + depotPropre, {}, jetonPropre);
  if (!reponse.ok) {
    throw new Error(expliquer(reponse.status));
  }
  const informations = await reponse.json();
  if (!informations.private) {
    throw new Error("Ce dépôt est public. Choisis un dépôt privé : il contiendra tes playlists et ta clé YouTube.");
  }
  jeton = jetonPropre;
  depot = informations.full_name;
  etag = "";
  sha = null;
  derniereDistante = null;
  await ecrire("etat", "synchro", { jeton, depot });
  etat.relie = true;
  await synchroniser();
  if (etat.statut === "erreur") {
    throw new Error(etat.message);
  }
}

export async function delier() {
  jeton = "";
  etag = "";
  sha = null;
  derniereDistante = null;
  await effacer("etat", "synchro");
  depot = depotParDefaut();
  etat.relie = false;
  changerStatut("absente");
}

function expliquer(code) {
  if (code === 401) {
    return "GitHub refuse la clé : elle est mal copiée ou expirée. Tu peux la remplacer dans les réglages.";
  }
  if (code === 403 || code === 429) {
    return "GitHub bloque l'accès pour le moment. Vérifie que la clé autorise « Contents : Read and write ».";
  }
  if (code === 404) {
    return "GitHub ne trouve pas le dépôt, ou la clé n'y a pas accès.";
  }
  return "GitHub a répondu une erreur (" + code + ").";
}

function appeler(chemin, options = {}, cle = jeton) {
  return fetch(API + chemin, {
    ...options,
    cache: "no-store",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + cle,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(options.headers || {}),
    },
  });
}

/* ---------- Lecture et envoi ---------- */

function decoderBase64(texte) {
  const binaire = atob(texte.replace(/\s/g, ""));
  const octets = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) {
    octets[i] = binaire.charCodeAt(i);
  }
  return new TextDecoder().decode(octets);
}

function encoderBase64(texte) {
  return encoderOctets(new TextEncoder().encode(texte));
}

function encoderOctets(octets) {
  const morceaux = [];
  for (let i = 0; i < octets.length; i += 8192) {
    morceaux.push(String.fromCharCode(...octets.subarray(i, i + 8192)));
  }
  return btoa(morceaux.join(""));
}

/** Lit la version en ligne si elle a changé depuis la dernière fois. */
async function lireEnLigne() {
  const entetes = etag ? { "If-None-Match": etag } : {};
  const reponse = await appeler("/repos/" + depot + "/contents/" + FICHIER, { headers: entetes });
  if (reponse.status === 304) {
    return;
  }
  if (reponse.status === 404) {
    // Le dépôt existe (la clé a été vérifiée), mais le fichier n'a pas encore été créé.
    const verification = await appeler("/repos/" + depot);
    if (!verification.ok) {
      throw Object.assign(new Error(expliquer(verification.status)), { definitive: true });
    }
    sha = null;
    derniereDistante = bibliothequeVide();
    return;
  }
  if (!reponse.ok) {
    throw Object.assign(new Error(expliquer(reponse.status)), { definitive: reponse.status < 500 });
  }
  const fichier = await reponse.json();
  let texte;
  if (fichier.encoding === "base64" && fichier.content) {
    texte = decoderBase64(fichier.content);
  } else {
    // Au-delà de 1 Mo, GitHub demande de passer par une autre adresse.
    const brut = await appeler("/repos/" + depot + "/git/blobs/" + fichier.sha);
    if (!brut.ok) {
      throw new Error(expliquer(brut.status));
    }
    texte = decoderBase64((await brut.json()).content);
  }
  derniereDistante = lireBibliotheque(texte);
  sha = fichier.sha;
  etag = reponse.headers.get("ETag") || "";
}

async function envoyer(texte) {
  const corps = {
    message: "Mise à jour depuis " + bibliotheque.nomAppareil(),
    content: encoderBase64(texte),
  };
  if (sha) {
    corps.sha = sha;
  }
  const reponse = await appeler("/repos/" + depot + "/contents/" + FICHIER, {
    method: "PUT",
    body: JSON.stringify(corps),
  });
  if (reponse.status === 409 || reponse.status === 422) {
    return false; // l'autre appareil vient d'envoyer une version : on relit et on recommence
  }
  if (!reponse.ok) {
    throw Object.assign(new Error(expliquer(reponse.status)), { definitive: reponse.status < 500 });
  }
  const resultat = await reponse.json();
  sha = resultat.content.sha;
  etag = "";
  dernierEnvoi = Date.now();
  derniereDistante = lireBibliotheque(texte);
  return true;
}

/* ---------- Autres fichiers du dépôt privé (photos d'artistes) ---------- */

export async function envoyerFichier(chemin, contenu) {
  const octets = new Uint8Array(await contenu.arrayBuffer());
  const reponse = await appeler("/repos/" + depot + "/contents/" + chemin, {
    method: "PUT",
    body: JSON.stringify({ message: "Photo ajoutée depuis " + bibliotheque.nomAppareil(), content: encoderOctets(octets) }),
  });
  if (!reponse.ok && reponse.status !== 422) { // 422 : le fichier y est déjà
    throw new Error(expliquer(reponse.status));
  }
}

/** Renvoie le fichier, ou null s'il n'est pas (encore) dans le dépôt. */
export async function lireFichier(chemin) {
  const reponse = await appeler("/repos/" + depot + "/contents/" + chemin, { headers: { Accept: "application/vnd.github.raw+json" } });
  if (reponse.status === 404) {
    return null;
  }
  if (!reponse.ok) {
    throw new Error(expliquer(reponse.status));
  }
  return new Blob([await reponse.arrayBuffer()], { type: "image/jpeg" });
}

async function passe() {
  for (let essai = 1; essai <= 4; essai++) {
    await lireEnLigne();
    // Une copie : sinon un titre modifié ici le serait aussi dans la version en ligne gardée en mémoire,
    // et la différence ne se verrait plus.
    bibliotheque.integrer(structuredClone(derniereDistante));
    const fusion = fusionner(derniereDistante, bibliotheque.donneesASynchroniser());
    const ici = serialiser(fusion);
    if (ici === serialiser(derniereDistante)) {
      return;
    }
    const { ecoutes, recents } = derniereDistante;
    const seulementDesEcoutes = serialiser({ ...fusion, ecoutes, recents }) === serialiser(derniereDistante);
    if (seulementDesEcoutes && Date.now() - dernierEnvoi < DELAI_ECOUTES) {
      return; // elles partiront avec le prochain changement, ou dans quelques minutes
    }
    if (await envoyer(ici)) {
      return;
    }
    etag = "";
    await new Promise((resoudre) => setTimeout(resoudre, 400 * essai));
  }
  throw new Error("L'autre appareil modifie la bibliothèque en même temps. Nouvel essai dans une minute.");
}

function programmerEnvoi() {
  if (!etat.relie) {
    return;
  }
  if (etat.statut !== "encours") {
    changerStatut("attente");
  }
  clearTimeout(minuteurEnvoi);
  minuteurEnvoi = setTimeout(synchroniser, DELAI_ENVOI);
}

/** Lance une synchronisation. Si une autre est en cours, une deuxième passe suivra. */
export function synchroniser() {
  clearTimeout(minuteurEnvoi);
  minuteurEnvoi = null;
  if (!etat.relie) {
    return Promise.resolve();
  }
  if (!navigator.onLine) {
    changerStatut("attente", "Hors connexion : l'envoi reprendra tout seul.");
    return Promise.resolve();
  }
  if (enCours) {
    aRefaire = true;
    return enCours;
  }
  enCours = (async function () {
    changerStatut("encours");
    try {
      do {
        aRefaire = false;
        await passe();
      } while (aRefaire);
      changerStatut("ok");
    } catch (erreur) {
      console.warn("Synchronisation", erreur);
      if (erreur instanceof TypeError) {
        changerStatut("attente", "GitHub est injoignable : nouvel essai dans une minute.");
      } else {
        changerStatut("erreur", erreur.message);
      }
    } finally {
      enCours = null;
    }
  })();
  return enCours;
}
