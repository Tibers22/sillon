// Les gestes au doigt : glisser une ligne vers la droite pour l'ajouter à la file, la maintenir pour
// ouvrir son menu, balayer le lecteur.
//
// Le défilement vertical reste au navigateur (touch-action: pan-y dans le style). Un geste qui part
// du bord gauche de l'écran est ignoré : sur iPhone, il sert à revenir en arrière.

import { creer, icone } from "./interface.js";

const BORD = 24;
const DEPART = 12; // en dessous, ce n'est pas encore un geste
const SEUIL = 76; // distance à partir de laquelle relâcher ajoute le titre
const FREIN = 0.3; // au-delà du seuil, la ligne résiste
const MAINTIEN = 480; // millisecondes
const BALAYAGE = 44; // distance d'un balayage du lecteur

/** « zone » contient des lignes. Celles qui acceptent ces gestes ont une fonction surGlisse, et surMaintien(ancre). */
export function installer(zone) {
  let auDoigt = false;
  zone.addEventListener("pointerdown", function (depart) {
    auDoigt = depart.pointerType === "touch";
    if (!auDoigt || !depart.isPrimary || depart.clientX < BORD) {
      return;
    }
    const ligne = depart.target.closest(".ligne, .ligne-video");
    if (ligne && ligne.surGlisse && !depart.target.closest(".poignee")) {
      const abandonner = suivre(ligne, depart);
      if (ligne.surMaintien && !depart.target.closest(".bouton-icone")) {
        attendreMaintien(ligne, depart, abandonner);
      }
    }
  });
  // À la souris, le clic droit ouvre le même menu, à l'endroit du clic.
  zone.addEventListener("contextmenu", function (evenement) {
    const ligne = evenement.target.closest(".ligne, .ligne-video");
    if (!ligne || !ligne.surMaintien) {
      return;
    }
    evenement.preventDefault();
    if (!auDoigt) {
      const { clientX, clientY } = evenement;
      ligne.surMaintien({ getBoundingClientRect: () => new DOMRect(clientX, clientY, 0, 0) });
    }
  });
}

/** Le doigt reste posé sur la ligne sans bouger : son menu s'ouvre. */
function attendreMaintien(ligne, depart, abandonner) {
  function arreter() {
    clearTimeout(minuteur);
    window.removeEventListener("pointermove", surMouvement);
    window.removeEventListener("pointerup", arreter);
    window.removeEventListener("pointercancel", arreter);
  }
  function surMouvement(evenement) {
    if (Math.hypot(evenement.clientX - depart.clientX, evenement.clientY - depart.clientY) > 9) {
      arreter();
    }
  }
  const minuteur = setTimeout(function () {
    arreter();
    abandonner(); // le doigt ne peut plus faire glisser la ligne
    // Le doigt est encore posé : ce qu'il touchera en se levant ne doit rien déclencher.
    window.addEventListener("pointerup", () => bloquerLeClic(document), { once: true });
    ligne.surMaintien();
  }, MAINTIEN);
  window.addEventListener("pointermove", surMouvement);
  window.addEventListener("pointerup", arreter);
  window.addEventListener("pointercancel", arreter);
}

/** Balayage court sur un élément qui ne défile pas. « actions » : fonctions haut, bas, gauche et droite (celles qui manquent sont ignorées). */
export function balayer(element, actions) {
  element.addEventListener("pointerdown", function (depart) {
    if (depart.pointerType !== "touch" || !depart.isPrimary || depart.target.closest("input")) {
      return;
    }
    function finir(evenement) {
      if (evenement.pointerId !== depart.pointerId) {
        return;
      }
      window.removeEventListener("pointerup", finir);
      window.removeEventListener("pointercancel", finir);
      const x = evenement.clientX - depart.clientX;
      const y = evenement.clientY - depart.clientY;
      let sens = "";
      if (Math.abs(x) > BALAYAGE && Math.abs(x) > Math.abs(y) * 1.4) {
        sens = x > 0 ? "droite" : "gauche";
      } else if (Math.abs(y) > BALAYAGE && Math.abs(y) > Math.abs(x) * 1.4) {
        sens = y > 0 ? "bas" : "haut";
      }
      if (evenement.type === "pointerup" && actions[sens]) {
        bloquerLeClic(element);
        actions[sens]();
      }
    }
    window.addEventListener("pointerup", finir);
    window.addEventListener("pointercancel", finir);
  });
}

function suivre(ligne, depart) {
  let engage = false;
  let distance = 0;

  function bouger(evenement) {
    if (evenement.pointerId !== depart.pointerId) {
      return;
    }
    const x = evenement.clientX - depart.clientX;
    const y = Math.abs(evenement.clientY - depart.clientY);
    if (!engage) {
      if (y > DEPART || x < -DEPART) {
        finir(false); // défilement, ou geste vers la gauche
        return;
      }
      if (x < DEPART || x < y * 1.5) {
        return;
      }
      engage = true;
      try {
        ligne.setPointerCapture(depart.pointerId);
      } catch {
        // Le doigt vient de quitter l'écran : la fin du geste arrive aussi par la fenêtre.
      }
      ligne.prepend(creer("span", { classe: "glisse-fond", "aria-hidden": "true" }, icone("file")));
      ligne.classList.add("glisse");
    }
    distance = Math.max(0, x - DEPART);
    const visible = distance <= SEUIL ? distance : SEUIL + (distance - SEUIL) * FREIN;
    ligne.style.setProperty("--glisse", visible + "px");
    ligne.classList.toggle("prete", distance >= SEUIL);
  }

  function surFin(evenement) {
    if (evenement.pointerId === depart.pointerId) {
      finir(evenement.type === "pointerup" && distance >= SEUIL);
    }
  }

  function finir(ajouter) {
    window.removeEventListener("pointermove", bouger);
    window.removeEventListener("pointerup", surFin);
    window.removeEventListener("pointercancel", surFin);
    if (!engage) {
      return;
    }
    bloquerLeClic(ligne);
    if (ajouter) {
      ligne.surGlisse();
    }
    // La ligne revient à sa place, puis le fond disparaît.
    ligne.classList.add("revient");
    ligne.style.setProperty("--glisse", "0px");
    setTimeout(function () {
      ligne.classList.remove("glisse", "revient", "prete");
      ligne.style.removeProperty("--glisse");
      for (const fond of ligne.querySelectorAll(".glisse-fond")) {
        fond.remove();
      }
    }, 220);
  }

  window.addEventListener("pointermove", bouger);
  window.addEventListener("pointerup", surFin);
  window.addEventListener("pointercancel", surFin);
  return () => finir(false);
}

/** Relâcher après un geste ne doit rien déclencher (lancer le titre, par exemple). */
export function bloquerLeClic(element) {
  function bloquer(evenement) {
    evenement.preventDefault();
    evenement.stopImmediatePropagation();
  }
  element.addEventListener("click", bloquer, { capture: true, once: true });
  setTimeout(() => element.removeEventListener("click", bloquer, { capture: true }), 350);
}
