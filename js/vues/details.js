// « Détails et corrections » : ce que Sillon sait d'un titre, et de quoi corriger son nom.

import * as bibliotheque from "../bibliotheque.js";
import * as fichiers from "../fichiers.js";
import { creer, annoncer, ouvrirFeuille, boutonIcone } from "../interface.js";
import { formaterDate, formaterDuree, pluriel } from "../outils.js";

export function ouvrirDetails(id) {
  const titre = bibliotheque.titre(id);
  const champTitre = champ(titre.t, true);
  const champArtiste = champ(titre.a, false);
  const champAlbum = champ(titre.al || "", false);

  const formulaire = creer("form", {
    classe: "fenetre",
    onsubmit: function (evenement) {
      evenement.preventDefault();
      const corrige = { t: champTitre.value.trim(), a: champArtiste.value.trim(), al: champAlbum.value.trim() };
      if (corrige.t === "") {
        return;
      }
      fermer();
      const avant = { t: titre.t, a: titre.a, al: titre.al || "" };
      if (corrige.t !== avant.t || corrige.a !== avant.a || corrige.al !== avant.al) {
        enregistrer(corrige);
        annoncer("Titre corrigé.", { libelle: "Annuler", faire: () => enregistrer(avant) });
      }
    },
  },
  creer("div", { classe: "fenetre-tete" }, creer("h2", { texte: "Détails" }), boutonIcone("fermer", "Fermer", () => fermer())),
  creer("label", {}, creer("span", { texte: "Titre" }), champTitre),
  creer("label", {}, creer("span", { texte: "Artiste" }), champArtiste),
  creer("label", {}, creer("span", { texte: "Album" }), champAlbum),
  creer("p", { classe: "secondaire petit", texte: "Sépare plusieurs artistes par une virgule, le principal en premier." }),
  creer("dl", { classe: "fiche" }, informations(id)),
  creer("div", { classe: "fenetre-boutons" },
    creer("button", { type: "button", classe: "bouton", texte: "Annuler", onclick: () => fermer() }),
    creer("button", { type: "submit", classe: "bouton principal", texte: "Enregistrer" })));
  const fermer = ouvrirFeuille(formulaire, { titre: "Détails" });

  function enregistrer(valeurs) {
    bibliotheque.modifierTitre(id, valeurs);
    const video = titre.yt || {};
    if (video.vide || video.doute) {
      bibliotheque.remettreVideo(id, null); // avec le bon nom, la recherche peut réussir
    }
  }
}

function champ(valeur, obligatoire) {
  return creer("input", { type: "text", value: valeur, maxlength: 200, autocomplete: "off", required: obligatoire, enterkeyhint: "done" });
}

function informations(id) {
  const titre = bibliotheque.titre(id);
  const lignes = [["Durée", formaterDuree(titre.d) || "Inconnue"]];
  if (bibliotheque.estCoupDeCoeur(id)) {
    lignes.push(["Coup de cœur depuis", formaterDate(bibliotheque.dateCoeur(id))]);
  }
  const noms = [];
  for (const playlist of bibliotheque.playlists()) {
    if (bibliotheque.titresDePlaylist(playlist.id).includes(id)) {
      noms.push(playlist.nom);
    }
  }
  if (noms.length > 0) {
    lignes.push([noms.length > 1 ? "Playlists" : "Playlist", noms.join(", ")]);
  }
  lignes.push(["Dans Sillon", pluriel(bibliotheque.ecoutesParTitre().get(id) || 0, "écoute")]);
  if (fichiers.empreinteLocale(id)) {
    lignes.push(["Lu depuis", "un fichier de cet appareil"]);
  } else if (titre.yt && titre.yt.v) {
    lignes.push(["Lu depuis", creer("a", { href: "https://www.youtube.com/watch?v=" + titre.yt.v, target: "_blank", rel: "noopener", texte: "cette vidéo YouTube" })]);
  }
  return lignes.flatMap(([nom, valeur]) => [creer("dt", { texte: nom }), creer("dd", {}, valeur)]);
}
