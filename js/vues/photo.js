// « Changer la photo » d'un artiste : une autre photo YouTube, une image de l'appareil, ou une image copiée.

import * as photos from "../photos.js";
import * as youtube from "../youtube.js";
import { creer, icone, annoncer, boutonIcone, ouvrirFeuille } from "../interface.js";
import { avecDe, pluriel } from "../outils.js";

const COTE = 600; // côté de l'image enregistrée, en pixels
const APERCU = 260; // côté du cadre à l'écran

export function choisirPhoto(cle, nom) {
  const contenu = creer("div", { classe: "fenetre large" });
  const erreur = creer("p", { classe: "erreur", role: "alert" });
  let fermer = () => {};
  const tete = () => creer("div", { classe: "fenetre-tete" }, creer("h2", { texte: "Photo " + avecDe(nom) }), boutonIcone("fermer", "Fermer", quitter));

  function quitter() {
    document.removeEventListener("paste", auCollage);
    fermer();
  }

  /* ----- Choisir ----- */

  const champ = creer("input", {
    type: "file", accept: "image/*", hidden: true,
    onchange: function () {
      if (champ.files[0]) {
        cadrer(champ.files[0]);
      }
      champ.value = "";
    },
  });
  const chaines = creer("div");

  function montrerChoix() {
    erreur.textContent = "";
    const recherche = "https://www.google.com/search?udm=2&q=" + encodeURIComponent(nom);
    contenu.replaceChildren(
      tete(),
      creer("div", { classe: "photo-actuelle" }, photos.portrait(cle, nom, { grande: true })),
      creer("div", { classe: "choix-photo" },
        creer("button", { type: "button", classe: "bouton", onclick: () => champ.click() }, icone("image"), "Choisir une image"),
        creer("button", { type: "button", classe: "bouton", onclick: coller }, icone("coller"), "Coller une image copiée"),
        creer("button", { type: "button", classe: "bouton", onclick: chercherChaines }, icone("recherche"), "Autres photos YouTube"),
        photos.estPersonnalisee(cle)
          ? creer("button", { type: "button", classe: "bouton", onclick: remettre }, icone("repeter"), "Remettre la photo d'origine") : null),
      champ, erreur, chaines,
      creer("p", { classe: "secondaire petit" }, "Une photo te plaît ailleurs ? Ouvre ",
        creer("a", { href: recherche, target: "_blank", rel: "noopener", texte: "Google Images" }), ", copie l'image, puis reviens la coller ici."));
  }

  function remettre() {
    photos.remettrePhotoAutomatique(cle);
    quitter();
    annoncer("Photo d'origine remise.");
  }

  /** Lit l'image copiée. Le navigateur demande l'autorisation la première fois. */
  async function coller() {
    erreur.textContent = "";
    try {
      for (const element of await navigator.clipboard.read()) {
        const type = element.types.find((nomType) => nomType.startsWith("image/"));
        if (type) {
          cadrer(await element.getType(type));
          return;
        }
      }
      erreur.textContent = "Aucune image n'est copiée. Copie d'abord une image, puis réessaie.";
    } catch {
      erreur.textContent = "Le navigateur n'a pas donné l'image copiée. Enregistre-la, puis touche « Choisir une image ».";
    }
  }

  /** Sur le Mac, le raccourci Commande + V marche aussi. */
  function auCollage(evenement) {
    if (!contenu.isConnected) {
      document.removeEventListener("paste", auCollage);
      return;
    }
    const image = [...evenement.clipboardData.files].find((fichier) => fichier.type.startsWith("image/"));
    if (image) {
      evenement.preventDefault();
      cadrer(image);
    }
  }
  document.addEventListener("paste", auCollage);

  // On peut aussi déposer une image dans la fenêtre.
  contenu.addEventListener("dragover", (evenement) => evenement.preventDefault());
  contenu.addEventListener("drop", function (evenement) {
    evenement.preventDefault();
    const image = [...evenement.dataTransfer.files].find((fichier) => fichier.type.startsWith("image/"));
    if (image) {
      cadrer(image);
    } else {
      erreur.textContent = "Ce n'est pas une image. Copie-la plutôt, puis touche « Coller ».";
    }
  });

  async function chercherChaines() {
    erreur.textContent = "";
    chaines.replaceChildren(creer("p", { classe: "secondaire", texte: "Je cherche…" }));
    try {
      const trouvees = (await youtube.chercherChaines(nom)).filter((chaine) => chaine.photo);
      if (trouvees.length === 0) {
        chaines.replaceChildren(creer("p", { texte: "YouTube ne propose aucune photo pour ce nom." }));
        return;
      }
      chaines.replaceChildren(creer("ul", { classe: "grille-artistes petite" }, trouvees.slice(0, 12).map((chaine) => creer("li", {},
        creer("button", { type: "button", onclick: () => prendreChaine(chaine.id) },
          creer("img", { classe: "etiquette portrait", src: chaine.photo, alt: "", loading: "lazy" }),
          creer("span", { classe: "tuile-nom tronque", texte: chaine.nom.replace(/ - Topic$/, "") }),
          creer("span", { classe: "secondaire petit", texte: pluriel(chaine.abonnes, "abonné") }))))));
    } catch (raison) {
      chaines.replaceChildren(creer("p", { classe: "erreur", texte: raison.message }));
    }
  }

  async function prendreChaine(chaine) {
    try {
      await photos.choisirChaine(cle, chaine);
      quitter();
      annoncer("Photo changée.");
    } catch (raison) {
      erreur.textContent = raison.message;
    }
  }

  /* ----- Cadrer l'image ----- */

  async function cadrer(fichier) {
    const image = new Image();
    image.src = URL.createObjectURL(fichier);
    try {
      await image.decode();
    } catch {
      montrerChoix();
      erreur.textContent = "Cette image ne peut pas être lue. Essaie avec une image JPEG ou PNG.";
      return;
    }

    // L'image couvre toujours le cadre. x et y : position de son coin haut gauche dans le cadre.
    const echelleMinimale = APERCU / Math.min(image.naturalWidth, image.naturalHeight);
    let zoom = 1;
    let x = (APERCU - image.naturalWidth * echelleMinimale) / 2;
    let y = (APERCU - image.naturalHeight * echelleMinimale) * 0.2; // un visage est souvent dans le haut
    const cadre = creer("div", { classe: "cadre-photo" }, image);
    const curseur = creer("input", { type: "range", min: 100, max: 400, value: 100, "aria-label": "Agrandir l'image", oninput: zoomer });

    function placer() {
      const largeur = image.naturalWidth * echelleMinimale * zoom;
      const hauteur = image.naturalHeight * echelleMinimale * zoom;
      x = Math.min(0, Math.max(APERCU - largeur, x));
      y = Math.min(0, Math.max(APERCU - hauteur, y));
      image.style.width = largeur + "px";
      image.style.height = hauteur + "px";
      image.style.transform = "translate(" + x + "px, " + y + "px)";
      curseur.style.setProperty("--part", (zoom - 1) / 3 * 100 + "%");
    }

    /** Agrandit autour du centre du cadre. */
    function zoomer() {
      const nouveau = curseur.value / 100;
      x = APERCU / 2 - (APERCU / 2 - x) * nouveau / zoom;
      y = APERCU / 2 - (APERCU / 2 - y) * nouveau / zoom;
      zoom = nouveau;
      placer();
    }

    cadre.addEventListener("pointerdown", function (depart) {
      depart.preventDefault();
      cadre.setPointerCapture(depart.pointerId);
      let dernier = depart;
      function bouger(evenement) {
        x += evenement.clientX - dernier.clientX;
        y += evenement.clientY - dernier.clientY;
        dernier = evenement;
        placer();
      }
      function finir() {
        cadre.removeEventListener("pointermove", bouger);
        cadre.removeEventListener("pointerup", finir);
        cadre.removeEventListener("pointercancel", finir);
      }
      cadre.addEventListener("pointermove", bouger);
      cadre.addEventListener("pointerup", finir);
      cadre.addEventListener("pointercancel", finir);
    });

    async function enregistrer() {
      const toile = document.createElement("canvas");
      toile.width = COTE;
      toile.height = COTE;
      const rapport = COTE / APERCU;
      const echelle = echelleMinimale * zoom * rapport;
      const dessin = toile.getContext("2d");
      dessin.fillStyle = "#fff"; // les parties transparentes d'un PNG
      dessin.fillRect(0, 0, COTE, COTE);
      dessin.drawImage(image, x * rapport, y * rapport, image.naturalWidth * echelle, image.naturalHeight * echelle);
      URL.revokeObjectURL(image.src);
      const resultat = await new Promise((resoudre) => toile.toBlob(resoudre, "image/jpeg", 0.85));
      await photos.choisirImage(cle, resultat);
      quitter();
      annoncer("Photo changée.");
    }

    contenu.replaceChildren(
      tete(),
      creer("p", { classe: "secondaire", texte: "Déplace l'image dans le rond, et agrandis-la si besoin." }),
      cadre, curseur,
      creer("div", { classe: "fenetre-boutons" },
        creer("button", { type: "button", classe: "bouton", texte: "Retour", onclick: montrerChoix }),
        creer("button", { type: "button", classe: "bouton principal", texte: "Utiliser cette photo", onclick: enregistrer })));
    placer();
  }

  montrerChoix();
  fermer = ouvrirFeuille(contenu, { titre: "Photo " + avecDe(nom) });
}
