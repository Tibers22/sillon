// Lire une liste de titres venue d'un autre service : fichier CSV, ou une ligne « Artiste - Titre » par titre.

import { normaliser } from "./outils.js";

// Noms de colonnes rencontrés dans les exports courants (Exportify, TuneMyMusic, Soundiiz, tableurs…).
const COLONNES = {
  titre: ["track name", "title", "titre", "name", "nom", "song", "song name", "track", "track title", "morceau", "chanson", "nom du titre"],
  artiste: ["artist name s", "artist name", "artist names", "artist", "artists", "artiste", "artistes", "interprete", "track artist"],
  album: ["album name", "album", "album title", "nom de l album"],
  duree: ["track duration ms", "duration ms", "duration", "duree", "length", "time", "track duration"],
  liste: ["playlist name", "playlist", "nom de la playlist"],
};

/** Découpe un CSV en lignes et en cases, en respectant les guillemets. */
export function decouperCsv(texte, separateur) {
  const lignes = [];
  let ligne = [];
  let valeur = "";
  let entreGuillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const signe = texte[i];
    if (entreGuillemets) {
      if (signe === '"' && texte[i + 1] === '"') {
        valeur += '"';
        i++;
      } else if (signe === '"') {
        entreGuillemets = false;
      } else {
        valeur += signe;
      }
    } else if (signe === '"' && valeur.trim() === "") {
      entreGuillemets = true;
      valeur = "";
    } else if (signe === separateur) {
      ligne.push(valeur.trim());
      valeur = "";
    } else if (signe === "\n") {
      ligne.push(valeur.trim());
      lignes.push(ligne);
      ligne = [];
      valeur = "";
    } else if (signe !== "\r") {
      valeur += signe;
    }
  }
  ligne.push(valeur.trim());
  lignes.push(ligne);
  return lignes.filter((cases) => cases.some((contenu) => contenu !== ""));
}

/** Associe chaque information à sa colonne. null si la première ligne n'est pas une ligne d'en-têtes. */
function trouverColonnes(entetes) {
  const noms = entetes.map(normaliser);
  const colonnes = {};
  for (const [information, possibles] of Object.entries(COLONNES)) {
    colonnes[information] = -1;
    for (const possible of possibles) {
      const place = noms.indexOf(possible);
      if (place >= 0) {
        colonnes[information] = place;
        break;
      }
    }
  }
  return colonnes.titre >= 0 && colonnes.artiste >= 0 ? colonnes : null;
}

/** « 3:45 », « 225 » ou « 225000 » (millisecondes) donnent 225 secondes. */
export function lireDuree(texte) {
  const propre = String(texte || "").trim();
  if (/^\d+(:\d{1,2}){1,2}$/.test(propre)) {
    let total = 0;
    for (const morceau of propre.split(":")) {
      total = total * 60 + Number(morceau);
    }
    return total;
  }
  const nombre = Number(propre.replace(",", "."));
  if (!Number.isFinite(nombre) || nombre <= 0) {
    return 0;
  }
  return Math.round(nombre > 10000 ? nombre / 1000 : nombre);
}

function lireTableau(lignes, colonnes) {
  const titres = [];
  const ignorees = [];
  for (const cases of lignes) {
    const prendre = (information) => (colonnes[information] >= 0 ? cases[colonnes[information]] || "" : "");
    const titre = prendre("titre");
    const artiste = prendre("artiste").replace(/\s*;\s*/g, ", ");
    if (titre === "") {
      ignorees.push(cases.join(" "));
      continue;
    }
    titres.push({ t: titre, a: artiste, al: prendre("album"), d: lireDuree(prendre("duree")), liste: prendre("liste") });
  }
  return { titres, ignorees };
}

function lireLignes(texte, titreDAbord) {
  const titres = [];
  const ignorees = [];
  for (const brute of texte.split(/\r?\n/)) {
    const ligne = brute.replace(/^\s*\d+[.)]\s+/, "").trim(); // « 12. Artiste - Titre »
    if (ligne === "") {
      continue;
    }
    const morceaux = ligne.match(/^(.+?)(?:\s+[-–—]\s+|\t+)(.+)$/);
    if (!morceaux) {
      ignorees.push(ligne);
      continue;
    }
    const [gauche, droite] = [morceaux[1].trim(), morceaux[2].trim()];
    titres.push({ t: titreDAbord ? gauche : droite, a: titreDAbord ? droite : gauche, al: "", d: 0, liste: "" });
  }
  return { titres, ignorees };
}

/**
 * Lit un texte collé ou le contenu d'un fichier.
 * Renvoie { titres: [{ t, a, al, d, liste }], ignorees: [lignes non comprises], tableau: vrai pour un CSV }.
 */
export function lireListe(texte, { titreDAbord = false } = {}) {
  const propre = String(texte || "").replace(/^\uFEFF/, "");
  const premiere = propre.split(/\r?\n/, 1)[0];
  for (const separateur of [",", ";", "\t"]) {
    if (premiere.includes(separateur)) {
      const lignes = decouperCsv(propre, separateur);
      const colonnes = trouverColonnes(lignes[0]);
      if (colonnes) {
        return { ...lireTableau(lignes.slice(1), colonnes), tableau: true };
      }
    }
  }
  return { ...lireLignes(propre, titreDAbord), tableau: false };
}
