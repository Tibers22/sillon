// Fusion de deux versions de la bibliothèque (Mac et iPhone).
//
// Chaque élément porte la date de sa dernière modification (« m »). Quand les deux
// appareils ont changé des choses différentes, on garde tout ; quand ils ont changé
// la même chose, la modification la plus récente gagne. Un élément supprimé reste
// noté avec « x: 1 », sinon l'autre appareil le ferait revenir.

export function bibliothequeVide() {
  return { version: 1, titres: {}, coeurs: {}, playlists: {}, artistes: {}, sorties: {}, ecoutes: {}, recents: {}, reglages: {}, recherches: {} };
}

/** Garde l'élément modifié en dernier. En cas d'égalité, le choix est le même sur les deux appareils. */
function plusRecent(a, b, champDate = "m") {
  if (!a) {
    return b;
  }
  if (!b) {
    return a;
  }
  const dateA = a[champDate] || 0;
  const dateB = b[champDate] || 0;
  if (dateA !== dateB) {
    return dateA > dateB ? a : b;
  }
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
}

function toutesLesCles(a, b) {
  return new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
}

/** Un titre a trois parties indépendantes : sa description, sa vidéo YouTube et son fichier. */
function fusionnerTitre(a, b) {
  if (!a || !b) {
    return a || b;
  }
  const description = plusRecent(a, b);
  const resultat = { t: description.t, a: description.a, al: description.al, d: description.d, m: description.m };
  if (description.hm) {
    resultat.hm = 1; // « hors mix » : ne plus le tirer au hasard
  }
  const video = plusRecent(a.yt, b.yt);
  const fichier = plusRecent(a.f, b.f);
  if (video) {
    resultat.yt = video;
  }
  if (fichier) {
    resultat.f = fichier;
  }
  return resultat;
}

/**
 * Un artiste a quatre parties indépendantes, chacune avec sa date :
 * - la photo choisie par la personne (« p » une image, « c » une chaîne YouTube) ;
 * - la chaîne YouTube que Sillon a trouvée tout seul (« a », ou « - » si sa recherche n'a rien donné) ;
 * - son identifiant dans le catalogue d'Apple (« i », ou « - ») ;
 * - le suivi de ses sorties (« s » vaut 1 ou 0, « n » est son nom, utile s'il n'est pas dans la bibliothèque).
 */
const PARTIES_ARTISTE = [{ date: "m", champs: ["p", "c"] }, { date: "ma", champs: ["a"] }, { date: "mi", champs: ["i"] }, { date: "ms", champs: ["s", "n"] }];

function fusionnerArtiste(a, b) {
  if (!a || !b) {
    return a || b;
  }
  const resultat = {};
  for (const { date, champs } of PARTIES_ARTISTE) {
    const [ici, ailleurs] = [a, b].map((artiste) => (artiste[date] === undefined ? null : Object.fromEntries([...champs, date].map((champ) => [champ, artiste[champ]]))));
    Object.assign(resultat, plusRecent(ici, ailleurs, date));
  }
  return resultat;
}

const JOURS_DE_SORTIES = 70;

/** Dernières sorties des artistes suivis. Celles qui ont plus de 70 jours de retard sur la dernière disparaissent. */
function fusionnerSorties(a, b) {
  const sorties = new Map();
  let derniere = 0;
  for (const id of toutesLesCles(a, b)) {
    const sortie = plusRecent((a || {})[id], (b || {})[id]);
    sorties.set(id, sortie);
    derniere = Math.max(derniere, Date.parse(sortie.d));
  }
  const limite = derniere - JOURS_DE_SORTIES * 24 * 3600 * 1000;
  return Object.fromEntries([...sorties].filter(([, sortie]) => Date.parse(sortie.d) >= limite));
}

export function estActif(element) {
  return Boolean(element) && !element.x;
}

function fusionnerPlaylist(a, b) {
  if (!a || !b) {
    return a || b;
  }
  const existence = plusRecent(a, b);
  const nommee = plusRecent({ nom: a.nom, m: a.mNom }, { nom: b.nom, m: b.mNom });

  const entrees = {};
  for (const id of toutesLesCles(a.entrees, b.entrees)) {
    entrees[id] = plusRecent(a.entrees[id], b.entrees[id]);
  }

  // L'ordre choisi en dernier gagne ; les titres qu'il ne connaît pas sont ajoutés à la fin.
  const ordonnee = plusRecent({ ordre: a.ordre, m: a.mOrdre }, { ordre: b.ordre, m: b.mOrdre });
  const autreOrdre = ordonnee.ordre === a.ordre ? b.ordre : a.ordre;
  const ordre = [];
  const dejaPlaces = new Set();
  for (const id of [...ordonnee.ordre, ...autreOrdre, ...Object.keys(entrees).sort()]) {
    if (!dejaPlaces.has(id) && estActif(entrees[id])) {
      dejaPlaces.add(id);
      ordre.push(id);
    }
  }

  const resultat = { nom: nommee.nom, mNom: nommee.m, m: existence.m, ordre, mOrdre: ordonnee.m, entrees };
  if (existence.x) {
    resultat.x = 1;
  }
  return resultat;
}

/** Compteur de recherches YouTube : { "2026-12-26": { "mac-abc": 12, "iphone-def": 3 } }. */
function fusionnerRecherches(a, b) {
  const resultat = {};
  const jours = [...toutesLesCles(a, b)].sort().slice(-3);
  for (const jour of jours) {
    const compteA = (a && a[jour]) || {};
    const compteB = (b && b[jour]) || {};
    resultat[jour] = {};
    for (const appareil of toutesLesCles(compteA, compteB)) {
      resultat[jour][appareil] = Math.max(compteA[appareil] || 0, compteB[appareil] || 0);
    }
  }
  return resultat;
}

/**
 * Nombre d'écoutes de chaque titre, par mois et par appareil :
 * { "2026-12": { "mac-abc": { idTitre: 3 } } }. Chaque appareil ne compte que les siennes.
 */
function fusionnerEcoutes(a, b) {
  const resultat = {};
  for (const mois of toutesLesCles(a, b)) {
    const moisA = (a && a[mois]) || {};
    const moisB = (b && b[mois]) || {};
    resultat[mois] = {};
    for (const appareil of toutesLesCles(moisA, moisB)) {
      const compteA = moisA[appareil] || {};
      const compteB = moisB[appareil] || {};
      resultat[mois][appareil] = {};
      for (const id of toutesLesCles(compteA, compteB)) {
        resultat[mois][appareil][id] = Math.max(compteA[id] || 0, compteB[id] || 0);
      }
    }
  }
  return resultat;
}

export const RECENTS_GARDES = 200;

/** Date de la dernière écoute de chaque titre : on garde les 200 plus récentes. */
function fusionnerRecents(a, b) {
  const dates = [];
  for (const id of toutesLesCles(a, b)) {
    dates.push([id, Math.max((a && a[id]) || 0, (b && b[id]) || 0)]);
  }
  dates.sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1));
  return Object.fromEntries(dates.slice(0, RECENTS_GARDES));
}

export function fusionner(a, b) {
  const resultat = bibliothequeVide();
  for (const id of toutesLesCles(a.titres, b.titres)) {
    resultat.titres[id] = fusionnerTitre(a.titres[id], b.titres[id]);
  }
  for (const id of toutesLesCles(a.coeurs, b.coeurs)) {
    resultat.coeurs[id] = plusRecent(a.coeurs[id], b.coeurs[id]);
  }
  for (const id of toutesLesCles(a.playlists, b.playlists)) {
    resultat.playlists[id] = fusionnerPlaylist(a.playlists[id], b.playlists[id]);
  }
  for (const cle of toutesLesCles(a.artistes, b.artistes)) {
    resultat.artistes[cle] = fusionnerArtiste((a.artistes || {})[cle], (b.artistes || {})[cle]);
  }
  resultat.sorties = fusionnerSorties(a.sorties, b.sorties);
  resultat.ecoutes = fusionnerEcoutes(a.ecoutes, b.ecoutes);
  resultat.recents = fusionnerRecents(a.recents, b.recents);
  for (const cle of toutesLesCles(a.reglages, b.reglages)) {
    resultat.reglages[cle] = plusRecent(a.reglages[cle], b.reglages[cle]);
  }
  resultat.recherches = fusionnerRecherches(a.recherches, b.recherches);
  return resultat;
}

/** Trie les clés pour que deux bibliothèques identiques donnent exactement le même texte. */
function trierCles(valeur) {
  if (Array.isArray(valeur)) {
    return valeur.map(trierCles);
  }
  if (valeur && typeof valeur === "object") {
    const resultat = {};
    for (const cle of Object.keys(valeur).sort()) {
      if (valeur[cle] !== undefined) {
        resultat[cle] = trierCles(valeur[cle]);
      }
    }
    return resultat;
  }
  return valeur;
}

/** Écrit la bibliothèque avec un élément par ligne : les changements restent lisibles sur GitHub. */
export function serialiser(bibliotheque) {
  const triee = trierCles(bibliotheque);
  const parties = [];
  for (const cle of Object.keys(triee)) {
    const valeur = triee[cle];
    if (valeur && typeof valeur === "object" && !Array.isArray(valeur)) {
      const lignes = [];
      for (const sousCle of Object.keys(valeur)) {
        lignes.push(JSON.stringify(sousCle) + ":" + JSON.stringify(valeur[sousCle]));
      }
      parties.push(JSON.stringify(cle) + ":{\n" + lignes.join(",\n") + "\n}");
    } else {
      parties.push(JSON.stringify(cle) + ":" + JSON.stringify(valeur));
    }
  }
  return "{\n" + parties.join(",\n") + "\n}\n";
}

/** Relit un texte et vérifie qu'il s'agit bien d'une bibliothèque Sillon. */
export function lireBibliotheque(texte) {
  const brut = JSON.parse(texte);
  if (!brut || typeof brut !== "object" || typeof brut.titres !== "object") {
    throw new Error("Ce fichier n'est pas une bibliothèque Sillon.");
  }
  const resultat = bibliothequeVide();
  for (const cle of Object.keys(resultat)) {
    if (cle !== "version" && brut[cle] && typeof brut[cle] === "object") {
      resultat[cle] = brut[cle];
    }
  }
  return resultat;
}
