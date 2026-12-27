// Changer de page depuis n'importe où, et revenir sur ses pas.

/* ---------- Aller ailleurs ---------- */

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

/* ---------- Revenir ---------- */

// Chaque page ouverte porte son rang dans l'historique : on sait ainsi s'il y a une page de Sillon
// derrière elle, et si la personne avance ou revient.
let rang = 0;
let remplacement = false;

/** À appeler quand la page change. « nouvelle » : elle vient d'être ouverte, ce n'est pas un retour. */
export function situer(premiere) {
  const connu = history.state ? history.state.rang : undefined;
  if (connu !== undefined) {
    rang = connu;
    return { rang, nouvelle: false };
  }
  if (!premiere && !remplacement) {
    rang++;
  }
  remplacement = false;
  history.replaceState({ ...history.state, rang }, "");
  return { rang, nouvelle: true };
}

/** Revient à la page d'où l'on vient. Sans page derrière (lien ouvert directement), va à « parent ». */
export function revenir(parent) {
  if (rang > 0) {
    history.back();
  } else {
    remplacement = true;
    location.replace(parent);
  }
}
