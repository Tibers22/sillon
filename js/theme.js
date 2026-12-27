// Apparence claire ou sombre : celle du système, sauf si la personne en choisit une.

const CLE = "sillon-theme";

/** Événement « theme » : les dessins faits à la main (le disque) doivent être refaits. */
export const evenements = new EventTarget();

export function themeChoisi() {
  try {
    return localStorage.getItem(CLE) || "auto";
  } catch {
    return "auto";
  }
}

export function appliquer() {
  const theme = themeChoisi();
  if (theme === "auto") {
    delete document.documentElement.dataset.theme;
  } else {
    document.documentElement.dataset.theme = theme;
  }
}

export function oublier() {
  try {
    localStorage.removeItem(CLE);
  } catch {
    // Rien n'était enregistré.
  }
}

export function choisir(theme) {
  try {
    localStorage.setItem(CLE, theme);
  } catch {
    // Navigation privée : le choix ne tient que jusqu'à la fermeture.
  }
  document.documentElement.dataset.theme = theme;
  if (theme === "auto") {
    delete document.documentElement.dataset.theme;
  }
  evenements.dispatchEvent(new Event("theme"));
}
