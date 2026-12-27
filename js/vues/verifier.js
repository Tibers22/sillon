// « À vérifier » : écouter la vidéo trouvée pour un titre, puis dire si c'est la bonne.

import * as bibliotheque from "../bibliotheque.js";
import * as associer from "../associer.js";
import * as lecteur from "../lecteur.js";
import * as youtube from "../youtube.js";
import { portraitDuTitre } from "../photos.js";
import { confirmer, refuser } from "../verification.js";
import { supprimerTitre } from "../composants.js";
import { choisirVideoPour } from "./choixvideo.js";
import { creer, icone, annoncer, insecables } from "../interface.js";
import { formaterDuree, pluriel, temporiser } from "../outils.js";

const descriptions = new Map(); // vidéo -> { titre, chaine, duree }

export function vueAVerifier() {
  const resume = creer("p");
  const zone = creer("ul", { classe: "verifications" });
  const noeud = creer("div", { classe: "page" },
    creer("h1", { texte: "À vérifier" }), resume, zone);

  function rendre() {
    const ids = associer.bilan().aVerifier;
    resume.textContent = insecables(ids.length === 0
      ? "Rien à vérifier : chaque titre préparé a sa vidéo."
      : pluriel(ids.length, "titre") + ". Écoute quelques secondes, puis dis si c'est la bonne vidéo.");
    zone.replaceChildren(...ids.map((id) => carte(id, ids)));
    demanderDescriptions(ids);
  }

  /** Les noms des vidéos ne sont pas enregistrés : on les demande à YouTube (1 unité pour 50, aucune recherche). */
  async function demanderDescriptions(ids) {
    const inconnues = [];
    for (const id of ids) {
      const video = bibliotheque.titre(id).yt.v;
      if (video && !descriptions.has(video)) {
        inconnues.push(video);
      }
    }
    if (inconnues.length === 0 || !navigator.onLine || !youtube.clePresente()) {
      return;
    }
    try {
      for (const video of await youtube.detailsVideos(inconnues)) {
        descriptions.set(video.id, video);
      }
    } catch (erreur) {
      annoncer(erreur.message);
      return;
    }
    for (const video of inconnues) {
      if (!descriptions.has(video)) {
        descriptions.set(video, { titre: "Vidéo indisponible", chaine: "", duree: 0 });
      }
    }
    rendre();
  }

  const rendreBientot = temporiser(rendre, 150);
  rendre();
  return {
    noeud, titre: "À vérifier",
    surEvenement(type) {
      if (type === "tout" || type === "titre") {
        rendreBientot();
      }
    },
  };
}

function carte(id, ids) {
  const titre = bibliotheque.titre(id);
  const tete = creer("div", { classe: "verification-titre" },
    creer("span", { classe: "ligne-etiquette" }, portraitDuTitre(titre)),
    creer("div", { classe: "ligne-textes" },
      creer("h2", { texte: titre.t }),
      creer("p", { classe: "secondaire", texte: [titre.a, formaterDuree(titre.d)].filter(Boolean).join(", ") })));

  if (!titre.yt.v) {
    return creer("li", { classe: "verification", "data-titre": id }, tete,
      creer("p", { classe: "verification-video", texte: "Aucune vidéo trouvée." }),
      creer("div", { classe: "boutons" },
        creer("button", { type: "button", classe: "bouton principal", onclick: () => choisirVideoPour(id) }, icone("recherche"), "Choisir une vidéo"),
        creer("button", { type: "button", classe: "bouton", onclick: () => laisser(id), texte: "Laisser sans vidéo" }),
        boutonSupprimer(id)));
  }

  const video = descriptions.get(titre.yt.v);
  const boutonRefuser = creer("button", {
    type: "button", classe: "bouton",
    onclick: async function () {
      boutonRefuser.disabled = true;
      await refuser(id);
    },
  }, icone("fermer"), "Pas la bonne");
  return creer("li", { classe: "verification", "data-titre": id }, tete,
    creer("button", { type: "button", classe: "video verification-video", "aria-label": "Écouter la vidéo trouvée pour " + titre.t, onclick: () => lecteur.jouerListe(ids, ids.indexOf(id), { type: "verifier", nom: "À vérifier" }, { dansLOrdre: true }) },
      creer("span", { classe: "vignette" },
        creer("img", { src: youtube.urlVignette(titre.yt.v), alt: "", width: 128, height: 72, loading: "lazy" }),
        creer("span", { classe: "vignette-lire" }, icone("lire")),
        video && video.duree ? creer("span", { classe: "vignette-duree", texte: formaterDuree(video.duree) }) : null),
      creer("span", { classe: "video-textes" },
        creer("span", { classe: "video-titre", texte: video ? video.titre : "Vidéo trouvée" }),
        creer("span", { classe: "secondaire tronque", texte: video ? youtube.nomDeChaine(video.chaine) : "" }))),
    creer("div", { classe: "boutons" },
      creer("button", { type: "button", classe: "bouton principal", onclick: () => confirmer(id) }, icone("valide"), "C'est la bonne"),
      boutonRefuser,
      creer("button", { type: "button", classe: "bouton-texte", texte: "Choisir moi-même", onclick: () => choisirVideoPour(id) }),
      boutonSupprimer(id)));
}

/** Pas de bonne vidéo : le titre quitte les coups de cœur et les playlists. */
function boutonSupprimer(id) {
  return creer("button", { type: "button", classe: "bouton-texte supprimer", "aria-label": "Supprimer « " + bibliotheque.titre(id).t + " » de ma bibliothèque", texte: "Supprimer", onclick: () => supprimerTitre(id) });
}

function laisser(id) {
  const avant = bibliotheque.titre(id).yt;
  bibliotheque.laisserSansVideo(id);
  annoncer("Ce titre reste sans vidéo.", { libelle: "Annuler", faire: () => bibliotheque.remettreVideo(id, avant) });
}
