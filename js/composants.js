// Morceaux d'écran utilisés par plusieurs pages : lignes de titres, listes, menus.

import * as bibliotheque from "./bibliotheque.js";
import * as artistes from "./artistes.js";
import * as fichiers from "./fichiers.js";
import * as lecteur from "./lecteur.js";
import * as monmix from "./monmix.js";
import * as nouveautes from "./nouveautes.js";
import { portraitDuTitre } from "./photos.js";
import { allerA } from "./navigation.js";
import { creer, icone, boutonIcone, annoncer, ouvrirMenu, ouvrirFeuille, demanderTexte } from "./interface.js";
import { formaterDuree, formaterDate, artistePrincipal, nomsDeGroupes, sansInvites, pluriel } from "./outils.js";
import { choisirVideoPour } from "./vues/choixvideo.js";
import { ouvrirDetails } from "./vues/details.js";

const PAR_PAQUET = 80;

/* ---------- Coup de cœur ---------- */

export function boutonCoeur(id) {
  const actif = bibliotheque.estCoupDeCoeur(id);
  const bouton = boutonIcone("coeur", actif ? "Retirer des coups de cœur" : "Ajouter aux coups de cœur", function (evenement) {
    evenement.stopPropagation();
    changerCoeur(id);
  });
  bouton.classList.add("coeur");
  bouton.dataset.coeur = id;
  bouton.setAttribute("aria-pressed", String(actif));
  return bouton;
}

export function changerCoeur(id) {
  const actif = bibliotheque.basculerCoeur(id);
  if (actif) {
    annoncer("Ajouté aux coups de cœur.");
  } else {
    annoncer("Retiré des coups de cœur.", { libelle: "Annuler", faire: () => { bibliotheque.retablirCoeurs([id]); actualiserCoeurs(id); } });
  }
}

/** Met à jour tous les cœurs affichés pour ce titre. */
export function actualiserCoeurs(id) {
  const actif = bibliotheque.estCoupDeCoeur(id);
  for (const bouton of document.querySelectorAll('[data-coeur="' + CSS.escape(id) + '"]')) {
    bouton.setAttribute("aria-pressed", String(actif));
    const libelle = actif ? "Retirer des coups de cœur" : "Ajouter aux coups de cœur";
    bouton.setAttribute("aria-label", libelle);
    bouton.title = libelle;
  }
}

/* ---------- Playlists ---------- */

/** « ensuite » est appelé une fois les titres ajoutés. « retour » : menu d'où l'on vient. */
export function choisirPlaylist(ids, ancre, { ensuite = () => {}, retour = null } = {}) {
  const choix = [{
    icone: "plus", libelle: "Nouvelle playlist",
    faire: async function () {
      const nom = await demanderTexte({ titre: "Nouvelle playlist", libelle: "Nom", bouton: "Créer" });
      if (nom) {
        bibliotheque.creerPlaylist(nom, ids);
        annoncer("« " + nom + " » créée avec " + pluriel(ids.length, "titre") + ".");
        ensuite();
      }
    },
  }];
  for (const playlist of bibliotheque.playlists()) {
    choix.push({
      icone: "bibliotheque", libelle: playlist.nom,
      faire: function () {
        const nombre = bibliotheque.ajouterAPlaylist(playlist.id, ids);
        if (nombre === 0) {
          annoncer("Déjà dans « " + playlist.nom + " ».");
        } else {
          annoncer(nombre === 1 ? "Ajouté à « " + playlist.nom + " »." : nombre + " titres ajoutés à « " + playlist.nom + " ».");
        }
        ensuite();
      },
    });
  }
  ouvrirMenu(ancre, "Ajouter à une playlist", choix, { retour });
}

/* ---------- File d'attente ---------- */

/** Ajoute à la file, dit ce qui s'est passé et permet d'annuler. */
export function ajouterALaFile(ids) {
  const rienNeJouait = lecteur.etat.index < 0;
  const ajoutes = lecteur.ajouterALaFile(ids);
  if (rienNeJouait) {
    annoncer("Prêt dans le lecteur. Appuie sur lecture.");
  } else if (ajoutes.length === 0) {
    annoncer("Déjà dans la file.");
  } else {
    const message = ajoutes.length === 1 ? "Ajouté à la file." : pluriel(ajoutes.length, "titre") + " ajoutés à la file.";
    annoncer(message, { libelle: "Annuler", faire: () => lecteur.annulerAjout(ajoutes) });
  }
}

/* ---------- Actions sur un titre ---------- */

export function ouvrirParoles(id) {
  const titre = bibliotheque.titre(id);
  const requete = artistePrincipal(titre.a) + " " + sansInvites(titre.t);
  window.open("https://genius.com/search?q=" + encodeURIComponent(requete), "_blank", "noopener");
}

/** Partage le lien YouTube du titre avec la feuille de partage du système, ou le copie. */
async function partager(id) {
  const titre = bibliotheque.titre(id);
  const adresse = "https://youtu.be/" + titre.yt.v;
  try {
    if (navigator.share) {
      await navigator.share({ title: titre.t, text: titre.t + ", " + titre.a, url: adresse });
    } else {
      await navigator.clipboard.writeText(adresse);
      annoncer("Lien copié.");
    }
  } catch (erreur) {
    if (erreur.name !== "AbortError") {
      annoncer("Le partage n'a pas marché. Le lien : " + adresse);
    }
  }
}

const TITRES_PAR_LIEN = 50; // YouTube n'en accepte pas plus

/** Envoie une playlist à quelqu'un : le lien l'ouvre sur YouTube, sans compte ni Sillon. */
export async function envoyerPlaylist(nom, ids) {
  const videos = [];
  for (const id of ids) {
    const { yt } = bibliotheque.titre(id);
    if (yt && yt.v && !videos.includes(yt.v)) {
      videos.push(yt.v);
    }
  }
  if (videos.length === 0) {
    annoncer("Aucun titre de cette playlist n'a encore sa vidéo.");
    return;
  }
  const envoyees = videos.slice(0, TITRES_PAR_LIEN);
  const lien = "https://www.youtube.com/watch_videos?video_ids=" + envoyees.join(",") + "&title=" + encodeURIComponent(nom);
  const partiel = envoyees.length < ids.length ? " Il contient " + envoyees.length + " titres sur " + ids.length + "." : "";
  try {
    if (navigator.share) {
      await navigator.share({ title: nom, text: nom, url: lien });
      annoncer("Lien partagé." + partiel);
    } else {
      await navigator.clipboard.writeText(lien);
      annoncer("Lien copié : colle-le dans un message." + partiel);
    }
  } catch (erreur) {
    if (erreur.name !== "AbortError") {
      annoncer("Le partage n'a pas marché. Réessaie.");
    }
  }
}

/** « Suivre » un artiste : ses sorties arrivent dans Nouveautés. « nom » sert s'il n'est pas dans la bibliothèque. */
export function boutonSuivre(cle, nom) {
  const bouton = creer("button", {
    type: "button", classe: "bouton bouton-suivre", "aria-label": "Suivre " + nom,
    onclick: function () {
      const suivi = !nouveautes.estSuivi(cle);
      nouveautes.suivre(cle, suivi, nom);
      montrer();
      annoncer(suivi ? "Les sorties de " + nom + " seront dans Nouveautés." : "Les sorties de " + nom + " ne seront plus dans Nouveautés.");
    },
  });
  function montrer() {
    const suivi = nouveautes.estSuivi(cle);
    bouton.setAttribute("aria-pressed", String(suivi));
    bouton.replaceChildren(icone(suivi ? "valide" : "plus"), suivi ? "Suivi" : "Suivre");
  }
  montrer();
  return bouton;
}

/** Ouvre la page de l'artiste, ou demande lequel quand il y en a plusieurs. */
export function voirArtiste(id, ancre, retour = null) {
  const cles = artistes.clesDuTitre(bibliotheque.titre(id));
  if (cles.length === 1) {
    allerA(artistes.adresseArtiste(cles[0]));
    return;
  }
  ouvrirMenu(ancre, "Voir l'artiste", cles.map((cle) => ({ icone: "artiste", libelle: artistes.artiste(cle).nom, faire: () => allerA(artistes.adresseArtiste(cle)) })), { retour });
}

/** Photo, titre et artiste en haut du menu : on voit sur quoi on agit. */
function teteDeMenu(titre) {
  return creer("div", { classe: "menu-tete" },
    creer("span", { classe: "ligne-etiquette" }, portraitDuTitre(titre)),
    creer("span", { classe: "ligne-textes" },
      creer("span", { classe: "menu-nom tronque", texte: titre.t }),
      creer("span", { classe: "secondaire tronque", texte: titre.a || "Artiste inconnu" })));
}

/** « depuisLecteur » : le titre en cours, dont on peut vouloir changer la vidéo tout de suite. */
export function menuTitre(id, ancre, { retirer = null, depuisLecteur = false } = {}) {
  const titre = bibliotheque.titre(id);
  const coeur = bibliotheque.estCoupDeCoeur(id);
  const album = artistes.cleAlbum(titre);
  const dansLaBibliotheque = bibliotheque.titresUtilises().has(id);
  const retour = () => menuTitre(id, ancre, { retirer, depuisLecteur });
  ouvrirMenu(ancre, titre.t, [
    { icone: "file", libelle: "Lire ensuite", faire: () => { lecteur.lireEnsuite(id); annoncer("À suivre : " + titre.t); } },
    { icone: "plus", libelle: "Ajouter à la file", faire: () => ajouterALaFile([id]) },
    { icone: "coeur", libelle: coeur ? "Retirer des coups de cœur" : "Ajouter aux coups de cœur", faire: () => changerCoeur(id) },
    { icone: "bibliotheque", libelle: "Ajouter à une playlist", faire: () => choisirPlaylist([id], ancre, { retour }) },
    { icone: "aleatoire", libelle: "Mix à partir de ce titre", faire: () => monmix.lancerAutourDuTitre(id) },
    dansLaBibliotheque && titre.a ? { icone: "artiste", libelle: "Voir l'artiste", faire: () => voirArtiste(id, ancre, retour) } : null,
    dansLaBibliotheque && album ? { icone: "album", libelle: "Voir l'album", faire: () => allerA(artistes.adresseAlbum(album)) } : null,
    depuisLecteur && lecteur.etat.source === "youtube" ? { icone: "video", libelle: "Changer de vidéo", faire: () => choisirVideoPour(id) } : null,
    { icone: "points", libelle: "Autres actions", faire: () => autresActions(id, ancre, retour) },
    retirer ? { icone: "corbeille", libelle: retirer.libelle, danger: true, faire: retirer.faire } : null,
  ], { tete: teteDeMenu(titre) });
}

function autresActions(id, ancre, retour) {
  const titre = bibliotheque.titre(id);
  const surAppareil = Boolean(fichiers.empreinteLocale(id));
  const horsMix = bibliotheque.estHorsMix(id);
  ouvrirMenu(ancre, titre.t, [
    { icone: "info", libelle: "Détails et corrections", faire: () => ouvrirDetails(id) },
    { icone: "paroles", libelle: "Chercher les paroles", faire: () => ouvrirParoles(id) },
    titre.yt && titre.yt.v ? { icone: "partager", libelle: "Partager", faire: () => partager(id) } : null,
    { icone: "video", libelle: "Changer de vidéo", faire: () => choisirVideoPour(id) },
    {
      icone: horsMix ? "aleatoire" : "exclure", libelle: horsMix ? "Remettre dans les mix" : "Ne plus mettre dans les mix",
      faire: function () {
        bibliotheque.basculerHorsMix(id);
        annoncer(horsMix ? "Ce titre peut revenir dans les mix." : "Ce titre ne sera plus tiré dans les mix.", { libelle: "Annuler", faire: () => bibliotheque.basculerHorsMix(id) });
      },
    },
    surAppareil
      ? { icone: "corbeille", libelle: "Effacer le fichier de cet appareil", faire: () => effacerFichier(id) }
      : { icone: "appareil", libelle: "Ajouter mon fichier audio", faire: () => choisirFichierPour(id) },
    bibliotheque.titresUtilises().has(id) ? { icone: "corbeille", libelle: "Supprimer de ma bibliothèque", danger: true, faire: () => supprimerTitre(id) } : null,
  ], { tete: teteDeMenu(titre), retour });
}

/* ---------- Fichiers et suppression ---------- */

/** Le titre se lira avec ce fichier, sans connexion, à la place de la vidéo. */
function choisirFichierPour(id) {
  const champ = creer("input", {
    type: "file", accept: fichiers.FORMATS,
    onchange: async function () {
      const [fichier] = champ.files;
      if (!fichier) {
        return;
      }
      annoncer("J'ajoute le fichier…");
      try {
        await fichiers.importerPour(id, fichier);
        annoncer("C'est prêt : « " + bibliotheque.titre(id).t + " » se lit sans connexion sur cet appareil.");
      } catch (erreur) {
        annoncer(erreur.message);
      }
    },
  });
  champ.click();
}

export async function effacerFichier(id) {
  const empreinte = fichiers.empreinteLocale(id);
  if (empreinte) {
    const remettre = await fichiers.supprimer(empreinte);
    annoncer("Fichier effacé de cet appareil.", { libelle: "Annuler", faire: remettre });
  }
}

/** Retire le titre de partout : coups de cœur, playlists, file de lecture, et son fichier sur cet appareil. */
export async function supprimerTitre(id) {
  const nom = bibliotheque.titre(id).t;
  const empreinte = fichiers.empreinteLocale(id);
  const retires = bibliotheque.supprimerTitre(id);
  const remettreFichier = empreinte ? await fichiers.supprimer(empreinte) : null;
  lecteur.oublier(id);
  annoncer("« " + nom + " » supprimé de ta bibliothèque.", {
    libelle: "Annuler",
    faire: async function () {
      if (remettreFichier) {
        await remettreFichier();
      }
      bibliotheque.retablirTitre(id, retires);
    },
  });
}

/* ---------- Lignes et listes de titres ---------- */

function marques(id) {
  const titre = bibliotheque.titre(id);
  const resultat = [];
  if (fichiers.empreinteLocale(id)) {
    const signe = icone("appareil");
    signe.classList.add("signe");
    resultat.push(signe, creer("span", { classe: "pour-lecteur", texte: "Sur cet appareil." }));
  } else if (titre.yt && titre.yt.doute) {
    const signe = icone("attention");
    signe.classList.add("signe");
    resultat.push(signe, creer("span", { classe: "pour-lecteur", texte: "Vidéo à vérifier." }));
  } else if (titre.yt && titre.yt.vide) {
    const signe = icone("attention");
    signe.classList.add("signe");
    resultat.push(signe, creer("span", { classe: "pour-lecteur", texte: "Aucune vidéo trouvée." }));
  }
  return resultat;
}

/**
 * Une ligne de liste. « complement » remplace la durée (nombre d'écoutes, par exemple).
 * « sansArtiste » : clé de l'artiste dont c'est la page ou le groupe, qu'il est inutile de répéter (ou plusieurs clés).
 * « selection » ({ ids, basculer }) : la ligne se coche au lieu de se lancer.
 * « numero » : sa place sur le disque, montrée à la place de la photo.
 */
export function ligneTitre(id, options = {}) {
  const { surLecture, date = 0, retirer = null, poignee = false, complement = null, selection = null, sansArtiste = "", numero = 0 } = options;
  const titre = bibliotheque.titre(id);
  const enCours = lecteur.titreActuel() === id;
  const ligne = creer("li", { classe: "ligne", "data-titre": id });
  ligne.refaire = () => ligneTitre(id, options);
  ligne.classList.toggle("en-cours", enCours);
  ligne.classList.toggle("injouable", !navigator.onLine && !fichiers.empreinteLocale(id));

  const principal = creer("button", { type: "button", classe: "ligne-principal", onclick: surLecture },
    creer("span", { classe: "ligne-etiquette" }, numero > 0 ? creer("span", { classe: "ligne-numero", texte: numero }) : portraitDuTitre(titre)),
    creer("span", { classe: "ligne-textes" },
      creer("span", { classe: "ligne-titre" }, creer("span", { classe: "tronque", texte: titre.t }), marques(id)),
      sansArtiste ? autresArtistes(titre, [sansArtiste].flat()) : creer("span", { classe: "ligne-artiste tronque", texte: titre.a || "Artiste inconnu" })),
    creer("span", { classe: "ligne-album tronque", texte: titre.al || "" }),
    creer("span", { classe: "ligne-date", texte: formaterDate(date) }),
    creer("span", { classe: "ligne-duree", texte: complement === null ? formaterDuree(titre.d) : complement }));

  if (selection) {
    rendreCochable(ligne, principal, id, selection);
    return ligne;
  }
  // Voir gestes.js : glisser ajoute à la file ; maintenir, ou le clic droit, ouvre le menu.
  ligne.surGlisse = () => ajouterALaFile([id]);
  ligne.surMaintien = (ancre = menu) => menuTitre(id, ancre, { retirer });
  const menu = boutonIcone("points", "Actions pour " + titre.t, (evenement) => menuTitre(id, evenement.currentTarget, { retirer }));
  ligne.append(principal, boutonCoeur(id), menu);
  if (poignee) {
    ligne.append(creer("span", { classe: "poignee", "aria-hidden": "true" }, icone("poignee")));
  }
  return ligne;
}

/** « avec Lune » quand il y a d'autres artistes que ceux-là, sinon l'album (visible seulement s'il n'a pas sa colonne). */
function autresArtistes(titre, cles) {
  const autres = nomsDeGroupes(titre.a).filter((nom) => !cles.includes(artistes.cleArtiste(nom)));
  if (autres.length > 0) {
    return creer("span", { classe: "ligne-artiste tronque", texte: "avec " + autres.join(", ") });
  }
  return creer("span", { classe: "ligne-artiste ligne-album-court tronque", texte: titre.al || "" });
}

function rendreCochable(ligne, principal, id, selection) {
  function montrer() {
    const cochee = selection.ids.has(id);
    ligne.classList.toggle("cochee", cochee);
    principal.setAttribute("aria-pressed", String(cochee));
  }
  ligne.classList.add("a-cocher");
  principal.querySelector(".ligne-etiquette").replaceChildren(creer("span", { classe: "coche" }, icone("valide")));
  principal.addEventListener("click", function () {
    selection.basculer(id);
    montrer();
  });
  montrer();
  ligne.append(principal);
}

/**
 * Liste de titres. Les lignes sont ajoutées par paquets pendant le défilement, pour que
 * 900 coups de cœur s'affichent aussi vite que dix.
 * « entete(id, precedent) » peut renvoyer un titre de groupe à placer avant la ligne.
 * « sansArtiste » : voir ligneTitre ; « principal » quand les titres sont groupés par artiste.
 * « lecture » : les titres joués à la suite, quand la liste n'en montre qu'une partie.
 * « numeros » : numéroter les titres, pour un disque.
 */
export function listeTitres(ids, contexte, { dates = null, retirer = null, surDeplacement = null, entete = null, complement = null, selection = null, sansArtiste = "", lecture = ids, numeros = false } = {}) {
  const liste = creer("ol", { classe: "liste" });
  if (dates) {
    liste.classList.add("avec-dates");
  }
  if (complement) {
    liste.classList.add("avec-complement");
  }
  let affiches = 0;
  const sentinelle = creer("li", { classe: "sentinelle", "aria-hidden": "true" });

  function ajouterPaquet() {
    const morceau = document.createDocumentFragment();
    const fin = Math.min(ids.length, affiches + PAR_PAQUET);
    for (let i = affiches; i < fin; i++) {
      const id = ids[i];
      const groupe = entete ? entete(id, ids[i - 1]) : null;
      if (groupe) {
        morceau.append(groupe);
      }
      morceau.append(ligneTitre(id, {
        surLecture: selection ? null : () => lecteur.jouerListe(lecture, lecture.indexOf(id), contexte),
        date: dates ? dates(id) : 0,
        retirer: retirer ? { libelle: retirer.libelle, faire: () => retirer.faire(id) } : null,
        poignee: Boolean(surDeplacement),
        complement: complement ? complement(id) : null,
        selection,
        numero: numeros ? i + 1 : 0,
        sansArtiste: sansArtiste === "principal" ? artistes.clesDuTitre(bibliotheque.titre(id))[0] : sansArtiste,
      }));
    }
    affiches = fin;
    sentinelle.before(morceau);
    if (affiches >= ids.length) {
      observateur.disconnect();
      sentinelle.remove();
    }
  }

  const observateur = new IntersectionObserver(function (entrees) {
    if (entrees.some((entree) => entree.isIntersecting)) {
      ajouterPaquet();
      if (sentinelle.isConnected) {
        // Réobserver relance la vérification si la sentinelle est toujours visible.
        observateur.unobserve(sentinelle);
        observateur.observe(sentinelle);
      }
    }
  }, { rootMargin: "1200px" });

  liste.append(sentinelle);
  observateur.observe(sentinelle); // la liste n'est pas encore dans la page : l'observation commence quand elle y arrive
  ajouterPaquet();
  if (surDeplacement) {
    rendreTriable(liste, surDeplacement);
  }
  // Affiche assez de lignes pour retrouver la position de défilement après un retour en arrière.
  liste.afficherJusqua = function (nombre) {
    while (affiches < Math.min(nombre, ids.length)) {
      ajouterPaquet();
    }
  };
  return liste;
}

/** Déplacement des lignes avec la poignée, au doigt ou à la souris. */
export function rendreTriable(liste, surDeplacement) {
  liste.addEventListener("pointerdown", function (depart) {
    const poignee = depart.target.closest(".poignee");
    if (!poignee) {
      return;
    }
    depart.preventDefault();
    const ligne = poignee.closest("li");
    const lignes = [...liste.querySelectorAll("li:not(.sentinelle)")];
    const de = lignes.indexOf(ligne);
    const hauteur = ligne.offsetHeight;
    let vers = de;
    poignee.setPointerCapture(depart.pointerId);
    ligne.classList.add("deplacee");

    function bouger(evenement) {
      const ecart = evenement.clientY - depart.clientY;
      vers = Math.max(0, Math.min(lignes.length - 1, de + Math.round(ecart / hauteur)));
      for (let i = 0; i < lignes.length; i++) {
        let decalage = 0;
        if (i === de) {
          decalage = ecart;
        } else if (i > de && i <= vers) {
          decalage = -hauteur;
        } else if (i < de && i >= vers) {
          decalage = hauteur;
        }
        lignes[i].style.transform = decalage === 0 ? "" : "translateY(" + decalage + "px)";
      }
    }

    function finir(evenement) {
      poignee.removeEventListener("pointermove", bouger);
      poignee.removeEventListener("pointerup", finir);
      poignee.removeEventListener("pointercancel", finir);
      for (const element of lignes) {
        element.style.transform = "";
      }
      ligne.classList.remove("deplacee");
      if (evenement.type === "pointerup" && vers !== de) {
        surDeplacement(de, vers);
      }
    }
    poignee.addEventListener("pointermove", bouger);
    poignee.addEventListener("pointerup", finir);
    poignee.addEventListener("pointercancel", finir);
  });
}

/** Un titre a été corrigé, ou sa vidéo a changé : sa ligne est refaite là où elle est affichée. */
export function actualiserTitre(id) {
  for (const ligne of document.querySelectorAll('.ligne[data-titre="' + CSS.escape(id) + '"]')) {
    if (ligne.refaire) {
      ligne.replaceWith(ligne.refaire());
    }
  }
}

/** Marque la ligne du titre en cours dans toutes les listes affichées. */
export function actualiserLignes() {
  const actuel = lecteur.titreActuel();
  for (const ligne of document.querySelectorAll(".ligne[data-titre]")) {
    ligne.classList.toggle("en-cours", ligne.dataset.titre === actuel);
    ligne.classList.toggle("injouable", !navigator.onLine && !fichiers.empreinteLocale(ligne.dataset.titre));
  }
}

/* ---------- Divers ---------- */

export function boutonsLecture(ids, contexte) {
  const vide = ids.length === 0;
  return creer("div", { classe: "boutons" },
    creer("button", { type: "button", classe: "bouton principal", "data-lire": "", disabled: vide, onclick: () => lecteur.jouerListe(ids, Math.max(0, ids.findIndex((id) => lecteur.lisible(id))), contexte, { dansLOrdre: true }) }, icone("lire"), "Lire"),
    ids.length === 1 ? null : creer("button", { type: "button", classe: "bouton bouton-aleatoire", disabled: vide, onclick: () => lecteur.jouerEnAleatoire(ids, contexte) }, icone("aleatoire"), creer("span", { texte: "Aléatoire" })));
}

export function dureeTotale(ids) {
  let total = 0;
  for (const id of ids) {
    total += bibliotheque.titre(id).d || 0;
  }
  return total;
}

export function vide(texte, ...enfants) {
  return creer("div", { classe: "vide" }, creer("p", { texte }), ...enfants);
}

export { ouvrirFeuille };
