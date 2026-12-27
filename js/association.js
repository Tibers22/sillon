// Trouver, parmi des vidéos YouTube, celle qui correspond à un titre de la bibliothèque.
//
// Le principe (comparer le titre, l'artiste et la durée, puis écarter les remix, lives
// et karaokés) vient de projets libres comme spotDL. Ici il sert seulement à choisir
// quelle vidéo ouvrir dans le lecteur YouTube officiel.
//
// Règle la plus importante : les mots du titre doivent être là. Deux morceaux du même
// artiste ont souvent la même durée, donc l'artiste et la durée ne prouvent rien seuls.

import { normaliser, compacter, listeArtistes, nomsDeGroupes, sansInvites } from "./outils.js";

/** Au-dessus : la vidéo est la bonne. Entre les deux : elle est jouée mais marquée « à vérifier ». */
export const SEUIL_SUR = 0.72;
export const SEUIL_POSSIBLE = 0.5;

function ensemble(texte) {
  return new Set(texte.split(" "));
}

/** Mots qui signalent une autre version : ils doivent être dans les deux titres, ou dans aucun. */
const MOTS_AUTRE_VERSION = ensemble("remix live reprise acoustic acoustique");

/** Même chose, mais ces versions-là ne remplacent jamais le titre voulu. */
const MOTS_EXCLUS = ensemble("cover karaoke instrumental instru slowed reverb sped speed nightcore 8d acapella mashup remake chipmunk");

/** Même chose, mais sans importance si la durée est la même : « Radio Edit » est souvent la version normale. */
const MOTS_AUTRE_MONTAGE = ensemble("edit extended mix");

/** Mots suspects seulement s'ils apparaissent dans la vidéo sans être dans le titre voulu. */
const MOTS_SUSPECTS = ensemble("concert tour arena zenith olympia bercy festival velodrome symphonique skyrock reaction reagit analyse ecoute teaser extrait parodie bassboosted boosted tutorial tutoriel tuto piano guitar guitare drill interview making snippet type beat tiktok trend shorts exclu ia ai");

/** Mots sans importance dans un titre de vidéo. */
const MOTS_NEUTRES = ensemble("clip officiel officielle official video audio music musique hd hq uhd prod by feat ft featuring lyrics lyric paroles visualizer visualiser visualizeur explicit version originale original album single ep x with full new nouveau nouvelle remastered remasterise bonus track gratuit titre son sons");

/** Petits mots très fréquents : les partager ne prouve pas que deux titres sont les mêmes. */
const MOTS_FAIBLES = ensemble("a au aux avec c ce ces cette d dans de des du elle en es est et il ils j je l la le les leur lui m ma me mes moi mon n ne nous on ou par pas plus pour qu que qui s sa sans se ses si son sur t ta te tes toi ton tu un une vos votre vous y the of to in at my you your i it is and for el los las una mi pt part partie vol volume");

/** « Impro 5min #5 [4K] » donne impro, 5, min, 5. */
function mots(texte) {
  let propre = normaliser(String(texte).replace(/\b(4k|8k|1080p?|720p)\b/gi, " "));
  propre = propre.replace(/(\d)(?=\p{L})(?!d\b)/gu, "$1 ").replace(/(\p{L})(?=\d)/gu, "$1 ");
  return propre === "" ? [] : propre.split(" ");
}

function estUneAnnee(mot) {
  return /^(19|20)\d\d$/.test(mot);
}

function sansParentheses(texte) {
  return String(texte).replace(/[([][^)\]]*[)\]]/g, " ").replace(/\s+/g, " ").trim();
}

/** Vrai si les deux mots sont égaux, au pluriel ou au féminin près (« étoile » et « étoiles »). */
function presqueEgaux(a, b) {
  if (a === b) {
    return true;
  }
  const court = a.length < b.length ? a : b;
  const long = a.length < b.length ? b : a;
  return (court.length >= 4 && (long === court + "s" || long === court + "x")) || (court.length >= 5 && long === court + "e");
}

function contient(liste, mot) {
  return liste.some((autre) => presqueEgaux(autre, mot));
}

/** Vrai si des mots qui se suivent forment le texte voulu : « tas tout range » pour « t as tout range ». */
function contientSuite(liste, voulu) {
  for (let depart = 0; depart < liste.length; depart++) {
    let suite = "";
    for (let i = depart; i < liste.length && suite.length < voulu.length; i++) {
      suite += liste[i];
      if (suite === voulu) {
        return true;
      }
    }
  }
  return false;
}

/** Part des mots voulus qui sont présents. Les petits mots comptent peu. */
function couverture(voulus, presents) {
  if (contientSuite(presents, voulus.join(""))) {
    return 1;
  }
  const tousFaibles = voulus.every((mot) => MOTS_FAIBLES.has(mot));
  let total = 0;
  let trouves = 0;
  for (const mot of voulus) {
    const poids = MOTS_FAIBLES.has(mot) && !tousFaibles ? 0.15 : 1;
    total += poids;
    if (contient(presents, mot)) {
      trouves += poids;
    }
  }
  return trouves / total;
}

/** Les façons de lire un titre de vidéo : entier, sans les invités, sans parenthèses, ou jusqu'au premier « // » ou « | ». */
function lectures(titreVideo) {
  const entier = String(titreVideo);
  // « Corsaire feat Nina Holm - Grand Large » : les invités s'arrêtent au tiret.
  const sansFeat = sansInvites(entier.replace(/\s(?:feat|ft|featuring)\b\.?\s.*?(?=\s[-–—]\s)/i, " "));
  const court = sansParentheses(sansFeat);
  const resultat = new Set([entier, sansFeat, court]);
  for (const separateur of ["//", "|"]) {
    resultat.add(court.split(separateur)[0]);
    resultat.add(court.split(separateur).slice(0, 2).join(" "));
  }
  resultat.delete("");
  return [...resultat];
}

function nombresDe(listeMots) {
  return listeMots.filter((mot) => /^\d+$/.test(mot) && !estUneAnnee(mot)).map((mot) => String(Number(mot)));
}

/** Vrai si tous les nombres voulus sont là, autant de fois : « 5 min #5 » n'est pas « 5 min #8 ». */
function nombresPresents(voulus, presents) {
  const reste = [...presents];
  for (const nombre of voulus) {
    const place = reste.indexOf(nombre);
    if (place === -1) {
      return false;
    }
    reste.splice(place, 1);
  }
  return true;
}

/**
 * Compare les mots des deux titres.
 * « presence » : part du titre principal retrouvée. « enTrop » : mots inattendus dans la vidéo.
 * « note » : la présence, baissée par les mots en trop.
 */
function comparerTitres(titre, video, surTopic) {
  const voulu = sansInvites(titre.t);
  const principal = mots(sansParentheses(voulu)).length > 0 ? sansParentheses(voulu) : voulu;
  const motsPrincipaux = mots(principal);
  const motsVoulus = mots(voulu);
  if (motsVoulus.length === 0) {
    const pareil = String(video.titre).includes(voulu) ? 1 : 0;
    return { presence: pareil, note: pareil, enTrop: 0 };
  }
  const nombresVoulus = nombresDe(motsVoulus);
  const attendus = [...motsVoulus, ...mots(titre.a)];
  if (!surTopic) {
    attendus.push(...mots(video.chaine));
  }
  const importants = Math.max(1, motsVoulus.filter((mot) => !MOTS_FAIBLES.has(mot)).length);
  const ordreCompte = motsPrincipaux.length >= 2 && motsPrincipaux.filter((mot) => !MOTS_FAIBLES.has(mot)).length <= 1;

  let meilleur = { presence: 0, note: 0, enTrop: 0 };
  for (const lecture of lectures(video.titre)) {
    const presents = mots(lecture);
    if (!nombresPresents(nombresVoulus, nombresDe(presents))) {
      continue;
    }
    let presence = couverture(motsPrincipaux, presents);
    if (ordreCompte && !contientSuite(presents, motsPrincipaux.join(""))) {
      presence = Math.min(presence, 0.8); // « On part où » n'est pas « Où on part »
    }
    let enTrop = 0;
    for (const mot of presents) {
      if (!MOTS_NEUTRES.has(mot) && !estUneAnnee(mot) && !contient(attendus, mot)) {
        enTrop += MOTS_FAIBLES.has(mot) ? 0.15 : 1;
      }
    }
    let note = presence / (1 + 0.5 * enTrop / importants);
    if (motsVoulus.length > motsPrincipaux.length) {
      note = 0.88 * note + 0.12 * couverture(motsVoulus, mots(video.titre));
    }
    if (note > meilleur.note) {
      meilleur = { presence, note, enTrop };
    }
  }
  return meilleur;
}

/** 1 si la chaîne est celle de l'artiste, 0,6 s'il est seulement cité, moins sinon. */
function noteArtiste(artiste, video) {
  const cherche = compacter(artiste);
  if (cherche === "") {
    return 0;
  }
  const chaine = compacter(video.chaine);
  const chaineNue = chaine.replace(/(topic|vevo|officiel|officielle|official|music|musique|tv|channel|chaine)+$/, "");
  if (chaineNue === cherche || (/vevo$/.test(chaine) && cherche.length >= 4 && chaineNue.includes(cherche))) {
    return 1;
  }
  const motsArtiste = mots(artiste);
  const motsVideo = [...mots(video.chaine), ...mots(video.titre)];
  if (contientSuite(motsVideo, motsArtiste.join("")) || (cherche.length >= 5 && (chaine + "|" + compacter(video.titre)).includes(cherche))) {
    return 0.6;
  }
  let trouves = 0;
  for (const mot of motsArtiste) {
    if (motsVideo.includes(mot)) {
      trouves++;
    }
  }
  return trouves === motsArtiste.length ? 0.6 : 0.3 * (trouves / motsArtiste.length);
}

/** « note » : le meilleur des artistes du titre. « principal » : l'artiste cité en premier est là. */
function comparerArtistes(titre, video) {
  const groupes = nomsDeGroupes(titre.a);
  let note = 0;
  let principal = false;
  for (const nom of new Set([...groupes, ...listeArtistes(titre.a)])) {
    const trouve = noteArtiste(nom, video);
    const estPremier = nom === groupes[0];
    note = Math.max(note, (estPremier ? 1 : 0.85) * trouve);
    if (estPremier && trouve >= 0.5) {
      principal = true;
    }
  }
  return { note, principal };
}

function noteDuree(voulue, trouvee, { surTopic, chaineOfficielle }) {
  if (!voulue || !trouvee) {
    return 0.5;
  }
  const ecart = Math.abs(voulue - trouvee);
  if (ecart <= 4) {
    return 1;
  }
  // Une version audio officielle a la même durée à la seconde près. Un clip a souvent une introduction,
  // mais une vidéo plus courte que le titre est en général coupée ou accélérée.
  let tolerance = chaineOfficielle ? 90 : 45;
  if (surTopic) {
    tolerance = 15;
  } else if (trouvee < voulue) {
    tolerance = chaineOfficielle ? 15 : 6;
  }
  return Math.exp(-(ecart - 4) / tolerance);
}

/** Note entre 0 et 1 : plus elle est haute, plus la vidéo ressemble au titre voulu. */
export function noter(titre, video) {
  const surTopic = / - Topic$/.test(video.chaine);
  const { presence, enTrop, note: titreRessemble } = comparerTitres(titre, video, surTopic);
  const { note: artiste, principal: artistePrincipalPresent } = comparerArtistes(titre, video);
  const ecart = titre.d && video.duree ? Math.abs(titre.d - video.duree) : null;

  const chaineOfficielle = !surTopic && artiste >= 0.85;
  let note = 0.45 * titreRessemble + 0.25 * artiste + 0.3 * noteDuree(titre.d, video.duree, { surTopic, chaineOfficielle });
  if (surTopic) {
    note += 0.05;
  }

  const motsVoulus = mots(titre.t + " " + titre.a);
  const motsVideo = mots(video.titre + (surTopic ? "" : " " + video.chaine));
  let penalite = 0;
  for (const mot of MOTS_AUTRE_VERSION) {
    if (motsVideo.includes(mot) !== motsVoulus.includes(mot)) {
      penalite += 0.3;
    }
  }
  if (ecart === null || ecart > 5) {
    for (const mot of MOTS_AUTRE_MONTAGE) {
      if (motsVideo.includes(mot) !== motsVoulus.includes(mot)) {
        penalite += 0.15;
      }
    }
  }
  for (const mot of MOTS_SUSPECTS) {
    if (motsVideo.includes(mot) && !motsVoulus.includes(mot)) {
      penalite += 0.2;
    }
  }
  note -= Math.min(0.6, penalite);

  // Plafonds : une bonne durée et le bon artiste ne rattrapent pas un titre différent.
  let plafond = 1;
  for (const mot of MOTS_EXCLUS) {
    if (motsVideo.includes(mot) !== motsVoulus.includes(mot)) {
      plafond = 0.4;
    }
  }
  if (presence < 0.6) {
    plafond = 0.3;
  } else if (presence < 0.9) {
    plafond = Math.min(plafond, ecart !== null && ecart <= 10 ? 0.7 : 0.4);
  }
  // Sur une chaîne « Topic », le titre est écrit tel quel : un mot en trop désigne un autre morceau.
  if (surTopic && (presence < 0.9 || enTrop >= 1) && (ecart === null || ecart > 3)) {
    plafond = Math.min(plafond, 0.4);
  }
  if (surTopic && ecart !== null && ecart > 8) {
    plafond = Math.min(plafond, 0.7); // autre version, ou homonyme
  }
  if (artiste < 0.5) {
    plafond = Math.min(plafond, ecart !== null && ecart <= 3 && presence >= 0.9 ? 0.6 : 0.4);
  } else if (!artistePrincipalPresent && (ecart === null || ecart > 3)) {
    plafond = Math.min(plafond, 0.6); // seulement un invité : « La digue » de Fado n'est pas « La digue » d'Ora
  }
  if (titre.d && video.duree && (video.duree < 0.65 * titre.d || video.duree > 1.7 * titre.d + 20)) {
    plafond = Math.min(plafond, 0.3); // extrait court, boucle ou version longue
  }
  return Math.min(plafond, Math.max(0, note));
}

/** Classe les vidéos de la plus ressemblante à la moins ressemblante. */
export function classer(titre, videos) {
  const notees = [];
  for (const video of videos) {
    notees.push({ ...video, note: noter(titre, video) });
  }
  notees.sort((a, b) => b.note - a.note);
  return notees;
}

/** Choisit la meilleure vidéo, ou null si aucune ne ressemble assez au titre. */
export function meilleure(titre, videos, refusees = []) {
  for (const video of classer(titre, videos)) {
    if (!refusees.includes(video.id) && video.note >= SEUIL_POSSIBLE) {
      return { video, sure: video.note >= SEUIL_SUR };
    }
  }
  return null;
}

/**
 * Déduit le titre et l'artiste d'une vidéo.
 * « Ora - La comète // Clip officiel // 2019 » donne { t: "La comète", a: "Ora" }.
 */
export function titrePropre(titreVideo, chaine) {
  let artiste = String(chaine || "").replace(/ - Topic$/, "").replace(/VEVO$/, "").trim();
  let titre = String(titreVideo || "").trim();

  if (!/ - Topic$/.test(chaine)) {
    const decoupe = titre.match(/^(.{1,80}?)\s+[-–—]\s+(.+)$/);
    if (decoupe) {
      const gauche = decoupe[1].trim();
      const droite = decoupe[2].trim();
      if (compacter(droite) === compacter(artiste)) {
        titre = gauche;
      } else {
        artiste = gauche;
        titre = droite;
      }
    }
  }

  const bruit = /clip|officiel|official|video|vidéo|audio|visuali[sz]er|lyrics?|paroles|\bhd\b|\b4k\b|explicit|prod\b/i;
  titre = titre.replace(/\s*\/\/.*$/, "");
  titre = titre.replace(/\s*[([]([^)\]]*)[)\]]/g, function (tout, contenu) {
    return bruit.test(contenu) ? "" : tout;
  });
  titre = titre.replace(/\s*[|].*$/, "").trim();
  titre = titre.replace(/^["«“]\s*(.*?)\s*["»”]$/, "$1").trim();
  return { t: titre || String(titreVideo || "").trim(), a: artiste };
}
