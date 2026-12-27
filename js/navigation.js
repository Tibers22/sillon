// Changer de page depuis n'importe où.
//
// Sur iPhone, le lecteur ouvert en grand occupe une étape de l'historique (pour que « retour » le
// referme). Avant d'aller ailleurs, il faut donc le refermer, sinon « retour » s'arrêterait dessus.

let fermeture = null;

/** « fonction(ensuite) » referme ce qui couvre la page puis appelle « ensuite », ou renvoie faux s'il n'y a rien à fermer. */
export function definirFermeture(fonction) {
  fermeture = fonction;
}

export function allerA(adresse) {
  function changer() {
    location.hash = adresse;
  }
  if (!fermeture || !fermeture(changer)) {
    changer();
  }
}
