// Recherche : d'abord dans la bibliothèque (à chaque lettre), puis dans YouTube (sur demande).

import { lire, ecrire } from "../base.js";
import * as artistes from "../artistes.js";
import * as bibliotheque from "../bibliotheque.js";
import * as lecteur from "../lecteur.js";
import * as photos from "../photos.js";
import * as youtube from "../youtube.js";
import { portrait } from "../photos.js";
import { creer, icone, boutonIcone, annoncer, ouvrirMenu, etiquette } from "../interface.js";
import { boutonCoeur, boutonSuivre, choisirPlaylist, ligneTitre, vide, ouvrirParoles, ajouterALaFile } from "../composants.js";
import { titrePropre } from "../association.js";
import { formaterDuree, normaliser, pluriel, temporiser } from "../outils.js";

const NOMBRE_COURT = new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 });

const HISTORIQUE = 10;

// Gardé en mémoire pour retrouver la recherche en revenant sur la page.
const memoire = { texte: "", type: "titres", resultats: {}, aLancer: false };

/** Ouvre la recherche YouTube déjà remplie et la lance (depuis la page d'un artiste ou d'un album). */
export function chercherDepuisAilleurs(texte, type) {
  Object.assign(memoire, { texte, type, aLancer: true });
  location.hash = "#/recherche";
}

const TYPES = {
  titres: { libelle: "Titres", chercher: (texte) => youtube.chercherVideos(texte) },
  albums: { libelle: "Albums et playlists", chercher: youtube.chercherPlaylists },
  artistes: { libelle: "Artistes", chercher: youtube.chercherChaines },
};

export function vueRecherche() {
  const champ = creer("input", {
    type: "search", placeholder: "Titre ou artiste", "aria-label": "Rechercher de la musique",
    autocomplete: "off", autocapitalize: "off", spellcheck: "false", enterkeyhint: "search", value: memoire.texte,
    oninput: () => surSaisie(),
  });
  const formulaire = creer("form", {
    classe: "recherche", role: "search",
    onsubmit: function (evenement) {
      evenement.preventDefault();
      champ.blur();
      chercherEnLigne();
    },
  }, icone("recherche"), champ, creer("button", { type: "submit", classe: "bouton principal", texte: "Chercher" }));

  const recentes = creer("section", { hidden: true });
  const ici = creer("section", { classe: "bloc", hidden: true });
  const onglets = creer("div", { classe: "segments", role: "group", "aria-label": "Type de résultats" });
  const quota = creer("p", { classe: "secondaire" });
  const enLigne = creer("div", { classe: "resultats", "aria-live": "polite" });
  const noeud = creer("div", { classe: "page" },
    creer("h1", { texte: "Recherche" }), formulaire, recentes, ici,
    creer("section", { classe: "youtube" }, creer("h2", { texte: "Sur YouTube" }), onglets, enLigne, quota));

  let numero = 0;
  const surSaisie = temporiser(function () {
    memoire.texte = champ.value;
    rendreIci();
  }, 120);

  /* ----- Recherches récentes, gardées sur cet appareil ----- */

  let historique = [];
  lire("etat", "historique").then(function (garde) {
    historique = garde || [];
    rendreRecentes();
  });

  function retenir(texte) {
    const autres = historique.filter((ancien) => normaliser(ancien) !== normaliser(texte));
    historique = [texte, ...autres].slice(0, HISTORIQUE);
    ecrire("etat", "historique", historique).catch(() => {});
  }

  function rendreRecentes() {
    recentes.hidden = memoire.texte !== "" || historique.length === 0;
    if (recentes.hidden) {
      return;
    }
    recentes.replaceChildren(
      creer("div", { classe: "section-tete" }, creer("h2", { texte: "Recherches récentes" }),
        creer("button", {
          type: "button", classe: "bouton-texte", texte: "Effacer",
          onclick: function () {
            historique = [];
            ecrire("etat", "historique", historique).catch(() => {});
            rendreRecentes();
          },
        })),
      creer("div", { classe: "puces" }, historique.map((texte) => creer("button", {
        type: "button", classe: "bouton",
        onclick: function () {
          champ.value = texte;
          chercherEnLigne();
        },
      }, texte))));
  }

  /* ----- Dans la bibliothèque : artistes, albums, puis titres ----- */

  function rendreIci(tout = false) {
    rendreRecentes();
    const ids = bibliotheque.chercher(memoire.texte, 60);
    const cherche = normaliser(memoire.texte);
    const trouves = cherche.length < 2 ? [] : [
      ...artistes.listeArtistes().filter((artiste) => normaliser(artiste.nom).includes(cherche))
        .sort((a, b) => b.titres.length - a.titres.length).slice(0, 3).map(raccourciArtiste),
      ...artistes.listeAlbums().filter((album) => album.titres.length > 1 && normaliser(album.nom).includes(cherche))
        .sort((a, b) => b.titres.length - a.titres.length).slice(0, 2).map(raccourciAlbum),
    ];
    ici.hidden = ids.length === 0 && trouves.length === 0;
    if (ici.hidden) {
      return;
    }
    const visibles = tout ? ids : ids.slice(0, 3);
    ici.replaceChildren(creer("h2", { texte: "Dans ta bibliothèque" }),
      trouves.length > 0 ? creer("ul", { classe: "puces" }, trouves) : "",
      creer("ol", { classe: "liste" }, visibles.map((id) => ligneTitre(id, { surLecture: () => jouerPuisMix(id) }))),
      visibles.length < ids.length
        ? creer("button", { type: "button", classe: "bouton-texte", texte: "Voir les " + (ids.length === 60 ? "60 premiers" : ids.length) + " titres", onclick: () => rendreIci(true) })
        : "");
  }

  function raccourciArtiste(artiste) {
    return creer("li", {}, creer("a", { classe: "bouton avec-photo", href: artistes.adresseArtiste(artiste.cle) }, portrait(artiste.cle, artiste.nom), artiste.nom));
  }

  function raccourciAlbum(album) {
    return creer("li", {}, creer("a", { classe: "bouton", href: artistes.adresseAlbum(album.cle) }, icone("album"), album.nom));
  }

  function rendreOnglets() {
    onglets.replaceChildren(...Object.entries(TYPES).map(([type, description]) => creer("button", {
      type: "button", "aria-pressed": String(memoire.type === type), texte: description.libelle,
      onclick: function () {
        memoire.type = type;
        rendreOnglets();
        rendreResultats();
      },
    })));
  }

  function rendreQuota() {
    if (!youtube.clePresente()) {
      quota.replaceChildren();
      return;
    }
    const reste = youtube.recherchesRestantes();
    quota.textContent = reste === 0 ? youtube.messageQuota() : pluriel(reste, "recherche YouTube restante", "recherches YouTube restantes") + " aujourd'hui.";
  }

  function cle(type) {
    return type + "|" + normaliser(memoire.texte);
  }

  async function chercherEnLigne() {
    memoire.texte = champ.value.trim();
    rendreIci();
    if (memoire.texte === "") {
      return;
    }
    retenir(memoire.texte);
    const type = memoire.type;
    const demande = ++numero;
    enLigne.replaceChildren(creer("p", { classe: "secondaire", texte: "Recherche en cours…" }));
    try {
      const resultats = await TYPES[type].chercher(memoire.texte);
      memoire.resultats[cle(type)] = resultats;
      if (demande === numero && memoire.type === type) {
        rendreResultats();
      }
    } catch (erreur) {
      if (demande === numero) {
        enLigne.replaceChildren(messageErreur(erreur));
      }
    }
    rendreQuota();
  }

  function rendreResultats() {
    const resultats = memoire.resultats[cle(memoire.type)];
    if (!youtube.clePresente()) {
      enLigne.replaceChildren(vide("Ajoute ta clé YouTube pour chercher dans tout le catalogue.",
        creer("a", { classe: "bouton principal", href: "#/reglages", texte: "Ouvrir les réglages" })));
      return;
    }
    if (!resultats) {
      if (memoire.texte === "") {
        enLigne.replaceChildren(vide("Écris un titre, un artiste ou un album, puis lance la recherche."));
      } else {
        enLigne.replaceChildren(creer("button", { type: "button", classe: "bouton", onclick: chercherEnLigne }, icone("recherche"), "Chercher « " + memoire.texte + " »"));
      }
      return;
    }
    if (resultats.length === 0) {
      enLigne.replaceChildren(vide("YouTube ne trouve rien pour « " + memoire.texte + " »."));
      return;
    }
    if (memoire.type === "titres") {
      enLigne.replaceChildren(creer("ul", { classe: "videos" }, resultats.map((video) => ligneVideo(video))));
    } else if (memoire.type === "albums") {
      enLigne.replaceChildren(grillePlaylists(resultats));
    } else {
      enLigne.replaceChildren(creer("ul", { classe: "rayons" }, resultats.map((chaine) => creer("li", {},
        creer("a", { href: "#/youtube/artiste/" + chaine.id + "/" + encodeURIComponent(chaine.nom) },
          creer("span", { classe: "ligne-etiquette" }, chaine.photo ? creer("img", { classe: "etiquette portrait", src: chaine.photo, alt: "", loading: "lazy" }) : etiquette(chaine.nom)),
          creer("span", { classe: "rayon-textes" },
            creer("span", { classe: "tronque", texte: chaine.nom.replace(/ - Topic$/, "") }),
            creer("span", { classe: "secondaire", texte: (chaine.topic ? "Audio officiel, " : "") + NOMBRE_COURT.format(chaine.abonnes) + " abonnés" })))))));
    }
  }

  rendreIci();
  rendreOnglets();
  rendreResultats();
  rendreQuota();

  return {
    noeud, titre: "Recherche",
    surOuverture() {
      const aLancer = memoire.aLancer && memoire.texte !== "";
      memoire.aLancer = false;
      if (aLancer) {
        chercherEnLigne();
        return;
      }
      if (memoire.texte === "" && window.matchMedia("(pointer: fine)").matches) {
        champ.focus({ preventScroll: true });
      }
    },
    surEvenement(type) {
      if (type === "tout" || type === "coeur" || type === "playlist") {
        rendreIci();
      } else if (type === "reglage") {
        rendreResultats();
        rendreQuota();
      } else if (type === "recherches") {
        rendreQuota();
      }
    },
  };
}

function messageErreur(erreur) {
  const bouton = erreur.code === "cle-absente" || erreur.code === "cle-refusee"
    ? creer("a", { classe: "bouton principal", href: "#/reglages", texte: "Ouvrir les réglages" }) : null;
  return vide(erreur.message, bouton);
}

/** Joue un titre trouvé, puis continue avec le mix de coups de cœur. */
function jouerPuisMix(id) {
  lecteur.jouerListe([id], 0, { type: "mix", nom: "Recherche, puis mix", source: "tous" });
}

/* ---------- Vidéos ---------- */

function enregistrerVideo(video) {
  const { t, a } = titrePropre(video.titre, video.chaine);
  return bibliotheque.ajouterTitreYoutube({ t, a, d: video.duree, video: video.id });
}

function ligneVideo(video, surLecture = null) {
  const connu = bibliotheque.titreDeLaVideo(video.id);
  const ligne = creer("li", { classe: "ligne-video" });
  ligne.surGlisse = () => ajouterALaFile([enregistrerVideo(video)]); // voir gestes.js
  if (connu) {
    ligne.dataset.titre = connu;
  }
  const lire = surLecture || (() => jouerPuisMix(enregistrerVideo(video)));

  const coeur = connu ? boutonCoeur(connu) : boutonIcone("coeur", "Ajouter aux coups de cœur", function () {
    const id = enregistrerVideo(video);
    if (!bibliotheque.estCoupDeCoeur(id)) {
      bibliotheque.basculerCoeur(id);
    }
    coeur.replaceWith(boutonCoeur(id));
    annoncer("Ajouté aux coups de cœur.");
  }, { "aria-pressed": "false" });
  coeur.classList.add("coeur");

  const menu = boutonIcone("points", "Actions pour " + video.titre, (evenement) => menuVideo(video, evenement.currentTarget));
  ligne.surMaintien = (ancre = menu) => menuVideo(video, ancre);

  ligne.append(
    creer("button", { type: "button", classe: "video", onclick: lire },
      creer("span", { classe: "vignette" },
        creer("img", { src: youtube.urlVignette(video.id), alt: "", width: 128, height: 72, loading: "lazy" }),
        creer("span", { classe: "vignette-duree", texte: formaterDuree(video.duree) })),
      creer("span", { classe: "video-textes" },
        creer("span", { classe: "video-titre", texte: video.titre }),
        creer("span", { classe: "secondaire tronque", texte: youtube.nomDeChaine(video.chaine) }))),
    coeur, menu);
  return ligne;
}

function menuVideo(video, ancre) {
  const retour = () => menuVideo(video, ancre);
  ouvrirMenu(ancre, video.titre, [
    { icone: "file", libelle: "Lire ensuite", faire: () => { lecteur.lireEnsuite(enregistrerVideo(video)); annoncer("À suivre : " + video.titre); } },
    { icone: "plus", libelle: "Ajouter à la file", faire: () => ajouterALaFile([enregistrerVideo(video)]) },
    { icone: "bibliotheque", libelle: "Ajouter à une playlist", faire: () => choisirPlaylist([enregistrerVideo(video)], ancre, { retour }) },
    { icone: "paroles", libelle: "Chercher les paroles", faire: () => ouvrirParoles(enregistrerVideo(video)) },
  ]);
}

function grillePlaylists(playlists) {
  return creer("ul", { classe: "grille-youtube" }, playlists.map((playlist) => creer("li", {},
    creer("a", { href: "#/youtube/playlist/" + playlist.id },
      creer("img", { src: playlist.image, alt: "", width: 320, height: 180, loading: "lazy" }),
      creer("span", { classe: "video-titre", texte: playlist.nom }),
      creer("span", { classe: "secondaire tronque", texte: playlist.nombre ? pluriel(playlist.nombre, "titre") : playlist.chaine })))));
}

/* ---------- Album, playlist ou artiste sur YouTube ---------- */

export function vuePlaylistYoutube(id) {
  const nom = creer("h1", { texte: "Album" });
  const resume = creer("p", { classe: "secondaire", texte: "Chargement…" });
  const boutons = creer("div", { classe: "boutons" });
  const zone = creer("div", { classe: "resultats" });
  const noeud = creer("div", { classe: "page" }, nom, resume, boutons, zone);
  let informations = null;

  async function charger() {
    try {
      informations = await youtube.informationsPlaylist(id);
      nom.textContent = informations.nom.replace(/^Album - /, "");
      const videos = await youtube.videosDePlaylist(id);
      resume.textContent = informations.chaine + ", " + pluriel(videos.length, "titre");
      if (videos.length === 0) {
        zone.replaceChildren(vide("Aucun titre de cette playlist ne peut être lu ici."));
        return;
      }
      const tous = () => videos.map(enregistrerVideo);
      const contexte = { type: "youtube", nom: nom.textContent };
      boutons.replaceChildren(
        creer("button", { type: "button", classe: "bouton principal", "data-lire": "", onclick: () => lecteur.jouerListe(tous(), 0, contexte, { dansLOrdre: true }) }, icone("lire"), "Lire"),
        creer("button", { type: "button", classe: "bouton", onclick: () => lecteur.jouerEnAleatoire(tous(), contexte) }, icone("aleatoire"), "Aléatoire"),
        creer("button", {
          type: "button", classe: "bouton",
          onclick: function () {
            const nouvelle = bibliotheque.creerPlaylist(nom.textContent, tous());
            annoncer("Enregistrée dans tes playlists.", { libelle: "Ouvrir", faire: () => { location.hash = "#/playlist/" + nouvelle; } });
          },
        }, icone("plus"), "Garder dans mes playlists"));
      zone.replaceChildren(creer("ul", { classe: "videos" }, videos.map((video, index) => ligneVideo(video, () => lecteur.jouerListe(tous(), index, contexte)))));
    } catch (erreur) {
      resume.textContent = "";
      zone.replaceChildren(messageErreur(erreur));
    }
  }
  charger();
  return { noeud, titre: "Album" };
}

export function vueArtisteYoutube(id, nomArtiste) {
  const nom = nomArtiste.replace(/ - Topic$/, "");
  const cle = artistes.cleArtiste(nom);
  const suivre = boutonSuivre(cle, nom);
  suivre.addEventListener("click", function () {
    if (!artistes.artiste(cle) && !photos.chaineConnue(cle)) {
      bibliotheque.definirChaineTrouvee(cle, id); // pour sa photo dans Nouveautés
      photos.completer();
    }
  });
  const albums = creer("div", { classe: "resultats" }, creer("p", { classe: "secondaire", texte: "Chargement…" }));
  const populaires = creer("div", { classe: "resultats" });
  const bouton = creer("button", { type: "button", classe: "bouton", onclick: chargerPopulaires }, "Voir les titres les plus écoutés (1 recherche)");
  populaires.append(bouton);
  const photo = creer("div", { classe: "fiche-photo" }, etiquette(nom));
  const noeud = creer("div", { classe: "page" },
    creer("header", { classe: "fiche-tete" }, photo, creer("div", { classe: "fiche-textes" },
      creer("h1", { texte: nom }), creer("p", { classe: "secondaire", texte: "Sur YouTube" }),
      creer("div", { classe: "boutons" }, suivre, creer("a", { classe: "bouton", href: "#/discographie/" + encodeURIComponent(cle) + "/" + encodeURIComponent(nom) }, icone("album"), "Discographie")))),
    populaires,
    creer("section", { classe: "youtube" }, creer("h2", { texte: "Albums et playlists" }), albums));

  async function chargerPopulaires() {
    bouton.disabled = true;
    try {
      const videos = await youtube.videosPopulaires(id);
      const tous = () => videos.map(enregistrerVideo);
      const contexte = { type: "youtube", nom };
      populaires.replaceChildren(creer("h2", { texte: "Les plus écoutés" }),
        creer("ul", { classe: "videos" }, videos.map((video, index) => ligneVideo(video, () => lecteur.jouerListe(tous(), index, contexte)))));
    } catch (erreur) {
      populaires.replaceChildren(messageErreur(erreur));
    }
  }

  const boutonAlbums = creer("button", { type: "button", classe: "bouton", onclick: chercherAlbums }, "Chercher ses albums (1 recherche)");

  async function chercherAlbums() {
    boutonAlbums.disabled = true;
    try {
      const liste = await youtube.chercherPlaylists(nom + " album");
      albums.replaceChildren(liste.length === 0 ? vide("YouTube ne trouve aucun album.") : grillePlaylists(liste));
    } catch (erreur) {
      albums.replaceChildren(messageErreur(erreur));
    }
  }

  youtube.photosDeChaines([id]).then(function (photos) {
    if (photos[id]) {
      photo.replaceChildren(creer("img", { classe: "etiquette portrait", src: photos[id].grande, alt: "" }));
    }
  }).catch(() => {}); // l'étiquette dessinée reste

  youtube.playlistsDeChaine(id).then(function (liste) {
    albums.replaceChildren(liste.length === 0 ? boutonAlbums : grillePlaylists(liste));
  }).catch((erreur) => albums.replaceChildren(messageErreur(erreur)));

  return { noeud, titre: nom };
}
