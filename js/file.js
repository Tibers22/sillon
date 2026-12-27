// La file de lecture : seulement l'ordre des titres, sans son ni affichage.
//
// Elle est faite de trois morceaux qui se suivent dans jeu.file :
// 1. ce qui est passé, jusqu'au titre en cours (jeu.index) ;
// 2. ce que la personne a ajouté « à la file » (jeu.attente titres), lu en premier ;
// 3. la suite de la liste lancée (coups de cœur, playlist, album…).
//
// jeu.initial garde la liste lancée dans son ordre d'origine, et jeu.ancre la place du dernier titre
// de cette liste qui a été lu : c'est de là qu'on repart quand la lecture aléatoire s'arrête.

import { melanger } from "./mix.js";

function aVenir(jeu) {
  const debutSuite = jeu.index + 1 + jeu.attente;
  return { ajoutes: jeu.file.slice(jeu.index + 1, debutSuite), suite: jeu.file.slice(debutSuite) };
}

/** Lance une liste. Les titres ajoutés à la file avant restent les prochains, comme sur les autres lecteurs. */
export function lancer(jeu, ids, index, { aleatoire = false, hasard = Math.random } = {}) {
  const ajoutes = jeu.index >= 0 ? aVenir(jeu).ajoutes : [];
  jeu.initial = [...ids];
  jeu.ancre = index;
  jeu.attente = ajoutes.length;
  if (aleatoire) {
    const autres = ids.filter((id, place) => place !== index);
    jeu.file = [ids[index], ...ajoutes, ...melanger(autres, hasard)];
    jeu.index = 0;
  } else {
    jeu.file = [...ids.slice(0, index + 1), ...ajoutes, ...ids.slice(index + 1)];
    jeu.index = index;
  }
}

/** Passe au titre de la place « cible ». Les titres ajoutés à la file restent juste après lui. */
export function placer(jeu, cible) {
  const ecart = cible - jeu.index;
  if (ecart === 0) {
    return;
  }
  if (ecart > 0 && ecart <= jeu.attente) {
    jeu.attente -= ecart;
    jeu.index = cible;
    return;
  }
  const ajoutes = jeu.file.splice(jeu.index + 1, jeu.attente);
  const place = cible > jeu.index ? cible - ajoutes.length : cible;
  jeu.index = place;
  jeu.file.splice(place + 1, 0, ...ajoutes);
  const dansLaListe = jeu.initial.indexOf(jeu.file[place]);
  if (dansLaListe >= 0) {
    jeu.ancre = dansLaListe;
  }
}

/** Ajoute à la fin de la file. Renvoie les titres vraiment ajoutés : ceux qui y attendent déjà sont ignorés. */
export function ajouter(jeu, ids) {
  const { ajoutes } = aVenir(jeu);
  const nouveaux = [];
  for (const id of ids) {
    if (!ajoutes.includes(id) && !nouveaux.includes(id)) {
      nouveaux.push(id);
    }
  }
  jeu.file.splice(jeu.index + 1 + jeu.attente, 0, ...nouveaux);
  jeu.attente += nouveaux.length;
  return nouveaux;
}

/** Met un titre juste après celui en cours. S'il attendait déjà dans la file, il change seulement de place. */
export function lireEnsuite(jeu, id) {
  const { ajoutes } = aVenir(jeu);
  const deja = ajoutes.indexOf(id);
  if (deja >= 0) {
    jeu.file.splice(jeu.index + 1 + deja, 1);
    jeu.attente--;
  }
  jeu.file.splice(jeu.index + 1, 0, id);
  jeu.attente++;
}

/** Retire le titre de cette place (jamais celui en cours). */
export function retirer(jeu, place) {
  if (place === jeu.index || place < 0 || place >= jeu.file.length) {
    return;
  }
  const [id] = jeu.file.splice(place, 1);
  if (place < jeu.index) {
    jeu.index--;
  } else if (place <= jeu.index + jeu.attente) {
    jeu.attente--;
  } else {
    const dansLaListe = jeu.initial.indexOf(id);
    if (dansLaListe >= 0) {
      jeu.initial.splice(dansLaListe, 1);
      if (dansLaListe < jeu.ancre) {
        jeu.ancre--;
      }
    }
  }
}

/** Retire tous les titres ajoutés à la file. */
export function vider(jeu) {
  jeu.file.splice(jeu.index + 1, jeu.attente);
  jeu.attente = 0;
}

/** Déplace un titre à venir. « de » et « vers » sont dans le même morceau (la file, ou la suite). */
export function deplacer(jeu, de, vers, aleatoire) {
  const [id] = jeu.file.splice(de, 1);
  jeu.file.splice(vers, 0, id);
  const debutSuite = jeu.index + 1 + jeu.attente;
  if (!aleatoire && de >= debutSuite) {
    // Le nouvel ordre devient l'ordre d'origine de la suite.
    jeu.initial = [...jeu.initial.slice(0, jeu.ancre + 1), ...jeu.file.slice(debutSuite)];
  }
}

/** Active ou arrête la lecture aléatoire. Seule la suite de la liste change, pas les titres ajoutés à la file. */
export function changerAleatoire(jeu, aleatoire, hasard = Math.random) {
  const { ajoutes, suite } = aVenir(jeu);
  const nouvelleSuite = aleatoire ? melanger(suite, hasard) : jeu.initial.slice(jeu.ancre + 1);
  jeu.file = [...jeu.file.slice(0, jeu.index + 1), ...ajoutes, ...nouvelleSuite];
}

/** Ajoute des titres tout à la fin (un mix qui continue). */
export function prolonger(jeu, ids) {
  jeu.file.push(...ids);
  jeu.initial.push(...ids);
}
