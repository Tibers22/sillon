// Filet de sécurité, chargé avant le reste : si l'app ne démarre pas (par exemple des fichiers de deux
// versions mélangés pendant une mise à jour), la page est rechargée, une seule fois.

(function () {
  const CLE = "sillon-secours";

  function dejaTente() {
    try {
      const derniereFois = Number(sessionStorage.getItem(CLE));
      sessionStorage.setItem(CLE, String(Date.now()));
      return Date.now() - derniereFois < 60000;
    } catch {
      return true; // sans mémoire, mieux vaut ne pas risquer une boucle
    }
  }

  function verifier() {
    const demarree = document.querySelector("#contenu h1") !== null;
    if (!demarree && navigator.onLine && !dejaTente()) {
      location.reload();
    }
  }

  window.addEventListener("error", () => setTimeout(verifier, 1000), true);
  if (navigator.serviceWorker && navigator.serviceWorker.controller) {
    setTimeout(verifier, 8000); // les fichiers sont déjà sur l'appareil : 8 secondes suffisent largement
  }
})();
