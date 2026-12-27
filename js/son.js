// Lecture des fichiers de l'appareil, avec une balise <audio>.
//
// Sur iPhone, deux précautions sont nécessaires :
// - iOS n'autorise le son qu'après un geste. On « débloque » donc la balise au premier appui,
//   avant même d'avoir fini de lire le fichier.
// - Écran verrouillé, iOS coupe le son quand un titre arrive à sa fin naturelle. On garde donc
//   la balise en boucle et on passe au titre suivant juste avant la fin.

import { nomAppareil } from "./bibliotheque.js";

/** Événements : « lecture », « pause », « temps », « fin », « enchainer », « erreur ». */
export const evenements = new EventTarget();

const surMobile = nomAppareil() === "iPhone" || nomAppareil() === "iPad";
let balise = null;
let debloquee = false;
let suivantPret = false;
let tempsPrecedent = 0;
let adresseActuelle = "";

function signaler(nom) {
  evenements.dispatchEvent(new Event(nom));
}

/** Un son vide d'un vingtième de seconde. */
function silence() {
  const nombre = 400;
  const octets = new Uint8Array(44 + nombre);
  const vue = new DataView(octets.buffer);
  function texte(position, valeur) {
    for (let i = 0; i < valeur.length; i++) {
      octets[position + i] = valeur.charCodeAt(i);
    }
  }
  texte(0, "RIFF");
  vue.setUint32(4, 36 + nombre, true);
  texte(8, "WAVEfmt ");
  vue.setUint32(16, 16, true);
  vue.setUint16(20, 1, true);
  vue.setUint16(22, 1, true);
  vue.setUint32(24, 8000, true);
  vue.setUint32(28, 8000, true);
  vue.setUint16(32, 1, true);
  vue.setUint16(34, 8, true);
  texte(36, "data");
  vue.setUint32(40, nombre, true);
  octets.fill(128, 44);
  return URL.createObjectURL(new Blob([octets], { type: "audio/wav" }));
}

export function installer(element) {
  balise = element;
  balise.addEventListener("play", function () {
    if (adresseActuelle) {
      signaler("lecture");
    }
  });
  balise.addEventListener("pause", function () {
    if (adresseActuelle && !balise.ended) {
      signaler("pause");
    }
  });
  balise.addEventListener("ended", function () {
    if (adresseActuelle) {
      signaler("fin");
    }
  });
  balise.addEventListener("error", function () {
    if (adresseActuelle) {
      signaler("erreur");
    }
  });
  balise.addEventListener("timeupdate", surTemps);
  balise.addEventListener("loadedmetadata", function () {
    if (adresseActuelle) {
      signaler("temps");
    }
  });
}

function surTemps() {
  if (!adresseActuelle) {
    return;
  }
  const maintenant = balise.currentTime;
  const duree = balise.duration;
  if (suivantPret && Number.isFinite(duree) && duree > 2) {
    const presqueFini = duree - maintenant < 0.3;
    const revenuAuDebut = tempsPrecedent > duree - 1.5 && maintenant < 1;
    if (presqueFini || revenuAuDebut) {
      suivantPret = false;
      balise.loop = false;
      signaler("enchainer");
      return;
    }
  }
  tempsPrecedent = maintenant;
  signaler("temps");
}

/** À appeler directement dans un geste (appui sur un titre ou sur lecture). */
export function debloquer() {
  if (debloquee || !surMobile) {
    return;
  }
  debloquee = true;
  if (navigator.audioSession) {
    navigator.audioSession.type = "playback"; // le son sort même si l'iPhone est en silencieux
  }
  balise.src = silence();
  balise.play().catch(function () {
    debloquee = false;
  });
}

/** Indique qu'un titre local est prêt à prendre la suite (voir la note en haut du fichier). */
export function annoncerSuivant(pret) {
  suivantPret = pret && surMobile;
  if (balise) {
    balise.loop = suivantPret;
  }
}

/** Répète le titre en cours sans fin. */
export function boucler() {
  balise.loop = true;
}

export async function lire(adresse, depart = 0) {
  adresseActuelle = adresse;
  suivantPret = false;
  tempsPrecedent = 0;
  balise.loop = false;
  balise.src = adresse;
  if (depart > 0) {
    balise.currentTime = depart;
  }
  await balise.play();
}

/** Charge un titre sans le lancer (reprise de la dernière écoute). */
export function charger(adresse, depart = 0) {
  adresseActuelle = adresse;
  tempsPrecedent = 0;
  balise.src = adresse;
  if (depart > 0) {
    balise.currentTime = depart;
  }
}

export function reprendre() {
  return balise.play();
}

export function pause() {
  balise.pause();
}

export function arreter() {
  if (adresseActuelle === "") {
    return;
  }
  adresseActuelle = "";
  suivantPret = false;
  balise.loop = false;
  balise.pause();
}

export function aller(secondes) {
  tempsPrecedent = secondes;
  balise.currentTime = secondes;
}

export function position() {
  return balise.currentTime || 0;
}

export function duree() {
  return Number.isFinite(balise.duration) ? balise.duration : 0;
}

export function volume(valeur) {
  balise.volume = valeur;
}
