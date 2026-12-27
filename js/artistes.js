// Les artistes et les albums de la bibliothèque, déduits des titres.
//
// Rien n'est enregistré ici : la liste est recalculée quand la bibliothèque change.

import * as bibliotheque from "./bibliotheque.js";
import { compacter, nomsDeGroupes } from "./outils.js";

/** « Fado & Lune » et « fado & lune » donnent la même clé. Un nom fait seulement de signes garde ses signes. */
export function cleArtiste(nom) {
  return compacter(nom) || String(nom || "").trim().toLowerCase();
}

/** Clés de tous les artistes cités par un titre, le principal en premier. */
export function clesDuTitre(titre) {
  const cles = [];
  for (const nom of nomsDeGroupes(titre.a)) {
    const cle = cleArtiste(nom);
    if (!cles.includes(cle)) {
      cles.push(cle);
    }
  }
  return cles;
}

export function cleAlbum(titre) {
  const album = compacter(titre.al) || String(titre.al || "").trim().toLowerCase();
  const artiste = clesDuTitre(titre)[0];
  return album && artiste ? artiste + "/" + album : "";
}

let index = null;

for (const type of ["tout", "coeur", "playlist", "titre", "fichier"]) {
  bibliotheque.evenements.addEventListener(type, () => { index = null; });
}

/** Le nom écrit le plus souvent : « Ora » plutôt que « ORA » si la plupart des titres l'écrivent ainsi. */
function nomLePlusFrequent(ecritures) {
  let meilleur = "";
  let maximum = 0;
  for (const [nom, nombre] of ecritures) {
    if (nombre > maximum) {
      meilleur = nom;
      maximum = nombre;
    }
  }
  return meilleur;
}

function compterEcriture(ecritures, nom) {
  ecritures.set(nom, (ecritures.get(nom) || 0) + 1);
}

function construire() {
  const artistes = new Map();
  const albums = new Map();

  function artiste(cle) {
    if (!artistes.has(cle)) {
      artistes.set(cle, { cle, nom: "", ecritures: new Map(), titres: [], invite: [], albums: [] });
    }
    return artistes.get(cle);
  }

  for (const id of bibliotheque.titresUtilises()) {
    const titre = bibliotheque.titre(id);
    if (!titre || !titre.a) {
      continue;
    }
    const noms = nomsDeGroupes(titre.a);
    const cles = clesDuTitre(titre);
    for (const nom of noms) {
      compterEcriture(artiste(cleArtiste(nom)).ecritures, nom);
    }
    cles.forEach(function (cle, rang) {
      artiste(cle)[rang === 0 ? "titres" : "invite"].push(id);
    });
    const cle = cleAlbum(titre);
    if (cle) {
      if (!albums.has(cle)) {
        albums.set(cle, { cle, nom: titre.al, artiste: cles[0], ecritures: new Map(), titres: [] });
      }
      compterEcriture(albums.get(cle).ecritures, titre.al);
      albums.get(cle).titres.push(id);
    }
  }

  for (const element of artistes.values()) {
    element.nom = nomLePlusFrequent(element.ecritures);
  }
  for (const album of albums.values()) {
    album.nom = nomLePlusFrequent(album.ecritures);
    album.nomArtiste = artistes.get(album.artiste).nom;
    artistes.get(album.artiste).albums.push(album);
  }
  return { artistes, albums };
}

function donnees() {
  if (index === null) {
    index = construire();
  }
  return index;
}

/** Artistes qui ont au moins un titre à leur nom (les simples invités n'y sont pas). */
export function listeArtistes() {
  return [...donnees().artistes.values()].filter((artiste) => artiste.titres.length > 0);
}

/** Un artiste, même s'il n'est qu'invité. null s'il n'est dans aucun titre. */
export function artiste(cle) {
  return donnees().artistes.get(cle) || null;
}

export function listeAlbums() {
  return [...donnees().albums.values()];
}

export function album(cle) {
  return donnees().albums.get(cle) || null;
}

/** Artistes qui partagent un titre avec celui-ci, les plus fréquents d'abord. */
export function joueAvec(cle) {
  const trouve = artiste(cle);
  if (!trouve) {
    return [];
  }
  const compte = new Map();
  for (const id of [...trouve.titres, ...trouve.invite]) {
    for (const autre of clesDuTitre(bibliotheque.titre(id))) {
      if (autre !== cle) {
        compte.set(autre, (compte.get(autre) || 0) + 1);
      }
    }
  }
  const classes = [...compte.entries()].sort((a, b) => b[1] - a[1]);
  return classes.map(([autre]) => artiste(autre));
}

/**
 * Une vidéo de l'album dont l'image servira de pochette. Les versions audio officielles montrent la vraie
 * pochette ; sans elles, l'image du clip vaut mieux que rien. Chaîne vide si aucun titre n'est encore relié.
 */
export function videoDePochette(ids) {
  let clip = "";
  for (const id of ids) {
    const video = bibliotheque.titre(id).yt;
    if (video && video.v && video.o === 1) {
      return video.v;
    }
    if (video && video.v && clip === "") {
      clip = video.v;
    }
  }
  return clip;
}

export function adresseArtiste(cle) {
  return "#/artiste/" + encodeURIComponent(cle);
}

export function adresseAlbum(cle) {
  return "#/album/" + encodeURIComponent(cle);
}
