// Fichiers audio importés : ils restent sur l'appareil et marchent sans connexion.

import { lire, ecrire, effacer, listerCles } from "./base.js";
import * as bibliotheque from "./bibliotheque.js";
import { lireEtiquettes, devinerDepuisNom } from "./etiquettes.js";
import { identifiantTitre } from "./outils.js";

export const FORMATS = "audio/*,.mp3,.m4a,.aac,.flac,.wav,.aif,.aiff,.ogg,.oga,.opus,.caf";
export const evenements = new EventTarget();

// Résumé de chaque fichier présent : empreinte -> { nom, taille, le, titre }.
let index = {};
const parTitre = new Map(); // titre -> empreinte de son fichier (le dernier ajouté, s'il en a plusieurs)
const urls = new Map();

export async function charger() {
  index = (await lire("etat", "fichiers")) || {};
  // Si un fichier a disparu du stockage, on l'oublie.
  const presentes = new Set(await listerCles("fichiers"));
  let change = false;
  for (const empreinte of Object.keys(index)) {
    if (!presentes.has(empreinte)) {
      delete index[empreinte];
      change = true;
    }
  }
  ranger();
  if (change) {
    await enregistrerIndex();
  }
  signaler();
}

function ranger() {
  parTitre.clear();
  for (const { empreinte, titre } of liste().reverse()) {
    parTitre.set(titre, empreinte);
  }
}

async function enregistrerIndex() {
  ranger();
  await ecrire("etat", "fichiers", index);
}

/**
 * Dit aux autres appareils quels titres ont leur fichier ici. À refaire après une synchronisation :
 * un appareil qui efface son fichier efface aussi la mention, même si un autre l'a toujours.
 */
export function signaler() {
  for (const [id, empreinte] of parTitre) {
    const titre = bibliotheque.titre(id);
    if (titre && !bibliotheque.aUnFichier(titre)) {
      bibliotheque.definirFichier(id, empreinte);
    }
  }
}

export function estPresent(empreinte) {
  return Boolean(empreinte) && index[empreinte] !== undefined;
}

/** Empreinte du fichier si ce titre peut être lu sans connexion sur cet appareil. */
export function empreinteLocale(idTitre) {
  return parTitre.get(idTitre) || null;
}

export function liste() {
  const resultat = [];
  for (const [empreinte, fiche] of Object.entries(index)) {
    resultat.push({ empreinte, ...fiche });
  }
  resultat.sort((a, b) => b.le - a.le);
  return resultat;
}

export function tailleTotale() {
  let total = 0;
  for (const fiche of Object.values(index)) {
    total += fiche.taille;
  }
  return total;
}

/** Titres lisibles sans connexion, les plus récents d'abord. */
export function titresLocaux() {
  const resultat = new Set();
  for (const fiche of liste()) {
    if (bibliotheque.titre(fiche.titre)) {
      resultat.add(fiche.titre);
    }
  }
  return [...resultat];
}

/** Titres dont le fichier est seulement sur un autre appareil. */
export function titresAilleurs() {
  const resultat = [];
  for (const id of bibliotheque.tousLesTitres()) {
    if (bibliotheque.aUnFichier(bibliotheque.titre(id)) && !empreinteLocale(id)) {
      resultat.push(id);
    }
  }
  return resultat;
}

async function calculerEmpreinte(fichier) {
  // Début, fin et taille suffisent à reconnaître un fichier, même volumineux.
  const morceau = 2000000;
  let contenu;
  if (fichier.size <= 2 * morceau) {
    contenu = await fichier.arrayBuffer();
  } else {
    contenu = await new Blob([fichier.slice(0, morceau), fichier.slice(-morceau), String(fichier.size)]).arrayBuffer();
  }
  const resume = new Uint8Array(await crypto.subtle.digest("SHA-256", contenu));
  let texte = "";
  for (let i = 0; i < 16; i++) {
    texte += resume[i].toString(16).padStart(2, "0");
  }
  return texte;
}

function lireDuree(fichier) {
  return new Promise(function (resoudre) {
    const adresse = URL.createObjectURL(fichier);
    const sonde = document.createElement("audio");
    const abandon = setTimeout(() => terminer(0), 6000);
    function terminer(duree) {
      clearTimeout(abandon);
      sonde.removeAttribute("src");
      sonde.load();
      URL.revokeObjectURL(adresse);
      resoudre(duree);
    }
    sonde.preload = "metadata";
    sonde.onloadedmetadata = () => terminer(Number.isFinite(sonde.duration) ? sonde.duration : 0);
    sonde.onerror = () => terminer(-1);
    sonde.src = adresse;
    sonde.load();
  });
}

/** Réduit la pochette pour l'écran verrouillé et les listes. */
async function preparerPochette(pochette) {
  if (!pochette) {
    return "";
  }
  try {
    const image = await createImageBitmap(new Blob([pochette.donnees], { type: pochette.type }));
    const cote = 512;
    const toile = document.createElement("canvas");
    toile.width = cote;
    toile.height = cote;
    const echelle = Math.max(cote / image.width, cote / image.height);
    const largeur = image.width * echelle;
    const hauteur = image.height * echelle;
    toile.getContext("2d").drawImage(image, (cote - largeur) / 2, (cote - hauteur) / 2, largeur, hauteur);
    return toile.toDataURL("image/jpeg", 0.82);
  } catch {
    return "";
  }
}

/**
 * Importe une liste de fichiers. Si un titre du même nom et du même artiste existe déjà
 * (un coup de cœur par exemple), le fichier lui est rattaché.
 */
export async function importer(fichiers, surAvancement = () => {}) {
  const bilan = { ajoutes: [], dejaLa: 0, refuses: [] };
  let numero = 0;
  for (const fichier of fichiers) {
    numero++;
    surAvancement(numero, fichiers.length, fichier.name);
    try {
      const empreinte = await calculerEmpreinte(fichier);
      if (estPresent(empreinte)) {
        bilan.dejaLa++;
        continue;
      }
      const duree = await lireDuree(fichier);
      if (duree < 0) {
        bilan.refuses.push(fichier.name);
        continue;
      }
      const etiquettes = lireEtiquettes(await fichier.arrayBuffer());
      const devine = devinerDepuisNom(fichier.name);
      const titre = etiquettes.titre || devine.titre;
      const artiste = etiquettes.artiste || devine.artiste;
      const id = artiste ? identifiantTitre(artiste, titre) : "f" + empreinte.slice(0, 12);
      const pochette = await preparerPochette(etiquettes.pochette);

      await ecrire("fichiers", empreinte, {
        contenu: new Blob([fichier], { type: typeAudio(fichier) }),
        pochette,
      });
      index[empreinte] = { nom: fichier.name, taille: fichier.size, le: Date.now(), titre: id };
      await enregistrerIndex();
      bibliotheque.ajouterTitre({ t: titre, a: artiste, al: etiquettes.album || "", d: duree }, id);
      bibliotheque.definirFichier(id, empreinte);
      bilan.ajoutes.push(id);
    } catch (erreur) {
      if (erreur && erreur.name === "QuotaExceededError") {
        throw new Error("Il n'y a plus de place sur cet appareil pour « " + fichier.name + " ».");
      }
      console.warn("Import impossible", fichier.name, erreur);
      bilan.refuses.push(fichier.name);
    }
  }
  if (bilan.ajoutes.length > 0) {
    demanderPersistance();
    evenements.dispatchEvent(new Event("changement"));
  }
  return bilan;
}

/** Ajoute un fichier choisi pour ce titre précis, quels que soient les noms écrits dans le fichier. */
export async function importerPour(id, fichier) {
  const empreinte = await calculerEmpreinte(fichier);
  if (!estPresent(empreinte)) {
    if ((await lireDuree(fichier)) < 0) {
      throw new Error("Ce fichier ne peut pas être lu sur cet appareil.");
    }
    const pochette = await preparerPochette(lireEtiquettes(await fichier.arrayBuffer()).pochette);
    try {
      await ecrire("fichiers", empreinte, { contenu: new Blob([fichier], { type: typeAudio(fichier) }), pochette });
    } catch (erreur) {
      const pleine = erreur && erreur.name === "QuotaExceededError";
      throw new Error(pleine ? "Il n'y a plus de place sur cet appareil pour ce fichier." : "Ce fichier n'a pas pu être enregistré.");
    }
  }
  const ancienne = empreinteLocale(id);
  index[empreinte] = { nom: fichier.name, taille: fichier.size, le: Date.now(), titre: id };
  if (ancienne && ancienne !== empreinte) {
    await effacer("fichiers", ancienne);
    delete index[ancienne];
  }
  await enregistrerIndex();
  bibliotheque.definirFichier(id, empreinte);
  demanderPersistance();
  evenements.dispatchEvent(new Event("changement"));
}

/** Safari a besoin du bon type pour lire le fichier ; Fichiers (iOS) ne le donne pas toujours. */
function typeAudio(fichier) {
  if (fichier.type && fichier.type.startsWith("audio/")) {
    return fichier.type;
  }
  const extension = fichier.name.split(".").pop().toLowerCase();
  const types = {
    mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", flac: "audio/flac", wav: "audio/wav",
    aif: "audio/aiff", aiff: "audio/aiff", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", caf: "audio/x-caf",
  };
  return types[extension] || "audio/mpeg";
}

/** Adresse interne du fichier et pochette. Gardée en mémoire tant que le titre peut resservir. */
export async function ouvrirFichier(empreinte) {
  const connue = urls.get(empreinte);
  if (connue) {
    return connue;
  }
  const enregistre = await lire("fichiers", empreinte);
  if (!enregistre) {
    throw new Error("Ce fichier n'est plus sur cet appareil.");
  }
  const ouvert = { adresse: URL.createObjectURL(enregistre.contenu), pochette: enregistre.pochette || "" };
  urls.set(empreinte, ouvert);
  return ouvert;
}

/** Libère la mémoire des fichiers qui ne servent plus. */
export function libererSauf(empreintes) {
  for (const [empreinte, ouvert] of urls) {
    if (!empreintes.includes(empreinte)) {
      URL.revokeObjectURL(ouvert.adresse);
      urls.delete(empreinte);
    }
  }
}

/** Efface un fichier de cet appareil. Renvoie une fonction qui le remet (pour « Annuler »). */
export async function supprimer(empreinte) {
  const fiche = index[empreinte];
  const enregistre = await lire("fichiers", empreinte);

  async function changer(present) {
    if (present) {
      await ecrire("fichiers", empreinte, enregistre);
      index[empreinte] = fiche;
    } else {
      await effacer("fichiers", empreinte);
      delete index[empreinte];
    }
    await enregistrerIndex();
    bibliotheque.definirFichier(fiche.titre, empreinteLocale(fiche.titre) || "");
    evenements.dispatchEvent(new Event("changement"));
  }

  await changer(false);
  return () => changer(true);
}

/** Demande au navigateur de ne pas effacer les fichiers quand l'appareil manque de place. */
export async function demanderPersistance() {
  if (navigator.storage && navigator.storage.persist) {
    return navigator.storage.persist();
  }
  return false;
}

export async function placeDisponible() {
  if (!navigator.storage || !navigator.storage.estimate) {
    return null;
  }
  const { usage, quota } = await navigator.storage.estimate();
  const protege = navigator.storage.persisted ? await navigator.storage.persisted() : false;
  return { utilise: usage, maximum: quota, protege };
}
