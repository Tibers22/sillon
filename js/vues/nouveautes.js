// Nouveautés : les sorties récentes des artistes suivis, la page d'un disque, la discographie d'un artiste
// et la liste des artistes suivis.

import * as artistes from "../artistes.js";
import * as bibliotheque from "../bibliotheque.js";
import * as apple from "../apple.js";
import * as disques from "../disques.js";
import * as lecteur from "../lecteur.js";
import * as nouveautes from "../nouveautes.js";
import * as youtube from "../youtube.js";
import { portrait } from "../photos.js";
import { creer, icone, boutonIcone, annoncer, ouvrirMenu, insecables } from "../interface.js";
import { ajouterALaFile, boutonsLecture, boutonSuivre, choisirPlaylist, dureeTotale, listeTitres, vide } from "../composants.js";
import { chercherDepuisAilleurs } from "./recherche.js";
import { formaterDureeLongue, normaliser, pluriel, temporiser } from "../outils.js";

const JOUR = 24 * 3600 * 1000;
const GENRES = { album: "Album", ep: "EP", single: "Single" };
const memoire = { genre: "tout" };

/* ---------- Morceaux communs ---------- */

function versDate(jour) {
  const [annee, mois, numero] = jour.split("-").map(Number);
  return new Date(annee, mois - 1, numero);
}

/** « 25 décembre », « 1er janvier 2026 ». */
function ecrireDate(jour, options = {}) {
  return versDate(jour).toLocaleDateString("fr-FR", { day: "numeric", month: "long", ...options }).replace(/^1 /, "1er ");
}

/** « Album, 10 titres » ou « Single ». */
function decrire({ genre, nombre, pistes }) {
  const total = pistes ? pistes.length : nombre;
  return GENRES[genre] + (total > 1 ? ", " + pluriel(total, "titre") : "");
}

/** L'image de sa version audio officielle, qui montre la pochette, dès qu'elle est trouvée. Sinon la photo de l'artiste. */
function pochetteDuDisque(fiche, { grande = false } = {}) {
  const cadre = creer("span", { classe: "pochette" + (grande ? " grande" : "") });
  const piste = (fiche.pistes || []).find(({ yt }) => yt && yt.v && yt.o === 1);
  function sansImage() {
    const nom = disques.nomsDesArtistes(fiche).split(", ")[0];
    const cle = artistes.cleArtiste(nom);
    cadre.classList.remove("grande");
    cadre.classList.add("photo");
    cadre.replaceChildren(portrait((fiche.cles || []).includes(cle) ? cle : (fiche.cles || [cle])[0], nom, { grande }));
  }
  if (piste) {
    const image = creer("img", { src: grande ? youtube.urlGrandeVignette(piste.yt.v) : youtube.urlVignette(piste.yt.v), alt: "", loading: "lazy", decoding: "async", draggable: "false" });
    image.addEventListener("error", sansImage, { once: true });
    cadre.append(image);
  } else {
    sansImage();
  }
  return cadre;
}

export function adresseDuDisque(id) {
  return "#/sortie/" + id;
}

/** Un point devant ce qui est arrivé depuis la dernière visite. */
function pointNouveau({ nouvelle }) {
  return nouvelle ? creer("span", { classe: "point", role: "img", "aria-label": "Nouveau : ", title: "Depuis ta dernière visite" }) : null;
}

/** Une pochette avec le nom, l'artiste et le genre. */
export function tuileSortie(fiche) {
  return creer("li", {}, creer("a", { href: adresseDuDisque(fiche.id) },
    pochetteDuDisque(fiche),
    creer("span", { classe: "tuile-nom tronque" }, pointNouveau(fiche), fiche.nom),
    creer("span", { classe: "secondaire petit tronque", texte: disques.nomsDesArtistes(fiche) }),
    creer("span", { classe: "secondaire petit", texte: decrire(fiche) })));
}

/** Une ligne avec la petite pochette et la date, pour la page de l'artiste. */
export function ligneSortie(fiche) {
  return creer("li", {}, creer("a", { href: adresseDuDisque(fiche.id) }, pochetteDuDisque(fiche),
    creer("span", { classe: "rayon-textes" },
      creer("span", { classe: "tronque" }, pointNouveau(fiche), fiche.nom),
      creer("span", { classe: "secondaire tronque", texte: decrire(fiche) + ", le " + ecrireDate(fiche.date) }))));
}

/** Où en est la recherche des sorties. Vide quand il n'y a rien à dire. */
function phraseDuTravail() {
  const { enCours, reste, erreur } = nouveautes.travail;
  if (enCours) {
    return "Je cherche les sorties de tes artistes" + (reste > 0 ? " : encore " + reste + "." : ".");
  }
  return erreur;
}

/* ---------- Page « Nouveautés » ---------- */

/** « Ces 7 derniers jours », « La semaine d'avant », puis le mois. */
function periode(jour) {
  const age = (new Date().setHours(0, 0, 0, 0) - versDate(jour)) / JOUR;
  if (age < 7) {
    return "Ces 7 derniers jours";
  }
  if (age < 14) {
    return "La semaine d'avant";
  }
  const mois = versDate(jour).toLocaleDateString("fr-FR", { month: "long" });
  const ceMois = versDate(jour).getMonth() === new Date().getMonth();
  return ceMois ? "Plus tôt en " + mois : mois[0].toUpperCase() + mois.slice(1);
}

export function vueNouveautes() {
  const resume = creer("p", { classe: "secondaire" });
  const boutons = creer("div", { classe: "boutons-et-menu" });
  const segments = creer("div", { classe: "segments", role: "group", "aria-label": "Genre" });
  const statut = creer("p", { classe: "avancement", role: "status" });
  const zone = creer("div", { classe: "blocs" });
  const noeud = creer("div", { classe: "page" }, creer("h1", { texte: "Nouveautés" }), resume, boutons, segments, statut, zone,
    creer("p", { classe: "secondaire petit credit" }, "Noms et dates : ", creer("a", { href: "https://music.apple.com/fr/new", target: "_blank", rel: "noopener", texte: "catalogue d'Apple" }), ". Images et musique : YouTube."));
  const contexte = { type: "nouveautes", nom: "Nouveautés" };
  const sansSortie = vide("Aucune sortie depuis deux mois.");

  function menu(evenement) {
    ouvrirMenu(evenement.currentTarget, "Nouveautés", [
      { icone: "artiste", libelle: "Artistes suivis", faire: () => { location.hash = "#/suivis"; } },
      { icone: "repeter", libelle: "Actualiser maintenant", faire: () => nouveautes.completer({ force: true }) },
    ]);
  }

  function tousLesTitres(sorties) {
    return [...new Set(sorties.flatMap((fiche) => disques.titresDuDisque(fiche)))];
  }

  function rendre() {
    const suivis = nouveautes.artistesSuivis();
    const toutes = nouveautes.sortiesRecentes();
    const comptes = { tout: toutes.length, disques: toutes.filter(({ genre }) => genre !== "single").length };
    if (memoire.genre === "disques" && comptes.disques === 0) {
      memoire.genre = "tout";
    }
    const visibles = toutes.filter(({ genre }) => memoire.genre === "tout" || (genre === "single") === (memoire.genre === "singles"));

    const lien = creer("a", { href: "#/suivis", texte: pluriel(suivis.length, "artiste suivi", "artistes suivis") });
    if (suivis.length === 0) {
      resume.replaceChildren();
    } else if (toutes.length === 0) {
      resume.replaceChildren(lien, ".");
    } else {
      resume.replaceChildren(pluriel(toutes.length, "sortie") + " en deux mois, ", lien, ".");
    }
    boutons.hidden = suivis.length === 0;
    const rien = visibles.length === 0;
    boutons.replaceChildren(
      creer("button", { type: "button", classe: "bouton principal", "data-lire": "", disabled: rien, onclick: () => lecteur.jouerListe(tousLesTitres(visibles), 0, contexte, { dansLOrdre: true }) }, icone("lire"), "Lire"),
      creer("button", { type: "button", classe: "bouton", disabled: rien, onclick: () => lecteur.jouerEnAleatoire(tousLesTitres(visibles), contexte) }, icone("aleatoire"), "Aléatoire"),
      boutonIcone("points", "Autres actions", menu));

    segments.hidden = comptes.disques === 0 || comptes.disques === comptes.tout;
    segments.replaceChildren(...[["tout", "Tout"], ["disques", "Albums et EP"], ["singles", "Singles"]].map(([valeur, nom]) => creer("button", {
      type: "button", "aria-pressed": String(memoire.genre === valeur), texte: nom,
      onclick: function () {
        memoire.genre = valeur;
        rendre();
      },
    })));
    rendreStatut();

    if (suivis.length === 0) {
      zone.replaceChildren(vide("Tu ne suis encore aucun artiste. Ajoute des titres à ta bibliothèque, ou choisis tes artistes.",
        creer("a", { classe: "bouton principal", href: "#/suivis", texte: "Choisir mes artistes" })));
      return;
    }
    if (rien) {
      zone.replaceChildren(sansSortie);
      return;
    }
    const groupes = new Map();
    for (const fiche of visibles) {
      const nom = periode(fiche.date);
      groupes.set(nom, [...(groupes.get(nom) || []), fiche]);
    }
    zone.replaceChildren(...[...groupes].map(([nom, fiches]) => creer("section", { classe: "bloc" },
      creer("h2", { texte: nom }), creer("ul", { classe: "grille-albums" }, fiches.map(tuileSortie)))));
  }

  function rendreStatut() {
    const phrase = phraseDuTravail();
    statut.textContent = insecables(phrase);
    sansSortie.hidden = phrase !== ""; // on ne sait pas encore
  }

  const rendreBientot = temporiser(rendre, 400);
  rendre();
  return {
    noeud, titre: "Nouveautés",
    surOuverture: () => nouveautes.completer(),
    surEvenement(type) {
      if (["tout", "sorties", "artiste"].includes(type)) {
        rendreBientot();
      } else if (type === "nouveautes") {
        rendreStatut();
        if (!nouveautes.travail.enCours) {
          rendreBientot();
        }
      }
    },
    detruire: nouveautes.marquerVues,
  };
}

/* ---------- Page d'un disque ---------- */

export function vueSortie(id) {
  const connue = disques.ficheConnue(id);
  const image = creer("div", { classe: "fiche-pochette" });
  const nom = creer("h1", { texte: connue ? connue.nom : "Disque" });
  const auteurs = creer("p", { classe: "auteurs" });
  const resume = creer("p", { classe: "secondaire", texte: "Chargement…" });
  const boutons = creer("div", { classe: "boutons-et-menu" });
  const zone = creer("div", { classe: "zone-liste" });
  const pied = creer("p", { classe: "secondaire petit credit" });
  const noeud = creer("div", { classe: "page" },
    creer("header", { classe: "fiche-tete" }, image, creer("div", { classe: "fiche-textes" }, nom, auteurs, resume, boutons)), zone, pied);
  let fiche = null;
  let ids = [];

  function rendreTete(donnees) {
    nom.textContent = donnees.nom;
    image.replaceChildren(pochetteDuDisque(donnees, { grande: true }));
    const noms = disques.nomsDesArtistes(donnees).split(", ");
    auteurs.replaceChildren(...noms.flatMap((artiste, rang) => [rang > 0 ? ", " : "", creer("a", { classe: "lien-artiste", href: adresseDeLArtiste(artiste), texte: artiste })]));
  }

  function menu(evenement) {
    const ancre = evenement.currentTarget;
    ouvrirMenu(ancre, fiche.nom, [
      { icone: "plus", libelle: "Ajouter à la file", faire: () => ajouterALaFile(ids) },
      { icone: "coeur", libelle: "Tout ajouter aux coups de cœur", faire: toutAimer },
      { icone: "bibliotheque", libelle: "Ajouter à une playlist", faire: () => choisirPlaylist(ids, ancre) },
    ]);
  }

  function toutAimer() {
    const nouveaux = ids.filter((titre) => !bibliotheque.estCoupDeCoeur(titre));
    bibliotheque.ajouterCoeurs(nouveaux);
    annoncer(nouveaux.length === 0 ? "Tout est déjà dans tes coups de cœur." : pluriel(nouveaux.length, "titre ajouté", "titres ajoutés") + " aux coups de cœur.",
      nouveaux.length === 0 ? null : { libelle: "Annuler", faire: () => bibliotheque.retirerCoeurs(nouveaux) });
  }

  async function charger() {
    try {
      fiche = await disques.lireFiche(id);
    } catch (erreur) {
      resume.textContent = "";
      zone.replaceChildren(vide(erreur.message, creer("button", { type: "button", classe: "bouton", texte: "Réessayer", onclick: charger })));
      return;
    }
    if (!fiche) {
      resume.textContent = "";
      zone.replaceChildren(vide("Ce disque n'est plus dans le catalogue."));
      return;
    }
    rendre();
  }

  function rendre() {
    ids = disques.titresDuDisque(fiche);
    rendreTete(fiche);
    document.title = fiche.nom + " | Sillon";
    const duree = dureeTotale(ids);
    resume.textContent = decrire(fiche) + (duree > 0 ? ", " + formaterDureeLongue(duree) : "") + ". Sorti le " + ecrireDate(fiche.date, { year: "numeric" }) + ".";
    const contexte = { type: "disque", id, nom: fiche.nom };
    boutons.replaceChildren(boutonsLecture(ids, contexte), boutonIcone("points", "Actions pour ce disque", menu));
    const liste = listeTitres(ids, contexte, { numeros: true, sansArtiste: disques.nomsDesArtistes(fiche).split(", ").map(artistes.cleArtiste) });
    liste.classList.add("sans-album");
    zone.replaceChildren(ids.length > 0 ? liste : vide("Apple ne donne pas la liste de ses titres.",
      creer("button", { type: "button", classe: "bouton", onclick: () => chercherDepuisAilleurs(disques.nomsDesArtistes(fiche) + " " + fiche.nom, "albums") }, icone("recherche"), "Chercher l'album sur YouTube")));
    pied.replaceChildren(...(fiche.lien ? [creer("a", { href: fiche.lien, target: "_blank", rel: "noopener", texte: "Voir ce disque chez Apple" })] : []));
  }

  if (connue) {
    rendreTete(connue);
  }
  charger();
  const imageBientot = temporiser(function () {
    fiche = disques.ficheConnue(id) || fiche;
    image.replaceChildren(pochetteDuDisque(fiche, { grande: true }));
  }, 900);
  return {
    noeud, titre: connue ? connue.nom : "Disque",
    surEvenement(type) {
      if (type === "sorties" && fiche) {
        imageBientot(); // une vidéo vient d'être trouvée : la pochette aussi
      }
    },
  };
}

/** Page de l'artiste s'il est dans la bibliothèque, sinon sa discographie. */
export function adresseDeLArtiste(nom) {
  const cle = artistes.cleArtiste(nom);
  return artistes.artiste(cle) ? artistes.adresseArtiste(cle) : "#/discographie/" + encodeURIComponent(cle) + "/" + encodeURIComponent(nom);
}

/* ---------- Discographie d'un artiste ---------- */

export function vueDiscographie(cle, nomDonne) {
  const dansLaBibliotheque = artistes.artiste(cle);
  const nom = dansLaBibliotheque ? dansLaBibliotheque.nom : nomDonne || bibliotheque.choixPhoto(cle).n || cle;
  const segments = creer("div", { classe: "segments", role: "group", "aria-label": "Genre" });
  const zone = creer("div", {}, creer("p", { classe: "secondaire", texte: "Chargement…" }));
  const noeud = creer("div", { classe: "page" },
    creer("header", { classe: "fiche-tete compacte" },
      creer("div", { classe: "fiche-pochette ronde" }, portrait(cle, nom, { grande: true })),
      creer("div", { classe: "fiche-textes" }, creer("h1", { texte: nom }), creer("p", { classe: "secondaire", texte: "Discographie" })),
      creer("div", { classe: "boutons-et-menu" }, boutonSuivre(cle, nom))),
    segments, zone, creer("button", { type: "button", classe: "bouton-texte pas-lui", texte: "Ce n'est pas le bon artiste ?", onclick: corriger }));
  let sorties = [];
  let genre = "album";
  let demande = 0; // la dernière chose demandée : une réponse en retard est ignorée

  function attendre() {
    segments.replaceChildren();
    zone.replaceChildren(creer("p", { classe: "secondaire", texte: "Chargement…" }));
    demande++;
    return demande;
  }

  /** Des artistes portent parfois le même nom : la personne reconnaît le sien à ses titres. */
  async function corriger() {
    const numero = attendre();
    try {
      const trouves = await nouveautes.homonymes(nom);
      if (numero !== demande) {
        return;
      }
      const choix = (identifiant, ...contenu) => creer("li", {}, creer("button", {
        type: "button",
        onclick: function () {
          nouveautes.corriger(cle, identifiant);
          charger();
        },
      }, creer("span", { classe: "rayon-textes" }, ...contenu)));
      zone.replaceChildren(creer("h2", { texte: trouves.length === 0 ? "Personne ne porte ce nom chez Apple." : "Lequel est-ce ?" }), creer("ul", { classe: "rayons" },
        trouves.map(({ id, genre: style, titres }) => choix(id, creer("span", { texte: titres.join(", ") }), creer("span", { classe: "secondaire", texte: style }))),
        choix("-", trouves.length === 0 ? "Ne plus chercher ses sorties" : "Aucun de ceux-là")));
    } catch (erreur) {
      if (numero === demande) {
        zone.replaceChildren(vide(erreur.message));
      }
    }
  }

  function rendre() {
    const presents = ["album", "ep", "single"].filter((valeur) => sorties.some((fiche) => fiche.genre === valeur));
    if (!presents.includes(genre)) {
      genre = presents[0];
    }
    segments.replaceChildren(...presents.map((valeur) => creer("button", {
      type: "button", "aria-pressed": String(genre === valeur), texte: { album: "Albums", ep: "EP", single: "Singles" }[valeur],
      onclick: function () {
        genre = valeur;
        rendre();
      },
    })));
    zone.replaceChildren(creer("ul", { classe: "rayons" }, sorties.filter((fiche) => fiche.genre === genre).map((fiche) => creer("li", {},
      creer("a", { href: adresseDuDisque(fiche.id), onclick: () => disques.retenir({ ...fiche, cles: [cle] }) }, icone("album"),
        creer("span", { classe: "rayon-textes" }, creer("span", { classe: "tronque", texte: fiche.nom }),
          creer("span", { classe: "secondaire tronque", texte: fiche.date.slice(0, 4) + ", " + pluriel(fiche.nombre, "titre") + (artistes.cleArtiste(fiche.artiste) === cle ? "" : ", " + fiche.artiste) })))))));
  }

  async function charger() {
    const numero = attendre();
    try {
      const identifiant = await nouveautes.identifiantDe(cle, nom);
      const trouvees = identifiant === "-" ? [] : (await apple.sortiesDesArtistes([identifiant], 200, { presse: true })).get(identifiant) || [];
      if (numero !== demande) {
        return;
      }
      sorties = trouvees;
      if (sorties.length > 0) {
        rendre();
      } else {
        zone.replaceChildren(vide(identifiant === "-" ? "Le catalogue d'Apple n'a pas cet artiste, ou pas sous ce nom." : "Aucun disque à son nom."));
      }
    } catch (erreur) {
      if (numero === demande) {
        zone.replaceChildren(vide(erreur.message, creer("button", { type: "button", classe: "bouton", texte: "Réessayer", onclick: charger })));
      }
    }
  }
  charger();
  return { noeud, titre: nom };
}

/* ---------- Artistes suivis ---------- */

const REGLES = [[3, "Ceux dont j'ai au moins 3 titres"], [1, "Tous mes artistes"], [0, "Seulement ceux que je choisis"]];

export function vueSuivis() {
  const resume = creer("p", { classe: "secondaire" });
  const choixRegle = creer("select", { id: "regle-suivi", onchange: () => nouveautes.definirRegle(Number(choixRegle.value)) }, REGLES.map(([valeur, nom]) => creer("option", { value: valeur, texte: nom })));
  const champ = creer("input", { type: "search", placeholder: "Filtrer", "aria-label": "Filtrer les artistes", autocomplete: "off", enterkeyhint: "done", oninput: temporiser(() => rendre(), 120) });
  const zone = creer("ul", { classe: "rayons suivis" });
  const noeud = creer("div", { classe: "page" }, creer("h1", { texte: "Artistes suivis" }), resume,
    creer("label", { classe: "regle" }, creer("span", { texte: "Suivre automatiquement" }), choixRegle),
    creer("div", { classe: "outils-liste" }, champ,
      creer("button", { type: "button", classe: "bouton", onclick: () => chercherDepuisAilleurs("", "artistes") }, icone("recherche"), "Un autre artiste")),
    zone);

  function resumer() {
    resume.textContent = pluriel(nouveautes.artistesSuivis().length, "artiste suivi", "artistes suivis") + ". Leurs sorties arrivent dans Nouveautés.";
  }

  function rendre() {
    choixRegle.value = String(nouveautes.regle());
    const suivis = nouveautes.artistesSuivis();
    const cles = new Set(suivis.map(({ cle }) => cle));
    const autres = artistes.listeArtistes().filter(({ cle }) => !cles.has(cle)).sort((a, b) => b.titres.length - a.titres.length);
    const cherche = normaliser(champ.value);
    resumer();
    zone.replaceChildren(...[...suivis, ...autres].filter(({ nom }) => normaliser(nom).includes(cherche)).map(({ cle, nom, titres, identifiant }) => creer("li", { classe: "suivi" },
      creer("a", { href: adresseDeLArtiste(nom) }, creer("span", { classe: "ligne-etiquette" }, portrait(cle, nom)),
        creer("span", { classe: "rayon-textes" }, creer("span", { classe: "tronque", texte: nom }),
          creer("span", { classe: "secondaire", texte: identifiant === "-" ? "Absent du catalogue d'Apple" : titres.length > 0 ? pluriel(titres.length, "titre") : "Pas dans ta bibliothèque" }))),
      boutonSuivre(cle, nom))));
  }

  rendre();
  return {
    noeud, titre: "Artistes suivis",
    surEvenement(type) {
      if (type === "tout" || type === "reglage") {
        rendre();
      } else if (type === "artiste") {
        resumer(); // la liste garde son ordre : un appui par erreur se rattrape au même endroit
      }
    },
  };
}
