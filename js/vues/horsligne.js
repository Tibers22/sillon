// « Hors ligne » : les titres dont le fichier audio est sur cet appareil, et de quoi en ajouter.
//
// Sillon ne télécharge rien depuis YouTube : ses règles interdisent d'enregistrer une vidéo ou son
// son, et de les proposer sans connexion. Cette page ne range que les fichiers de la personne.

import * as bibliotheque from "../bibliotheque.js";
import * as fichiers from "../fichiers.js";
import { creer, icone } from "../interface.js";
import { listeTitres, boutonsLecture, effacerFichier } from "../composants.js";
import { pluriel, formaterTaille } from "../outils.js";

const REGLES_YOUTUBE = "https://developers.google.com/youtube/terms/developer-policies";

export function vueHorsLigne() {
  const contexte = { type: "fichiers", nom: "Hors ligne" };
  const champ = creer("input", {
    type: "file", multiple: true, accept: fichiers.FORMATS, hidden: true, id: "choix-fichiers",
    onchange: function () {
      lancerImport([...champ.files]);
      champ.value = "";
    },
  });
  const resume = creer("p");
  const avancement = creer("p", { classe: "avancement", role: "status" });
  const lecture = creer("div");
  const ajouter = creer("button", { type: "button", classe: "bouton", onclick: () => champ.click() }, icone("plus"), "Ajouter des fichiers");
  const zone = creer("div", { classe: "zone-liste" });
  const ailleurs = creer("div");
  const noeud = creer("div", { classe: "page depot" },
    creer("h1", { texte: "Hors ligne" }), resume, lecture,
    creer("div", { classe: "boutons" }, ajouter, champ),
    avancement, zone, ailleurs, aide());

  let importEnCours = false;

  async function lancerImport(liste) {
    if (liste.length === 0 || importEnCours) {
      return;
    }
    importEnCours = true;
    try {
      const bilan = await fichiers.importer(liste, function (numero, total, nomFichier) {
        avancement.textContent = "Fichier " + numero + " sur " + total + " : " + nomFichier;
      });
      avancement.textContent = raconter(bilan);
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

  function rendre() {
    const ids = fichiers.titresLocaux();
    resume.textContent = ids.length === 0
      ? "Ajoute tes fichiers audio : ils se lisent sans connexion, sans publicité et écran verrouillé, à la place de la vidéo."
      : pluriel(ids.length, "titre") + " sur cet appareil, " + formaterTaille(fichiers.tailleTotale()) + ". Sans connexion, sans publicité, même écran verrouillé.";
    ajouter.classList.toggle("principal", ids.length === 0);
    lecture.replaceChildren(...(ids.length > 0 ? [boutonsLecture(ids, contexte)] : []));
    zone.replaceChildren(...(ids.length > 0 ? [listeTitres(ids, contexte, { retirer: { libelle: "Effacer de cet appareil", faire: effacerFichier } })] : []));

    const absents = fichiers.titresAilleurs();
    ailleurs.replaceChildren();
    if (absents.length > 0) {
      ailleurs.append(
        creer("h2", { texte: "Sur ton autre appareil" }),
        creer("p", { classe: "secondaire", texte: "Ajoute aussi ces fichiers ici pour les écouter sans connexion. En attendant, ils passent par YouTube." }),
        listeTitres(absents, { type: "ailleurs", nom: "Hors ligne" }));
    }
  }

  rendre();
  return {
    noeud, titre: "Hors ligne",
    surEvenement(type) {
      if ((type === "tout" || type === "fichier") && !importEnCours) {
        rendre();
      }
    },
  };
}

function raconter(bilan) {
  const phrases = [];
  if (bilan.ajoutes.length > 0) {
    phrases.push(pluriel(bilan.ajoutes.length, "fichier ajouté", "fichiers ajoutés") + ".");
  }
  if (bilan.dejaLa > 0) {
    phrases.push(pluriel(bilan.dejaLa, "fichier était déjà là", "fichiers étaient déjà là") + ".");
  }
  if (bilan.refuses.length > 0) {
    phrases.push("Impossible de lire : " + bilan.refuses.join(", ") + ".");
  }
  return phrases.join(" ");
}

function aide() {
  const surMac = bibliotheque.nomAppareil() === "Mac";
  const choisir = surMac
    ? "Clique sur « Ajouter des fichiers », ou glisse-les dans cette page. MP3, M4A, FLAC et WAV conviennent."
    : "Touche « Ajouter des fichiers » : l'app Fichiers s'ouvre. Ceux de ton Mac y sont si tu les as mis dans iCloud Drive.";
  return creer("div", { classe: "aide-fichiers" },
    creer("details", {}, creer("summary", { texte: "Comment ajouter mes fichiers ?" }),
      creer("ul", {},
        creer("li", { texte: choisir }),
        creer("li", { texte: "Un fichier qui porte le nom d'un titre de ta bibliothèque le remplace tout seul. Sinon, ouvre le menu du titre, puis « Autres actions » et « Ajouter mon fichier audio »." }),
        creer("li", { texte: "Pour voir quand même la vidéo pendant l'écoute, utilise le bouton « Voir la vidéo » du lecteur." }))),
    creer("details", {}, creer("summary", { texte: "Où trouver des fichiers ?" }),
      creer("ul", {},
        creer("li", { texte: "Tes CD : l'app Musique du Mac les copie, avec un lecteur de CD." }),
        creer("li", { texte: "Les titres achetés à l'unité sur l'iTunes Store, Qobuz ou Bandcamp : tu gardes le fichier." }),
        creer("li", { texte: "Les titres que les artistes offrent, par exemple sur Bandcamp, SoundCloud ou Audius." }))),
    creer("details", {}, creer("summary", { texte: "Pourquoi pas les vidéos YouTube ?" }),
      creer("p", {}, "YouTube interdit de télécharger ses vidéos, même pour n'en garder que le son. Sillon les lit donc en direct, avec leurs publicités. ",
        creer("a", { href: REGLES_YOUTUBE, target: "_blank", rel: "noopener", texte: "Lire ses règles (en anglais)" }))));
}
