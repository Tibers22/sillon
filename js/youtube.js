// Recherche dans YouTube avec son API officielle (YouTube Data API v3).
//
// Quota gratuit de Google : 100 recherches par jour, et 10 000 unités par jour pour le
// reste (lire une playlist ou les détails de 50 vidéos coûte 1 unité). L'app garde donc
// les résultats quelques jours et ne lance une recherche que sur demande.

import { lire, ecrire } from "./base.js";
import * as bibliotheque from "./bibliotheque.js";
import { decoderEntites, formaterHeure, normaliser } from "./outils.js";

const API = "https://www.googleapis.com/youtube/v3/";
export const RECHERCHES_PAR_JOUR = 100;
const UNITES_PAR_JOUR = 10000;
const EN_PARALLELE = 6;
const DUREE_CACHE = 7 * 24 * 3600 * 1000;
const TAILLE_CACHE = 150;

export class ErreurYoutube extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function clePresente() {
  return Boolean(bibliotheque.reglage("cleYoutube"));
}

export function recherchesRestantes() {
  return Math.max(0, RECHERCHES_PAR_JOUR - bibliotheque.recherchesDuJour());
}

/** Heure locale à laquelle le quota repart à zéro (minuit en Californie, soit 9 h à Paris). */
export function heureDuRetour(maintenant = new Date()) {
  const morceaux = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Los_Angeles", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(maintenant).split(":");
  const minutesEcoulees = Number(morceaux[0]) * 60 + Number(morceaux[1]);
  const retour = new Date(maintenant.getTime() + (1440 - minutesEcoulees) * 60000);
  return formaterHeure(retour);
}

export function messageQuota() {
  return "Les " + RECHERCHES_PAR_JOUR + " recherches YouTube du jour sont utilisées. Elles reviennent à " + heureDuRetour() + ".";
}

/* ---------- Unités : le reste du quota, compté sur cet appareil ---------- */

let unites = null;

async function chargerUnites() {
  const jour = bibliotheque.jourYoutube();
  if (unites === null) {
    unites = (await lire("etat", "unites")) || { jour, n: 0 };
  }
  if (unites.jour !== jour) {
    unites = { jour, n: 0 };
  }
}

async function compterUnite() {
  await chargerUnites();
  unites.n++;
  if (unites.n % 10 === 0) {
    ecrire("etat", "unites", unites).catch(() => {});
  }
}

/** Unités encore disponibles aujourd'hui, pour ne pas lancer un gros lot qui n'irait pas au bout. */
export async function unitesRestantes() {
  await chargerUnites();
  return Math.max(0, UNITES_PAR_JOUR - unites.n);
}

/** Fait le même travail sur chaque élément, six à la fois, et garde l'ordre des résultats. */
export async function enParallele(elements, travail) {
  const resultats = new Array(elements.length);
  let prochain = 0;
  async function ouvrier() {
    while (prochain < elements.length) {
      const place = prochain;
      prochain++;
      resultats[place] = await travail(elements[place]);
    }
  }
  const ouvriers = [];
  for (let i = 0; i < Math.min(EN_PARALLELE, elements.length); i++) {
    ouvriers.push(ouvrier());
  }
  await Promise.all(ouvriers);
  return resultats;
}

async function appeler(ressource, parametres, cle = bibliotheque.reglage("cleYoutube")) {
  if (!cle) {
    throw new ErreurYoutube("cle-absente", "Ajoute ta clé YouTube dans les réglages pour chercher de la musique.");
  }
  const adresse = new URL(API + ressource);
  for (const [nom, valeur] of Object.entries(parametres)) {
    if (valeur !== undefined && valeur !== "") {
      adresse.searchParams.set(nom, valeur);
    }
  }
  adresse.searchParams.set("key", cle);

  if (ressource !== "search") {
    await compterUnite();
  }
  let reponse;
  try {
    reponse = await fetch(adresse, { referrerPolicy: "strict-origin-when-cross-origin" });
  } catch {
    throw new ErreurYoutube("reseau", "YouTube est injoignable. Vérifie ta connexion.");
  }
  if (reponse.ok) {
    return reponse.json();
  }

  const detail = await reponse.json().catch(() => ({}));
  const raisons = JSON.stringify(detail.error || {});
  if (/quotaExceeded|dailyLimitExceeded|rateLimitExceeded|RESOURCE_EXHAUSTED/.test(raisons)) {
    if (ressource === "search") {
      bibliotheque.marquerQuotaEpuise(RECHERCHES_PAR_JOUR);
      throw new ErreurYoutube("quota", messageQuota());
    }
    throw new ErreurYoutube("quota", "Le quota gratuit de YouTube est atteint pour aujourd'hui. Il revient à " + heureDuRetour() + ".");
  }
  if (/API_KEY_HTTP_REFERRER_BLOCKED/.test(raisons)) {
    throw new ErreurYoutube("cle-refusee", "La clé YouTube n'autorise pas l'adresse " + location.origin + ". Ajoute-la dans Google Cloud.");
  }
  if (/API_KEY_INVALID|keyInvalid|API_KEY_SERVICE_BLOCKED|accessNotConfigured|SERVICE_DISABLED/.test(raisons)) {
    throw new ErreurYoutube("cle-refusee", "YouTube refuse la clé. Vérifie qu'elle est bien copiée et que « YouTube Data API v3 » est activée.");
  }
  if (reponse.status === 404) {
    throw new ErreurYoutube("introuvable", "YouTube ne trouve pas ce contenu.");
  }
  throw new ErreurYoutube("autre", "YouTube a répondu une erreur (" + reponse.status + ").");
}

/** Vérifie une clé sans utiliser de recherche (1 unité sur 10 000). */
export async function verifierCle(cle) {
  await appeler("videos", { part: "id", chart: "mostPopular", regionCode: pays(), maxResults: 1 }, cle);
}

/* ---------- Mise en mémoire des recherches ---------- */

async function avecCache(cle, action) {
  const cache = (await lire("etat", "recherches")) || {};
  const connu = cache[cle];
  if (connu && Date.now() - connu.le < DUREE_CACHE) {
    return connu.valeur;
  }
  const valeur = await action();
  cache[cle] = { le: Date.now(), valeur };
  const cles = Object.keys(cache).sort((a, b) => cache[b].le - cache[a].le);
  for (const ancienne of cles.slice(TAILLE_CACHE)) {
    delete cache[ancienne];
  }
  await ecrire("etat", "recherches", cache);
  return valeur;
}

/** Pays de la personne : certaines vidéos ne sont lisibles que dans quelques pays. */
function pays() {
  if (Intl.DateTimeFormat().resolvedOptions().timeZone === "Europe/Paris") {
    return "FR";
  }
  return new Intl.Locale(navigator.language || "fr-FR").region || "FR";
}

async function rechercher(parametres) {
  if (recherchesRestantes() === 0) {
    throw new ErreurYoutube("quota", messageQuota());
  }
  const resultat = await appeler("search", { part: "snippet", regionCode: pays(), safeSearch: "none", ...parametres });
  bibliotheque.compterRecherche();
  return resultat.items || [];
}

/* ---------- Vidéos ---------- */

/** « PT1H2M5S » donne 3725. */
export function dureeIso(texte) {
  const morceaux = String(texte || "").match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!morceaux) {
    return 0;
  }
  return Number(morceaux[1] || 0) * 86400 + Number(morceaux[2] || 0) * 3600 + Number(morceaux[3] || 0) * 60 + Number(morceaux[4] || 0);
}

function lisibleIci(details) {
  if (!details.status || !details.status.embeddable) {
    return false;
  }
  const restriction = details.contentDetails.regionRestriction;
  if (!restriction) {
    return true;
  }
  if (restriction.allowed) {
    return restriction.allowed.includes(pays());
  }
  return !(restriction.blocked || []).includes(pays());
}

/** « 𝕊𝕝𝕠𝕨𝕖𝕕 » devient « Slowed » : écrite en lettres fantaisie, une version ralentie passerait inaperçue. */
export function enLettresSimples(texte) {
  return decoderEntites(texte).normalize("NFKC");
}

/** Titre, chaîne et durée de chaque vidéo, dans le même ordre. Celles qui ne peuvent pas être lues ici sont absentes. */
export async function detailsVideos(ids) {
  const parId = new Map();
  const lots = [];
  for (let i = 0; i < ids.length; i += 50) {
    lots.push(ids.slice(i, i + 50));
  }
  const reponses = await enParallele(lots, (lot) => appeler("videos", { part: "snippet,contentDetails,status", id: lot.join(","), maxResults: 50 }));
  for (const resultat of reponses) {
    for (const element of resultat.items || []) {
      const duree = dureeIso(element.contentDetails.duration);
      if (lisibleIci(element) && duree > 0) {
        parId.set(element.id, {
          id: element.id,
          titre: enLettresSimples(element.snippet.title),
          chaine: enLettresSimples(element.snippet.channelTitle),
          idChaine: element.snippet.channelId,
          duree,
        });
      }
    }
  }
  return ids.filter((id) => parId.has(id)).map((id) => parId.get(id));
}

export function chercherVideos(requete, nombre = 25) {
  return avecCache("video|" + nombre + "|" + normaliser(requete), async function () {
    const elements = await rechercher({ q: requete, type: "video", videoEmbeddable: "true", maxResults: nombre });
    return detailsVideos(elements.map((element) => element.id.videoId));
  });
}

/** Vrai pour la version audio officielle d'un titre : son image est la pochette de l'album. */
export function estOfficielle(video) {
  return / - Topic$/.test(video.chaine);
}

/** « Ora - Topic » est le nom que YouTube donne à l'audio officiel d'Ora : « Ora, audio officiel » est plus clair. */
export function nomDeChaine(chaine) {
  return chaine.replace(/ - Topic$/, ", audio officiel");
}

/** Les vidéos d'une chaîne, des plus vues aux moins vues. */
export function videosPopulaires(idChaine) {
  return avecCache("populaires|" + idChaine, async function () {
    const elements = await rechercher({ channelId: idChaine, type: "video", videoEmbeddable: "true", order: "viewCount", maxResults: 50 });
    return detailsVideos(elements.map((element) => element.id.videoId));
  });
}

/** Trouve l'identifiant d'une playlist dans un lien YouTube ou YouTube Music (list=…). Chaîne vide s'il n'y en a pas. */
export function idPlaylistDepuisLien(texte) {
  const propre = String(texte || "").trim();
  const trouve = propre.match(/[?&]list=([\w-]{10,})/);
  if (trouve) {
    return trouve[1];
  }
  return /^(PL|OLAK5uy_|RDCLAK5uy_|UU|FL)[\w-]{10,}$/.test(propre) ? propre : "";
}

/** Trouve l'identifiant dans un lien YouTube collé (youtu.be, watch?v=, shorts, embed, YouTube Music). */
export function idDepuisLien(texte) {
  const propre = String(texte || "").trim();
  if (/^[\w-]{11}$/.test(propre)) {
    return propre;
  }
  let adresse;
  try {
    adresse = new URL(/^https?:/i.test(propre) ? propre : "https://" + propre);
  } catch {
    return "";
  }
  const domaine = adresse.hostname.replace(/^(www|m|music)\./, "");
  let id = "";
  if (domaine === "youtu.be") {
    id = adresse.pathname.slice(1);
  } else if (domaine === "youtube.com" || domaine === "youtube-nocookie.com") {
    const chemin = adresse.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]+)/);
    id = chemin ? chemin[1] : adresse.searchParams.get("v") || "";
  }
  return /^[\w-]{11}$/.test(id) ? id : "";
}

/* ---------- Albums, playlists et artistes ---------- */

function vignette(extrait) {
  const images = extrait.thumbnails || {};
  const image = images.medium || images.high || images.default;
  return image ? image.url : "";
}

export function chercherPlaylists(requete) {
  return avecCache("playlist|" + normaliser(requete), async function () {
    const elements = await rechercher({ q: requete, type: "playlist", maxResults: 25 });
    return elements.map(decrirePlaylist);
  });
}

function decrirePlaylist(element) {
  return {
    id: element.id.playlistId,
    nom: decoderEntites(element.snippet.title),
    chaine: decoderEntites(element.snippet.channelTitle),
    image: vignette(element.snippet),
  };
}

/** Jusqu'à 50 playlists publiques, pour préparer des titres. Rien n'est gardé en mémoire : elles ne servent qu'une fois. */
export async function chercherListes(requete) {
  const elements = await rechercher({ q: requete, type: "playlist", maxResults: 50 });
  return elements.map(decrirePlaylist);
}

/** Toutes les vidéos de ces playlists, sans doublon (100 au plus par playlist). Coûte environ 2 unités par playlist. */
export async function videosDeListes(listes, dejaVues = new Set()) {
  const contenus = await enParallele(listes, async function (liste) {
    try {
      return await identifiantsDePlaylist(liste.id, 100);
    } catch (erreur) {
      if (erreur.code === "quota" || erreur.code === "reseau") {
        throw erreur;
      }
      return []; // playlist privée ou supprimée
    }
  });
  const ids = new Set();
  for (const contenu of contenus) {
    for (const id of contenu) {
      if (!dejaVues.has(id)) {
        ids.add(id);
        dejaVues.add(id);
      }
    }
  }
  return detailsVideos([...ids]);
}

/** Vrai si YouTube classe cette chaîne dans la musique, quel que soit le genre. */
function parleDeMusique(element) {
  const sujets = (element.topicDetails && element.topicDetails.topicCategories) || [];
  return sujets.some((sujet) => /music|hip_hop|jazz|reggae|rhythm_and_blues/i.test(sujet));
}

/** La chaîne dont l'adresse est ce nom (« @ora »), ou null. Coûte une unité, sans recherche. */
export async function chaineParAdresse(nom) {
  const resultat = await appeler("channels", { part: "snippet,statistics,topicDetails", forHandle: "@" + nom });
  const element = (resultat.items || [])[0];
  if (!element) {
    return null;
  }
  return {
    id: element.id,
    nom: decoderEntites(element.snippet.title),
    abonnes: Number(element.statistics.subscriberCount || 0),
    musique: parleDeMusique(element),
  };
}

/** Les artistes trouvés, du plus suivi au moins suivi. Les chaînes sans contenu ni public sont écartées. */
export function chercherChaines(requete) {
  return avecCache("artiste|" + normaliser(requete), async function () {
    const elements = await rechercher({ q: requete, type: "channel", maxResults: 25 });
    if (elements.length === 0) {
      return [];
    }
    const ids = elements.map((element) => element.id.channelId);
    const resultat = await appeler("channels", { part: "snippet,statistics,topicDetails", id: ids.join(","), maxResults: 50 });
    const trouvees = [];
    for (const element of resultat.items || []) {
      const nom = decoderEntites(element.snippet.title);
      const topic = / - Topic$/.test(nom);
      // L'API ne voit aucune vidéo sur certaines grandes chaînes officielles : elles ne serviraient à rien ici.
      // Les chaînes « Topic » annoncent zéro vidéo elles aussi, mais leur contenu, lui, est accessible.
      if (topic || Number(element.statistics.videoCount || 0) > 0) {
        trouvees.push({ id: element.id, nom, topic, musique: topic || parleDeMusique(element), abonnes: Number(element.statistics.subscriberCount || 0), photo: vignette(element.snippet) });
      }
    }
    trouvees.sort((a, b) => b.abonnes - a.abonnes);
    const suivies = trouvees.filter((chaine) => chaine.abonnes >= 100);
    return suivies.length > 0 ? suivies : trouvees;
  });
}

/** Photo de chaque chaîne : { idChaine: { petite, grande } }. Une unité pour 50 chaînes. */
export async function photosDeChaines(ids) {
  const lots = [];
  for (let i = 0; i < ids.length; i += 50) {
    lots.push(ids.slice(i, i + 50));
  }
  const reponses = await enParallele(lots, (lot) => appeler("channels", { part: "snippet", id: lot.join(","), maxResults: 50 }));
  const photos = {};
  for (const resultat of reponses) {
    for (const element of resultat.items || []) {
      const images = element.snippet.thumbnails || {};
      const petite = images.medium || images.default;
      if (petite) {
        photos[element.id] = { petite: petite.url, grande: (images.high || petite).url };
      }
    }
  }
  return photos;
}

export function playlistsDeChaine(idChaine) {
  return avecCache("albums|" + idChaine, async function () {
    const resultat = await appeler("playlists", { part: "snippet,contentDetails", channelId: idChaine, maxResults: 50 });
    const playlists = (resultat.items || []).map((element) => ({
      id: element.id,
      nom: decoderEntites(element.snippet.title).trim(),
      chaine: decoderEntites(element.snippet.channelTitle),
      image: vignette(element.snippet),
      nombre: element.contentDetails.itemCount,
    }));
    return playlists.filter((playlist) => playlist.nom !== "" && playlist.nombre > 0);
  });
}

export function informationsPlaylist(id) {
  return avecCache("info|" + id, async function () {
    const resultat = await appeler("playlists", { part: "snippet,contentDetails", id });
    const element = (resultat.items || [])[0];
    if (!element) {
      throw new ErreurYoutube("introuvable", "Cette playlist YouTube n'existe plus.");
    }
    return {
      id,
      nom: decoderEntites(element.snippet.title),
      chaine: decoderEntites(element.snippet.channelTitle),
      nombre: element.contentDetails.itemCount,
    };
  });
}

/** Identifiants des vidéos d'une playlist (1 unité pour 50 titres). */
export async function identifiantsDePlaylist(id, maximum = 200) {
  const ids = [];
  let page = "";
  do {
    const resultat = await appeler("playlistItems", { part: "contentDetails", playlistId: id, maxResults: 50, pageToken: page });
    for (const element of resultat.items || []) {
      ids.push(element.contentDetails.videoId);
    }
    page = resultat.nextPageToken || "";
  } while (page !== "" && ids.length < maximum);
  return ids.slice(0, maximum);
}

export function videosDePlaylist(id) {
  return avecCache("contenu|" + id, async function () {
    return detailsVideos(await identifiantsDePlaylist(id));
  });
}

export function urlVignette(idVideo) {
  return "https://i.ytimg.com/vi/" + idVideo + "/mqdefault.jpg";
}

/** Image plus grande (480 × 360), avec des bandes noires en haut et en bas. */
export function urlGrandeVignette(idVideo) {
  return "https://i.ytimg.com/vi/" + idVideo + "/hqdefault.jpg";
}
