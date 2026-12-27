// Le disque : une liste de titres dessinée comme une face de vinyle.
//
// Chaque titre occupe une plage dont la largeur suit sa durée, du bord vers le centre.
// Le point jaune (le diamant) montre où en est la lecture.

import { creer } from "./interface.js";
import { portraitDuTitre } from "./photos.js";
import { evenements as theme } from "./theme.js";
import { empreinteTexte, pluriel } from "./outils.js";

const BORD = 0.965;
const FIN_DES_SILLONS = 0.4;
const DUREE_INCONNUE = 180;

export class Disque {
  /** surChoix(index) est appelé quand on pose le diamant sur une plage. */
  constructor({ surChoix = null, surSurvol = null } = {}) {
    this.toile = document.createElement("canvas");
    this.centre = creer("div", { classe: "disque-centre" });
    this.element = creer("div", { classe: "disque", role: "img" }, this.toile, this.centre);
    this.titres = [];
    this.index = -1;
    this.fraction = 0;
    this.survol = -1;
    this.surSurvol = surSurvol;
    this.dernierRayon = -1;

    this.observateur = new ResizeObserver(() => this.dessiner());
    this.observateur.observe(this.element);
    this.systeme = window.matchMedia("(prefers-color-scheme: dark)");
    this.auChangementDeTheme = () => this.dessiner();
    this.systeme.addEventListener("change", this.auChangementDeTheme);
    theme.addEventListener("theme", this.auChangementDeTheme);

    if (surChoix) {
      this.element.classList.add("interactif");
      this.element.addEventListener("click", (evenement) => {
        const index = this.plageSous(evenement);
        if (index >= 0) {
          surChoix(index);
        }
      });
      this.element.addEventListener("pointermove", (evenement) => {
        if (evenement.pointerType === "mouse") {
          this.survoler(this.plageSous(evenement));
        }
      });
      this.element.addEventListener("pointerleave", () => this.survoler(-1));
    }
  }

  detruire() {
    this.observateur.disconnect();
    this.systeme.removeEventListener("change", this.auChangementDeTheme);
    theme.removeEventListener("theme", this.auChangementDeTheme);
  }

  definir(titres) {
    this.titres = titres;
    this.survol = -1;
    this.dernierRayon = -1;
    this.element.setAttribute("aria-label", "Disque de " + pluriel(titres.length, "titre"));
    this.dessinerCentre();
    this.dessiner();
  }

  /** Place le diamant : index du titre et part déjà lue (0 à 1). index = -1 : rien ne joue. */
  avancer(index, fraction, enLecture) {
    this.element.classList.toggle("tourne", enLecture);
    if (index !== this.index) {
      this.index = index;
      this.fraction = fraction;
      this.dessinerCentre();
      this.dessiner();
      return;
    }
    this.fraction = fraction;
    if (index >= 0 && Math.abs(this.rayonDuDiamant() - this.dernierRayon) > 0.4) {
      this.dessiner();
    }
  }

  survoler(index) {
    if (index !== this.survol) {
      this.survol = index;
      this.element.classList.toggle("vise", index >= 0);
      this.dessiner();
      if (this.surSurvol) {
        this.surSurvol(index);
      }
    }
  }

  dessinerCentre() {
    const titre = this.titres[this.index] || this.titres[0];
    this.centre.replaceChildren(titre ? portraitDuTitre(titre) : "");
  }

  /** Bords (extérieur, intérieur) de chaque plage, en part du rayon. */
  plages() {
    let total = 0;
    for (const titre of this.titres) {
      total += titre.d || DUREE_INCONNUE;
    }
    const resultat = [];
    let exterieur = BORD;
    for (const titre of this.titres) {
      const largeur = ((BORD - FIN_DES_SILLONS) * (titre.d || DUREE_INCONNUE)) / total;
      resultat.push({ exterieur, interieur: exterieur - largeur });
      exterieur -= largeur;
    }
    return resultat;
  }

  /** Pour le dessin : sur un petit disque, les titres trop fins sont regroupés, sinon tout se remplit. */
  plagesDessinees(rayon, pas) {
    const largeurMinimale = (pas * 4) / rayon;
    const resultat = [];
    let groupe = null;
    this.plages().forEach((plage, i) => {
      if (groupe && groupe.exterieur - groupe.interieur < largeurMinimale) {
        groupe.interieur = plage.interieur;
        groupe.fin = i;
      } else {
        groupe = { ...plage, debut: i, fin: i };
        resultat.push(groupe);
      }
    });
    return resultat;
  }

  plageSous(evenement) {
    const cadre = this.element.getBoundingClientRect();
    const x = evenement.clientX - cadre.left - cadre.width / 2;
    const y = evenement.clientY - cadre.top - cadre.height / 2;
    const distance = Math.sqrt(x * x + y * y) / (cadre.width / 2);
    return this.plages().findIndex((plage) => distance <= plage.exterieur && distance > plage.interieur);
  }

  rayonDuDiamant() {
    const plage = this.plages()[this.index];
    if (!plage) {
      return -1;
    }
    const rayon = this.element.clientWidth / 2;
    return rayon * (plage.exterieur - (plage.exterieur - plage.interieur) * this.fraction);
  }

  dessiner() {
    const cote = this.element.clientWidth;
    if (cote === 0) {
      return;
    }
    const densite = Math.min(window.devicePixelRatio || 1, 3);
    const pixels = Math.round(cote * densite);
    if (this.toile.width !== pixels) {
      this.toile.width = pixels;
      this.toile.height = pixels;
    }
    const styles = getComputedStyle(this.element);
    const couleurVinyle = styles.getPropertyValue("--vinyle").trim();
    const couleurSillon = styles.getPropertyValue("--sillon").trim();
    const couleurDiamant = styles.getPropertyValue("--diamant").trim();
    const couleurContour = styles.getPropertyValue("--wagon").trim();

    const dessin = this.toile.getContext("2d");
    dessin.setTransform(densite, 0, 0, densite, 0, 0);
    dessin.clearRect(0, 0, cote, cote);
    const milieu = cote / 2;
    const rayon = cote / 2;

    dessin.fillStyle = couleurVinyle;
    dessin.beginPath();
    dessin.arc(milieu, milieu, rayon, 0, 2 * Math.PI);
    dessin.fill();

    const rayonDiamant = this.rayonDuDiamant();
    this.dernierRayon = rayonDiamant;
    const pas = Math.max(1.9, rayon / 118);
    for (const plage of this.plagesDessinees(rayon, pas)) {
      const largeur = (plage.exterieur - plage.interieur) * rayon;
      // Entre deux titres, un vinyle laisse un espace lisse : c'est ce qui permet de voir les plages.
      const blanc = Math.min(largeur * 0.42, Math.max(2.4, rayon / 46));
      const debut = plage.exterieur * rayon - blanc / 2;
      const fin = plage.interieur * rayon + blanc / 2;
      const enCours = this.index >= plage.debut && this.index <= plage.fin;
      const vise = this.survol >= plage.debut && this.survol <= plage.fin;
      let graine = parseInt(empreinteTexte(this.titres[plage.debut].id || "").slice(-5), 36) || 1;
      const intensite = 0.42 + 0.34 * ((graine % 97) / 97); // un titre paraît plus ou moins chargé
      for (let r = debut; r > fin; r -= pas) {
        graine = (graine * 48271) % 2147483647;
        const relief = graine / 2147483647;
        const dejaLu = this.index >= 0 && r > rayonDiamant;
        dessin.strokeStyle = enCours && dejaLu ? couleurDiamant : couleurSillon;
        let force = intensite + 0.16 * (relief - 0.5);
        if (enCours && dejaLu) {
          force = 1;
        } else if (dejaLu) {
          force *= 0.45;
        }
        if (vise) {
          force = 1;
        }
        dessin.globalAlpha = force;
        dessin.lineWidth = pas * 0.5;
        dessin.beginPath();
        dessin.arc(milieu, milieu, r, 0, 2 * Math.PI);
        dessin.stroke();
      }
    }
    dessin.globalAlpha = 1;

    if (rayonDiamant > 0) {
      const taille = Math.max(3.5, rayon / 42);
      const angle = -Math.PI / 5;
      const x = milieu + Math.cos(angle) * rayonDiamant;
      const y = milieu + Math.sin(angle) * rayonDiamant;
      dessin.fillStyle = couleurContour;
      dessin.beginPath();
      dessin.arc(x, y, taille + 2.5, 0, 2 * Math.PI);
      dessin.fill();
      dessin.fillStyle = couleurDiamant;
      dessin.beginPath();
      dessin.arc(x, y, taille, 0, 2 * Math.PI);
      dessin.fill();
    }
  }
}
