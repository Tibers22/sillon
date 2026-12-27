// Importer de la musique : une liste collée, un fichier CSV ou texte, ou une playlist YouTube.

import * as bibliotheque from "../bibliotheque.js";
import * as youtube from "../youtube.js";
import { lireListe } from "../importer.js";
import { titrePropre } from "../association.js";
import { creer, icone, insecables } from "../interface.js";
import { pluriel, temporiser } from "../outils.js";

const TITRES_MAXIMUM = 1000; // par playlist YouTube
const APERCU = 5;

export function vueImporter() {
  let source = "liste";
  let trouves = { titres: [], ignorees: [], tableau: false };

  const segments = creer("div", { classe: "segments", role: "group", "aria-label": "Ce que tu veux importer" });
  const zoneSource = creer("div", { classe: "bloc" });
  const zoneResultat = creer("div", { classe: "bloc" });
  const noeud = creer("div", { classe: "page reglages importer" },
    creer("a", { classe: "retour", href: "#/reglages" }, icone("retour"), "Réglages"),
    creer("h1", { texte: "Importer" }), segments, zoneSource, zoneResultat);

  function rendreSegments() {
    const choix = [["liste", "Liste ou fichier"], ["youtube", "Playlist YouTube"]];
    segments.replaceChildren(...choix.map(([valeur, libelle]) => creer("button", {
      type: "button", "aria-pressed": String(source === valeur), texte: libelle,
      onclick: function () {
        source = valeur;
        montrer({ titres: [], ignorees: [], tableau: false });
        rendreSegments();
        rendreSource();
      },
    })));
  }

  /* ----- D'où viennent les titres ----- */

  function rendreSource() {
    zoneSource.replaceChildren(...(source === "liste" ? sourceListe() : sourceYoutube()));
  }

  function sourceListe() {
    const texte = creer("textarea", {
      rows: 7, spellcheck: "false", autocapitalize: "off", "aria-label": "Liste de titres", placeholder: "Artiste - Titre\nArtiste - Titre",
      oninput: temporiser(() => lire(), 250),
    });
    const ordre = creer("select", { "aria-label": "Ordre dans chaque ligne", onchange: () => lire() },
      creer("option", { value: "artiste", texte: "Artiste - Titre" }), creer("option", { value: "titre", texte: "Titre - Artiste" }));
    const fichier = creer("input", {
      type: "file", accept: ".csv,.tsv,.txt,text/csv,text/plain", hidden: true, id: "fichier-liste",
      onchange: async function () {
        if (fichier.files[0]) {
          texte.value = await fichier.files[0].text();
          fichier.value = "";
          lire();
        }
      },
    });
    const ligneOrdre = creer("label", { classe: "ligne-ordre" }, creer("span", { texte: "Chaque ligne :" }), ordre);
    function lire() {
      montrer(lireListe(texte.value, { titreDAbord: ordre.value === "titre" }));
      ligneOrdre.hidden = trouves.tableau;
    }
    return [
      creer("p", { texte: "Colle tes titres, un par ligne, ou choisis un fichier CSV exporté d'un autre service de musique." }),
      texte,
      creer("div", { classe: "boutons" },
        creer("button", { type: "button", classe: "bouton", onclick: () => fichier.click() }, icone("importer"), "Choisir un fichier"), fichier, ligneOrdre),
    ];
  }

  function sourceYoutube() {
    const champ = creer("input", { type: "url", inputmode: "url", autocomplete: "off", required: true, placeholder: "https://www.youtube.com/playlist?list=…" });
    const erreur = creer("p", { classe: "erreur", role: "alert" });
    const bouton = creer("button", { type: "submit", classe: "bouton", texte: "Lire la playlist" });
    return [creer("form", {
      classe: "bloc", novalidate: true,
      onsubmit: async function (evenement) {
        evenement.preventDefault();
        const id = youtube.idPlaylistDepuisLien(champ.value);
        if (id === "") {
          erreur.textContent = "Ce n'est pas un lien vers une playlist YouTube (il doit contenir « list= »).";
          return;
        }
        erreur.textContent = "";
        bouton.disabled = true;
        bouton.textContent = "Lecture…";
        try {
          const { nom } = await youtube.informationsPlaylist(id);
          const videos = await youtube.detailsVideos(await youtube.identifiantsDePlaylist(id, TITRES_MAXIMUM));
          const titres = videos.map((video) => ({ ...titrePropre(video.titre, video.chaine), d: video.duree, video: video.id, liste: "" }));
          montrer({ titres, ignorees: [], tableau: true, nom });
        } catch (raison) {
          erreur.textContent = insecables(raison.message);
        }
        bouton.disabled = false;
        bouton.textContent = "Lire la playlist";
      },
    },
    creer("p", { texte: "La playlist doit être publique ou non répertoriée. Chaque titre arrive avec sa vidéo, sans utiliser tes recherches." }),
    creer("label", {}, creer("span", { texte: "Lien de la playlist" }), champ), bouton, erreur)];
  }

  /* ----- Ce qui a été compris, et où le ranger ----- */

  function montrer(resultat) {
    trouves = resultat;
    const { titres, ignorees } = resultat;
    if (titres.length === 0) {
      zoneResultat.replaceChildren(ignorees.length > 0
        ? creer("p", { classe: "erreur", texte: "Aucun titre reconnu. Chaque ligne doit contenir un tiret entre l'artiste et le titre." }) : "");
      return;
    }
    const listes = new Set(titres.map((titre) => titre.liste).filter((nom) => nom !== ""));
    const nomPlaylist = creer("input", { type: "text", maxlength: 80, value: resultat.nom || "", placeholder: "Nom de la playlist", "aria-label": "Nom de la nouvelle playlist", autocomplete: "off" });
    const destination = creer("select", { "aria-label": "Où ranger ces titres", onchange: () => { nomPlaylist.hidden = destination.value !== "playlist"; } },
      creer("option", { value: "coeurs", texte: "Mes coups de cœur" }),
      creer("option", { value: "playlist", texte: "Une nouvelle playlist" }),
      listes.size > 0 ? creer("option", { value: "fichier", texte: "Les " + pluriel(listes.size, "playlist") + " du fichier" }) : null);
    if (listes.size > 1) {
      destination.value = "fichier";
    } else if (resultat.nom) {
      destination.value = "playlist";
    }
    nomPlaylist.hidden = destination.value !== "playlist";

    zoneResultat.replaceChildren(
      creer("h2", { texte: pluriel(titres.length, "titre reconnu", "titres reconnus") }),
      creer("ul", { classe: "apercu-import" }, titres.slice(0, APERCU).map((titre) => creer("li", {},
        creer("span", { classe: "ligne-titre", texte: titre.t }), creer("span", { classe: "secondaire", texte: titre.a || "Artiste inconnu" })))),
      titres.length > APERCU ? creer("p", { classe: "secondaire", texte: "et " + pluriel(titres.length - APERCU, "autre titre", "autres titres") + "." }) : "",
      ignorees.length > 0 ? creer("details", {}, creer("summary", { texte: pluriel(ignorees.length, "ligne non comprise", "lignes non comprises") }),
        creer("ul", { classe: "secondaire petit" }, ignorees.slice(0, 50).map((ligne) => creer("li", { texte: ligne })))) : "",
      creer("div", { classe: "boutons" }, destination, nomPlaylist),
      creer("div", { classe: "boutons" }, creer("button", { type: "button", classe: "bouton principal", onclick: () => ranger(destination.value, nomPlaylist.value.trim()) }, "Importer " + pluriel(titres.length, "titre"))));
  }

  function ranger(destination, nom) {
    const { titres } = trouves;
    let adresse = "#/coeurs";
    if (destination === "coeurs") {
      bibliotheque.ajouterCoeurs(bibliotheque.ajouterTitres(titres));
    } else if (destination === "playlist") {
      const ids = bibliotheque.ajouterTitres(titres);
      adresse = "#/playlist/" + bibliotheque.creerPlaylist(nom || "Playlist importée", ids);
    } else {
      const parListe = new Map();
      for (const titre of titres) {
        const nomListe = titre.liste || "Sans nom";
        if (!parListe.has(nomListe)) {
          parListe.set(nomListe, []);
        }
        parListe.get(nomListe).push(titre);
      }
      for (const [nomListe, contenu] of parListe) {
        bibliotheque.creerPlaylist(nomListe, bibliotheque.ajouterTitres(contenu));
      }
      adresse = "#/bibliotheque";
    }
    const sansVideo = titres.some((titre) => !titre.video);
    segments.hidden = true;
    zoneSource.replaceChildren();
    zoneResultat.replaceChildren(
      creer("h2", { texte: "C'est rangé" }),
      creer("p", { texte: pluriel(titres.length, "titre importé", "titres importés") + "." + (sansVideo ? " Sillon doit maintenant trouver leur vidéo : tu peux lancer la préparation, ou les écouter un par un." : "") }),
      creer("div", { classe: "boutons" },
        creer("a", { classe: "bouton principal", href: adresse, texte: "Voir ces titres" }),
        sansVideo ? creer("a", { classe: "bouton", href: "#/reglages", texte: "Préparer mes titres" }) : null));
  }

  rendreSegments();
  rendreSource();
  return { noeud, titre: "Importer" };
}
