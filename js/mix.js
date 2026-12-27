// Le mix : quelques titres tirés au hasard parmi les coups de cœur.

import { normaliser, artistePrincipal } from "./outils.js";

/** Mélange une copie de la liste (algorithme de Fisher-Yates). */
export function melanger(liste, hasard = Math.random) {
  const copie = [...liste];
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(hasard() * (i + 1));
    const temporaire = copie[i];
    copie[i] = copie[j];
    copie[j] = temporaire;
  }
  return copie;
}

/** Mélange où un titre au poids élevé a plus de chances de sortir tôt. Sans poids, toutes les places se valent. */
function melangerSelonPoids(titres, hasard) {
  const tires = titres.map((titre) => ({ titre, rang: Math.pow(hasard(), 1 / (titre.poids || 1)) }));
  tires.sort((a, b) => b.rang - a.rang);
  return tires.map((tire) => tire.titre);
}

/**
 * Tire « taille » titres :
 * - les titres entendus récemment passent en dernier ;
 * - un artiste ne prend pas plus d'un quart du mix (ou « partMaximum ») ;
 * - deux titres du même artiste ne se suivent pas.
 * Ces règles sont assouplies s'il n'y a pas assez de titres pour les respecter.
 */
export function tirerMix(titres, { taille = 20, recents = new Set(), partMaximum = 0.25, hasard = Math.random } = {}) {
  const jamaisEntendus = [];
  const dejaEntendus = [];
  const avecPoids = titres.some((titre) => titre.poids);
  for (const titre of avecPoids ? melangerSelonPoids(titres, hasard) : melanger(titres, hasard)) {
    if (recents.has(titre.id)) {
      dejaEntendus.push(titre);
    } else {
      jamaisEntendus.push(titre);
    }
  }
  const candidats = [...jamaisEntendus, ...dejaEntendus];
  const maximumParArtiste = Math.max(1, Math.ceil(taille * partMaximum));

  const choisis = [];
  const refuses = [];
  const parArtiste = new Map();
  for (const titre of candidats) {
    if (choisis.length === taille) {
      break;
    }
    const artiste = normaliser(artistePrincipal(titre.a));
    const nombre = parArtiste.get(artiste) || 0;
    if (nombre < maximumParArtiste) {
      choisis.push(titre);
      parArtiste.set(artiste, nombre + 1);
    } else {
      refuses.push(titre);
    }
  }
  while (choisis.length < taille && refuses.length > 0) {
    choisis.push(refuses.shift());
  }
  return espacerArtistes(choisis);
}

/** Réordonne pour éviter deux titres de suite du même artiste. */
export function espacerArtistes(titres) {
  // On place toujours un titre de l'artiste qui en a le plus à placer, sauf s'il vient de passer.
  const groupes = new Map();
  for (const titre of titres) {
    const artiste = normaliser(artistePrincipal(titre.a));
    if (!groupes.has(artiste)) {
      groupes.set(artiste, []);
    }
    groupes.get(artiste).push(titre);
  }
  const resultat = [];
  let dernier = null;
  let restants = titres.length;
  while (restants > 0) {
    let choix = null;
    for (const [artiste, groupe] of groupes) {
      if (groupe.length === 0 || artiste === dernier) {
        continue;
      }
      if (choix === null || groupe.length > groupes.get(choix).length) {
        choix = artiste;
      }
    }
    if (choix === null) {
      choix = dernier;
    }
    resultat.push(groupes.get(choix).shift());
    dernier = choix;
    restants--;
  }
  return resultat;
}
