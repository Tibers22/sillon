// Pages de listes : bibliothèque, coups de cœur, playlist et fichiers importés.

import * as bibliotheque from "../bibliotheque.js";
import * as artistes from "../artistes.js";
import * as fichiers from "../fichiers.js";
import { creer, icone, boutonIcone, annoncer, ouvrirMenu, demanderTexte } from "../interface.js";
import { listeTitres, boutonsLecture, dureeTotale, vide, ajouterALaFile, choisirPlaylist } from "../composants.js";
import { listeFiltrable } from "./filtrable.js";
import { pluriel, formaterDureeLongue, formaterTaille } from "../outils.js";

/* ---------- Bibliothèque (surtout utile sur iPhone) ---------- */

export function vueBibliotheque() {
  const noeud = creer("div", { classe: "page" });

  function rendre() {
    const playlists = bibliotheque.playlists();
    noeud.replaceChildren(
      creer("h1", { texte: "Bibliothèque" }),
      creer("ul", { classe: "rayons" },
        rayon("#/coeurs", "coeur", "Coups de cœur", pluriel(bibliotheque.coupsDeCoeur().length, "titre")),
        rayon("#/artistes", "artiste", "Artistes", pluriel(artistes.listeArtistes().length, "artiste")),
        rayon("#/albums", "album", "Albums", pluriel(artistes.listeAlbums().length, "album")),
        rayon("#/ecoutes", "horloge", "Mes écoutes", "Titres récents et plus écoutés"),
        rayon("#/fichiers", "appareil", "Fichiers", pluriel(fichiers.liste().length, "fichier") + " sur cet appareil")),
      creer("div", { classe: "section-tete" },
        creer("h2", { texte: "Playlists" }),
        creer("button", { type: "button", classe: "bouton", onclick: nouvellePlaylist }, icone("plus"), "Nouvelle")),
      playlists.length === 0
        ? vide("Aucune playlist pour l'instant.")
        : creer("ul", { classe: "rayons" }, playlists.map((playlist) => rayon("#/playlist/" + playlist.id, "bibliotheque", playlist.nom, pluriel(playlist.nombre, "titre")))));
  }

  rendre();
  return {
    noeud, titre: "Bibliothèque",
    surEvenement(type) {
      if (["tout", "playlist", "coeur", "fichier"].includes(type)) {
        rendre();
      }
    },
  };
}

function rayon(adresse, nomIcone, nom, detail) {
  return creer("li", {}, creer("a", { href: adresse }, icone(nomIcone),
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
  const nom = creer("h1");
  const resume = creer("p", { classe: "secondaire" });
  const boutons = creer("div", { classe: "boutons-et-menu" });
  const liste = listeFiltrable({
    source: () => bibliotheque.titresDePlaylist(id), contexte, libelleOrdre: "Ordre choisi",
    tris: ["titre", "artiste", "album", "duree", "ecoutes"],
    retirer: { libelle: "Retirer de la playlist", faire: retirer, plusieurs: retirerPlusieurs },
    surDeplacement: deplacer,
  });
  const noeud = creer("div", { classe: "page" }, nom, resume, boutons, liste.outils, liste.zone, liste.barre);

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

/* ---------- Fichiers ---------- */

export function vueFichiers() {
  const contexte = { type: "fichiers", nom: "Fichiers" };
  const champ = creer("input", {
    type: "file", multiple: true, accept: fichiers.FORMATS, hidden: true, id: "choix-fichiers",
    onchange: function () {
      lancerImport([...champ.files]);
      champ.value = "";
    },
  });
  const resume = creer("p", { classe: "secondaire" });
  const avancement = creer("p", { classe: "avancement", role: "status" });
  const boutons = creer("div");
  const zone = creer("div", { classe: "zone-liste" });
  const absents = creer("div");
  const noeud = creer("div", { classe: "page depot" },
    creer("h1", { texte: "Fichiers" }), resume,
    creer("div", { classe: "boutons" },
      creer("button", { type: "button", classe: "bouton principal", onclick: () => champ.click() }, icone("plus"), "Importer des fichiers"), champ),
    avancement, boutons, zone, absents);

  let importEnCours = false;

  async function lancerImport(liste) {
    if (liste.length === 0 || importEnCours) {
      return;
    }
    importEnCours = true;
    try {
      const bilan = await fichiers.importer(liste, function (numero, total, nomFichier) {
        avancement.textContent = "Import " + numero + " sur " + total + " : " + nomFichier;
      });
      const phrases = [];
      if (bilan.ajoutes.length > 0) {
        phrases.push(pluriel(bilan.ajoutes.length, "fichier importé", "fichiers importés") + ".");
      }
      if (bilan.dejaLa > 0) {
        phrases.push(pluriel(bilan.dejaLa, "fichier était déjà là", "fichiers étaient déjà là") + ".");
      }
      if (bilan.refuses.length > 0) {
        phrases.push("Impossible de lire : " + bilan.refuses.join(", ") + ".");
      }
      avancement.textContent = phrases.join(" ");
    } catch (erreur) {
      avancement.textContent = erreur.message;
    } finally {
      importEnCours = false;
      rendre();
    }
  }

  // Sur le Mac, on peut aussi déposer les fichiers dans la page.
  noeud.addEventListener("dragover", function (evenement) {
    evenement.preventDefault();
    noeud.classList.add("survol");
  });
  noeud.addEventListener("dragleave", () => noeud.classList.remove("survol"));
  noeud.addEventListener("drop", function (evenement) {
    evenement.preventDefault();
    noeud.classList.remove("survol");
    lancerImport([...evenement.dataTransfer.files]);
  });

  async function supprimer(id) {
    const empreinte = fichiers.empreinteLocale(id);
    if (empreinte) {
      await fichiers.supprimer(empreinte);
      annoncer("Fichier effacé de cet appareil.");
    }
  }

  function rendre() {
    const ids = fichiers.titresLocaux();
    resume.textContent = ids.length === 0
      ? "Tes fichiers audio se lisent sans connexion et écran verrouillé."
      : pluriel(ids.length, "titre") + " sur cet appareil, " + formaterTaille(fichiers.tailleTotale());
    boutons.replaceChildren(ids.length > 0 ? boutonsLecture(ids, contexte) : "");
    if (ids.length === 0) {
      const surTelephone = bibliotheque.nomAppareil() !== "Mac";
      zone.replaceChildren(vide(surTelephone
        ? "Sur ton Mac, mets tes fichiers dans iCloud Drive. Ils apparaîtront ensuite dans l'app Fichiers quand tu touches « Importer »."
        : "Glisse des fichiers MP3, M4A, FLAC ou WAV dans cette page, ou clique sur « Importer »."));
    } else {
      zone.replaceChildren(listeTitres(ids, contexte, { retirer: { libelle: "Effacer de cet appareil", faire: supprimer } }));
    }

    const ailleurs = [];
    for (const id of bibliotheque.tousLesTitres()) {
      const titre = bibliotheque.titre(id);
      if (titre.f && !fichiers.estPresent(titre.f.e)) {
        ailleurs.push(id);
      }
    }
    absents.replaceChildren();
    if (ailleurs.length > 0) {
      absents.append(
        creer("h2", { texte: "Sur ton autre appareil" }),
        creer("p", { classe: "secondaire", texte: "Importe aussi ces fichiers ici pour les écouter sans connexion. En attendant, ils passent par YouTube." }),
        listeTitres(ailleurs, { type: "ailleurs", nom: "Fichiers" }));
    }
  }

  rendre();
  return {
    noeud, titre: "Fichiers",
    surEvenement(type) {
      if ((type === "tout" || type === "fichier") && !importEnCours) {
        rendre();
      }
    },
  };
}
