// Une liste de titres avec filtre, tri, regroupement par artiste ou par album, et sélection de plusieurs titres.

import * as bibliotheque from "../bibliotheque.js";
import * as artistes from "../artistes.js";
import { portrait } from "../photos.js";
import { creer, icone, boutonIcone, annoncer } from "../interface.js";
import { listeTitres, vide, ajouterALaFile, choisirPlaylist } from "../composants.js";
import { normaliser, pluriel, temporiser } from "../outils.js";

const COMPARER = new Intl.Collator("fr", { sensitivity: "base", numeric: true });

const TRIS = {
  ancien: "Ajout ancien",
  titre: "Titre",
  artiste: "Artiste",
  album: "Album",
  duree: "Durée",
  ecoutes: "Plus écoutés",
};

// Tri choisi pour chaque liste, retrouvé en revenant sur la page.
const trisChoisis = new Map();

function trier(ids, tri) {
  const titre = bibliotheque.titre;
  if (tri === "ancien") {
    return [...ids].reverse();
  }
  if (tri === "titre") {
    return [...ids].sort((a, b) => COMPARER.compare(titre(a).t, titre(b).t));
  }
  if (tri === "duree") {
    return [...ids].sort((a, b) => (titre(a).d || 0) - (titre(b).d || 0));
  }
  if (tri === "ecoutes") {
    const ecoutes = bibliotheque.ecoutesParTitre();
    return [...ids].sort((a, b) => (ecoutes.get(b) || 0) - (ecoutes.get(a) || 0));
  }
  if (tri === "artiste") {
    return [...ids].sort(function (a, b) {
      const [cleA] = artistes.clesDuTitre(titre(a));
      const [cleB] = artistes.clesDuTitre(titre(b));
      return COMPARER.compare(cleA || "", cleB || "") || COMPARER.compare(titre(a).t, titre(b).t);
    });
  }
  if (tri === "album") {
    return [...ids].sort(function (a, b) {
      const parAlbum = COMPARER.compare(titre(a).al || "", titre(b).al || "");
      return parAlbum || COMPARER.compare(artistes.cleAlbum(titre(a)), artistes.cleAlbum(titre(b))) || COMPARER.compare(titre(a).t, titre(b).t);
    });
  }
  return ids;
}

/** Titre de groupe : la photo et le nom de l'artiste, ou le nom de l'album, avec un lien vers sa page. */
function entetesDeGroupe(ids, tri) {
  const cleDe = tri === "artiste" ? (id) => artistes.clesDuTitre(bibliotheque.titre(id))[0] || "" : (id) => artistes.cleAlbum(bibliotheque.titre(id));
  const nombres = new Map();
  for (const id of ids) {
    nombres.set(cleDe(id), (nombres.get(cleDe(id)) || 0) + 1);
  }
  return function (id, precedent) {
    const cle = cleDe(id);
    if (precedent !== undefined && cleDe(precedent) === cle) {
      return null;
    }
    const nombre = creer("span", { classe: "secondaire", texte: pluriel(nombres.get(cle), "titre") });
    if (cle === "") {
      return creer("li", { classe: "groupe" }, creer("span", { classe: "groupe-lien" }, creer("span", { classe: "groupe-nom tronque", texte: tri === "artiste" ? "Artiste inconnu" : "Sans album" }), nombre));
    }
    if (tri === "artiste") {
      const artiste = artistes.artiste(cle);
      return creer("li", { classe: "groupe" }, creer("a", { classe: "groupe-lien", href: artistes.adresseArtiste(cle) },
        portrait(cle, artiste.nom), creer("span", { classe: "groupe-nom tronque", texte: artiste.nom }), nombre));
    }
    const album = artistes.album(cle);
    return creer("li", { classe: "groupe" }, creer("a", { classe: "groupe-lien", href: artistes.adresseAlbum(cle) },
      creer("span", { classe: "groupe-nom tronque", texte: album.nom + ", " + album.nomArtiste }), nombre));
  };
}

function phraseSelection(ids, participe, suite) {
  return pluriel(ids.length, "titre") + " " + participe + (ids.length > 1 ? "s " : " ") + suite;
}

/**
 * « source » renvoie les identifiants dans l'ordre normal, appelé « libelleOrdre ».
 * « sansArtiste » : clé de l'artiste dont c'est la page. Sa photo et son nom ne sont pas répétés à chaque ligne.
 */
export function listeFiltrable({ source, contexte, libelleOrdre, dates = null, retirer = null, surDeplacement = null, sansArtiste = "", tris = Object.keys(TRIS) }) {
  const cleDuTri = contexte.type + (contexte.id || "");
  const etat = { filtre: "", tri: trisChoisis.get(cleDuTri) || "normal", reordonner: false, selection: null };
  const zone = creer("div", { classe: "zone-liste" });
  const champ = creer("input", {
    type: "search", placeholder: "Filtrer", "aria-label": "Filtrer cette liste", autocomplete: "off", enterkeyhint: "done",
    oninput: temporiser(function () {
      etat.filtre = champ.value;
      rendre();
    }, 150),
    onkeydown: (evenement) => { if (evenement.key === "Enter") { champ.blur(); } },
  });
  const choixTri = creer("select", {
    "aria-label": "Trier la liste",
    onchange: function () {
      etat.tri = choixTri.value;
      trisChoisis.set(cleDuTri, etat.tri);
      rendre();
    },
  }, creer("option", { value: "normal", texte: libelleOrdre }), tris.map((tri) => creer("option", { value: tri, texte: TRIS[tri] })));
  choixTri.value = etat.tri;
  const boutonSelection = boutonIcone("selection", "Sélectionner plusieurs titres", basculerSelection, { "aria-pressed": "false" });
  const outils = creer("div", { classe: "outils-liste" }, champ, choixTri, boutonSelection);
  const barre = creer("div", { classe: "barre-selection", hidden: true });

  function idsAffiches() {
    const ids = trier(source(), etat.tri);
    return normaliser(etat.filtre) === "" ? ids : ids.filter((id) => bibliotheque.correspond(id, etat.filtre));
  }

  function rendre() {
    const defilement = window.scrollY;
    const nombreAffiche = zone.querySelectorAll(".ligne").length;
    const ids = idsAffiches();
    if (ids.length === 0 && etat.filtre !== "") {
      zone.replaceChildren(vide("Aucun titre ne contient « " + etat.filtre + " »."));
      return;
    }
    const enGroupes = etat.tri === "artiste" || etat.tri === "album";
    const ecoutes = etat.tri === "ecoutes" ? bibliotheque.ecoutesParTitre() : null;
    const liste = listeTitres(ids, contexte, {
      dates, retirer,
      surDeplacement: etat.reordonner && etat.tri === "normal" && etat.filtre === "" ? surDeplacement : null,
      entete: enGroupes ? entetesDeGroupe(ids, etat.tri) : null,
      complement: ecoutes ? (id) => pluriel(ecoutes.get(id) || 0, "écoute") : null,
      selection: etat.selection ? { ids: etat.selection, basculer: cocher } : null,
      sansArtiste: etat.tri === "artiste" ? "principal" : sansArtiste,
    });
    liste.classList.toggle("sans-photos", sansArtiste !== "" || etat.tri === "artiste");
    zone.replaceChildren(liste);
    liste.afficherJusqua(nombreAffiche);
    if (window.scrollY !== defilement) {
      window.scrollTo(0, defilement);
    }
    rendreBarre();
  }

  /* ----- Sélection de plusieurs titres ----- */

  function basculerSelection() {
    etat.selection = etat.selection ? null : new Set();
    boutonSelection.setAttribute("aria-pressed", String(etat.selection !== null));
    rendre();
  }

  function cocher(id) {
    if (etat.selection.has(id)) {
      etat.selection.delete(id);
    } else {
      etat.selection.add(id);
    }
    rendreBarre();
  }

  /** Les titres cochés, dans l'ordre de la liste. */
  function choisis() {
    return idsAffiches().filter((id) => etat.selection.has(id));
  }

  function rendreBarre() {
    barre.hidden = etat.selection === null;
    if (barre.hidden) {
      return;
    }
    const ids = choisis();
    const rien = ids.length === 0;
    const tousAimes = !rien && ids.every((id) => bibliotheque.estCoupDeCoeur(id));
    barre.replaceChildren(
      creer("p", { classe: "barre-nombre", role: "status", texte: rien ? "Coche des titres" : pluriel(ids.length, "titre") }),
      boutonIcone("file", "Ajouter à la file", () => { ajouterALaFile(ids); basculerSelection(); }, { disabled: rien }),
      boutonIcone("plus", "Ajouter à une playlist", (evenement) => choisirPlaylist(ids, evenement.currentTarget, { ensuite: basculerSelection }), { disabled: rien }),
      boutonIcone("coeur", tousAimes ? "Retirer des coups de cœur" : "Ajouter aux coups de cœur", () => changerLesCoeurs(ids, tousAimes), { disabled: rien, "aria-pressed": String(tousAimes) }),
      retirer ? boutonIcone("corbeille", retirer.libelle, () => { retirer.plusieurs(ids); basculerSelection(); }, { disabled: rien }) : "",
      creer("button", { type: "button", classe: "bouton-texte", texte: "Tout", onclick: toutCocher }),
      creer("button", { type: "button", classe: "bouton", texte: "Terminer", onclick: basculerSelection }));
  }

  function toutCocher() {
    const ids = idsAffiches();
    const deja = ids.every((id) => etat.selection.has(id));
    etat.selection = new Set(deja ? [] : ids);
    rendre();
  }

  function changerLesCoeurs(ids, retirerLesCoeurs) {
    const concernes = ids.filter((id) => bibliotheque.estCoupDeCoeur(id) === retirerLesCoeurs);
    basculerSelection();
    if (retirerLesCoeurs) {
      bibliotheque.retirerCoeurs(concernes);
      annoncer(phraseSelection(concernes, "retiré", "des coups de cœur."), { libelle: "Annuler", faire: () => bibliotheque.retablirCoeurs(concernes) });
    } else {
      bibliotheque.ajouterCoeurs(concernes);
      annoncer(phraseSelection(concernes, "ajouté", "aux coups de cœur."), { libelle: "Annuler", faire: () => bibliotheque.retirerCoeurs(concernes) });
    }
  }

  return { outils, zone, barre, rendre, etat, choixTri };
}
