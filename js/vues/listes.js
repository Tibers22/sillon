// Pages de listes : bibliothèque, coups de cœur et playlist.

import * as bibliotheque from "../bibliotheque.js";
import * as artistes from "../artistes.js";
import * as fichiers from "../fichiers.js";
import { mosaique } from "../photos.js";
import { creer, icone, boutonIcone, annoncer, ouvrirMenu, demanderTexte } from "../interface.js";
import { boutonsLecture, dureeTotale, vide, ajouterALaFile, choisirPlaylist, envoyerPlaylist } from "../composants.js";
import * as nouveautes from "../nouveautes.js";
import { listeFiltrable } from "./filtrable.js";
import { pluriel, formaterDureeLongue } from "../outils.js";

/* ---------- Bibliothèque (surtout utile sur iPhone) ---------- */

export function vueBibliotheque() {
  const noeud = creer("div", { classe: "page" });

  function rendre() {
    const playlists = bibliotheque.playlists();
    noeud.replaceChildren(
      creer("h1", { texte: "Bibliothèque" }),
      creer("ul", { classe: "rayons" },
        rayon("#/nouveautes", "nouveautes", "Nouveautés", resumerNouveautes()),
        rayon("#/coeurs", "coeur", "Coups de cœur", pluriel(bibliotheque.coupsDeCoeur().length, "titre")),
        rayon("#/artistes", "artiste", "Artistes", pluriel(artistes.listeArtistes().length, "artiste")),
        rayon("#/albums", "album", "Albums", pluriel(artistes.listeAlbums().length, "album")),
        rayon("#/ecoutes", "horloge", "Mes écoutes", "Titres récents et plus écoutés"),
        rayon("#/fichiers", "appareil", "Hors ligne", pluriel(fichiers.titresLocaux().length, "titre") + " sur cet appareil")),
      creer("div", { classe: "section-tete" },
        creer("h2", { texte: "Playlists" }),
        creer("button", { type: "button", classe: "bouton", onclick: nouvellePlaylist }, icone("plus"), "Nouvelle")),
      playlists.length === 0
        ? vide("Aucune playlist pour l'instant.")
        : creer("ul", { classe: "rayons" }, playlists.map((playlist) => rayon("#/playlist/" + playlist.id, mosaique(bibliotheque.titresDePlaylist(playlist.id)), playlist.nom, pluriel(playlist.nombre, "titre")))));
  }

  rendre();
  return {
    noeud, titre: "Bibliothèque",
    surEvenement(type) {
      if (["tout", "playlist", "coeur", "fichier", "sorties"].includes(type)) {
        rendre();
      }
    },
  };
}

function resumerNouveautes() {
  const nouvelles = nouveautes.nombreDeNouvelles();
  return nouvelles > 0
    ? pluriel(nouvelles, "sortie") + " depuis ta dernière visite"
    : pluriel(nouveautes.sortiesRecentes().length, "sortie") + " de tes artistes en deux mois";
}

/** « image » : nom d'une icône, ou un élément. */
function rayon(adresse, image, nom, detail) {
  return creer("li", {}, creer("a", { href: adresse }, typeof image === "string" ? icone(image) : image,
    creer("span", { classe: "rayon-textes" }, creer("span", { classe: "tronque", texte: nom }), creer("span", { classe: "secondaire", texte: detail }))));
}

export async function nouvellePlaylist() {
  const nom = await demanderTexte({ titre: "Nouvelle playlist", libelle: "Nom", bouton: "Créer" });
  if (nom) {
    const id = bibliotheque.creerPlaylist(nom);
    location.hash = "#/playlist/" + id;
  }
}

/* ---------- Coups de cœur ---------- */

export function vueCoeurs() {
  const contexte = { type: "coeurs", nom: "Coups de cœur" };
  const resume = creer("p", { classe: "secondaire" });
  const boutons = creer("div");
  const liste = listeFiltrable({
    source: bibliotheque.coupsDeCoeur, contexte, libelleOrdre: "Ajout récent", dates: bibliotheque.dateCoeur,
  });
  const noeud = creer("div", { classe: "page" }, creer("h1", { texte: "Coups de cœur" }), resume, boutons, liste.outils, liste.zone, liste.barre);

  function rendre() {
    const ids = bibliotheque.coupsDeCoeur();
    resume.textContent = pluriel(ids.length, "titre") + (ids.length > 0 ? ", " + formaterDureeLongue(dureeTotale(ids)) : "");
    boutons.replaceChildren(boutonsLecture(ids, contexte));
    liste.outils.hidden = ids.length === 0;
    if (ids.length === 0) {
      liste.zone.replaceChildren(vide("Touche le cœur à côté d'un titre pour le retrouver ici."));
    } else {
      liste.rendre();
    }
  }

  rendre();
  return {
    noeud, titre: "Coups de cœur",
    surEvenement(type) {
      if (type === "tout" || type === "coeur") {
        rendre();
      }
    },
  };
}

/* ---------- Playlist ---------- */

export function vuePlaylist(id) {
  if (!bibliotheque.playlist(id)) {
    return pageIntrouvable(id);
  }
  const contexte = { type: "playlist", nom: bibliotheque.playlist(id).nom, id };
  const image = creer("div", { classe: "fiche-pochette" });
  const nom = creer("h1");
  const resume = creer("p", { classe: "secondaire" });
  const boutons = creer("div", { classe: "boutons-et-menu" });
  const liste = listeFiltrable({
    source: () => bibliotheque.titresDePlaylist(id), contexte, libelleOrdre: "Ordre choisi",
    tris: ["titre", "artiste", "album", "duree", "ecoutes"],
    retirer: { libelle: "Retirer de la playlist", faire: retirer, plusieurs: retirerPlusieurs },
    surDeplacement: deplacer,
  });
  const noeud = creer("div", { classe: "page" },
    creer("header", { classe: "fiche-tete compacte" }, image, creer("div", { classe: "fiche-textes" }, nom, resume), boutons),
    liste.outils, liste.zone, liste.barre);

  function retirerPlusieurs(ids) {
    const ordre = bibliotheque.titresDePlaylist(id);
    for (const idTitre of ids) {
      bibliotheque.retirerDePlaylist(id, idTitre);
    }
    annoncer(pluriel(ids.length, "titre retiré", "titres retirés") + " de la playlist.", {
      libelle: "Annuler",
      faire: function () {
        bibliotheque.ajouterAPlaylist(id, ids);
        bibliotheque.reordonnerPlaylist(id, ordre);
      },
    });
  }

  function retirer(idTitre) {
    const position = bibliotheque.titresDePlaylist(id).indexOf(idTitre);
    bibliotheque.retirerDePlaylist(id, idTitre);
    annoncer("Titre retiré de la playlist.", { libelle: "Annuler", faire: () => bibliotheque.remettreDansPlaylist(id, idTitre, position) });
  }

  function deplacer(de, vers) {
    const ordre = bibliotheque.titresDePlaylist(id);
    ordre.splice(vers, 0, ordre.splice(de, 1)[0]);
    bibliotheque.reordonnerPlaylist(id, ordre);
  }

  function menu(evenement) {
    const ancre = evenement.currentTarget;
    const ids = bibliotheque.titresDePlaylist(id);
    ouvrirMenu(ancre, contexte.nom, [
      ids.length > 0 ? { icone: "plus", libelle: "Ajouter à la file", faire: () => ajouterALaFile(ids) } : null,
      ids.length > 0 ? { icone: "bibliotheque", libelle: "Copier dans une autre playlist", faire: () => choisirPlaylist(ids, ancre) } : null,
      ids.length > 0 ? { icone: "partager", libelle: "Envoyer à un ami", faire: () => envoyerPlaylist(contexte.nom, ids) } : null,
      { icone: "crayon", libelle: "Renommer", faire: renommer },
      {
        icone: "poignee", libelle: liste.etat.reordonner ? "Terminer le rangement" : "Changer l'ordre",
        faire: function () {
          liste.etat.reordonner = !liste.etat.reordonner;
          liste.etat.tri = "normal";
          liste.choixTri.value = "normal";
          rendre();
        },
      },
      { icone: "corbeille", libelle: "Supprimer la playlist", danger: true, faire: supprimer },
    ]);
  }

  async function renommer() {
    const nouveau = await demanderTexte({ titre: "Renommer la playlist", libelle: "Nom", valeur: contexte.nom, bouton: "Renommer" });
    if (nouveau) {
      bibliotheque.renommerPlaylist(id, nouveau);
    }
  }

  function supprimer() {
    const ancienNom = contexte.nom;
    bibliotheque.supprimerPlaylist(id);
    location.hash = "#/bibliotheque";
    annoncer("« " + ancienNom + " » supprimée.", { libelle: "Annuler", faire: () => { bibliotheque.retablirPlaylist(id); location.hash = "#/playlist/" + id; } });
  }

  function rendre() {
    const playlist = bibliotheque.playlist(id);
    if (!playlist) {
      return;
    }
    contexte.nom = playlist.nom;
    nom.textContent = playlist.nom;
    const ids = bibliotheque.titresDePlaylist(id);
    image.replaceChildren(mosaique(ids));
    resume.textContent = pluriel(ids.length, "titre") + (ids.length > 0 ? ", " + formaterDureeLongue(dureeTotale(ids)) : "");
    boutons.replaceChildren(boutonsLecture(ids, contexte), boutonIcone("points", "Actions pour cette playlist", menu));
    if (liste.etat.reordonner) {
      boutons.append(creer("button", { type: "button", classe: "bouton principal", texte: "Terminer", onclick: () => { liste.etat.reordonner = false; rendre(); } }));
    }
    liste.outils.hidden = ids.length === 0 || liste.etat.reordonner;
    if (ids.length === 0) {
      liste.zone.replaceChildren(vide("Cette playlist est vide. Ajoute des titres depuis la recherche ou tes coups de cœur."));
    } else {
      liste.rendre();
    }
  }

  rendre();
  return {
    noeud, titre: contexte.nom,
    surEvenement(type, idConcerne) {
      if (type === "tout" || (type === "playlist" && idConcerne === id)) {
        rendre();
      }
    },
  };
}

export function pageIntrouvable(idPlaylist) {
  return {
    reessayer: () => Boolean(bibliotheque.playlist(idPlaylist)),
    noeud: creer("div", { classe: "page" }, creer("h1", { texte: "Page introuvable" }),
      vide("Cette playlist n'existe plus sur cet appareil.", creer("a", { classe: "bouton principal", href: "#/bibliotheque", texte: "Voir la bibliothèque" }))),
    titre: "Page introuvable",
  };
}
