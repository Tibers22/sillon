// Dire si la vidéo trouvée pour un titre est la bonne. Utilisé par la page « À vérifier » et par le lecteur.

import * as bibliotheque from "./bibliotheque.js";
import * as associer from "./associer.js";
import * as lecteur from "./lecteur.js";
import { annoncer } from "./interface.js";

/** « C'est la bonne » : la vidéo est gardée pour toujours. */
export function confirmer(id) {
  const avant = bibliotheque.titre(id).yt;
  bibliotheque.validerVideo(id);
  annoncer("Vidéo confirmée.", { libelle: "Annuler", faire: () => bibliotheque.remettreVideo(id, avant) });
}

/**
 * « Pas la bonne » : la vidéo est écartée et la suivante est proposée.
 * Si le titre était en cours de lecture, la nouvelle vidéo démarre à sa place.
 */
export async function refuser(id) {
  const avant = bibliotheque.titre(id).yt;
  const enCours = lecteur.titreActuel() === id && lecteur.etat.source === "youtube";
  bibliotheque.refuserVideo(id, avant.v);
  const annuler = { libelle: "Annuler", faire: () => bibliotheque.remettreVideo(id, avant) };
  try {
    const trouvee = await associer.proposerUneAutre(id);
    if (!trouvee) {
      annoncer("Aucune autre vidéo ne ressemble à ce titre.", annuler);
      return;
    }
    annoncer("Voici une autre vidéo.", annuler);
    if (enCours) {
      lecteur.rejouer();
    }
  } catch (erreur) {
    annoncer(erreur.message, annuler);
  }
}
