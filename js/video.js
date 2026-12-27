// Lecture des titres YouTube avec le lecteur intégré officiel (YouTube IFrame Player API).
//
// Règles de YouTube respectées ici : le lecteur est toujours visible quand il joue, fait au
// moins 200 × 200 pixels, rien ne passe par-dessus, et l'image n'est pas séparée du son.

/** Événements : « pret », « lecture », « pause », « fin », « temps », « chargement », « publicite », « bloquee », « erreur » (detail.code). */
export const evenements = new EventTarget();

let emplacement = null;
let promesseApi = null;
let promesseLecteur = null;
let lecteur = null;
let videoActuelle = "";
let minuteurTemps = null;
let minuteurDepart = null;
let volumeVoulu = 100;

function signaler(nom, detail) {
  evenements.dispatchEvent(new CustomEvent(nom, { detail }));
}

export function installer(element) {
  emplacement = element;
}

function chargerApi() {
  if (!promesseApi) {
    promesseApi = new Promise(function (resoudre, rejeter) {
      window.onYouTubeIframeAPIReady = () => resoudre(window.YT);
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.onerror = function () {
        promesseApi = null;
        script.remove();
        rejeter(new Error("Le lecteur YouTube ne se charge pas. Vérifie ta connexion."));
      };
      document.head.append(script);
    });
  }
  return promesseApi;
}

/** Crée le lecteur une seule fois. Il sert ensuite pour tous les titres. */
export function preparer() {
  if (!promesseLecteur) {
    promesseLecteur = creer().catch(function (erreur) {
      promesseLecteur = null;
      throw erreur;
    });
  }
  return promesseLecteur;
}

async function creer() {
  const YT = await chargerApi();
  const cible = document.createElement("div");
  emplacement.replaceChildren(cible);
  await new Promise(function (resoudre) {
    const instance = new YT.Player(cible, {
      width: "100%",
      height: "100%",
      playerVars: { playsinline: 1, rel: 0, hl: "fr", origin: location.origin },
      events: {
        onReady: function () {
          lecteur = instance;
          lecteur.setVolume(volumeVoulu);
          resoudre();
        },
        onStateChange: (evenement) => surEtat(evenement.data),
        onError: (evenement) => surErreur(evenement.data),
        onAutoplayBlocked: () => surBlocage(),
      },
    });
  });
  signaler("pret");
}

function surEtat(etat) {
  if (videoActuelle === "") {
    return;
  }
  if (etat === 1) {
    clearInterval(minuteurDepart);
    demarrerMinuteur();
    signaler("lecture");
  } else if (etat === 2) {
    arreterMinuteur();
    signaler("pause");
  } else if (etat === 3) {
    signaler("chargement");
  } else if (etat === 0) {
    arreterMinuteur();
    signaler("fin");
  }
}

function surErreur(code) {
  if (videoActuelle !== "") {
    clearInterval(minuteurDepart);
    arreterMinuteur();
    signaler("erreur", { code, video: videoActuelle });
  }
}

/** Sur iPhone, la toute première lecture demande un appui sur la vidéo elle-même. */
function surBlocage() {
  if (videoActuelle !== "") {
    clearInterval(minuteurDepart);
    signaler("bloquee");
  }
}

/**
 * YouTube passe souvent une publicité avant la vidéo. Son lecteur dit alors « pas commencé »
 * alors que le temps avance. Si le temps n'avance pas non plus, le navigateur bloque la lecture.
 */
function surveillerDepart(idVideo) {
  let precedente = null;
  let immobile = 0;
  clearInterval(minuteurDepart);
  minuteurDepart = setInterval(function () {
    if (videoActuelle !== idVideo || lecteur.getPlayerState() === 1) {
      clearInterval(minuteurDepart);
      return;
    }
    const maintenant = lecteur.getCurrentTime() || 0;
    const avance = precedente !== null && maintenant !== precedente;
    precedente = maintenant;
    if (lecteur.getPlayerState() === -1 && avance) {
      immobile = 0;
      signaler("publicite");
    } else if (lecteur.getPlayerState() !== 3) {
      immobile++;
      if (immobile === 4) {
        surBlocage();
      }
    }
  }, 1000);
}

function demarrerMinuteur() {
  arreterMinuteur();
  minuteurTemps = setInterval(() => signaler("temps"), 500);
  signaler("temps");
}

function arreterMinuteur() {
  clearInterval(minuteurTemps);
  minuteurTemps = null;
}

export async function lire(idVideo, depart = 0) {
  videoActuelle = idVideo;
  if (!lecteur) {
    await preparer();
    if (videoActuelle !== idVideo) {
      return; // un autre titre a été choisi pendant le chargement
    }
  }
  signaler("chargement");
  lecteur.loadVideoById({ videoId: idVideo, startSeconds: Math.floor(depart) });
  surveillerDepart(idVideo);
}

export function reprendre() {
  if (lecteur) {
    lecteur.playVideo();
    surveillerDepart(videoActuelle);
  }
}

export function pause() {
  clearInterval(minuteurDepart);
  if (lecteur) {
    lecteur.pauseVideo();
  }
}

export function arreter() {
  if (videoActuelle === "") {
    return;
  }
  videoActuelle = "";
  clearInterval(minuteurDepart);
  arreterMinuteur();
  if (lecteur) {
    lecteur.stopVideo();
  }
}

export function aller(secondes) {
  if (lecteur) {
    lecteur.seekTo(secondes, true);
  }
}

export function position() {
  return lecteur && lecteur.getCurrentTime ? lecteur.getCurrentTime() || 0 : 0;
}

export function duree() {
  return lecteur && lecteur.getDuration ? lecteur.getDuration() || 0 : 0;
}

export function volume(valeur) {
  volumeVoulu = Math.round(valeur * 100);
  if (lecteur) {
    lecteur.setVolume(volumeVoulu);
  }
}
