// Réglages : synchronisation, clé YouTube, préparation des titres, import, apparence, sauvegarde.

import * as bibliotheque from "../bibliotheque.js";
import * as synchro from "../synchro.js";
import * as youtube from "../youtube.js";
import * as associer from "../associer.js";
import * as photos from "../photos.js";
import * as fichiers from "../fichiers.js";
import * as theme from "../theme.js";
import * as miseajour from "../miseajour.js";
import { lire, ecrire, toutEffacer } from "../base.js";
import { serialiser, lireBibliotheque } from "../fusion.js";
import { creer, icone, annoncer, ouvrirFeuille, remplir, insecables } from "../interface.js";
import { pluriel, formaterHeure, formaterTaille } from "../outils.js";

function lienExterne(adresse, texte) {
  return creer("a", { href: adresse, target: "_blank", rel: "noopener", texte });
}

function adresseCleGithub() {
  const parametres = new URLSearchParams({
    name: "Sillon", description: "Synchronise la musique entre le Mac et l'iPhone", contents: "write", expires_in: "365",
  });
  return "https://github.com/settings/personal-access-tokens/new?" + parametres;
}

export function vueReglages() {
  const surTelephone = window.matchMedia("(pointer: coarse)").matches;
  const zoneSynchro = creer("section", { classe: "reglage" });
  const zoneYoutube = creer("section", { classe: "reglage" });
  const zonePreparation = creer("section", { classe: "reglage" });
  const zoneApparence = creer("section", { classe: "reglage" });
  const zoneAppareil = creer("section", { classe: "reglage" });
  const zoneImport = creer("section", { classe: "reglage" },
    creer("h2", { texte: "Ajouter de la musique" }),
    creer("p", { texte: "Importe une liste de titres, un fichier CSV d'un autre service ou une playlist YouTube. Tes propres fichiers audio s'ajoutent dans la page « Hors ligne »." }),
    creer("div", { classe: "boutons" },
      creer("a", { classe: "bouton", href: "#/importer" }, icone("importer"), "Importer une liste"),
      creer("a", { classe: "bouton", href: "#/fichiers" }, icone("appareil"), "Hors ligne")));
  // Les clés d'abord tant qu'elles manquent ; ensuite, ce qui sert tous les jours.
  const clesEnPlace = synchro.etat.relie && youtube.clePresente();
  const zoneVersion = creer("section", { classe: "reglage", hidden: true },
    creer("h2", { texte: "Nouvelle version" }),
    creer("p", { texte: "Une nouvelle version de Sillon est prête. Recharger l'app arrête la musique en cours." }),
    creer("div", { classe: "boutons" }, creer("button", { type: "button", classe: "bouton principal", texte: "Recharger", onclick: miseajour.appliquer })));
  const noeud = creer("div", { classe: "page reglages" }, creer("h1", { texte: "Réglages" }), zoneVersion,
    clesEnPlace ? [zonePreparation, zoneImport, zoneApparence, zoneSynchro, zoneYoutube] : [zoneSynchro, zoneYoutube, zonePreparation, zoneImport, zoneApparence],
    zoneAppareil, rendreApropos());

  /* ----- Synchronisation ----- */

  /** Le formulaire où coller la clé GitHub, suivi de la marche à suivre pour en créer une. */
  function formulaireCle(libelle) {
    const champCle = creer("input", { type: "password", autocomplete: "off", spellcheck: "false", required: true, id: "cle-github" });
    const champDepot = creer("input", { type: "text", autocomplete: "off", autocapitalize: "off", spellcheck: "false", required: true, id: "depot", value: synchro.depotActuel() || synchro.depotParDefaut(), placeholder: "nom/sillon-donnees" });
    const message = creer("p", { classe: "erreur", role: "alert" });
    const bouton = creer("button", { type: "submit", classe: "bouton principal", texte: libelle });
    const formulaire = creer("form", {
      onsubmit: async function (evenement) {
        evenement.preventDefault();
        bouton.disabled = true;
        message.textContent = "";
        bouton.textContent = "Connexion…";
        try {
          await synchro.relier(champCle.value, champDepot.value);
          champCle.value = "";
          annoncer("Appareil relié. Ta bibliothèque est à jour.");
          rendreSynchro();
        } catch (erreur) {
          message.textContent = erreur instanceof TypeError ? "GitHub est injoignable. Vérifie ta connexion." : insecables(erreur.message);
          bouton.disabled = false;
          bouton.textContent = libelle;
        }
      },
    },
    creer("label", {}, creer("span", { texte: "Clé GitHub" }), champCle),
    creer("label", {}, creer("span", { texte: "Dépôt privé" }), champDepot),
    message, bouton);
    const etapes = creer("ol", {},
      creer("li", {}, "Ouvre ", lienExterne(adresseCleGithub(), "la page de création sur GitHub"), "."),
      creer("li", { texte: "Dans « Repository access », choisis « Only select repositories », puis ton dépôt de données." }),
      creer("li", { texte: "Vérifie que la permission « Contents » est sur « Read and write »." }),
      creer("li", { texte: "Crée la clé, copie-la et colle-la ici. Elle marche pendant un an." }));
    return { formulaire, etapes };
  }

  async function copierCle() {
    try {
      await navigator.clipboard.writeText(synchro.cleActuelle());
      annoncer("Clé copiée. Colle-la dans les réglages de Sillon sur ton autre appareil.");
    } catch {
      annoncer("La copie a été refusée. Touche la page une fois, puis réessaie.");
    }
  }

  function rendreSynchro() {
    if (!synchro.etat.relie) {
      const { formulaire, etapes } = formulaireCle("Relier cet appareil");
      zoneSynchro.replaceChildren(
        creer("h2", { texte: "Synchronisation" }),
        creer("p", { texte: "Tes coups de cœur et tes playlists passent d'un appareil à l'autre par ton dépôt GitHub privé. La clé reste sur cet appareil." }),
        formulaire,
        creer("p", { classe: "secondaire", texte: "Sillon marche déjà sur un autre appareil ? Dans ses réglages, choisis « Copier la clé », puis colle-la ici." }),
        creer("details", {}, creer("summary", { texte: "Créer la clé GitHub" }), etapes));
      return;
    }

    const statut = creer("p", { classe: "statut" });
    majStatut(statut);
    const { formulaire, etapes } = formulaireCle("Remplacer la clé");
    zoneSynchro.replaceChildren(
      creer("h2", { texte: "Synchronisation" }),
      statut,
      creer("p", { classe: "secondaire", texte: "Dépôt privé : " + synchro.depotActuel() }),
      creer("div", { classe: "boutons" },
        creer("button", { type: "button", classe: "bouton", texte: "Synchroniser maintenant", onclick: () => synchro.synchroniser() }),
        creer("button", { type: "button", classe: "bouton", texte: "Copier la clé", onclick: copierCle }),
        creer("button", {
          type: "button", classe: "bouton", texte: "Délier cet appareil",
          onclick: async function () {
            await synchro.delier();
            annoncer("Appareil délié. Ta bibliothèque reste sur cet appareil.");
          },
        })),
      creer("p", { classe: "secondaire petit", texte: "« Copier la clé » sert à relier ton autre appareil. Ne la donne à personne : elle ouvre ton dépôt privé." }),
      creer("details", {}, creer("summary", { texte: "Remplacer la clé GitHub" }), etapes, formulaire));
  }

  function majStatut(element) {
    const { statut, message, derniere } = synchro.etat;
    const textes = { encours: "Synchronisation en cours…", attente: message || "Changements en attente d'envoi.", erreur: message };
    if (statut === "ok") {
      element.textContent = "À jour, " + formaterHeure(new Date(derniere)) + ".";
    } else {
      element.textContent = insecables(textes[statut] || "");
    }
    element.classList.toggle("erreur", statut === "erreur");
  }

  let etaitRelie = synchro.etat.relie;
  function surSynchro() {
    const statut = zoneSynchro.querySelector(".statut");
    if (etaitRelie !== synchro.etat.relie || !statut) {
      if (etaitRelie !== synchro.etat.relie) {
        etaitRelie = synchro.etat.relie;
        rendreSynchro();
      }
      return;
    }
    majStatut(statut);
  }

  /* ----- YouTube ----- */

  function rendreYoutube() {
    const presente = youtube.clePresente();
    const champ = creer("input", { type: "password", autocomplete: "off", spellcheck: "false", required: true, id: "cle-youtube" });
    const message = creer("p", { classe: "erreur", role: "alert" });
    const bouton = creer("button", { type: "submit", classe: "bouton principal", texte: "Enregistrer la clé" });
    const formulaire = creer("form", {
      onsubmit: async function (evenement) {
        evenement.preventDefault();
        const cle = champ.value.trim();
        bouton.disabled = true;
        message.textContent = "";
        try {
          await youtube.verifierCle(cle);
          bibliotheque.definirReglage("cleYoutube", cle);
          champ.value = "";
          annoncer("La clé YouTube marche.");
        } catch (erreur) {
          message.textContent = insecables(erreur.message);
          bouton.disabled = false;
        }
      },
    }, creer("label", {}, creer("span", { texte: presente ? "Nouvelle clé YouTube" : "Clé YouTube" }), champ), message, bouton);

    remplir(zoneYoutube,
      creer("h2", { texte: "YouTube" }),
      presente
        ? creer("p", { texte: "Clé enregistrée. " + pluriel(youtube.recherchesRestantes(), "recherche restante", "recherches restantes") + " sur " + youtube.RECHERCHES_PAR_JOUR + " aujourd'hui." })
        : creer("p", { texte: "La recherche et le choix des vidéos passent par l'API officielle de YouTube, gratuite jusqu'à " + youtube.RECHERCHES_PAR_JOUR + " recherches par jour. La clé est gardée dans ton dépôt privé : il suffit de la coller sur un seul appareil." }),
      presente ? null : lienDuGuide(),
      presente ? creer("details", {}, creer("summary", { texte: "Remplacer la clé" }), formulaire) : formulaire,
      creer("p", { classe: "secondaire petit" }, "La recherche et la lecture utilisent YouTube : ",
        lienExterne("https://www.youtube.com/t/terms", "conditions d'utilisation de YouTube"), " et ",
        lienExterne("https://policies.google.com/privacy", "règles de confidentialité de Google"), "."));
  }

  /* ----- Préparation des titres ----- */

  async function rendrePreparation() {
    const choix = await lire("etat", "preparation");
    const active = choix === undefined ? bibliotheque.nomAppareil() === "Mac" : choix;
    const { total, prets, aVerifier } = associer.bilan();
    const case_ = creer("input", {
      type: "checkbox", checked: active, id: "preparation",
      onchange: async function () {
        await ecrire("etat", "preparation", case_.checked);
        associer.activerPreparation(case_.checked);
        rendrePreparation();
      },
    });
    const reste = associer.titresAPreparer().length;
    remplir(zonePreparation,
      creer("h2", { texte: "Préparer mes titres" }),
      creer("p", { texte: "Sillon cherche à l'avance la vidéo de chaque titre. Une seule recherche en prépare souvent plusieurs : YouTube en offre " + youtube.RECHERCHES_PAR_JOUR + " par jour, et elles reviennent à " + youtube.heureDuRetour() + "." }),
      creer("progress", { max: Math.max(1, total), value: prets, "aria-label": "Titres prêts" }),
      creer("p", { classe: "secondaire", role: "status", texte: etatDeLaPreparation(prets, total) }),
      boutonsDePreparation(reste),
      aVerifier.length > 0 ? creer("p", {}, creer("a", { href: "#/a-verifier", texte: pluriel(aVerifier.length, "titre à vérifier", "titres à vérifier") })) : null,
      creer("label", { classe: "case" }, case_, creer("span", { texte: "Préparer aussi tout seul quand l'app est ouverte sur cet appareil" })));
  }

  function etatDeLaPreparation(prets, total) {
    const { enMarche, manuelle, message, relies, photos: sansPhoto } = associer.preparation;
    let texte = prets.toLocaleString("fr-FR") + " titres prêts sur " + total.toLocaleString("fr-FR") + ". ";
    if (enMarche && sansPhoto > 0) {
      texte += "Je cherche la photo de " + pluriel(sansPhoto, "artiste") + ".";
    } else if (enMarche) {
      texte += "Préparation en cours" + (manuelle ? " : " + pluriel(relies, "titre") + " de plus, " + pluriel(youtube.recherchesRestantes(), "recherche restante", "recherches restantes") : "") + ".";
    } else {
      texte += message;
    }
    return texte;
  }

  /** « Préparer maintenant », « Arrêter », puis « Utiliser aussi les 40 dernières » quand il ne reste que la réserve. */
  function boutonsDePreparation(reste) {
    if (associer.preparation.enMarche) {
      return creer("div", { classe: "boutons" }, creer("button", { type: "button", classe: "bouton", texte: "Arrêter", onclick: associer.arreterPreparation }));
    }
    const sansPhoto = reste === 0 ? photos.artistesAChercher().length : 0;
    if ((reste === 0 && sansPhoto === 0) || !youtube.clePresente()) {
      return null;
    }
    const recherches = youtube.recherchesRestantes();
    if (recherches === 0) {
      return creer("p", { texte: youtube.messageQuota() });
    }
    if (recherches > associer.RESERVE) {
      return creer("div", { classe: "boutons" },
        creer("button", { type: "button", classe: "bouton principal", onclick: () => associer.preparerMaintenant() }, icone("lire"), reste > 0 ? "Préparer maintenant" : "Chercher la photo de " + pluriel(sansPhoto, "artiste")),
        surTelephone ? creer("p", { classe: "secondaire petit", texte: "Garde l'app ouverte pendant la préparation." }) : null);
    }
    return creer("div", { classe: "bloc" },
      creer("p", { texte: "Il reste " + pluriel(recherches, "recherche") + ", gardées pour chercher de nouveaux titres aujourd'hui. Tu peux quand même les utiliser." }),
      creer("div", { classe: "boutons" },
        creer("button", { type: "button", classe: "bouton", onclick: () => associer.preparerMaintenant({ reserve: 0 }) }, icone("lire"), "Utiliser aussi " + (recherches > 1 ? "ces " + recherches + " recherches" : "cette recherche"))));
  }

  /* ----- Apparence ----- */

  function rendreApparence() {
    const choix = [["auto", "Comme le système"], ["clair", "Clair"], ["sombre", "Sombre"]];
    zoneApparence.replaceChildren(
      creer("h2", { texte: "Apparence" }),
      creer("div", { classe: "segments", role: "group", "aria-label": "Apparence" }, choix.map(([valeur, libelle]) => creer("button", {
        type: "button", "aria-pressed": String(theme.themeChoisi() === valeur), texte: libelle,
        onclick: function () {
          theme.choisir(valeur);
          rendreApparence();
        },
      }))));
  }

  /* ----- À propos ----- */

  function rendreApropos() {
    const raccourcis = [
      ["Espace", "Lire ou mettre en pause"], ["← et →", "Reculer ou avancer de 10 secondes"], ["Maj + ← et →", "Titre précédent ou suivant"],
      ["L", "Ajouter le titre en cours aux coups de cœur, ou le retirer"], ["/", "Ouvrir la recherche"],
    ];
    return creer("section", { classe: "reglage" },
      creer("h2", { texte: "Aide" }),
      surTelephone
        ? creer("p", { texte: "Glisse un titre vers la droite pour l'ajouter à la file d'attente." })
        : creer("details", {}, creer("summary", { texte: "Raccourcis du clavier" }),
          creer("dl", { classe: "fiche" }, raccourcis.flatMap(([touche, effet]) => [creer("dt", { texte: touche }), creer("dd", { texte: effet })]))),
      lienDuGuide());
  }

  function lienDuGuide() {
    const adresse = synchro.adresseDuGuide();
    return adresse ? creer("p", {}, lienExterne(adresse, "Guide d'installation et code source")) : null;
  }

  /* ----- Cet appareil ----- */

  async function rendreAppareil() {
    const place = await fichiers.placeDisponible();
    const importer = creer("input", {
      type: "file", accept: ".json,application/json", hidden: true,
      onchange: async function () {
        try {
          const contenu = lireBibliotheque(await importer.files[0].text());
          bibliotheque.integrer({ ...contenu, reglages: {}, recherches: {} });
          synchro.synchroniser();
          annoncer("Sauvegarde ajoutée à ta bibliothèque.");
        } catch {
          annoncer("Ce fichier n'est pas une sauvegarde Sillon.");
        }
        importer.value = "";
      },
    });
    remplir(zoneAppareil,
      creer("h2", { texte: "Cet appareil" }),
      place ? creer("p", { texte: "Sillon occupe " + formaterTaille(place.utilise) + ". " + (place.protege ? "Le stockage est protégé : le système ne l'effacera pas tout seul." : "Le système peut effacer ces données s'il manque de place.") }) : null,
      creer("div", { classe: "boutons" },
        creer("button", { type: "button", classe: "bouton", texte: "Télécharger une sauvegarde", onclick: exporter }),
        creer("button", { type: "button", classe: "bouton", texte: "Ajouter une sauvegarde", onclick: () => importer.click() }), importer,
        creer("button", { type: "button", classe: "bouton danger", texte: "Effacer Sillon de cet appareil", onclick: demanderEffacement })));
  }

  function exporter() {
    const contenu = serialiser(bibliotheque.donneesPourSauvegarde());
    const adresse = URL.createObjectURL(new Blob([contenu], { type: "application/json" }));
    const lien = creer("a", { href: adresse, download: "sillon-sauvegarde-" + new Date().toISOString().slice(0, 10) + ".json" });
    lien.click();
    setTimeout(() => URL.revokeObjectURL(adresse), 10000);
  }

  function demanderEffacement() {
    const nombre = fichiers.liste().length;
    const phrase = synchro.etat.relie
      ? "Ta bibliothèque reste dans ton dépôt GitHub."
      : "Cet appareil n'est pas relié : tes coups de cœur et tes playlists seront perdus.";
    const fermer = ouvrirFeuille(creer("div", { classe: "fenetre" },
      creer("h2", { texte: "Effacer Sillon de cet appareil ?" }),
      creer("p", { texte: phrase + (nombre > 0 ? " " + pluriel(nombre, "fichier audio importé sera effacé", "fichiers audio importés seront effacés") + "." : "") }),
      creer("div", { classe: "fenetre-boutons" },
        creer("button", { type: "button", classe: "bouton", texte: "Annuler", onclick: () => fermer() }),
        creer("button", {
          type: "button", classe: "bouton danger", texte: "Tout effacer",
          onclick: async function () {
            if (synchro.etat.relie) {
              await synchro.synchroniser();
            }
            await toutEffacer();
            theme.oublier();
            location.hash = "#/";
            location.reload();
          },
        }))), { titre: "Effacer" });
  }

  function surVersion() {
    zoneVersion.hidden = !miseajour.estPrete();
  }

  surVersion();
  rendreSynchro();
  rendreYoutube();
  rendrePreparation();
  rendreApparence();
  rendreAppareil();
  miseajour.evenements.addEventListener("prete", surVersion);
  synchro.evenements.addEventListener("changement", surSynchro);
  associer.evenements.addEventListener("preparation", rendrePreparation);

  return {
    noeud, titre: "Réglages",
    surEvenement(type) {
      if (type === "reglage" || type === "tout") {
        rendreYoutube();
      }
      if (type === "tout" || type === "titre") {
        rendrePreparationBientot();
      }
      if (type === "recherches") {
        rendreYoutubeSiPossible();
      }
    },
    detruire() {
      miseajour.evenements.removeEventListener("prete", surVersion);
      synchro.evenements.removeEventListener("changement", surSynchro);
      associer.evenements.removeEventListener("preparation", rendrePreparation);
      clearTimeout(minuteurPreparation);
    },
  };

  /** Met à jour le nombre de recherches, sans effacer une clé en train d'être collée. */
  function rendreYoutubeSiPossible() {
    if (!zoneYoutube.contains(document.activeElement)) {
      rendreYoutube();
    }
  }

  function rendrePreparationBientot() {
    clearTimeout(minuteurPreparation);
    minuteurPreparation = setTimeout(rendrePreparation, 500);
  }
}

let minuteurPreparation = null;
