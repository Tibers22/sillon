// Glisser une ligne vers la droite pour l'ajouter à la file d'attente.
//
// Le défilement vertical reste au navigateur (touch-action: pan-y dans le style). Un geste qui part
// du bord gauche de l'écran est ignoré : sur iPhone, il sert à revenir en arrière.

import { creer, icone } from "./interface.js";

const BORD = 24;
const DEPART = 12; // en dessous, ce n'est pas encore un geste
const SEUIL = 76; // distance à partir de laquelle relâcher ajoute le titre
const FREIN = 0.3; // au-delà du seuil, la ligne résiste

/** « zone » contient des lignes ; celles qui acceptent le geste ont une fonction surGlisse. */
export function installer(zone) {
  zone.addEventListener("pointerdown", function (depart) {
    if (depart.pointerType !== "touch" || !depart.isPrimary || depart.clientX < BORD) {
      return;
    }
    const ligne = depart.target.closest(".ligne, .ligne-video");
    if (ligne && ligne.surGlisse && !depart.target.closest(".poignee")) {
      suivre(ligne, depart);
    }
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
}

/** Relâcher après un geste ne doit pas lancer le titre. */
function bloquerLeClic(ligne) {
  function bloquer(evenement) {
    evenement.preventDefault();
    evenement.stopPropagation();
  }
  ligne.addEventListener("click", bloquer, { capture: true, once: true });
  setTimeout(() => ligne.removeEventListener("click", bloquer, { capture: true }), 350);
}
