// Accueil : le mix du moment, les artistes, les dernières écoutes et les playlists.

import * as artistes from "../artistes.js";
import * as associer from "../associer.js";
import * as bibliotheque from "../bibliotheque.js";
import * as lecteur from "../lecteur.js";
import * as monmix from "../monmix.js";
import * as synchro from "../synchro.js";
import * as youtube from "../youtube.js";
import { Disque } from "../disque.js";
import { creer, icone, annoncer, remplir } from "../interface.js";
import { ligneTitre, listeTitres, vide } from "../composants.js";
import * as nouveautes from "../nouveautes.js";
import { tuileArtiste } from "./artistes.js";
import { tuileSortie } from "./nouveautes.js";
import { pluriel, temporiser } from "../outils.js";

const RECENTS_MONTRES = 5;
const ARTISTES_MONTRES = 12;
const SORTIES_MONTREES = 12;

/** Vrai dans Safari sur iPhone, tant que l'app n'est pas ouverte depuis l'écran d'accueil. */
function aInstaller() {
  const installee = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  return !installee && ["iPhone", "iPad"].includes(bibliotheque.nomAppareil());
}

export function vueAccueil() {
  const noeud = creer("div", { classe: "page accueil" });
  let disque = null;
  let petitsDisques = [];
  let elements = {};
  const aPreparer = creer("p", { classe: "a-preparer", hidden: true });
  const zoneSorties = creer("section", { classe: "bloc", hidden: true });

  function descriptions(ids) {
    return ids.map((id) => ({ id, ...bibliotheque.titre(id) }));
  }

  function nettoyer() {
    if (disque) {
      disque.detruire();
      disque = null;
    }
    for (const petit of petitsDisques) {
      petit.detruire();
    }
    petitsDisques = [];
  }

  function rendre() {
    nettoyer();
    const nombre = bibliotheque.coupsDeCoeur().length;
    if (nombre === 0) {
      remplir(noeud, rendreDebut());
      return;
    }
    const ids = monmix.etat.ids;
    if (ids.length === 0) {
      monmix.tirer();
    }
    remplir(noeud, rendreMix(), aPreparer, zoneSorties, rendreArtistes(), rendreRecents(), rendrePlaylists());
    remplirMix();
    rendreAPreparer();
    rendreSorties();
  }

  /** Les dernières sorties des artistes suivis, sur une rangée. */
  function rendreSorties() {
    const sorties = nouveautes.sortiesRecentes();
    zoneSorties.hidden = sorties.length === 0;
    zoneSorties.replaceChildren(
      creer("div", { classe: "section-tete" }, creer("h2", { texte: "Nouveautés" }), creer("a", { classe: "lien-tout", href: "#/nouveautes", texte: "Tout voir" })),
      creer("ul", { classe: "bande-artistes bande-sorties" }, sorties.slice(0, SORTIES_MONTREES).map(tuileSortie)));
  }
  const rendreSortiesBientot = temporiser(rendreSorties, 600);

  /** Tant que des titres n'ont pas leur vidéo : un rappel d'une ligne, avec le lien pour continuer. */
  function rendreAPreparer() {
    const { total, prets } = associer.bilan();
    const { enMarche } = associer.preparation;
    aPreparer.hidden = !youtube.clePresente() || associer.titresAPreparer().length === 0;
    aPreparer.replaceChildren(prets.toLocaleString("fr-FR") + " titres prêts sur " + total.toLocaleString("fr-FR") + ". ",
      creer("a", { href: "#/reglages", texte: enMarche ? "Préparation en cours" : "Préparer la suite" }));
  }

  /** Les artistes les plus écoutés, puis ceux qui ont le plus de titres. */
  function rendreArtistes() {
    const ecoutes = bibliotheque.ecoutesParTitre();
    const notes = artistes.listeArtistes().map(function (artiste) {
      let note = artiste.titres.length / 100;
      for (const id of artiste.titres) {
        note += ecoutes.get(id) || 0;
      }
      return { artiste, note };
    });
    if (notes.length < 3) {
      return null;
    }
    notes.sort((a, b) => b.note - a.note);
    return creer("section", { classe: "bloc" },
      creer("div", { classe: "section-tete" }, creer("h2", { texte: "Artistes" }), creer("a", { classe: "lien-tout", href: "#/artistes", texte: "Tout voir" })),
      creer("ul", { classe: "bande-artistes" }, notes.slice(0, ARTISTES_MONTRES).map(({ artiste }) => tuileArtiste(artiste))));
  }

  function rendreRecents() {
    const ids = bibliotheque.ecoutesRecentes().slice(0, RECENTS_MONTRES).map((ecoute) => ecoute.id);
    if (ids.length === 0) {
      return null;
    }
    return creer("section", { classe: "bloc" },
      creer("div", { classe: "section-tete" }, creer("h2", { texte: "Écoutés récemment" }), creer("a", { classe: "lien-tout", href: "#/ecoutes", texte: "Tout voir" })),
      creer("div", { classe: "zone-liste" }, listeTitres(ids, { type: "recents", nom: "Écoutés récemment" })));
  }

  function rendreDebut() {
    if (!synchro.etat.relie && bibliotheque.estVide() && aInstaller()) {
      return [
        creer("h1", { texte: "Bienvenue dans Sillon" }),
        creer("p", { texte: "Commence par installer l'app. Une fois sur l'écran d'accueil, elle garde ses propres réglages, séparés de ceux de Safari." }),
        creer("ol", { classe: "etapes" },
          creer("li", { texte: "Touche Partager, puis « Sur l'écran d'accueil »." }),
          creer("li", { texte: "Ouvre Sillon depuis son icône." }),
          creer("li", { texte: "Relie l'appareil avec ta clé GitHub." })),
        creer("p", {}, creer("a", { href: "#/reglages", texte: "Continuer sans installer" })),
      ];
    }
    if (bibliotheque.estVide()) {
      return rendrePremiersPas();
    }
    return [
      creer("h1", { texte: "Mix" }),
      vide("Ton mix se construit avec tes coups de cœur. Cherche un titre et touche le cœur pour commencer.",
        creer("a", { classe: "bouton principal", href: "#/recherche", texte: "Chercher un titre" })),
      rendrePlaylists(),
    ];
  }

  /** Premier lancement : les trois choses à faire, cochées au fur et à mesure. */
  function rendrePremiersPas() {
    const guide = synchro.adresseDuGuide();
    return [
      creer("h1", { texte: "Bienvenue dans Sillon" }),
      creer("p", { classe: "phrase", texte: "Ta musique sur ton ordinateur et ton téléphone, sans abonnement." }),
      creer("ol", { classe: "premiers-pas" },
        pas(synchro.etat.relie, "Relier cet appareil", "Ta bibliothèque est gardée dans ton dépôt GitHub privé et arrive sur tous tes appareils.", "#/reglages", "Coller ma clé GitHub"),
        pas(youtube.clePresente(), "Ajouter ta clé YouTube", "Elle sert à chercher un titre et à trouver sa vidéo. Une seule fois suffit pour tous tes appareils.", "#/reglages", "Coller ma clé YouTube"),
        pas(false, "Ajouter ta musique", "Importe une liste de titres ou une playlist YouTube, ou cherche un premier titre.", "#/importer", "Importer une liste")),
      guide ? creer("p", {}, "Les deux clés sont gratuites, sans carte bancaire. ", creer("a", { href: guide, target: "_blank", rel: "noopener", texte: "Le guide explique comment les créer" }), ".") : null,
    ];
  }

  function pas(fait, titre, explication, adresse, action) {
    return creer("li", { classe: fait ? "fait" : "" },
      creer("span", { classe: "coche" }, fait ? icone("valide") : null),
      creer("div", {},
        creer("h2", { texte: titre }),
        creer("p", { classe: "secondaire", texte: fait ? "C'est fait." : explication }),
        fait ? null : creer("p", {}, creer("a", { classe: "bouton", href: adresse, texte: action }))));
  }

  function rendreMix() {
    disque = new Disque({
      surChoix: (index) => jouer(index),
      surSurvol: (index) => montrerVisee(index),
    });
    elements.phrase = creer("p", { classe: "phrase" });
    elements.visee = creer("p", { classe: "visee", "aria-hidden": "true" });
    elements.lancer = creer("button", { type: "button", classe: "bouton principal", onclick: basculerMix });
    elements.liste = creer("ol", { classe: "liste numerotee" });

    const choix = creer("div", { classe: "segments", role: "group", "aria-label": "Titres du mix" },
      monmix.SOURCES.map(({ source, nom }) => segment(source, nom)));

    return creer("section", { classe: "mix" },
      creer("div", { classe: "mix-tete" },
        creer("h1", { texte: "Mix" }),
        elements.phrase,
        creer("div", { classe: "boutons" }, elements.lancer,
          creer("button", { type: "button", classe: "bouton", onclick: autreTirage }, icone("aleatoire"), "Autre tirage")),
        choix),
      creer("div", { classe: "mix-disque" }, disque.element, elements.visee),
      elements.liste);
  }

  /** Un choix qui ne donnerait aucun titre n'est pas montré (« Sans connexion » sans fichier importé). */
  function segment(source, libelle) {
    if (monmix.nombreDeCandidats(source) === 0) {
      return null;
    }
    return creer("button", {
      type: "button", "aria-pressed": String(monmix.etat.source === source),
      onclick: function () {
        monmix.tirer(source);
        rendre();
      },
    }, libelle);
  }

  function remplirMix() {
    const { ids, enCours, debut } = monmix.titresAffiches();
    elements.ids = ids;
    elements.debut = debut;
    disque.definir(descriptions(ids));
    elements.liste.replaceChildren(...ids.map((id, index) => ligneTitre(id, { surLecture: () => jouer(index) })));
    const total = monmix.nombreDeCandidats(monmix.etat.source);
    elements.phrase.textContent = pluriel(ids.length, "titre tiré", "titres tirés") + " au hasard parmi " + pluriel(total, "coup", "coups") + " de cœur.";
    avancer(enCours);
    actualiserBouton();
  }

  function mixJoue() {
    return monmix.titresAffiches().joue;
  }

  function jouer(index) {
    if (mixJoue()) {
      lecteur.allerAuRang(elements.debut + index);
    } else {
      monmix.lancer(index);
    }
  }

  function basculerMix() {
    if (mixJoue()) {
      lecteur.basculer();
    } else {
      const premier = monmix.etat.ids.findIndex((id) => lecteur.lisible(id));
      if (premier === -1) {
        annoncer("Aucun titre de ce mix ne peut être lu maintenant.");
        return;
      }
      monmix.lancer(premier);
    }
  }

  function autreTirage() {
    const jouait = mixJoue();
    monmix.tirer();
    if (jouait) {
      monmix.lancer(0);
    }
    remplirMix();
  }

  function actualiserBouton() {
    const enLecture = mixJoue() && lecteur.etat.statut === "lecture";
    elements.lancer.replaceChildren(icone(enLecture ? "pause" : "lire"), enLecture ? "Pause" : "Lancer le mix");
  }

  function avancer() {
    if (!disque) {
      return;
    }
    const { enCours, joue } = monmix.titresAffiches();
    const jeu = lecteur.etat;
    const fraction = joue && jeu.duree > 0 ? Math.min(1, jeu.position / jeu.duree) : 0;
    disque.avancer(enCours, fraction, joue && jeu.statut === "lecture");
    if (disque.survol === -1) {
      montrerVisee(-1);
    }
  }

  /** Sous le disque : le titre visé par la souris, sinon celui qui joue. */
  function montrerVisee(index) {
    const { enCours } = monmix.titresAffiches();
    const id = elements.ids[index >= 0 ? index : enCours];
    const titre = id ? bibliotheque.titre(id) : null;
    elements.visee.textContent = titre ? titre.t + ", " + titre.a : "Chaque plage du disque est un titre.";
  }

  function rendrePlaylists() {
    const playlists = bibliotheque.playlists();
    if (playlists.length === 0) {
      return null;
    }
    return creer("section", { classe: "pochettes" },
      creer("h2", { texte: "Playlists" }),
      creer("ul", {}, playlists.map(function (playlist) {
        const petit = new Disque();
        petitsDisques.push(petit);
        petit.definir(descriptions(bibliotheque.titresDePlaylist(playlist.id)));
        return creer("li", {}, creer("a", { href: "#/playlist/" + playlist.id },
          petit.element,
          creer("span", { classe: "pochette-nom tronque", texte: playlist.nom }),
          creer("span", { classe: "secondaire", texte: pluriel(playlist.nombre, "titre") })));
      })));
  }

  rendre();

  return {
    noeud,
    titre: "Accueil",
    surEvenement(type) {
      if (["tout", "playlist", "fichier"].includes(type) || (type === "reglage" && !disque)) {
        rendre();
      } else if (type === "preparation") {
        rendreAPreparer();
      } else if (type === "sorties") {
        rendreSortiesBientot();
      } else if (type === "coeur" && !disque) {
        rendre();
      } else if (type === "lecteur" && disque) {
        const affiches = monmix.titresAffiches().ids;
        if (affiches.join() !== elements.ids.join()) {
          remplirMix();
        } else {
          avancer();
          actualiserBouton();
        }
      } else if (type === "temps" && disque) {
        avancer();
      }
    },
    detruire: nettoyer,
  };
}
