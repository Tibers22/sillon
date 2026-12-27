// « Mes écoutes » : les derniers titres écoutés dans Sillon, et les plus écoutés par période.

import * as bibliotheque from "../bibliotheque.js";
import * as artistes from "../artistes.js";
import { creer, icone, annoncer } from "../interface.js";
import { boutonsLecture, listeTitres, vide } from "../composants.js";
import { portrait } from "../photos.js";
import { formaterDureeLongue, formaterHeure, pluriel, temporiser } from "../outils.js";

const PERIODES = [
  { cle: "recents", nom: "Récents" },
  { cle: "mois", nom: "Ce mois-ci" },
  { cle: "annee", nom: "Cette année" },
  { cle: "tout", nom: "Depuis le début" },
];
const TITRES_MONTRES = 50;
const memoire = { periode: "recents" };

/** « Aujourd'hui », « Hier », puis la date en toutes lettres. */
function nomDuJour(date) {
  const debutDuJour = (valeur) => new Date(valeur).setHours(0, 0, 0, 0);
  const jours = Math.round((debutDuJour(Date.now()) - debutDuJour(date)) / (24 * 3600 * 1000));
  if (jours === 0) {
    return "Aujourd'hui";
  }
  if (jours === 1) {
    return "Hier";
  }
  const texte = new Date(date).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  return texte[0].toUpperCase() + texte.slice(1);
}

function moisDeLaPeriode(periode) {
  const moisActuel = bibliotheque.moisDe(new Date());
  if (periode === "mois") {
    return (mois) => mois === moisActuel;
  }
  if (periode === "annee") {
    return (mois) => mois.slice(0, 4) === moisActuel.slice(0, 4);
  }
  return () => true;
}

export function vueEcoutes() {
  const segments = creer("div", { classe: "segments", role: "group", "aria-label": "Période" });
  const zone = creer("div", { classe: "blocs" });
  const noeud = creer("div", { classe: "page" }, creer("h1", { texte: "Mes écoutes" }), segments, zone);

  function rendre() {
    segments.replaceChildren(...PERIODES.map(({ cle, nom }) => creer("button", {
      type: "button", "aria-pressed": String(memoire.periode === cle), texte: nom,
      onclick: function () {
        memoire.periode = cle;
        rendre();
      },
    })));
    if (bibliotheque.ecoutesRecentes().length === 0) {
      zone.replaceChildren(vide("Tes écoutes apparaîtront ici. Un titre compte après 30 secondes, ou à la moitié s'il est court."));
    } else if (memoire.periode === "recents") {
      rendreRecents();
    } else {
      rendrePeriode();
    }
  }

  function rendreRecents() {
    const dates = new Map(bibliotheque.ecoutesRecentes().slice(0, 100).map((ecoute) => [ecoute.id, ecoute.le]));
    const ids = [...dates.keys()];
    const liste = listeTitres(ids, { type: "recents", nom: "Écoutés récemment" }, {
      entete: function (id, precedent) {
        const jour = nomDuJour(dates.get(id));
        if (precedent !== undefined && nomDuJour(dates.get(precedent)) === jour) {
          return null;
        }
        return creer("li", { classe: "groupe" }, creer("h2", { classe: "groupe-nom", texte: jour }));
      },
      complement: (id) => formaterHeure(new Date(dates.get(id))),
    });
    zone.replaceChildren(creer("div", { classe: "zone-liste" }, liste));
  }

  function rendrePeriode() {
    const ecoutes = bibliotheque.ecoutesParTitre(moisDeLaPeriode(memoire.periode));
    if (ecoutes.size === 0) {
      zone.replaceChildren(vide("Aucune écoute sur cette période."));
      return;
    }
    let total = 0;
    let secondes = 0;
    const parArtiste = new Map();
    for (const [id, nombre] of ecoutes) {
      const titre = bibliotheque.titre(id);
      total += nombre;
      secondes += nombre * (titre.d || 0);
      const [cle] = artistes.clesDuTitre(titre);
      if (cle) {
        parArtiste.set(cle, (parArtiste.get(cle) || 0) + nombre);
      }
    }
    const ids = [...ecoutes.keys()].sort((a, b) => ecoutes.get(b) - ecoutes.get(a)).slice(0, TITRES_MONTRES);
    const contexte = { type: "top", nom: "Mes plus écoutés" };
    const meilleurs = [...parArtiste.entries()].sort((a, b) => b[1] - a[1]).filter(([cle]) => artistes.artiste(cle)).slice(0, 6);
    const lecture = boutonsLecture(ids, contexte);
    lecture.append(creer("button", { type: "button", classe: "bouton", onclick: () => garder(ids) }, icone("plus"), "Garder en playlist"));

    zone.replaceChildren(...[
      creer("p", { classe: "phrase", texte: pluriel(total, "écoute") + " de " + pluriel(ecoutes.size, "titre") + ", " + formaterDureeLongue(secondes) + "." }),
      meilleurs.length > 0 ? creer("section", { classe: "bloc" }, creer("h2", { texte: "Artistes" }),
        creer("ul", { classe: "grille-artistes petite" }, meilleurs.map(([cle, nombre]) => tuile(artistes.artiste(cle), nombre)))) : null,
      creer("section", { classe: "bloc" }, creer("h2", { texte: "Titres" }), lecture,
        creer("div", { classe: "zone-liste" }, listeTitres(ids, contexte, { complement: (id) => pluriel(ecoutes.get(id), "écoute") }))),
    ].filter(Boolean));
  }

  function tuile(artiste, nombre) {
    return creer("li", {}, creer("a", { href: artistes.adresseArtiste(artiste.cle) },
      portrait(artiste.cle, artiste.nom),
      creer("span", { classe: "tuile-nom tronque", texte: artiste.nom }),
      creer("span", { classe: "secondaire petit", texte: pluriel(nombre, "écoute") })));
  }

  function garder(ids) {
    const mois = new Date().toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
    const noms = { mois: "Mes plus écoutés, " + mois, annee: "Mes plus écoutés, " + new Date().getFullYear(), tout: "Mes plus écoutés" };
    const id = bibliotheque.creerPlaylist(noms[memoire.periode], ids);
    annoncer("Playlist créée.", { libelle: "Ouvrir", faire: () => { location.hash = "#/playlist/" + id; } });
  }

  const rendreBientot = temporiser(rendre, 400);
  rendre();
  return {
    noeud, titre: "Mes écoutes",
    surEvenement(type) {
      if (type === "ecoute" || type === "tout") {
        rendreBientot();
      }
    },
  };
}
