// Fonctionnement hors connexion et mises à jour de l'app.
//
// Une nouvelle version attend que la personne accepte de recharger, ou qu'elle ferme l'app : la
// remplacer pendant qu'une page se charge mélangerait les fichiers de deux versions.

const ENTRE_DEUX_CONTROLES = 3600 * 1000;

/** Événement « prete » : une nouvelle version peut remplacer celle-ci. */
export const evenements = new EventTarget();

let enAttente = null; // la nouvelle version, tant qu'elle n'est pas activée
let activeeAilleurs = false; // mise à jour acceptée dans un autre onglet
let acceptee = false;

export function estPrete() {
  return enAttente !== null || activeeAilleurs;
}

/** Passe à la nouvelle version : la page se recharge dès qu'elle est activée. */
export function appliquer() {
  acceptee = true;
  if (enAttente !== null && !activeeAilleurs) {
    enAttente.postMessage("activer");
  } else {
    location.reload();
  }
}

function annoncerVersion(version) {
  enAttente = version;
  evenements.dispatchEvent(new Event("prete"));
}

export async function installer() {
  if (!("serviceWorker" in navigator)) {
    return;
  }
  const dejaInstalle = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", function () {
    if (acceptee) {
      location.reload();
    } else if (dejaInstalle) {
      activeeAilleurs = true;
      evenements.dispatchEvent(new Event("prete"));
    }
  });

  let inscription;
  try {
    inscription = await navigator.serviceWorker.register("sw.js");
  } catch (erreur) {
    console.warn("Mode hors ligne indisponible", erreur);
  }
  if (!inscription) {
    return;
  }

  if (inscription.waiting && dejaInstalle) {
    annoncerVersion(inscription.waiting);
  }
  inscription.addEventListener("updatefound", function () {
    const nouvelle = inscription.installing;
    nouvelle.addEventListener("statechange", function () {
      if (nouvelle.state === "installed" && navigator.serviceWorker.controller) {
        annoncerVersion(nouvelle);
      }
    });
  });

  // Une app installée reste parfois ouverte des jours : on regarde aussi quand elle revient à l'écran.
  let dernierControle = Date.now();
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && navigator.onLine && Date.now() - dernierControle > ENTRE_DEUX_CONTROLES) {
      dernierControle = Date.now();
      inscription.update().catch(() => {});
    }
  });
}
