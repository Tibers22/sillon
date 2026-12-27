// Le catalogue public d'Apple (iTunes Search API) : les sorties des artistes et la liste de leurs titres.
//
// Gratuit, sans compte ni clé, environ 20 demandes par minute. Sillon n'y prend que des noms, des dates
// et des durées : la musique vient toujours du lecteur YouTube ou des fichiers de la personne. Chaque
// sortie garde le lien vers sa page chez Apple, où elle peut être achetée.

import { compacter, sansInvites } from "./outils.js";

const ADRESSE = "https://itunes.apple.com";
// Sur iPhone, Apple envoie les recherches vers son app Musique au lieu d'y répondre, sauf avec deux barres.
// Le reste (« lookup ») y marche normalement. Si la recherche échoue quand même, on n'insiste pas :
// l'ordinateur la fera, et l'iPhone recevra le résultat.
const IPHONE = /iPhone/.test(globalThis.navigator ? navigator.userAgent : "");
const RECHERCHE = IPHONE ? "//search" : "/search";
const ESSAIS = 3;
const INTERVALLE = 3300; // entre deux demandes
const ATTENTE_APRES_REFUS = 60000;
const PAYS = "fr";

/* ---------- Demandes, une à la fois ---------- */

const file = [];
let derniere = 0;
let minuteur = null;

/** « presse » : la personne attend la réponse, elle passe avant le travail de fond. */
function demander(chemin, { presse = false } = {}) {
  return new Promise(function (resoudre, rejeter) {
    const demande = { chemin, resoudre, rejeter, essais: 0, surIphone: IPHONE && chemin.startsWith(RECHERCHE) };
    if (presse) {
      file.unshift(demande);
    } else {
      file.push(demande);
    }
    programmer();
  });
}

function programmer(attente = 0) {
  if (minuteur !== null || file.length === 0) {
    return;
  }
  // La première demande part tout de suite ; les suivantes respectent la cadence demandée par Apple.
  const delai = Math.max(attente, derniere + INTERVALLE - Date.now(), 0);
  minuteur = setTimeout(async function () {
    minuteur = null;
    const demande = file.shift();
    derniere = Date.now();
    let refus = 0;
    try {
      const reponse = await fetch(ADRESSE + demande.chemin);
      if (!reponse.ok) {
        throw new Error("Apple a répondu une erreur (" + reponse.status + ").");
      }
      demande.resoudre((await reponse.json()).results || []);
    } catch (erreur) {
      // Trop de demandes : Apple refuse pendant une minute, sans dire pourquoi au navigateur.
      demande.essais++;
      if (navigator.onLine && !demande.surIphone && demande.essais < ESSAIS) {
        file.unshift(demande);
        refus = ATTENTE_APRES_REFUS;
      } else {
        demande.rejeter(new Error(expliquer(demande)));
      }
    }
    programmer(refus);
  }, delai);
}

function expliquer({ surIphone }) {
  if (!navigator.onLine) {
    return "Pas de connexion : réessaie plus tard.";
  }
  return surIphone
    ? "Le catalogue d'Apple refuse cette recherche depuis l'iPhone. Ouvre Sillon sur ton ordinateur : il la fera, et l'iPhone recevra le résultat."
    : "Le catalogue d'Apple ne répond pas. Réessaie dans quelques minutes.";
}

function adresse(chemin, parametres) {
  return chemin + "?" + new URLSearchParams({ ...parametres, country: PAYS });
}

/* ---------- Artistes ---------- */

/** Artistes qui portent exactement ce nom, les plus connus d'abord : [{ id, nom, genre }]. */
export async function artistesNommes(nom, options) {
  const resultats = await demander(adresse(RECHERCHE, { term: nom, entity: "musicArtist", attribute: "artistTerm", limit: 15 }), options);
  return resultats
    .filter((element) => element.wrapperType === "artist" && compacter(element.artistName) === compacter(nom))
    .map((element) => ({ id: String(element.artistId), nom: element.artistName, genre: element.primaryGenreName || "" }));
}

/** Titres les plus connus de ces artistes : Map(identifiant de l'artiste -> [noms de titres]). */
export async function titresConnus(ids, options) {
  const resultats = await demander(adresse("/lookup", { id: ids.join(","), entity: "song", limit: 60 }), options);
  return repartir(resultats, (element) => element.wrapperType === "track", (element) => element.trackName);
}

/** Les réponses se suivent : un artiste, ce qui lui appartient, l'artiste suivant… */
function repartir(resultats, garder, transformer) {
  const parArtiste = new Map();
  let courant = "";
  for (const element of resultats) {
    if (element.wrapperType === "artist") {
      courant = String(element.artistId);
      parArtiste.set(courant, []);
    } else if (garder(element) && parArtiste.has(courant)) {
      parArtiste.get(courant).push(transformer(element));
    }
  }
  return parArtiste;
}

/**
 * Apple écrit « Fado, Ora & Lune » là où Sillon écrit « Fado, Ora, Lune ». Les vrais groupes, comme
 * « Basile & Lou », restent entiers : « estUnGroupe » reconnaît leur nom.
 */
export function separerArtistes(texte, estUnGroupe = () => false) {
  const noms = [];
  for (const morceau of String(texte || "").split(/\s*,\s*/)) {
    const parties = morceau.split(/\s+&\s+/);
    while (parties.length > 0) {
      const duo = parties.slice(0, 2).join(" & ");
      noms.push(parties.length > 1 && estUnGroupe(duo) ? duo : parties[0]);
      parties.splice(0, noms.at(-1) === duo ? 2 : 1);
    }
  }
  return noms.filter((nom) => nom !== "").join(", ");
}

/* ---------- Sorties ---------- */

const PLUSIEURS_ARTISTES = /^(multi-interpr[eè]tes|various artists|vari[eé]s?|verschiedene interpreten)$/i;

/** « Ciel ouvert - Single » donne le nom « Ciel ouvert » et le genre « single ». */
function decrireSortie(element) {
  const suffixe = element.collectionName.match(/\s+-\s+(Single|EP)$/i);
  let genre = "album";
  if (suffixe) {
    genre = suffixe[1].toLowerCase();
  } else if (element.trackCount <= 2) {
    genre = "single";
  }
  return {
    id: String(element.collectionId),
    nom: suffixe ? element.collectionName.slice(0, suffixe.index) : element.collectionName,
    artiste: element.artistName,
    date: element.releaseDate.slice(0, 10),
    nombre: element.trackCount,
    genre,
    explicite: element.collectionExplicitness === "explicit" ? 1 : 0,
    lien: String(element.collectionViewUrl || "").replace(/\?.*$/, ""),
  };
}

/** Dernières sorties de chaque artiste, les plus récentes d'abord : Map(identifiant de l'artiste -> [sorties]). */
export async function sortiesDesArtistes(ids, limite, options) {
  const resultats = await demander(adresse("/lookup", { id: ids.join(","), entity: "album", limit: limite, sort: "recent" }), options);
  const parArtiste = repartir(resultats, (element) => element.wrapperType === "collection" && element.releaseDate && !PLUSIEURS_ARTISTES.test(element.artistName), decrireSortie);
  for (const [id, sorties] of parArtiste) {
    parArtiste.set(id, sansDoublons(sorties));
  }
  return parArtiste;
}

/** Une même sortie existe souvent en deux versions, dont une censurée : on garde l'originale. */
export function sansDoublons(sorties) {
  const uniques = new Map();
  for (const sortie of sorties) {
    const cle = [compacter(sansInvites(sortie.nom)), compacter(sortie.artiste), sortie.genre].join("|");
    const autre = uniques.get(cle);
    if (!autre || sortie.explicite > autre.explicite || (sortie.explicite === autre.explicite && sortie.nombre > autre.nombre)) {
      uniques.set(cle, sortie);
    }
  }
  return [...uniques.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** Un album sort souvent en même temps que plusieurs de ses singles : l'album suffit. */
export function sansSinglesRepetes(sorties) {
  const surUnAlbum = new Set();
  const cleDe = (artiste, titre) => artiste + "|" + compacter(sansInvites(titre));
  for (const { genre, cles, pistes } of sorties) {
    for (const cle of genre === "single" ? [] : cles) {
      pistes.forEach(({ t }) => surUnAlbum.add(cleDe(cle, t)));
    }
  }
  return sorties.filter(({ genre, cles, pistes }) => genre !== "single" || pistes.length === 0 || !pistes.every(({ t }) => cles.some((cle) => surUnAlbum.has(cleDe(cle, t)))));
}

/** Titres de ces sorties, dans l'ordre du disque : Map(identifiant de la sortie -> [{ t, a, d }]). */
export async function pistesDesSorties(ids, options) {
  return trierPistes(ids, await demander(adresse("/lookup", { id: ids.join(","), entity: "song", limit: 200 }), options));
}

/** Une sortie et ses titres, à partir de son identifiant. null si Apple ne la connaît plus. */
export async function disque(id, options) {
  const resultats = await demander(adresse("/lookup", { id, entity: "song", limit: 200 }), options);
  const fiche = resultats.find((element) => element.wrapperType === "collection");
  return fiche ? { ...decrireSortie(fiche), pistes: trierPistes([id], resultats).get(String(id)) } : null;
}

function trierPistes(ids, resultats) {
  const parSortie = new Map(ids.map((id) => [String(id), []]));
  for (const element of resultats) {
    const pistes = parSortie.get(String(element.collectionId));
    if (element.wrapperType === "track" && element.kind === "song" && pistes) {
      pistes.push({ t: element.trackName, a: element.artistName, d: Math.round((element.trackTimeMillis || 0) / 1000), rang: (element.discNumber || 1) * 1000 + (element.trackNumber || 0) });
    }
  }
  for (const pistes of parSortie.values()) {
    pistes.sort((a, b) => a.rang - b.rang);
    for (const piste of pistes) {
      delete piste.rang;
    }
  }
  return parSortie;
}
