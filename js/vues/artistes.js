// Les artistes de la bibliothèque : la grille de photos, puis la page de chacun.

import * as bibliotheque from "../bibliotheque.js";
import * as artistes from "../artistes.js";
import * as monmix from "../monmix.js";
import * as photos from "../photos.js";
import { creer, icone, boutonIcone, ouvrirMenu } from "../interface.js";
import { boutonsLecture, boutonSuivre, dureeTotale, listeTitres, vide, ajouterALaFile, choisirPlaylist } from "../composants.js";
import * as nouveautes from "../nouveautes.js";
import { listeFiltrable } from "./filtrable.js";
import { ligneSortie } from "./nouveautes.js";
import { grilleAlbums } from "./albums.js";
import { chercherDepuisAilleurs } from "./recherche.js";
import { choisirPhoto } from "./photo.js";
import { formaterDureeLongue, normaliser, pluriel, temporiser } from "../outils.js";

const COMPARER = new Intl.Collator("fr", { sensitivity: "base", numeric: true });
const APERCU = 6;

/* ---------- Grille ---------- */

const TRIS = { nombre: "Nombre de titres", nom: "Nom", recent: "Ajout récent", ecoutes: "Plus écoutés" };
const memoire = { tri: "nombre", filtre: "" };

function nombreDeTitres(artiste) {
  return artiste.titres.length + artiste.invite.length;
}

function classerArtistes(liste, tri) {
  const parNom = (a, b) => COMPARER.compare(a.nom, b.nom);
  if (tri === "nom") {
    return liste.sort(parNom);
  }
  const valeurs = new Map();
  const ecoutes = tri === "ecoutes" ? bibliotheque.ecoutesParTitre() : null;
  for (const artiste of liste) {
    let valeur = nombreDeTitres(artiste);
    if (tri === "recent") {
      valeur = Math.max(...artiste.titres.map(bibliotheque.dateCoeur));
    } else if (tri === "ecoutes") {
      valeur = 0;
      for (const id of [...artiste.titres, ...artiste.invite]) {
        valeur += ecoutes.get(id) || 0;
      }
    }
    valeurs.set(artiste.cle, valeur);
  }
  return liste.sort((a, b) => valeurs.get(b.cle) - valeurs.get(a.cle) || parNom(a, b));
}

/** Une photo ronde avec le nom en dessous. */
export function tuileArtiste(artiste) {
  return creer("li", {}, creer("a", { href: artistes.adresseArtiste(artiste.cle) },
    photos.portrait(artiste.cle, artiste.nom),
    creer("span", { classe: "tuile-nom tronque", texte: artiste.nom }),
    creer("span", { classe: "secondaire petit", texte: pluriel(nombreDeTitres(artiste), "titre") })));
}

export function vueArtistes() {
  const resume = creer("p", { classe: "secondaire" });
  const champ = creer("input", {
    type: "search", placeholder: "Filtrer", "aria-label": "Filtrer les artistes", autocomplete: "off", enterkeyhint: "done", value: memoire.filtre,
    oninput: temporiser(function () {
      memoire.filtre = champ.value;
      rendre();
    }, 120),
  });
  const choixTri = creer("select", {
    "aria-label": "Trier les artistes",
    onchange: function () {
      memoire.tri = choixTri.value;
      rendre();
    },
  }, Object.entries(TRIS).map(([valeur, nom]) => creer("option", { value: valeur, texte: nom })));
  choixTri.value = memoire.tri;
  const outils = creer("div", { classe: "outils-liste" }, champ, choixTri);
  const zone = creer("div");
  const noeud = creer("div", { classe: "page" }, creer("h1", { texte: "Artistes" }), resume, outils, zone, creditYoutube("Photos : chaînes YouTube des artistes"));

  function rendre() {
    const tous = artistes.listeArtistes();
    const cherche = normaliser(memoire.filtre);
    const visibles = cherche === "" ? tous : tous.filter((artiste) => normaliser(artiste.nom).includes(cherche));
    resume.textContent = pluriel(tous.length, "artiste");
    outils.hidden = tous.length === 0;
    if (tous.length === 0) {
      zone.replaceChildren(vide("Les artistes de tes coups de cœur et de tes playlists apparaîtront ici."));
    } else if (visibles.length === 0) {
      zone.replaceChildren(vide("Aucun artiste ne contient « " + memoire.filtre + " »."));
    } else {
      zone.replaceChildren(creer("ul", { classe: "grille-artistes" }, classerArtistes(visibles, memoire.tri).map(tuileArtiste)));
    }
  }

  const rendreBientot = temporiser(rendre, 500);
  rendre();
  return {
    noeud, titre: "Artistes",
    surEvenement(type) {
      if (["tout", "coeur", "playlist"].includes(type)) {
        rendreBientot();
      }
    },
  };
}

/** YouTube demande d'indiquer d'où viennent ses images. */
export function creditYoutube(texte) {
  return creer("p", { classe: "secondaire petit credit" }, creer("a", { href: "https://www.youtube.com", target: "_blank", rel: "noopener", texte }));
}

/* ---------- Page d'un artiste ---------- */

function parAjoutRecent(ids) {
  return [...ids].sort((a, b) => bibliotheque.dateCoeur(b) - bibliotheque.dateCoeur(a));
}

export function vueArtiste(cle) {
  if (!artistes.artiste(cle)) {
    return {
      reessayer: () => Boolean(artistes.artiste(cle)),
      noeud: creer("div", { classe: "page" }, creer("h1", { texte: "Artiste introuvable" }),
        vide("Aucun titre de cet artiste n'est dans ta bibliothèque.", creer("a", { classe: "bouton principal", href: "#/artistes", texte: "Voir les artistes" }))),
      titre: "Artistes",
    };
  }
  const nom = artistes.artiste(cle).nom;
  const contexte = { type: "artiste", id: cle, nom };
  const resume = creer("span", { classe: "secondaire" });
  const boutons = creer("div", { classe: "boutons-et-menu serres" });
  const suivre = creer("span");
  const sorties = creer("section", { classe: "bloc vient-de-sortir" });
  const photo = creer("div", { classe: "fiche-photo" },
    photos.portrait(cle, nom, { grande: true }),
    boutonIcone("crayon", "Changer la photo", () => choisirPhoto(cle, nom)));
  const titres = creer("section", { classe: "bloc" });
  const suite = creer("div", { classe: "blocs" });
  const noeud = creer("div", { classe: "page" },
    creer("header", { classe: "fiche-tete" }, photo, creer("div", { classe: "fiche-textes" }, creer("h1", { texte: nom }),
      creer("div", { classe: "resume-et-suivi" }, resume, suivre), boutons)),
    sorties, titres, suite);

  const siens = () => parAjoutRecent((artistes.artiste(cle) || { titres: [] }).titres);
  const liste = listeFiltrable({
    source: siens, contexte, libelleOrdre: "Ajout récent", sansArtiste: cle, tris: ["titre", "album", "duree", "ecoutes"],
  });
  let toutVoir = false;

  function menu(evenement) {
    const ancre = evenement.currentTarget;
    const { titres: principaux, invite } = artistes.artiste(cle);
    const ids = parAjoutRecent([...principaux, ...invite]);
    ouvrirMenu(ancre, nom, [
      { icone: "plus", libelle: "Ajouter à la file", faire: () => ajouterALaFile(ids) },
      { icone: "bibliotheque", libelle: "Ajouter à une playlist", faire: () => choisirPlaylist(ids, ancre) },
      { icone: "image", libelle: "Changer la photo", faire: () => choisirPhoto(cle, nom) },
    ]);
  }

  function rendre() {
    const artiste = artistes.artiste(cle);
    if (!artiste) {
      location.hash = "#/artistes";
      return;
    }
    const tous = [...artiste.titres, ...artiste.invite];
    const ecoutes = bibliotheque.ecoutesParTitre();
    let nombreEcoutes = 0;
    for (const id of tous) {
      nombreEcoutes += ecoutes.get(id) || 0;
    }
    resume.textContent = pluriel(tous.length, "titre") + ", " + formaterDureeLongue(dureeTotale(tous)) + (nombreEcoutes > 0 ? ", " + pluriel(nombreEcoutes, "écoute") : "");
    const aLire = artiste.titres.length > 0 ? siens() : parAjoutRecent(artiste.invite);
    const lecture = boutonsLecture(aLire, contexte);
    lecture.append(creer("button", { type: "button", classe: "bouton", title: "Ses titres et ceux des artistes avec qui il joue", onclick: () => monmix.lancerAutourDeLArtiste(cle) }, icone("bibliotheque"), "Mix"));
    boutons.replaceChildren(lecture, boutonIcone("points", "Actions pour " + nom, menu));
    suivre.replaceChildren(boutonSuivre(cle, nom));
    rendreSorties();
    rendreTitres(artiste);
    suite.replaceChildren(...[blocInvite(artiste), blocAlbums(artiste), blocPartenaires(), blocYoutube(nom)].filter(Boolean));
  }

  function rendreSorties() {
    const siennes = nouveautes.sortiesRecentes().filter((fiche) => fiche.cles.includes(cle));
    sorties.hidden = siennes.length === 0;
    sorties.replaceChildren(creer("h2", { texte: "Vient de sortir" }), creer("ul", { classe: "rayons sorties" }, siennes.map(ligneSortie)));
  }

  function rendreTitres(artiste) {
    titres.hidden = artiste.titres.length === 0;
    const court = !toutVoir && artiste.titres.length > APERCU + 2;
    const tete = creer("div", { classe: "section-tete" }, creer("h2", { texte: "Titres" }),
      court ? creer("button", { type: "button", classe: "bouton-texte", texte: "Voir les " + artiste.titres.length, onclick: function () { toutVoir = true; rendreTitres(artiste); } }) : "");
    if (court) {
      const ids = siens();
      const apercu = listeTitres(ids.slice(0, APERCU), contexte, { sansArtiste: cle, lecture: ids });
      apercu.classList.add("sans-photos");
      titres.replaceChildren(tete, creer("div", { classe: "zone-liste" }, apercu));
      return;
    }
    liste.outils.hidden = artiste.titres.length <= APERCU + 2;
    titres.replaceChildren(tete, liste.outils, liste.zone, liste.barre);
    liste.rendre();
  }

  function blocInvite(artiste) {
    if (artiste.invite.length === 0) {
      return null;
    }
    return creer("section", { classe: "bloc" }, creer("h2", { texte: "Invité sur" }),
      creer("div", { classe: "zone-liste" }, listeTitres(parAjoutRecent(artiste.invite), { type: "invite", id: cle, nom })));
  }

  function blocAlbums(artiste) {
    if (artiste.albums.length === 0) {
      return null;
    }
    const albums = [...artiste.albums].sort((a, b) => b.titres.length - a.titres.length || COMPARER.compare(a.nom, b.nom));
    return creer("section", { classe: "bloc" }, creer("h2", { texte: "Albums" }), grilleAlbums(albums, { apercu: 12, sansArtiste: true }));
  }

  function blocPartenaires() {
    const partenaires = artistes.joueAvec(cle);
    if (partenaires.length === 0) {
      return null;
    }
    return creer("section", { classe: "bloc" }, creer("h2", { texte: "Joue avec" }),
      creer("ul", { classe: "grille-artistes petite" }, partenaires.slice(0, 12).map(tuileArtiste)));
  }

  /** Pour découvrir le reste de sa musique, au-delà de la bibliothèque. */
  function blocYoutube() {
    const chaine = photos.chaineConnue(cle);
    return creer("section", { classe: "bloc" }, creer("h2", { texte: "Tout le reste" }),
      creer("div", { classe: "boutons" },
        creer("a", { classe: "bouton", href: "#/discographie/" + encodeURIComponent(cle) }, icone("album"), "Discographie"),
        chaine
          ? creer("a", { classe: "bouton", href: "#/youtube/artiste/" + chaine + "/" + encodeURIComponent(nom) }, icone("video"), "Les plus écoutés")
          : creer("button", { type: "button", classe: "bouton", onclick: () => chercherDepuisAilleurs(nom, "artistes") }, icone("recherche"), "Chercher sur YouTube")),
      creditYoutube("Photo et pochettes : YouTube"));
  }

  const rendreBientot = temporiser(rendre, 500);
  const rendreSortiesBientot = temporiser(rendreSorties, 500);
  rendre();
  return {
    noeud, titre: nom,
    surEvenement(type) {
      if (["tout", "coeur", "playlist"].includes(type)) {
        rendreBientot();
      } else if (type === "sorties" || type === "artiste") {
        rendreSortiesBientot();
      }
    },
  };
}
