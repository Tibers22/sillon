// Lire le titre, l'artiste, l'album et la pochette écrits dans un fichier audio.
// Formats : MP3 (ID3), M4A/AAC (MP4), FLAC, OGG/Opus, WAV et AIFF.
//
// Un fichier peut être abîmé ou mal écrit : chaque lecture vérifie qu'elle reste dans
// le fichier, et une erreur renvoie simplement « pas d'information ».

const LATIN = new TextDecoder("windows-1252");
const UTF8 = new TextDecoder("utf-8");
const UTF16LE = new TextDecoder("utf-16le");
const UTF16BE = new TextDecoder("utf-16be");
const POCHETTE_MAX = 6000000;

function texteBrut(octets, debut, longueur) {
  let resultat = "";
  const fin = Math.min(octets.length, debut + longueur);
  for (let i = debut; i < fin; i++) {
    resultat += String.fromCharCode(octets[i]);
  }
  return resultat;
}

function entier32(octets, position) {
  return ((octets[position] << 24) | (octets[position + 1] << 16) | (octets[position + 2] << 8) | octets[position + 3]) >>> 0;
}

function entier32Inverse(octets, position) {
  return ((octets[position + 3] << 24) | (octets[position + 2] << 16) | (octets[position + 1] << 8) | octets[position]) >>> 0;
}

/** Entier ID3 « synchsafe » : 7 bits utiles par octet. */
function entierId3(octets, position) {
  return (octets[position] << 21) | (octets[position + 1] << 14) | (octets[position + 2] << 7) | octets[position + 3];
}

function nettoyer(texte) {
  // Plusieurs valeurs peuvent être séparées par un caractère nul : on garde les non vides.
  const morceaux = [];
  for (const morceau of texte.replace(/\uFEFF/g, "").split("\0")) {
    if (morceau.trim() !== "") {
      morceaux.push(morceau.trim());
    }
  }
  return morceaux.join(", ");
}

/* ---------- ID3 (MP3, WAV, AIFF) ---------- */

function decoderTexteId3(octets) {
  if (octets.length < 2) {
    return "";
  }
  const codage = octets[0];
  const contenu = octets.subarray(1);
  if (codage === 1) {
    const grosBoutien = contenu[0] === 0xfe && contenu[1] === 0xff;
    return nettoyer(grosBoutien ? UTF16BE.decode(contenu) : UTF16LE.decode(contenu));
  }
  if (codage === 2) {
    return nettoyer(UTF16BE.decode(contenu));
  }
  if (codage === 3) {
    return nettoyer(UTF8.decode(contenu));
  }
  return nettoyer(LATIN.decode(contenu));
}

function decoderPochetteId3(octets, version) {
  const codage = octets[0];
  let position = 1;
  let type = "image/jpeg";
  if (version === 2) {
    const format = texteBrut(octets, 1, 3).toUpperCase();
    type = format === "PNG" ? "image/png" : "image/jpeg";
    position = 4;
  } else {
    let fin = position;
    while (fin < octets.length && octets[fin] !== 0) {
      fin++;
    }
    const lu = texteBrut(octets, position, fin - position).toLowerCase();
    type = lu.includes("png") ? "image/png" : "image/jpeg";
    position = fin + 1;
  }
  position += 1; // type de l'image (face, dos…)
  if (codage === 1 || codage === 2) {
    while (position + 1 < octets.length && (octets[position] !== 0 || octets[position + 1] !== 0)) {
      position += 2;
    }
    position += 2;
  } else {
    while (position < octets.length && octets[position] !== 0) {
      position++;
    }
    position += 1;
  }
  const donnees = octets.slice(position);
  return donnees.length > 100 && donnees.length < POCHETTE_MAX ? { type, donnees } : null;
}

function retirerDesynchronisation(octets) {
  const resultat = new Uint8Array(octets.length);
  let longueur = 0;
  for (let i = 0; i < octets.length; i++) {
    resultat[longueur] = octets[i];
    longueur++;
    if (octets[i] === 0xff && octets[i + 1] === 0x00) {
      i++;
    }
  }
  return resultat.subarray(0, longueur);
}

function lireId3(octets, depart = 0) {
  if (texteBrut(octets, depart, 3) !== "ID3") {
    return null;
  }
  const version = octets[depart + 3];
  const drapeaux = octets[depart + 5];
  const taille = entierId3(octets, depart + 6);
  let zone = octets.subarray(depart + 10, Math.min(octets.length, depart + 10 + taille));
  if ((drapeaux & 0x80) !== 0 && version < 4) {
    zone = retirerDesynchronisation(zone);
  }
  let position = 0;
  if ((drapeaux & 0x40) !== 0 && version >= 3) {
    position = version === 4 ? entierId3(zone, 0) : entier32(zone, 0) + 4;
  }

  const noms = {
    TIT2: "titre", TT2: "titre", TPE1: "artiste", TP1: "artiste", TALB: "album", TAL: "album",
  };
  const resultat = {};
  const tailleNom = version === 2 ? 3 : 4;
  const tailleEntete = version === 2 ? 6 : 10;
  while (position + tailleEntete < zone.length) {
    const nom = texteBrut(zone, position, tailleNom);
    if (!/^[A-Z0-9]+$/.test(nom)) {
      break;
    }
    let longueur;
    if (version === 2) {
      longueur = (zone[position + 3] << 16) | (zone[position + 4] << 8) | zone[position + 5];
    } else if (version === 4) {
      longueur = entierId3(zone, position + 4);
    } else {
      longueur = entier32(zone, position + 4);
    }
    let contenu = zone.subarray(position + tailleEntete, position + tailleEntete + longueur);
    if (version === 4) {
      const options = zone[position + 9];
      if ((options & 0x01) !== 0) {
        contenu = contenu.subarray(4);
      }
      if ((options & 0x02) !== 0) {
        contenu = retirerDesynchronisation(contenu);
      }
    }
    if (noms[nom] && !resultat[noms[nom]]) {
      resultat[noms[nom]] = decoderTexteId3(contenu);
    }
    if ((nom === "APIC" || nom === "PIC") && !resultat.pochette && contenu.length > 10) {
      resultat.pochette = decoderPochetteId3(contenu, version);
    }
    position += tailleEntete + longueur;
    if (longueur <= 0) {
      break;
    }
  }
  return resultat;
}

/** Ancien format ID3v1 : 128 octets à la fin du fichier. */
function lireId3v1(octets) {
  const depart = octets.length - 128;
  if (depart < 0 || texteBrut(octets, depart, 3) !== "TAG") {
    return null;
  }
  return {
    titre: nettoyer(LATIN.decode(octets.subarray(depart + 3, depart + 33))),
    artiste: nettoyer(LATIN.decode(octets.subarray(depart + 33, depart + 63))),
    album: nettoyer(LATIN.decode(octets.subarray(depart + 63, depart + 93))),
  };
}

/* ---------- MP4 / M4A ---------- */

function lireMp4(octets) {
  const resultat = {};
  const noms = { "\u00a9nam": "titre", "\u00a9ART": "artiste", "\u00a9alb": "album" };

  function parcourir(debut, fin, profondeur) {
    let position = debut;
    while (position + 8 <= fin && profondeur < 8) {
      let taille = entier32(octets, position);
      const nom = texteBrut(octets, position + 4, 4);
      let entete = 8;
      if (taille === 1) {
        taille = entier32(octets, position + 8) * 4294967296 + entier32(octets, position + 12);
        entete = 16;
      }
      if (taille === 0) {
        taille = fin - position;
      }
      if (taille < entete || position + taille > fin) {
        return;
      }
      const contenu = position + entete;
      if (nom === "moov" || nom === "udta" || nom === "ilst") {
        parcourir(contenu, position + taille, profondeur + 1);
      } else if (nom === "meta") {
        // « meta » a 4 octets de version dans les fichiers M4A, mais pas dans certains fichiers QuickTime.
        const decalage = texteBrut(octets, contenu + 4, 4) === "hdlr" ? 0 : 4;
        parcourir(contenu + decalage, position + taille, profondeur + 1);
      } else if ((noms[nom] || nom === "covr") && texteBrut(octets, contenu + 4, 4) === "data") {
        const tailleDonnees = Math.min(entier32(octets, contenu), taille - entete);
        const type = entier32(octets, contenu + 8);
        const donnees = octets.subarray(contenu + 16, contenu + tailleDonnees);
        if (nom === "covr") {
          if (donnees.length > 100 && donnees.length < POCHETTE_MAX) {
            resultat.pochette = { type: type === 14 ? "image/png" : "image/jpeg", donnees: donnees.slice() };
          }
        } else {
          resultat[noms[nom]] = nettoyer(UTF8.decode(donnees));
        }
      }
      position += taille;
    }
  }
  parcourir(0, octets.length, 0);
  return resultat;
}

/* ---------- FLAC et OGG ---------- */

function lireCommentaires(octets, depart) {
  const resultat = {};
  let position = depart;
  const tailleLogiciel = entier32Inverse(octets, position);
  position += 4 + tailleLogiciel;
  const nombre = entier32Inverse(octets, position);
  position += 4;
  const noms = { TITLE: "titre", ARTIST: "artiste", ALBUM: "album" };
  for (let i = 0; i < nombre && position + 4 <= octets.length; i++) {
    const longueur = entier32Inverse(octets, position);
    position += 4;
    if (position + longueur > octets.length) {
      break;
    }
    const ligne = UTF8.decode(octets.subarray(position, position + longueur));
    position += longueur;
    const egal = ligne.indexOf("=");
    const cle = ligne.slice(0, egal).toUpperCase();
    const valeur = ligne.slice(egal + 1).trim();
    if (noms[cle] && valeur !== "") {
      const precedent = resultat[noms[cle]];
      resultat[noms[cle]] = precedent ? precedent + ", " + valeur : valeur;
    }
    if (cle === "METADATA_BLOCK_PICTURE" && !resultat.pochette) {
      const binaire = atob(valeur);
      const image = new Uint8Array(binaire.length);
      for (let j = 0; j < binaire.length; j++) {
        image[j] = binaire.charCodeAt(j);
      }
      resultat.pochette = lireImageFlac(image, 0);
    }
  }
  return resultat;
}

function lireImageFlac(octets, depart) {
  let position = depart + 4;
  const tailleType = entier32(octets, position);
  const type = texteBrut(octets, position + 4, Math.min(tailleType, 40));
  position += 4 + tailleType;
  const tailleDescription = entier32(octets, position);
  position += 4 + tailleDescription + 16;
  const taille = entier32(octets, position);
  position += 4;
  if (taille < 100 || taille > POCHETTE_MAX || position + taille > octets.length) {
    return null;
  }
  return { type: type.includes("png") ? "image/png" : "image/jpeg", donnees: octets.slice(position, position + taille) };
}

function lireFlac(octets) {
  let position = 4;
  let resultat = {};
  let pochette = null;
  let dernier = false;
  while (!dernier && position + 4 < octets.length) {
    dernier = (octets[position] & 0x80) !== 0;
    const type = octets[position] & 0x7f;
    const longueur = (octets[position + 1] << 16) | (octets[position + 2] << 8) | octets[position + 3];
    const contenu = position + 4;
    if (type === 4) {
      resultat = lireCommentaires(octets.subarray(contenu, contenu + longueur), 0);
    }
    if (type === 6 && !pochette) {
      pochette = lireImageFlac(octets, contenu);
    }
    position = contenu + longueur;
  }
  if (pochette) {
    resultat.pochette = pochette;
  }
  return resultat;
}

/** Dans un fichier OGG, les informations sont dans le deuxième paquet, découpé en segments. */
function lireOgg(octets) {
  let position = 0;
  let numeroPaquet = 0;
  let morceaux = [];
  let total = 0;
  while (position + 27 < octets.length && texteBrut(octets, position, 4) === "OggS") {
    const nombreSegments = octets[position + 26];
    const table = position + 27;
    let donnees = table + nombreSegments;
    for (let i = 0; i < nombreSegments; i++) {
      const taille = octets[table + i];
      if (numeroPaquet === 1) {
        morceaux.push(octets.subarray(donnees, donnees + taille));
        total += taille;
      }
      donnees += taille;
      if (taille < 255) {
        if (numeroPaquet === 1) {
          const paquet = new Uint8Array(total);
          let ecrit = 0;
          for (const morceau of morceaux) {
            paquet.set(morceau, ecrit);
            ecrit += morceau.length;
          }
          if (texteBrut(paquet, 0, 8) === "OpusTags") {
            return lireCommentaires(paquet, 8);
          }
          if (texteBrut(paquet, 1, 6) === "vorbis") {
            return lireCommentaires(paquet, 7);
          }
          return {};
        }
        numeroPaquet++;
        morceaux = [];
        total = 0;
      }
    }
    position = donnees;
  }
  return {};
}

/* ---------- WAV et AIFF ---------- */

function lireBlocs(octets, petitBoutien) {
  let position = 12;
  let resultat = {};
  while (position + 8 <= octets.length) {
    const nom = texteBrut(octets, position, 4);
    const taille = petitBoutien ? entier32Inverse(octets, position + 4) : entier32(octets, position + 4);
    const contenu = position + 8;
    if (nom.toUpperCase().trim() === "ID3") {
      return lireId3(octets, contenu) || resultat;
    }
    if (nom === "LIST" && texteBrut(octets, contenu, 4) === "INFO") {
      const noms = { INAM: "titre", IART: "artiste", IPRD: "album" };
      let sousPosition = contenu + 4;
      while (sousPosition + 8 <= Math.min(octets.length, contenu + taille)) {
        const sousNom = texteBrut(octets, sousPosition, 4);
        const sousTaille = entier32Inverse(octets, sousPosition + 4);
        if (noms[sousNom]) {
          resultat[noms[sousNom]] = nettoyer(UTF8.decode(octets.subarray(sousPosition + 8, sousPosition + 8 + sousTaille)));
        }
        sousPosition += 8 + sousTaille + (sousTaille % 2);
      }
    }
    position = contenu + taille + (taille % 2);
  }
  return resultat;
}

/** Point d'entrée : reçoit le contenu du fichier et renvoie { titre, artiste, album, pochette }. */
export function lireEtiquettes(tampon) {
  const octets = new Uint8Array(tampon);
  try {
    const debut = texteBrut(octets, 0, 4);
    if (debut.startsWith("ID3")) {
      return lireId3(octets) || {};
    }
    if (debut === "fLaC") {
      return lireFlac(octets);
    }
    if (debut === "OggS") {
      return lireOgg(octets);
    }
    if (debut === "RIFF") {
      return lireBlocs(octets, true);
    }
    if (debut === "FORM") {
      return lireBlocs(octets, false);
    }
    if (texteBrut(octets, 4, 4) === "ftyp") {
      return lireMp4(octets);
    }
    return lireId3v1(octets) || {};
  } catch (erreur) {
    console.warn("Informations illisibles dans ce fichier audio", erreur);
    return {};
  }
}

/** « 01 - Ora - La comète.mp3 » donne { titre: "La comète", artiste: "Ora" }. */
export function devinerDepuisNom(nomFichier) {
  let nom = String(nomFichier).replace(/\.[a-z0-9]{2,5}$/i, "").replaceAll("_", " ").trim();
  nom = nom.replace(/^\d{1,3}\s*[-.)]\s*/, "");
  const decoupe = nom.match(/^(.+?)\s+-\s+(.+)$/);
  if (decoupe) {
    return { titre: decoupe[2].trim(), artiste: decoupe[1].trim() };
  }
  return { titre: nom, artiste: "" };
}
