// Stockage sur l'appareil (IndexedDB). Rien de ce qui est écrit ici ne quitte l'appareil,
// sauf la bibliothèque, que synchro.js envoie dans le dépôt GitHub privé.
//
// Magasins : « etat » (bibliothèque, réglages, file de lecture) et « fichiers » (audio importé).

const NOM = "sillon";
const VERSION = 1;
let ouverture = null;

function ouvrir() {
  if (!ouverture) {
    ouverture = new Promise(function (resoudre, rejeter) {
      const demande = indexedDB.open(NOM, VERSION);
      demande.onupgradeneeded = function () {
        const base = demande.result;
        if (!base.objectStoreNames.contains("etat")) {
          base.createObjectStore("etat");
        }
        if (!base.objectStoreNames.contains("fichiers")) {
          base.createObjectStore("fichiers");
        }
      };
      demande.onsuccess = function () {
        const base = demande.result;
        // iOS ferme parfois la base quand l'app reste longtemps en arrière-plan : on la rouvrira.
        base.onclose = function () {
          ouverture = null;
        };
        resoudre(base);
      };
      demande.onerror = function () {
        ouverture = null;
        rejeter(demande.error);
      };
    });
  }
  return ouverture;
}

async function executer(magasin, mode, action) {
  for (let essai = 1; ; essai++) {
    try {
      const base = await ouvrir();
      return await new Promise(function (resoudre, rejeter) {
        const transaction = base.transaction(magasin, mode);
        const demande = action(transaction.objectStore(magasin));
        transaction.oncomplete = function () {
          resoudre(demande ? demande.result : undefined);
        };
        transaction.onerror = function () {
          rejeter(transaction.error);
        };
        transaction.onabort = function () {
          rejeter(transaction.error || new Error("Écriture interrompue"));
        };
      });
    } catch (erreur) {
      ouverture = null;
      const connexionPerdue = erreur && (erreur.name === "InvalidStateError" || erreur.name === "UnknownError");
      if (!connexionPerdue || essai >= 2) {
        throw erreur;
      }
    }
  }
}

export function lire(magasin, cle) {
  return executer(magasin, "readonly", (objets) => objets.get(cle));
}

let ecrituresBloquees = false;

/** Annonce que l'écriture est complète : elle va au bout même si la page se ferme à cet instant. */
function conclure(objets) {
  if (objets.transaction.commit) {
    objets.transaction.commit();
  }
}

export function ecrire(magasin, cle, valeur) {
  if (ecrituresBloquees) {
    return Promise.resolve();
  }
  return executer(magasin, "readwrite", function (objets) {
    const demande = objets.put(valeur, cle);
    conclure(objets);
    return demande;
  });
}

/**
 * Lit une valeur et la remplace d'un seul geste : une autre fenêtre de Sillon ouverte sur le même
 * appareil ne peut rien écrire entre les deux.
 */
export function modifier(magasin, cle, transformer) {
  if (ecrituresBloquees) {
    return Promise.resolve();
  }
  return executer(magasin, "readwrite", function (objets) {
    const lecture = objets.get(cle);
    lecture.onsuccess = function () {
      objets.put(transformer(lecture.result), cle);
      conclure(objets);
    };
  });
}

/* Quand la page se ferme, le navigateur interrompt parfois l'écriture en cours. localStorage, lui, écrit
   tout de suite : une copie y attend le prochain démarrage. */

const COPIE = "sillon-copie-";
const COPIES = ["bibliotheque", "lecture"];

/** Dernière écriture dans « etat », pendant que la page se ferme. */
export function ecrireEnPartant(cle, valeur) {
  if (ecrituresBloquees) {
    return;
  }
  ecrire("etat", cle, valeur).catch(() => {});
  try {
    localStorage.setItem(COPIE + cle, JSON.stringify(valeur));
  } catch {
    // Stockage plein ou refusé : il reste l'écriture normale.
  }
}

/** La copie laissée à la dernière fermeture, ou null. Elle ne sert qu'une fois. */
export function reprendreCopie(cle) {
  try {
    const copie = JSON.parse(localStorage.getItem(COPIE + cle));
    localStorage.removeItem(COPIE + cle);
    return copie;
  } catch {
    return null;
  }
}

export function effacer(magasin, cle) {
  return executer(magasin, "readwrite", (objets) => objets.delete(cle));
}

export function listerCles(magasin) {
  return executer(magasin, "readonly", (objets) => objets.getAllKeys());
}

let canal = null; // relie les fenêtres de Sillon ouvertes sur cet appareil

/** Quand une autre fenêtre efface tout, celle-ci n'écrit plus rien de ce qu'elle a en mémoire, puis repart de zéro. */
export function ecouterEffacement() {
  if (!("BroadcastChannel" in window)) {
    return;
  }
  canal = new BroadcastChannel("sillon");
  canal.onmessage = function (evenement) {
    if (evenement.data === "effacement") {
      ecrituresBloquees = true; // ni base, ni copie en partant
    } else if (evenement.data === "efface") {
      location.reload();
    }
  };
}

function prevenir(message) {
  if (canal !== null) {
    canal.postMessage(message);
  }
}

/** Efface tout. Plus rien n'est écrit ensuite, jusqu'au rechargement de la page. */
export async function toutEffacer() {
  ecrituresBloquees = true;
  COPIES.forEach(reprendreCopie);
  prevenir("effacement");
  await executer("fichiers", "readwrite", (objets) => objets.clear());
  await executer("etat", "readwrite", (objets) => objets.clear());
  prevenir("efface");
}
