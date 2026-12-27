// « Changer de vidéo » : choisir soi-même la vidéo YouTube d'un titre.

import * as bibliotheque from "../bibliotheque.js";
import * as associer from "../associer.js";
import * as lecteur from "../lecteur.js";
import { detailsVideos, idDepuisLien, nomDeChaine, urlVignette } from "../youtube.js";
import { creer, ouvrirFeuille, annoncer, boutonIcone } from "../interface.js";
import { formaterDuree } from "../outils.js";

export async function choisirVideoPour(id) {
  const titre = bibliotheque.titre(id);
  const resultats = creer("div", { classe: "choix-videos" }, creer("p", { classe: "secondaire", texte: "Je cherche les vidéos…" }));
  const contenu = creer("div", { classe: "fenetre large" },
    creer("div", { classe: "fenetre-tete" },
      creer("h2", { texte: "Vidéo pour « " + titre.t + " »" }),
      boutonIcone("fermer", "Fermer", () => fermer())),
    creer("p", { classe: "secondaire", texte: "Durée du titre d'origine : " + (formaterDuree(titre.d) || "inconnue") + "." }),
    creer("details", {}, creer("summary", { texte: "Coller un lien YouTube" }), formulaireLien()),
    resultats);
  const fermer = ouvrirFeuille(contenu, { titre: "Changer de vidéo" });

  function choisir(idVideo) {
    fermer();
    lecteur.choisirVideo(id, idVideo);
    annoncer("Vidéo changée.");
  }

  /** Si aucune proposition ne convient : la vidéo est trouvée sur YouTube, puis son lien est collé ici. */
  function formulaireLien() {
    const champ = creer("input", { type: "url", inputmode: "url", autocomplete: "off", required: true, placeholder: "https://youtu.be/…" });
    const erreurLien = creer("p", { classe: "erreur", role: "alert" });
    return creer("form", {
      classe: "lien-video", novalidate: true,
      onsubmit: async function (evenement) {
        evenement.preventDefault();
        const idVideo = idDepuisLien(champ.value);
        if (idVideo === "") {
          erreurLien.textContent = "Ce n'est pas un lien vers une vidéo YouTube.";
          return;
        }
        try {
          const [trouvee] = await detailsVideos([idVideo]);
          if (!trouvee) {
            erreurLien.textContent = "Cette vidéo ne peut pas être lue hors de YouTube.";
            return;
          }
          choisir(idVideo);
        } catch (erreur) {
          erreurLien.textContent = erreur.message;
        }
      },
    },
    creer("label", {}, creer("span", { texte: "Lien de la vidéo" }), champ),
    creer("button", { type: "submit", classe: "bouton", texte: "Utiliser ce lien" }), erreurLien);
  }

  try {
    const videos = await associer.propositions(id);
    if (videos.length === 0) {
      resultats.replaceChildren(creer("p", { texte: "YouTube ne propose rien pour ce titre." }));
      return;
    }
    const actuelle = titre.yt ? titre.yt.v : "";
    resultats.replaceChildren(...videos.map((video) => creer("button", {
      type: "button", classe: "video", "aria-current": video.id === actuelle ? "true" : null,
      onclick: () => choisir(video.id),
    },
    creer("span", { classe: "vignette" },
      creer("img", { src: urlVignette(video.id), alt: "", width: 128, height: 72, loading: "lazy" }),
      creer("span", { classe: "vignette-duree", texte: formaterDuree(video.duree) })),
    creer("span", { classe: "video-textes" },
      creer("span", { classe: "video-titre", texte: video.titre }),
      creer("span", { classe: "secondaire tronque", texte: nomDeChaine(video.chaine) })))));
  } catch (erreur) {
    resultats.replaceChildren(creer("p", { texte: erreur.message }));
  }
}
