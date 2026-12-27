// Les albums de la bibliothèque : la grille de pochettes, puis la page de chacun.

import * as bibliotheque from "../bibliotheque.js";
import * as artistes from "../artistes.js";
import * as youtube from "../youtube.js";
import { creer, icone, boutonIcone, etiquette, ouvrirMenu } from "../interface.js";
import { boutonsLecture, dureeTotale, listeTitres, vide, ajouterALaFile, choisirPlaylist } from "../composants.js";
import { chercherDepuisAilleurs } from "./recherche.js";
import { formaterDureeLongue, normaliser, pluriel, temporiser } from "../outils.js";

const COMPARER = new Intl.Collator("fr", { sensitivity: "base", numeric: true });

/**
 * La pochette d'un album : l'image d'une version audio officielle, qui montre la pochette au centre, ou celle
 * du clip. Sans vidéo, l'étiquette de l'artiste, comme un disque dans une pochette neutre.
 */
export function pochette(album, { grande = false } = {}) {
  const cadre = creer("span", { classe: "pochette" + (grande ? " grande" : "") });
  const video = artistes.videoDePochette(album.titres);
  function sansImage() {
    cadre.classList.add("neutre");
    cadre.replaceChildren(etiquette(album.nomArtiste));
  }
  if (video) {
    const image = creer("img", { src: grande ? youtube.urlGrandeVignette(video) : youtube.urlVignette(video), alt: "", loading: "lazy", decoding: "async", draggable: "false" });
    image.addEventListener("error", sansImage, { once: true });
    cadre.append(image);
  } else {
    sansImage();
  }
  return cadre;
}

/** Grille de pochettes. « apercu » : nombre d'albums montrés avant « Tout voir ». */
export function grilleAlbums(albums, { apercu = Infinity, sansArtiste = false } = {}) {
  const grille = creer("ul", { classe: "grille-albums" });
  function remplir(liste) {
    grille.replaceChildren(...liste.map((album) => creer("li", {}, creer("a", { href: artistes.adresseAlbum(album.cle) },
      pochette(album),
      creer("span", { classe: "tuile-nom tronque", texte: album.nom }),
      sansArtiste ? null : creer("span", { classe: "secondaire petit tronque", texte: album.nomArtiste }),
      creer("span", { classe: "secondaire petit", texte: pluriel(album.titres.length, "titre") })))));
  }
  remplir(albums.slice(0, apercu));
  if (albums.length <= apercu) {
    return grille;
  }
  const bouton = creer("button", {
    type: "button", classe: "bouton", texte: "Voir les " + albums.length + " albums",
    onclick: function () {
      bouton.remove();
      remplir(albums);
    },
  });
  return creer("div", { classe: "grille-et-bouton" }, grille, bouton);
}

/* ---------- Grille de tous les albums ---------- */

const TRIS = { nombre: "Nombre de titres", nom: "Nom", artiste: "Artiste", recent: "Ajout récent" };
const memoire = { tri: "nombre", filtre: "", tous: false };

function classerAlbums(albums, tri) {
  const parNom = (a, b) => COMPARER.compare(a.nom, b.nom);
  if (tri === "nom") {
    return albums.sort(parNom);
  }
  if (tri === "artiste") {
    return albums.sort((a, b) => COMPARER.compare(a.nomArtiste, b.nomArtiste) || parNom(a, b));
  }
  if (tri === "recent") {
    const dates = new Map(albums.map((album) => [album.cle, Math.max(...album.titres.map(bibliotheque.dateCoeur))]));
    return albums.sort((a, b) => dates.get(b.cle) - dates.get(a.cle));
  }
  return albums.sort((a, b) => b.titres.length - a.titres.length || parNom(a, b));
}

export function vueAlbums() {
  const champ = creer("input", {
    type: "search", placeholder: "Filtrer", "aria-label": "Filtrer les albums", autocomplete: "off", enterkeyhint: "done", value: memoire.filtre,
    oninput: temporiser(function () {
      memoire.filtre = champ.value;
      rendre();
    }, 120),
  });
  const choixTri = creer("select", {
    "aria-label": "Trier les albums",
    onchange: function () {
      memoire.tri = choixTri.value;
      rendre();
    },
  }, Object.entries(TRIS).map(([valeur, nom]) => creer("option", { value: valeur, texte: nom })));
  choixTri.value = memoire.tri;
  const segments = creer("div", { classe: "segments", role: "group", "aria-label": "Albums affichés" });
  const outils = creer("div", { classe: "outils-liste" }, champ, choixTri);
  const zone = creer("div");
  const noeud = creer("div", { classe: "page" }, creer("h1", { texte: "Albums" }), segments, outils, zone,
    creer("p", { classe: "secondaire petit credit" }, creer("a", { href: "https://www.youtube.com", target: "_blank", rel: "noopener", texte: "Pochettes : YouTube" })));

  function segment(tous, libelle, nombre) {
    return creer("button", {
      type: "button", "aria-pressed": String(memoire.tous === tous),
      onclick: function () {
        memoire.tous = tous;
        rendre();
      },
    }, libelle + " (" + nombre.toLocaleString("fr-FR") + ")");
  }

  function rendre() {
    const tous = artistes.listeAlbums();
    const longs = tous.filter((album) => album.titres.length > 1);
    if (longs.length === 0) {
      memoire.tous = true;
    }
    segments.hidden = longs.length === 0 || longs.length === tous.length;
    segments.replaceChildren(segment(false, "Plusieurs titres", longs.length), segment(true, "Tous", tous.length));
    outils.hidden = tous.length === 0;
    if (tous.length === 0) {
      zone.replaceChildren(vide("Les albums de tes titres apparaîtront ici."));
      return;
    }
    const cherche = normaliser(memoire.filtre);
    const base = memoire.tous || cherche !== "" ? tous : longs;
    const visibles = base.filter((album) => cherche === "" || normaliser(album.nom + " " + album.nomArtiste).includes(cherche));
    if (visibles.length === 0) {
      zone.replaceChildren(vide("Aucun album ne contient « " + memoire.filtre + " »."));
      return;
    }
    zone.replaceChildren(grilleAlbums(classerAlbums([...visibles], memoire.tri), { apercu: 120 }));
  }

  const rendreBientot = temporiser(rendre, 500);
  rendre();
  return {
    noeud, titre: "Albums",
    surEvenement(type) {
      if (["tout", "coeur", "playlist"].includes(type)) {
        rendreBientot();
      }
    },
  };
}

/* ---------- Page d'un album ---------- */

export function vueAlbum(cle) {
  const premier = artistes.album(cle);
  if (!premier) {
    return {
      reessayer: () => Boolean(artistes.album(cle)),
      noeud: creer("div", { classe: "page" }, creer("h1", { texte: "Album introuvable" }),
        vide("Aucun titre de cet album n'est dans ta bibliothèque.", creer("a", { classe: "bouton principal", href: "#/albums", texte: "Voir les albums" }))),
      titre: "Albums",
    };
  }
  const resume = creer("p", { classe: "secondaire" });
  const boutons = creer("div", { classe: "boutons-et-menu" });
  const image = creer("div", { classe: "fiche-pochette" });
  const zone = creer("div", { classe: "zone-liste" });
  const noeud = creer("div", { classe: "page" },
    creer("a", { classe: "retour", href: "#/albums" }, icone("retour"), "Albums"),
    creer("header", { classe: "fiche-tete" }, image,
      creer("div", { classe: "fiche-textes" },
        creer("h1", { texte: premier.nom }),
        creer("p", {}, creer("a", { classe: "lien-artiste", href: artistes.adresseArtiste(premier.artiste), texte: premier.nomArtiste })),
        resume, boutons)),
    zone,
    creer("div", { classe: "boutons" },
      creer("button", { type: "button", classe: "bouton", onclick: () => chercherDepuisAilleurs(premier.nomArtiste + " " + premier.nom, "albums") }, icone("recherche"), "Chercher l'album complet")));

  function menu(evenement, album) {
    const ancre = evenement.currentTarget;
    ouvrirMenu(ancre, album.nom, [
      { icone: "plus", libelle: "Ajouter à la file", faire: () => ajouterALaFile(album.titres) },
      { icone: "bibliotheque", libelle: "Ajouter à une playlist", faire: () => choisirPlaylist(album.titres, ancre) },
    ]);
  }

  function rendre() {
    const album = artistes.album(cle);
    if (!album) {
      location.hash = "#/albums";
      return;
    }
    const contexte = { type: "album", id: cle, nom: album.nom };
    image.replaceChildren(pochette(album, { grande: true }));
    resume.textContent = pluriel(album.titres.length, "titre") + " dans ta bibliothèque, " + formaterDureeLongue(dureeTotale(album.titres));
    boutons.replaceChildren(boutonsLecture(album.titres, contexte), boutonIcone("points", "Actions pour cet album", (evenement) => menu(evenement, album)));
    const liste = listeTitres(album.titres, contexte, { sansArtiste: album.artiste });
    liste.classList.add("sans-photos", "sans-album");
    zone.replaceChildren(liste);
  }

  const rendreBientot = temporiser(rendre, 500);
  rendre();
  return {
    noeud, titre: premier.nom,
    surEvenement(type) {
      if (["tout", "coeur", "playlist"].includes(type)) {
        rendreBientot();
      }
    },
  };
}
