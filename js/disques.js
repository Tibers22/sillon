// Un disque du catalogue d'Apple (album, EP ou single), dont les titres deviennent des titres de Sillon :
// ils se lisent, s'ajoutent aux coups de cœur, à la file ou à une playlist comme les autres.

import * as apple from "./apple.js";
import * as artistes from "./artistes.js";
import * as associer from "./associer.js";
import * as bibliotheque from "./bibliotheque.js";
import * as nouveautes from "./nouveautes.js";
import { temporiser } from "./outils.js";

const anciens = new Map(); // disques ouverts qui ne sont pas des nouveautés : identifiant -> fiche
const places = new Map(); // titre -> { disque, rang }

/** Vrai pour « Basile & Lou » s'il est dans la bibliothèque ou parmi les artistes suivis : c'est un seul nom. */
function estUnGroupe(nom) {
  const cle = artistes.cleArtiste(nom);
  return artistes.artiste(cle) !== null || nouveautes.estSuivi(cle);
}

/** Noms des artistes d'un disque, séparés par des virgules comme partout dans Sillon. */
export function nomsDesArtistes(fiche) {
  return apple.separerArtistes(fiche.artiste, estUnGroupe);
}

/** La fiche d'un disque avec ses titres. Demande à Apple ce qui n'est pas déjà connu. null s'il n'existe plus. */
export async function lireFiche(id) {
  const connue = nouveautes.sortie(id) || anciens.get(id);
  if (connue && connue.pistes && connue.pistes.length > 0) {
    return connue;
  }
  const trouvee = await apple.disque(id, { presse: true });
  if (trouvee) {
    anciens.set(id, trouvee);
  }
  return trouvee;
}

/** Garde ce qu'on sait déjà d'un disque (nom, artiste, date), pour l'afficher sans attendre. */
export function retenir(fiche) {
  if (!anciens.has(fiche.id)) {
    anciens.set(fiche.id, fiche);
  }
}

export function ficheConnue(id) {
  return nouveautes.sortie(id) || anciens.get(id) || null;
}

/** Crée les titres du disque et renvoie leurs identifiants. Un titre déjà dans la bibliothèque est réutilisé. */
export function titresDuDisque(fiche) {
  const ids = [];
  fiche.pistes.forEach(function (piste, rang) {
    const id = bibliotheque.ajouterTitre({ t: piste.t, a: apple.separerArtistes(piste.a, estUnGroupe), al: fiche.nom, d: piste.d });
    if (ids.includes(id)) {
      return;
    }
    ids.push(id);
    places.set(id, { disque: fiche.id, rang });
    if (piste.yt && !bibliotheque.titre(id).yt) {
      bibliotheque.remettreVideo(id, piste.yt); // trouvée plus tôt, ou par un autre appareil
    }
  });
  associer.reunir(ids, fiche.nom, nomsDesArtistes(fiche).split(",")[0]);
  return ids;
}

/* ---------- Garder les vidéos trouvées avec le disque ---------- */

// Les titres d'une nouveauté ne sont pas dans la bibliothèque : leurs vidéos sont gardées avec la sortie.
// Elles arrivent ainsi sur l'autre appareil, qui n'a rien à chercher.
const aGarder = new Set();

const garderBientot = temporiser(function () {
  const fiches = new Map();
  for (const id of aGarder) {
    const { disque, rang } = places.get(id);
    const { m, ...sortie } = fiches.has(disque) ? fiches.get(disque) : bibliotheque.sorties()[disque] || {};
    const titre = bibliotheque.titre(id);
    if (sortie.p && sortie.p[rang] && titre && titre.yt) {
      const { m: date, ...yt } = titre.yt;
      fiches.set(disque, { ...sortie, p: sortie.p.map((piste, i) => (i === rang ? { ...piste, yt } : piste)) });
    }
  }
  aGarder.clear();
  bibliotheque.definirSorties(fiches);
}, 700);

function garder(ids) {
  for (const id of ids) {
    aGarder.add(id);
  }
  garderBientot();
}

bibliotheque.evenements.addEventListener("titre", function (evenement) {
  const { id } = evenement.detail;
  if (places.has(id)) {
    garder([id]);
  }
});

const VIDEO_ANCIENNE = 25 * 24 * 3600 * 1000;

/** Les vidéos gardées avec une sortie se revérifient comme les autres (voir associer.js) : elles redeviennent des titres. */
export function reprendreVieillesVideos() {
  const limite = Date.now() - VIDEO_ANCIENNE;
  for (const id of Object.keys(bibliotheque.sorties())) {
    const fiche = nouveautes.sortie(id);
    if (fiche.pistes.some(({ yt }) => yt && yt.le < limite)) {
      garder(titresDuDisque(fiche)); // un titre de la bibliothèque a peut-être déjà une date plus récente
    }
  }
}

/* ---------- Préparation ---------- */

const essayes = new Set();

/** Prochaine nouveauté à relier à YouTube, quand il reste des recherches et plus rien d'autre à préparer. */
function prochaine() {
  const fiche = nouveautes.sortiesRecentes().find(({ id, pistes }) => pistes.length > 0 && !essayes.has(id) && !pistes.some((piste) => piste.yt));
  if (!fiche) {
    return null;
  }
  return async function () {
    essayes.add(fiche.id);
    try {
      await associer.videoPour(titresDuDisque(fiche)[0]);
    } catch (erreur) {
      if (erreur.code !== "introuvable") {
        essayes.delete(fiche.id);
        throw erreur;
      }
    }
  };
}

associer.definirSuite(prochaine);
