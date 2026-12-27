// Minuteur : arrête la musique après un moment, ou à la fin du titre en cours.

import * as lecteur from "./lecteur.js";

const FONDU = 8000; // le son baisse pendant les dernières secondes (sauf sur iPhone, où iOS garde la main)

export const evenements = new EventTarget();

let fin = 0;
let horloge = null;

function signaler() {
  evenements.dispatchEvent(new Event("changement"));
}

export function programmer(minutes) {
  annuler();
  fin = Date.now() + minutes * 60000;
  // Un contrôle régulier plutôt qu'un seul rendez-vous : un téléphone en veille ne le manque pas.
  horloge = setInterval(controler, 500);
  signaler();
}

export function finDuTitre() {
  annuler();
  lecteur.definirArretEnFin(true);
  signaler();
}

export function annuler() {
  clearInterval(horloge);
  horloge = null;
  fin = 0;
  lecteur.attenuer(1);
  if (lecteur.etat.arretEnFin) {
    lecteur.definirArretEnFin(false);
  }
  signaler();
}

function controler() {
  const reste = fin - Date.now();
  if (reste <= 0) {
    lecteur.mettreEnPause();
    annuler();
  } else if (reste < FONDU) {
    lecteur.attenuer(reste / FONDU);
  }
}

export function estActif() {
  return fin > 0 || lecteur.etat.arretEnFin;
}

/** « Arrêt à la fin du titre », « Arrêt dans 24 min », ou une chaîne vide. */
export function description() {
  if (lecteur.etat.arretEnFin) {
    return "Arrêt à la fin du titre";
  }
  if (fin === 0) {
    return "";
  }
  return "Arrêt dans " + Math.max(1, Math.ceil((fin - Date.now()) / 60000)) + " min";
}
