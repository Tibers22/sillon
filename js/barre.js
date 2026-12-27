// La barre du haut des pages secondaires : le retour, toujours à portée quand la liste défile,
// puis le nom de la page et le bouton « Lire » une fois que le grand titre n'est plus visible.

import { creer, icone, boutonIcone } from "./interface.js";
import { revenir } from "./navigation.js";

const contenu = document.getElementById("contenu");
let barre = null;
let titre = null;
let lire = null;

/** « parent » : où aller s'il n'y a pas de page précédente. « telephone » : la barre n'est utile que sur iPhone. */
export function creerBarre(parent, telephone) {
  titre = creer("span", { classe: "barre-titre tronque", "aria-hidden": "true" });
  lire = creer("button", { type: "button", classe: "bouton-icone barre-lire", "aria-label": "Lire", title: "Lire", onclick: () => boutonDeLaPage().click() }, icone("lire"));
  barre = creer("div", { classe: "barre" + (telephone ? " telephone" : "") },
    boutonIcone("retour", "Retour", () => revenir(parent)), titre, lire);
  return barre;
}

function boutonDeLaPage() {
  return contenu.querySelector("[data-lire]:not(:disabled)");
}

function actualiser() {
  const grandTitre = barre && barre.isConnected ? contenu.querySelector("h1") : null;
  if (!grandTitre) {
    return;
  }
  const defilee = grandTitre.getBoundingClientRect().bottom < barre.getBoundingClientRect().bottom + 4;
  if (defilee) {
    titre.textContent = grandTitre.textContent;
    lire.hidden = !boutonDeLaPage();
  }
  barre.classList.toggle("defilee", defilee);
  lire.tabIndex = defilee ? 0 : -1;
}

window.addEventListener("scroll", actualiser, { passive: true });
