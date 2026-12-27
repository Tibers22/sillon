// Les mix : quelques titres tirés au hasard parmi les coups de cœur, ou autour d'un titre ou d'un artiste.

import { lire, ecrire } from "./base.js";
import * as bibliotheque from "./bibliotheque.js";
import * as artistes from "./artistes.js";
import * as fichiers from "./fichiers.js";
import * as lecteur from "./lecteur.js";
import { tirerMix } from "./mix.js";

export const TAILLE = 20;
const JOUR = 24 * 3600 * 1000;

/** Les façons de tirer le mix de l'accueil. */
export const SOURCES = [
  { source: "tous", nom: "Tous" },
  { source: "recents", nom: "Derniers ajouts" },
  { source: "oublies", nom: "À redécouvrir" },
  { source: "appareil", nom: "Sans connexion" },
];

export const evenements = new EventTarget();
export const etat = { ids: [], source: "tous" };

export async function charger() {
  const garde = await lire("etat", "mix");
  if (garde) {
    etat.ids = garde.ids.filter((id) => bibliotheque.titre(id));
    etat.source = SOURCES.some(({ source }) => source === garde.source) ? garde.source : "tous";
  }
  lecteur.definirSuiteDuMix((contexte, exclus) => tirage(contexte.source || "tous", new Set([...lecteur.titresRecents(), ...exclus])));
}

/* ---------- Titres candidats ---------- */

function coupsDeCoeurPour(source) {
  const coeurs = bibliotheque.coupsDeCoeur(); // du plus récent au plus ancien
  if (source === "appareil") {
    return coeurs.filter((id) => fichiers.empreinteLocale(id));
  }
  if (source === "recents") {
    const limite = Date.now() - 90 * JOUR;
    return coeurs.filter((id, rang) => rang < 60 || bibliotheque.dateCoeur(id) > limite);
  }
  if (source === "oublies") {
    // La moitié la plus ancienne, sans ce qui a été écouté dernièrement.
    const ecoutes = lecteur.titresRecents();
    return coeurs.slice(Math.floor(coeurs.length / 2)).filter((id) => !ecoutes.has(id));
  }
  return coeurs;
}

function candidats(source) {
  if (source.startsWith("artiste:")) {
    return voisinsDeLArtiste(source.slice(8));
  }
  if (source.startsWith("titre:")) {
    return voisinsDuTitre(source.slice(6));
  }
  const ids = coupsDeCoeurPour(source).filter((id) => !bibliotheque.estHorsMix(id));
  return ids.map((id) => ({ id, a: bibliotheque.titre(id).a }));
}

export function nombreDeCandidats(source) {
  return candidats(source).length;
}

/* ---------- Mix autour d'un artiste ou d'un titre ---------- */

// Rien ne quitte l'appareil : la ressemblance vient seulement de la bibliothèque. Deux titres se
// ressemblent s'ils ont des artistes en commun, sont rangés dans les mêmes playlists, ou ont été
// aimés à la même période.

function noterVoisins(noter) {
  const resultat = [];
  for (const id of bibliotheque.titresUtilises()) {
    if (bibliotheque.estHorsMix(id)) {
      continue;
    }
    const poids = noter(id);
    if (poids > 0) {
      resultat.push({ id, a: bibliotheque.titre(id).a, poids });
    }
  }
  return resultat;
}

function voisinsDeLArtiste(cle) {
  const partenaires = new Set(artistes.joueAvec(cle).map((artiste) => artiste.cle));
  return noterVoisins(function (id) {
    const cles = artistes.clesDuTitre(bibliotheque.titre(id));
    if (cles.includes(cle)) {
      return cles[0] === cle ? 6 : 4;
    }
    return cles.some((autre) => partenaires.has(autre)) ? 1.5 : 0;
  });
}

function voisinsDuTitre(idDepart) {
  const depart = bibliotheque.titre(idDepart);
  if (!depart) {
    return [];
  }
  const artistesDepart = artistes.clesDuTitre(depart);
  const partenaires = new Set(artistesDepart.flatMap((cle) => artistes.joueAvec(cle).map((artiste) => artiste.cle)));
  const playlistsDepart = bibliotheque.playlists().map((playlist) => new Set(bibliotheque.titresDePlaylist(playlist.id))).filter((ids) => ids.has(idDepart));
  const dateDepart = bibliotheque.dateCoeur(idDepart);
  return noterVoisins(function (id) {
    if (id === idDepart) {
      return 0;
    }
    const titre = bibliotheque.titre(id);
    const cles = artistes.clesDuTitre(titre);
    let note = 0;
    if (cles.some((cle) => artistesDepart.includes(cle))) {
      note += cles[0] === artistesDepart[0] ? 4 : 3;
    } else if (cles.some((cle) => partenaires.has(cle))) {
      note += 1.5;
    }
    for (const ids of playlistsDepart) {
      if (ids.has(id)) {
        note += 20 / Math.max(20, ids.size); // une petite playlist rapproche plus qu'une très longue
      }
    }
    const date = bibliotheque.dateCoeur(id);
    if (dateDepart && date && Math.abs(date - dateDepart) < 30 * JOUR) {
      note += 1;
    }
    return note;
  });
}

/* ---------- Tirage ---------- */

function tirage(source, exclus) {
  let titres = candidats(source);
  // Sans connexion ou sans recherche restante, on ne propose que ce qui peut vraiment être lu.
  const lisibles = titres.filter((titre) => lecteur.lisible(titre.id));
  if (lisibles.length > 0) {
    titres = lisibles;
  }
  const partMaximum = source.startsWith("artiste:") ? 0.6 : 0.25;
  return tirerMix(titres, { taille: TAILLE, recents: exclus, partMaximum }).map((titre) => titre.id);
}

/** Tire un nouveau mix pour l'accueil. */
export function tirer(source = etat.source) {
  etat.source = source;
  etat.ids = tirage(source, new Set([...lecteur.titresRecents(), ...etat.ids]));
  ecrire("etat", "mix", { ids: etat.ids, source }).catch(() => {});
  evenements.dispatchEvent(new Event("changement"));
  return etat.ids;
}

export function lancer(index = 0) {
  lecteur.jouerListe(etat.ids, index, { type: "mix", nom: "Mix", source: etat.source });
}

export function lancerAutourDuTitre(id) {
  const source = "titre:" + id;
  const suite = tirage(source, lecteur.titresRecents());
  lecteur.jouerListe([id, ...suite], 0, { type: "mix", nom: "Mix : " + bibliotheque.titre(id).t, source });
}

export function lancerAutourDeLArtiste(cle) {
  const ids = tirage("artiste:" + cle, lecteur.titresRecents());
  if (ids.length > 0) {
    lecteur.jouerListe(ids, 0, { type: "mix", nom: "Mix : " + artistes.artiste(cle).nom, source: "artiste:" + cle });
  }
}

/** Titres à montrer sur le disque : la partie du mix en cours de lecture, sinon le mix tiré. */
export function titresAffiches() {
  const jeu = lecteur.etat;
  if (jeu.contexte.type === "mix" && jeu.contexte.source === etat.source && jeu.index >= 0) {
    const debut = Math.floor(jeu.ancre / TAILLE) * TAILLE;
    const ids = jeu.initial.slice(debut, debut + TAILLE);
    const memeMix = debut > 0 || ids.some((id) => etat.ids.includes(id));
    if (memeMix) {
      const surLaListe = lecteur.titreActuel() === jeu.initial[jeu.ancre]; // faux pendant un titre ajouté à la file
      return { ids, enCours: surLaListe ? jeu.ancre - debut : -1, debut, joue: true };
    }
  }
  return { ids: etat.ids, enCours: -1, debut: 0, joue: false };
}
