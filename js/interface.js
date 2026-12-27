// Éléments d'interface partagés : création de balises, icônes, étiquettes de disque,
// messages, menus et petites fenêtres.

import { artistePrincipal, empreinteTexte, normaliser } from "./outils.js";

/** Espaces insécables du français : un guillemet ou un « ? » ne passe pas seul à la ligne. */
export function insecables(texte) {
  return String(texte).replace(/« /g, "«\u00a0").replace(/ ([»?!:;])/g, "\u00a0$1");
}

/**
 * Crée un élément. Les textes passent toujours par textContent : un titre venu de YouTube
 * ne peut donc pas injecter de code dans la page.
 */
export function creer(balise, attributs = {}, ...enfants) {
  const element = document.createElement(balise);
  for (const [nom, valeur] of Object.entries(attributs)) {
    if (valeur === undefined || valeur === null || valeur === false) {
      continue;
    }
    if (nom.startsWith("on")) {
      element.addEventListener(nom.slice(2), valeur);
    } else if (nom === "classe") {
      element.className = valeur;
    } else if (nom === "texte") {
      element.textContent = insecables(valeur);
    } else {
      element.setAttribute(nom, valeur === true ? "" : valeur);
    }
  }
  for (const enfant of enfants.flat()) {
    if (enfant !== null && enfant !== undefined && enfant !== false) {
      element.append(typeof enfant === "string" ? insecables(enfant) : enfant);
    }
  }
  return element;
}

/** Remplace le contenu d'un élément, en ignorant les morceaux absents (null). */
export function remplir(element, ...enfants) {
  element.replaceChildren(...enfants.flat().filter((enfant) => enfant !== null && enfant !== undefined && enfant !== false));
}

/* ---------- Icônes ---------- */

const TRACES = {
  accueil: '<path d="M4 11.2 12 4.5l8 6.7V19a1 1 0 0 1-1 1h-4.6v-5.2H9.6V20H5a1 1 0 0 1-1-1z"/>',
  recherche: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.6 15.6 4.6 4.6"/>',
  bibliotheque: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.6"/><path d="M12 7.2A4.8 4.8 0 0 1 16.8 12"/>',
  reglages: '<path d="M4 7.5h8.5M17.5 7.5H20M4 16.5h2.5M11.5 16.5H20"/><circle cx="15" cy="7.5" r="2.5"/><circle cx="9" cy="16.5" r="2.5"/>',
  coeur: '<path d="M12 19.6 4.9 12.7a4.6 4.6 0 0 1 6.5-6.5l.6.6.6-.6a4.6 4.6 0 0 1 6.5 6.5z"/>',
  lire: '<path class="plein" d="M8 5.2v13.6c0 .6.7 1 1.2.6l10-6.8a.8.8 0 0 0 0-1.3l-10-6.7A.8.8 0 0 0 8 5.2z"/>',
  pause: '<path class="plein" d="M7 5h3.4v14H7zM13.6 5H17v14h-3.4z"/>',
  suivant: '<path class="plein" d="M5.5 6v12c0 .6.7 1 1.2.6L15 12.7V18h2.6V6H15v5.3L6.7 5.4A.8.8 0 0 0 5.5 6z"/>',
  precedent: '<path class="plein" d="M18.5 6v12c0 .6-.7 1-1.2.6L9 12.7V18H6.4V6H9v5.3l8.3-5.9c.5-.4 1.2 0 1.2.6z"/>',
  aleatoire: '<path d="M4 7h2.8c1.3 0 2.4.6 3.1 1.6l4.2 6c.7 1 1.900 1.600 3.100 1.600H20M4 16.200h2.800c1.300 0 2.400-.6 3.100-1.600l.6-.8M13.600 9.600l.5-.8C14.900 7.700 16 7 17.200 7H20"/><path d="m17.600 4.500 2.700 2.500-2.700 2.500M17.600 13.700l2.700 2.500-2.700 2.500"/>',
  repeter: '<path d="M4.500 11V9.500a3 3 0 0 1 3-3h11M19.500 13v1.500a3 3 0 0 1-3 3h-11"/><path d="m16 3.800 2.800 2.700L16 9.200M8 14.800l-2.800 2.700L8 20.200"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  points: '<circle class="plein" cx="5.500" cy="12" r="1.700"/><circle class="plein" cx="12" cy="12" r="1.700"/><circle class="plein" cx="18.500" cy="12" r="1.700"/>',
  fermer: '<path d="m6 6 12 12M18 6 6 18"/>',
  descendre: '<path d="m5.500 9 6.500 6.500L18.500 9"/>',
  monter: '<path d="m5.500 15 6.500-6.500 6.500 6.500"/>',
  retour: '<path d="M14.500 5.500 8 12l6.500 6.500"/>',
  appareil: '<path d="M12 4v10.500M7.800 10.800 12 15l4.200-4.200M5 19.500h14"/>',
  paroles: '<path d="M4.500 6h15M4.500 10.500h9M4.500 15h12M4.500 19.500h6"/>',
  video: '<rect x="3.500" y="6" width="17" height="12" rx="3"/><path class="plein" d="M10.300 9.300v5.400l4.500-2.700z"/>',
  poignee: '<path d="M5 9.500h14M5 14.500h14"/>',
  corbeille: '<path d="M5 7h14M10 7V4.800h4V7M7 7l.8 12.200h8.400L17 7"/>',
  crayon: '<path d="M5 19l.9-3.700L16.300 4.900l2.800 2.800L8.700 18.100z"/>',
  attention: '<path d="M12 4.500 3.700 19h16.600zM12 10v4.200M12 16.700v.1"/>',
  file: '<path d="M4 6.500h16M4 11.500h10M4 16.500h7"/><path class="plein" d="M16 13.500v6l4.500-3z"/>',
  volume: '<path d="M4.500 9.800v4.400h3l4.500 3.600V6.200L7.500 9.800z"/><path d="M15.500 9.300a4 4 0 0 1 0 5.400M18 6.900a7.300 7.300 0 0 1 0 10.200"/>',
  valide: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  nuage: '<path d="M7.500 18.500a4 4 0 0 1-.6-8 5.300 5.300 0 0 1 10.300-.7 4.400 4.400 0 0 1-.4 8.700z"/>',
  artiste: '<circle cx="12" cy="8.300" r="3.800"/><path d="M4.800 19.800c.7-3.600 3.500-5.500 7.200-5.500s6.500 1.900 7.200 5.500"/>',
  album: '<rect x="4" y="4" width="16" height="16" rx="2.500"/><circle cx="12" cy="12" r="3.200"/>',
  horloge: '<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>',
  lune: '<path d="M19.500 14.200A8 8 0 0 1 9.800 4.500a8 8 0 1 0 9.700 9.700z"/>',
  partager: '<path d="M12 14.500V4M8.300 7.300 12 3.600l3.700 3.700M7.500 11H6a1.500 1.500 0 0 0-1.500 1.500v6A1.500 1.500 0 0 0 6 20h12a1.500 1.500 0 0 0 1.500-1.500v-6A1.500 1.500 0 0 0 18 11h-1.500"/>',
  selection: '<circle cx="12" cy="12" r="8"/><path d="m8.500 12.300 2.400 2.400 4.600-4.900"/>',
  image: '<rect x="4" y="5" width="16" height="14" rx="2.500"/><circle cx="9" cy="10" r="1.500"/><path d="m5 17 4.500-4 3 2.600 3-3L19.500 16"/>',
  info: '<circle cx="12" cy="12" r="8"/><path d="M12 11v5M12 8v.1"/>',
  importer: '<path d="M12 4v9M8.300 9.700 12 13.400l3.700-3.700M5 16v2.500A1.500 1.500 0 0 0 6.500 20h11a1.500 1.500 0 0 0 1.500-1.500V16"/>',
  exclure: '<circle cx="12" cy="12" r="8"/><path d="m6.500 6.500 11 11"/>',
  coller: '<rect x="6" y="5.500" width="12" height="15" rx="2"/><path d="M9.500 5.500V4.300c0-.4.400-.8.800-.8h3.400c.4 0 .8.400.8.800v1.200"/>',
  suite: '<path d="M9.500 5.500 16 12l-6.500 6.500"/>',
  nouveautes: '<path d="m12 4.2 2.35 4.8 5.25.76-3.8 3.72.9 5.27L12 16.26l-4.7 2.49.9-5.27-3.8-3.72 5.25-.76z"/>',
};

export function icone(nom) {
  const modele = document.createElement("template");
  modele.innerHTML = '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + TRACES[nom] + "</svg>";
  return modele.content.firstChild;
}

export function boutonIcone(nom, libelle, action, attributs = {}) {
  return creer("button", { type: "button", classe: "bouton-icone", "aria-label": libelle, title: libelle, onclick: action, ...attributs }, icone(nom));
}

/* ---------- Étiquettes de disque ---------- */

// Chaque artiste a son étiquette, toujours la même, comme la pastille au centre d'un 45 tours.
const ENCRES = [
  ["#E5532D", "#FFF3EE"], ["#2F5FD0", "#F3C9C4"], ["#FFF3EE", "#C23A1E"], ["#181818", "#F3C9C4"],
  ["#B497E7", "#22124A"], ["#7FB8E6", "#10243F"], ["#8E2C3E", "#F6D9A8"], ["#F08A24", "#2B1605"],
  ["#4DAF8A", "#0A2A20"], ["#FFF3EE", "#2F5FD0"], ["#D9CBB0", "#5B2333"], ["#3B2E7E", "#F39C8F"],
];

const MOTIFS = [
  (encre) => '<circle cx="20" cy="20" r="14.500" fill="none" stroke="' + encre + '" stroke-width="2.500"/>',
  (encre) => '<path d="M0 20a20 20 0 0 1 40 0z" fill="' + encre + '"/>',
  (encre) => '<path d="M0 15h40v10H0z" fill="' + encre + '"/>',
  (encre) => '<circle cx="20" cy="20" r="16" fill="none" stroke="' + encre + '" stroke-width="1.400"/><circle cx="20" cy="20" r="12.500" fill="none" stroke="' + encre + '" stroke-width="1.400"/>',
  (encre) => '<path d="M20 20V0a20 20 0 0 1 20 20zM20 20v20A20 20 0 0 1 0 20z" fill="' + encre + '"/>',
  (encre) => '<path d="M20 0a20 20 0 0 1 0 40z" fill="' + encre + '"/>',
  (encre) => '<circle cx="20" cy="20" r="11.500" fill="' + encre + '"/>',
  (encre) => '<path d="M0 9h40v3.500H0zM0 27.500h40V31H0z" fill="' + encre + '"/>',
  (encre) => '<path d="M0 0h13.300v40H0zM26.700 0H40v40H26.700z" fill="' + encre + '"/>',
];

export function dessinEtiquette(artiste) {
  const nom = normaliser(artistePrincipal(artiste)) || String(artiste);
  const nombre = parseInt(empreinteTexte(nom).slice(-6), 36);
  const [fond, encre] = ENCRES[nombre % ENCRES.length];
  const motif = MOTIFS[Math.floor(nombre / ENCRES.length) % MOTIFS.length];
  return '<circle cx="20" cy="20" r="20" fill="' + fond + '"/>' + motif(encre) + '<circle class="trou" cx="20" cy="20" r="3.200"/>';
}

export function etiquette(artiste) {
  const modele = document.createElement("template");
  modele.innerHTML = '<svg class="etiquette" viewBox="0 0 40 40" aria-hidden="true">' + dessinEtiquette(artiste) + "</svg>";
  return modele.content.firstChild;
}

/* ---------- Messages ---------- */

let minuteurMessage = null;

/** Affiche un court message. « action » ajoute un bouton, par exemple « Annuler ». */
export function annoncer(message, action = null) {
  const zone = document.getElementById("annonce");
  zone.replaceChildren(creer("p", { texte: message }));
  if (action) {
    zone.append(creer("button", {
      type: "button", classe: "bouton-texte", texte: action.libelle,
      onclick: function () {
        masquerAnnonce();
        action.faire();
      },
    }));
  }
  zone.classList.add("visible");
  clearTimeout(minuteurMessage);
  const duree = action ? action.duree || 7000 : 4000;
  minuteurMessage = setTimeout(masquerAnnonce, duree);
}

function masquerAnnonce() {
  document.getElementById("annonce").classList.remove("visible");
}

/* ---------- Feuilles : menus et petites fenêtres ---------- */

let fermerFeuille = null;

/**
 * Ouvre une feuille à côté du bouton « ancre » (grand écran) ou en bas de l'écran (iPhone).
 * Elle ne recouvre jamais le lecteur YouTube : c'est une règle de YouTube.
 */
export function ouvrirFeuille(contenu, { ancre = null, titre = "" } = {}) {
  if (fermerFeuille) {
    fermerFeuille();
  }
  const voile = document.getElementById("voile");
  const feuille = document.getElementById("feuille");
  const retourFocus = document.activeElement;
  const prise = creer("div", { classe: "feuille-prise", "aria-hidden": "true" }); // iPhone : se tire vers le bas pour fermer
  feuille.replaceChildren(prise, contenu);
  feuille.scrollTop = 0;
  rendreTirable(feuille, prise, () => fermer());
  feuille.setAttribute("aria-label", titre || "Menu");
  feuille.hidden = false;
  voile.hidden = false;
  placerFeuille(feuille, ancre);

  function auClavier(evenement) {
    if (evenement.key === "Escape") {
      evenement.stopPropagation();
      fermer();
    } else if (evenement.key === "Tab") {
      const elements = [...feuille.querySelectorAll("button, input, select, a[href]")].filter((element) => !element.disabled);
      const premier = elements[0];
      const dernier = elements[elements.length - 1];
      if (evenement.shiftKey && document.activeElement === premier) {
        evenement.preventDefault();
        dernier.focus();
      } else if (!evenement.shiftKey && document.activeElement === dernier) {
        evenement.preventDefault();
        premier.focus();
      }
    } else if (evenement.key === "ArrowDown" || evenement.key === "ArrowUp") {
      const boutons = [...feuille.querySelectorAll(".menu button")];
      const position = boutons.indexOf(document.activeElement);
      if (position >= 0) {
        evenement.preventDefault();
        const pas = evenement.key === "ArrowDown" ? 1 : -1;
        boutons[(position + pas + boutons.length) % boutons.length].focus();
      }
    }
  }

  function fermer() {
    fermerFeuille = null;
    feuille.hidden = true;
    voile.hidden = true;
    feuille.replaceChildren();
    feuille.removeAttribute("style");
    document.removeEventListener("keydown", auClavier, true);
    if (retourFocus && retourFocus.isConnected) {
      retourFocus.focus({ preventScroll: true });
    }
  }

  fermerFeuille = fermer;
  voile.onclick = fermer;
  document.addEventListener("keydown", auClavier, true);
  const premierChamp = feuille.querySelector("button, input:not([hidden])");
  if (premierChamp) {
    premierChamp.focus({ preventScroll: true });
  }
  return fermer;
}

export function feuilleOuverte() {
  return fermerFeuille !== null;
}

function placerFeuille(feuille, ancre) {
  if (!window.matchMedia("(min-width: 900px)").matches) {
    return; // sur iPhone, le style place la feuille au-dessus du lecteur
  }
  const largeur = feuille.offsetWidth;
  const hauteur = feuille.offsetHeight;
  const marge = 12;
  if (!ancre) {
    // Le contenu peut grandir ensuite : la fenêtre part du haut et défile si elle devient trop longue.
    const zone = document.getElementById("contenu").getBoundingClientRect();
    const haut = Math.max(marge, Math.min(window.innerHeight * 0.12, (window.innerHeight - hauteur) / 3));
    feuille.style.left = zone.left + (zone.width - largeur) / 2 + "px";
    feuille.style.top = haut + "px";
    feuille.style.maxHeight = window.innerHeight - haut - marge + "px";
    return;
  }
  const bouton = ancre.getBoundingClientRect();
  const auPointeur = bouton.width === 0; // clic droit : le menu part du pointeur, vers la droite et vers le bas
  let gauche = Math.min(auPointeur ? bouton.left : bouton.right - largeur, window.innerWidth - largeur - marge);
  gauche = Math.max(marge, gauche);
  let haut = bouton.bottom + (auPointeur ? 0 : 6);
  if (haut + hauteur > window.innerHeight - marge) {
    haut = Math.max(marge, auPointeur ? window.innerHeight - marge - hauteur : bouton.top - hauteur - 6);
  }
  const scene = document.querySelector(".scene").getBoundingClientRect();
  const recouvre = gauche + largeur > scene.left && gauche < scene.right && haut < scene.bottom && haut + hauteur > scene.top;
  if (recouvre) {
    haut = scene.bottom + marge;
  }
  feuille.style.left = gauche + "px";
  feuille.style.top = haut + "px";
  feuille.style.maxHeight = window.innerHeight - haut - marge + "px";
}

/** Tirer la feuille vers le bas la ferme. En dessous du quart de sa hauteur, elle reprend sa place. */
function rendreTirable(feuille, prise, fermer) {
  prise.addEventListener("pointerdown", function (depart) {
    const { pointerId, clientY } = depart;
    let distance = 0;
    prise.setPointerCapture(pointerId);
    function bouger(evenement) {
      distance = Math.max(0, evenement.clientY - clientY);
      feuille.style.transform = "translateY(" + distance + "px)";
    }
    function finir() {
      prise.removeEventListener("pointermove", bouger);
      prise.removeEventListener("pointerup", finir);
      prise.removeEventListener("pointercancel", finir);
      feuille.style.transform = "";
      if (distance > Math.min(90, feuille.offsetHeight / 4)) {
        fermer();
      }
    }
    prise.addEventListener("pointermove", bouger);
    prise.addEventListener("pointerup", finir);
    prise.addEventListener("pointercancel", finir);
  });
}

/**
 * Menu : chaque choix est { icone, libelle, faire, danger }.
 * « tete » : un élément à la place du titre écrit. « retour » : revient au menu précédent.
 */
export function ouvrirMenu(ancre, titre, choix, { tete = null, retour = null } = {}) {
  const boutons = choix.filter(Boolean).map((element) => creer("button", {
    type: "button", classe: element.danger ? "danger" : "",
    onclick: function () {
      fermer();
      element.faire();
    },
  }, element.icone ? icone(element.icone) : null, creer("span", { texte: element.libelle })));
  let entete = tete || (titre ? creer("p", { classe: "menu-titre", texte: titre }) : null);
  if (retour) {
    entete = creer("div", { classe: "menu-retour" }, boutonIcone("retour", "Retour", function () {
      fermer();
      retour();
    }), entete);
  }
  const contenu = creer("div", { classe: "menu" }, entete, boutons);
  const fermer = ouvrirFeuille(contenu, { ancre, titre });
}

/** Demande un texte (nom de playlist). Renvoie null si la personne annule. */
export function demanderTexte({ titre, libelle, valeur = "", bouton }) {
  return new Promise(function (resoudre) {
    const champ = creer("input", { type: "text", value: valeur, maxlength: 80, autocomplete: "off", enterkeyhint: "done", required: true });
    let reponse = null;
    const formulaire = creer("form", {
      classe: "fenetre",
      onsubmit: function (evenement) {
        evenement.preventDefault();
        if (champ.value.trim() !== "") {
          reponse = champ.value.trim();
          fermer();
          resoudre(reponse);
        }
      },
    },
    creer("h2", { texte: titre }),
    creer("label", {}, creer("span", { texte: libelle }), champ),
    creer("div", { classe: "fenetre-boutons" },
      creer("button", { type: "button", classe: "bouton", texte: "Annuler", onclick: () => { fermer(); resoudre(null); } }),
      creer("button", { type: "submit", classe: "bouton principal", texte: bouton })));
    const fermer = ouvrirFeuille(formulaire, { titre });
    champ.select();
    document.getElementById("voile").addEventListener("click", () => resoudre(null), { once: true });
  });
}
