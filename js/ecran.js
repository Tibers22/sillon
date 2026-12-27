// Garde l'écran de l'iPhone allumé tant qu'il y a une raison : une vidéo qui joue (elle s'arrêterait
// avec l'écran) ou une préparation en cours.

const raisons = new Set();
let verrou = null;
let demande = false;

export function garderAllume(raison, oui) {
  if (oui) {
    raisons.add(raison);
  } else {
    raisons.delete(raison);
  }
  actualiser();
}

async function actualiser() {
  if (!navigator.wakeLock) {
    return;
  }
  const necessaire = raisons.size > 0 && document.visibilityState === "visible";
  if (necessaire && !verrou && !demande) {
    demande = true;
    try {
      verrou = await navigator.wakeLock.request("screen");
      verrou.addEventListener("release", () => { verrou = null; });
    } catch {
      verrou = null; // refusé en mode économie d'énergie : l'écran s'éteindra normalement
    }
    demande = false;
    if (raisons.size === 0) {
      actualiser(); // la raison a disparu pendant la demande
    }
  } else if (!necessaire && verrou) {
    verrou.release();
    verrou = null;
  }
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", actualiser);
}
