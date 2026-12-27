// Petites fonctions utilisées dans toute l'app.

/** « L'Été (Remix) » devient « l ete remix ». Sert à comparer et à chercher. */
export function normaliser(texte) {
  let resultat = String(texte || "").toLowerCase();
  resultat = resultat.replaceAll("œ", "oe").replaceAll("æ", "ae").replaceAll("ß", "ss");
  resultat = resultat.normalize("NFD").replace(/\p{Diacritic}/gu, "");
  resultat = resultat.replace(/[^\p{L}\p{N}]+/gu, " ");
  return resultat.trim();
}

/** Comme normaliser, mais sans aucun espace : « T'as tout » et « Tas tout » deviennent égaux. */
export function compacter(texte) {
  return normaliser(texte).replaceAll(" ", "");
}

/** Transforme un texte en identifiant court et toujours identique (fonction de hachage cyrb53). */
export function empreinteTexte(texte) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < texte.length; i++) {
    const code = texte.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const nombre = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return nombre.toString(36);
}

/** Enlève « (feat. X) », « [ft. X] » ou « feat. X » d'un titre. */
export function sansInvites(titre) {
  let resultat = String(titre || "");
  resultat = resultat.replace(/[([]\s*(?:feat|ft|featuring|avec)\b\.?[^)\]]*[)\]]/gi, " ");
  resultat = resultat.replace(/\s(?:feat|ft|featuring)\b\.?\s.*$/i, " ");
  return resultat.replace(/\s+/g, " ").trim();
}

/** Découpe « RDM, TLS feat. Ora » en ["RDM", "TLS", "Ora"]. */
export function listeArtistes(texte) {
  const morceaux = String(texte || "").split(/\s*[,;]\s*|\s+(?:feat|ft|featuring)\b\.?\s+|\s+&\s+|\s+x\s+|\s+\/\s+/i);
  const artistes = [];
  for (const morceau of morceaux) {
    const propre = morceau.trim();
    if (propre !== "") {
      artistes.push(propre);
    }
  }
  return artistes;
}

/** Comme listeArtistes, mais garde entiers les noms avec « & » : « Basile & Lou » est un seul groupe. */
export function nomsDeGroupes(texte) {
  const morceaux = String(texte || "").split(/\s*[,;]\s*|\s+(?:feat|ft|featuring)\b\.?\s+/i);
  return morceaux.map((morceau) => morceau.trim()).filter((morceau) => morceau !== "");
}

export function artistePrincipal(texte) {
  const artistes = listeArtistes(texte);
  return artistes.length > 0 ? artistes[0] : "";
}

/**
 * Identifiant d'un titre, calculé avec l'artiste principal et le titre.
 * Le même morceau a donc le même identifiant sur le Mac et sur l'iPhone,
 * qu'il vienne d'une liste importée ou d'un fichier audio.
 */
export function identifiantTitre(artiste, titre) {
  const cleArtiste = normaliser(artistePrincipal(artiste)) || String(artiste || "").trim();
  const cleTitre = normaliser(sansInvites(titre)) || String(titre || "").trim();
  return "t" + empreinteTexte(cleArtiste + "|" + cleTitre);
}

/** 202 devient « 3:22 ». */
export function formaterDuree(secondes) {
  if (!Number.isFinite(secondes) || secondes <= 0) {
    return "";
  }
  const total = Math.round(secondes);
  const heures = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const reste = String(total % 60).padStart(2, "0");
  if (heures > 0) {
    return heures + ":" + String(minutes).padStart(2, "0") + ":" + reste;
  }
  return minutes + ":" + reste;
}

/** Position dans un titre : affiche « 0:00 » au début. */
export function formaterPosition(secondes) {
  return formaterDuree(secondes) || "0:00";
}

/** 182160 devient « 50 h 36 min ». */
export function formaterDureeLongue(secondes) {
  const minutesTotales = Math.round(secondes / 60);
  const heures = Math.floor(minutesTotales / 60);
  const minutes = minutesTotales % 60;
  if (heures === 0) {
    return minutes + " min";
  }
  if (minutes === 0) {
    return heures + " h";
  }
  return heures + " h " + String(minutes).padStart(2, "0") + " min";
}

export function formaterTaille(octets) {
  if (!Number.isFinite(octets) || octets <= 0) {
    return "0 Mo";
  }
  const mega = octets / 1000000;
  if (mega >= 1000) {
    return (mega / 1000).toFixed(1).replace(".", ",") + " Go";
  }
  if (mega >= 10) {
    return Math.round(mega) + " Mo";
  }
  return mega.toFixed(1).replace(".", ",") + " Mo";
}

/** « de Lune », « d'Ora ». */
export function avecDe(nom) {
  return (/^[aeiouyh]/i.test(normaliser(nom)) ? "d'" : "de ") + nom;
}

/** pluriel(1, "titre") donne « 1 titre », pluriel(959, "titre") donne « 959 titres ». */
export function pluriel(nombre, mot, motPluriel) {
  const texteNombre = nombre.toLocaleString("fr-FR");
  if (nombre < 2) {
    return texteNombre + " " + mot;
  }
  return texteNombre + " " + (motPluriel || mot + "s");
}

/** « 9 h », « 14 h 05 ». */
export function formaterHeure(date) {
  const minutes = date.getMinutes();
  return date.getHours() + " h" + (minutes > 0 ? " " + String(minutes).padStart(2, "0") : "");
}

export function formaterDate(horodatage) {
  if (!horodatage) {
    return "";
  }
  return new Date(horodatage).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** Attend que les appels se calment avant d'exécuter la fonction. */
export function temporiser(fonction, delai) {
  let minuteur = null;
  return function (...parametres) {
    clearTimeout(minuteur);
    minuteur = setTimeout(function () {
      fonction(...parametres);
    }, delai);
  };
}

/** Exécute la fonction au plus une fois par période, même si les appels ne s'arrêtent jamais. */
export function espacer(fonction, delai) {
  let minuteur = null;
  return function () {
    if (minuteur === null) {
      minuteur = setTimeout(function () {
        minuteur = null;
        fonction();
      }, delai);
    }
  };
}

/** Remplace &amp; &quot; &#39; etc. par les vrais caractères (l'API YouTube les renvoie codés). */
export function decoderEntites(texte) {
  const connues = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return String(texte || "").replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, function (tout, code) {
    if (code[0] === "#") {
      const hexadecimal = code[1] === "x" || code[1] === "X";
      const valeur = hexadecimal ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      const valide = Number.isFinite(valeur) && valeur > 0 && valeur <= 0x10ffff;
      return valide ? String.fromCodePoint(valeur) : tout;
    }
    return connues[code.toLowerCase()] || tout;
  });
}
