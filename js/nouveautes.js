// Les sorties récentes des artistes suivis.
//
// Sillon repère d'abord chaque artiste dans le catalogue d'Apple, une seule fois : parmi ceux qui portent ce
// nom, c'est celui qui a publié des titres de la bibliothèque. Ensuite, une demande suffit pour vingt artistes.
// Ce qui est trouvé va dans la bibliothèque : l'iPhone reçoit donc le travail déjà fait par le Mac.

import { lire, ecrire } from "./base.js";
import * as apple from "./apple.js";
import * as artistes from "./artistes.js";
import * as bibliotheque from "./bibliotheque.js";
import { compacter, sansInvites } from "./outils.js";

const JOUR = 24 * 3600 * 1000;
export const PERIODE = 60; // jours
const RECENTE = 14; // jours
const FRAICHEUR = 12 * 3600 * 1000; // chaque artiste est regardé deux fois par jour au plus
const PAR_DEMANDE = 20; // artistes
const SORTIES_PAR_ARTISTE = 12;
const REPERES_PAR_LOT = 8;
const TITRES_PAR_DEMANDE = 150;
const HOMONYMES = 3; // regardés ensemble, les plus connus d'abord
const HOMONYMES_MAXIMUM = 9;

/** Événement « changement » : le travail a avancé, s'est arrêté ou a échoué. */
export const evenements = new EventTarget();
export const travail = { enCours: false, reste: 0, erreur: "" };

let releves = {}; // identifiant Apple -> date du dernier passage sur cet appareil

export async function charger() {
  releves = (await lire("etat", "releves")) || {};
}

function signaler() {
  evenements.dispatchEvent(new Event("changement"));
}

/* ---------- Artistes suivis ---------- */

/** Nombre de titres à partir duquel un artiste est suivi d'office : 1 pour tous, 0 pour aucun. */
export function regle() {
  const choisie = bibliotheque.reglage("suivi");
  if (choisie !== undefined) {
    return choisie;
  }
  return artistes.listeArtistes().length > 60 ? 3 : 1;
}

export function definirRegle(nombre) {
  bibliotheque.definirReglage("suivi", nombre);
  completer();
}

export function estSuivi(cle) {
  const { s } = bibliotheque.choixPhoto(cle);
  if (s !== undefined) {
    return s === 1;
  }
  const artiste = artistes.artiste(cle);
  return regle() > 0 && artiste !== null && artiste.titres.length >= regle();
}

/** « nom » : pour un artiste qui n'est pas dans la bibliothèque. */
export function suivre(cle, suivi, nom = "") {
  bibliotheque.definirSuivi(cle, suivi, artistes.artiste(cle) ? "" : nom);
  signaler();
  if (suivi) {
    completer();
  }
}

/** Artistes suivis, ceux qui ont le plus de titres d'abord : [{ cle, nom, titres, identifiant }]. */
export function artistesSuivis() {
  const resultat = [];
  for (const artiste of artistes.listeArtistes()) {
    if (estSuivi(artiste.cle)) {
      resultat.push({ cle: artiste.cle, nom: artiste.nom, titres: [...artiste.titres, ...artiste.invite] });
    }
  }
  const connus = new Set(resultat.map(({ cle }) => cle));
  for (const { cle, nom } of bibliotheque.suivisChoisis()) {
    if (!connus.has(cle)) {
      const invite = artistes.artiste(cle);
      resultat.push({ cle, nom: invite ? invite.nom : nom || cle, titres: invite ? invite.invite : [] });
    }
  }
  for (const artiste of resultat) {
    artiste.identifiant = bibliotheque.choixPhoto(artiste.cle).i || "";
  }
  return resultat.sort((a, b) => b.titres.length - a.titres.length);
}

/* ---------- Sorties à montrer ---------- */

/** « 2026-12-27 », dans l'heure de l'appareil. */
function jourDe(horodatage) {
  const date = new Date(horodatage);
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
}

/**
 * Sorties des artistes suivis, les plus récentes d'abord : [{ id, nom, artiste, date, genre, lien, cles, pistes, nouvelle }].
 * « nouvelle » : arrivée ici depuis la dernière visite de la page, et sortie depuis peu.
 */
export function sortiesRecentes() {
  const debut = jourDe(Date.now() - PERIODE * JOUR);
  const depuisPeu = jourDe(Date.now() - RECENTE * JOUR);
  const visite = bibliotheque.reglage("nouveautesVues") || 0;
  const resultat = [];
  for (const [id, sortie] of Object.entries(bibliotheque.sorties())) {
    if (sortie.d >= debut && sortie.c.some(estSuivi)) {
      resultat.push({ ...lireFiche(id, sortie), nouvelle: visite > 0 && sortie.le > visite && sortie.d >= depuisPeu });
    }
  }
  resultat.sort((a, b) => (a.nom < b.nom ? -1 : 1));
  return apple.sansSinglesRepetes(apple.sansDoublons(resultat)); // du plus récent au plus ancien, puis par nom
}

function lireFiche(id, { n, a, d, g, l, c, p }) {
  return { id, nom: n, artiste: a, date: d, genre: g, lien: l, cles: c, pistes: p };
}

/** Une sortie déjà connue, ou null. */
export function sortie(id) {
  const connue = bibliotheque.sorties()[id];
  return connue ? lireFiche(id, connue) : null;
}

export function nombreDeNouvelles() {
  return sortiesRecentes().filter((element) => element.nouvelle).length;
}

/** La personne a vu la page : seules les prochaines sorties seront marquées. */
export function marquerVues() {
  const premiereFois = !bibliotheque.reglage("nouveautesVues") && sortiesRecentes().length > 0;
  if (premiereFois || nombreDeNouvelles() > 0) {
    bibliotheque.definirReglage("nouveautesVues", Date.now());
  }
}

/* ---------- Mise à jour ---------- */

let enCours = null;

/** Regarde les sorties qui manquent. « force » : même si le dernier passage est récent, et même les artistes introuvables. */
export function completer({ force = false } = {}) {
  if (enCours) {
    enCours.encore = true;
    return enCours.promesse;
  }
  const tour = { encore: false, promesse: null };
  enCours = tour;
  tour.promesse = seul(async function () {
    travail.erreur = "";
    do {
      tour.encore = false;
      await releverConnus(force);
      await repererInconnus(force);
    } while (tour.encore);
  }).catch(function (erreur) {
    travail.erreur = erreur.message;
  }).finally(function () {
    enCours = null;
    travail.enCours = false;
    travail.reste = 0;
    signaler();
  });
  return tour.promesse;
}

/** Une seule fenêtre à la fois : l'autre recevra le résultat avec la bibliothèque. */
function seul(tache) {
  if (!("locks" in navigator)) {
    return tache();
  }
  return navigator.locks.request("sillon-nouveautes", { ifAvailable: true }, (verrou) => (verrou ? tache() : null));
}

function avancer(reste) {
  travail.enCours = true;
  travail.reste = reste;
  signaler();
}

async function releverConnus(force) {
  if (!navigator.onLine) {
    return;
  }
  const aRelever = artistesSuivis().filter(({ identifiant }) => identifiant && identifiant !== "-" && (force || !(Date.now() - (releves[identifiant] || 0) < FRAICHEUR)));
  for (let i = 0; i < aRelever.length; i += PAR_DEMANDE) {
    avancer(aRelever.length - i);
    await relever(aRelever.slice(i, i + PAR_DEMANDE));
  }
}

/** Dernières sorties de ces artistes, avec leurs titres. */
async function relever(lot) {
  const debut = jourDe(Date.now() - PERIODE * JOUR);
  const aujourdhui = jourDe(Date.now());
  const parArtiste = await apple.sortiesDesArtistes(lot.map(({ identifiant }) => identifiant), SORTIES_PAR_ARTISTE);
  const trouvees = new Map();
  for (const { cle, identifiant } of lot) {
    for (const element of parArtiste.get(identifiant) || []) {
      if (element.date < debut || element.date > aujourdhui) {
        continue;
      }
      const deja = trouvees.get(element.id);
      if (deja) {
        deja.cles.push(cle);
      } else {
        trouvees.set(element.id, { ...element, cles: [cle] });
      }
    }
  }

  // Un duo d'artistes suivis donne deux fois la même sortie, parfois sous deux numéros.
  const uniques = apple.sansDoublons([...trouvees.values()]);
  const sansTitres = uniques.filter(({ id }) => !(bibliotheque.sorties()[id] || { p: [] }).p.length);
  const pistes = await pistesDe(sansTitres);
  const fiches = new Map();
  for (const element of uniques) {
    const connue = bibliotheque.sorties()[element.id];
    const cles = new Set([...(connue ? connue.c : []), ...element.cles]);
    fiches.set(element.id, {
      n: element.nom, a: element.artiste, d: element.date, g: element.genre, l: element.lien, c: [...cles].sort(),
      p: connue && connue.p.length > 0 ? connue.p : pistes.get(element.id) || [],
      le: connue ? connue.le : Date.now(),
    });
  }
  bibliotheque.definirSorties(fiches);
  for (const { identifiant } of lot) {
    releves[identifiant] = Date.now();
  }
  await ecrire("etat", "releves", releves);
}

/** Titres de plusieurs sorties, en aussi peu de demandes que possible. */
async function pistesDe(liste) {
  const resultat = new Map();
  let lot = [];
  let nombre = 0;
  async function vider() {
    if (lot.length > 0) {
      for (const [id, pistes] of await apple.pistesDesSorties(lot)) {
        resultat.set(id, pistes);
      }
    }
    lot = [];
    nombre = 0;
  }
  for (const element of liste) {
    if (nombre + element.nombre > TITRES_PAR_DEMANDE) {
      await vider();
    }
    lot.push(element.id);
    nombre += element.nombre;
  }
  await vider();
  return resultat;
}

/** Cherche qui sont, chez Apple, les artistes encore inconnus. Deux demandes par artiste, une seule fois. */
async function repererInconnus(force) {
  const inconnus = artistesSuivis().filter(({ identifiant }) => identifiant === "" || (force && identifiant === "-"));
  for (let i = 0; i < inconnus.length; i += REPERES_PAR_LOT) {
    const lot = inconnus.slice(i, i + REPERES_PAR_LOT);
    const identifiants = new Map();
    for (const [rang, artiste] of lot.entries()) {
      if (!navigator.onLine) {
        return;
      }
      avancer(inconnus.length - i - rang);
      identifiants.set(artiste.cle, await reperer(artiste));
    }
    bibliotheque.definirIdentifiantsApple(identifiants);
    const reperes = lot.map((artiste) => ({ ...artiste, identifiant: identifiants.get(artiste.cle) })).filter(({ identifiant }) => identifiant !== "-");
    if (reperes.length > 0) {
      await relever(reperes);
    }
  }
}

/** Identifiant d'un artiste chez Apple, cherché tout de suite s'il n'est pas connu. « - » s'il n'y est pas. */
export async function identifiantDe(cle, nom) {
  const connu = bibliotheque.choixPhoto(cle).i;
  if (connu) {
    return connu;
  }
  const artiste = artistes.artiste(cle);
  const identifiant = await reperer({ nom, titres: artiste ? [...artiste.titres, ...artiste.invite] : [] }, { presse: true });
  bibliotheque.definirIdentifiantsApple(new Map([[cle, identifiant]]));
  return identifiant;
}

/** Les artistes qui portent ce nom chez Apple, avec leurs titres les plus connus : [{ id, genre, titres }]. */
export async function homonymes(nom) {
  const candidats = (await apple.artistesNommes(nom, { presse: true })).slice(0, HOMONYMES_MAXIMUM);
  const connus = candidats.length > 0 ? await apple.titresConnus(candidats.map(({ id }) => id), { presse: true }) : new Map();
  return candidats
    .map(({ id, genre }) => ({ id, genre, titres: [...new Set((connus.get(id) || []).map(sansInvites))].slice(0, 3) }))
    .filter(({ titres }) => titres.length > 0);
}

/** La personne indique le bon artiste, ou « - » : les sorties de l'autre ne sont plus les siennes. */
export function corriger(cle, identifiant) {
  const fiches = new Map();
  for (const [id, { m, ...sortie }] of Object.entries(bibliotheque.sorties())) {
    if (sortie.c.includes(cle)) {
      fiches.set(id, { ...sortie, c: sortie.c.filter((autre) => autre !== cle) });
    }
  }
  bibliotheque.definirSorties(fiches);
  bibliotheque.definirIdentifiantsApple(new Map([[cle, identifiant]]));
  delete releves[identifiant];
  completer();
}

/** Identifiant de cet artiste chez Apple, ou « - ». */
async function reperer({ nom, titres }, options) {
  const candidats = (await apple.artistesNommes(nom, options)).slice(0, HOMONYMES_MAXIMUM);
  if (candidats.length === 0) {
    return "-";
  }
  if (titres.length === 0) {
    return candidats[0].id; // aucun titre pour départager des homonymes : le plus connu
  }
  const voulus = new Set(titres.map((id) => compacter(sansInvites(bibliotheque.titre(id).t))));
  for (let i = 0; i < candidats.length; i += HOMONYMES) {
    const connus = await apple.titresConnus(candidats.slice(i, i + HOMONYMES).map(({ id }) => id), options);
    let meilleur = "";
    let points = 0;
    for (const [id, noms] of connus) {
      const communs = new Set(noms.map((titre) => compacter(sansInvites(titre))).filter((titre) => voulus.has(titre)));
      if (communs.size > points) {
        meilleur = id;
        points = communs.size;
      }
    }
    if (meilleur !== "") {
      return meilleur;
    }
  }
  return candidats.length === 1 ? candidats[0].id : "-"; // seul à porter ce nom, c'est sans doute lui
}
