import test from "node:test";
import assert from "node:assert/strict";
import { idDepuisLien, dureeIso, enLettresSimples } from "../js/youtube.js";
import { nomsDeGroupes, listeArtistes } from "../js/outils.js";

test("un lien YouTube collé donne l'identifiant de la vidéo", () => {
  const id = "dQw4w9WgXcQ";
  const liens = [
    id, "https://youtu.be/" + id, "https://youtu.be/" + id + "?si=abc&t=12", "https://www.youtube.com/watch?v=" + id + "&list=PL123",
    "https://m.youtube.com/watch?app=desktop&v=" + id, "https://music.youtube.com/watch?v=" + id, "youtube.com/shorts/" + id,
    "https://www.youtube.com/embed/" + id + "?rel=0", "  https://youtu.be/" + id + "  ",
  ];
  for (const lien of liens) {
    assert.equal(idDepuisLien(lien), id, lien);
  }
});

test("les autres textes sont refusés", () => {
  for (const texte of ["", "bonjour", "https://www.deezer.com/fr/track/123", "https://youtube.com.exemple.fr/watch?v=dQw4w9WgXcQ", "https://www.youtube.com/@exemple", "https://youtu.be/court"]) {
    assert.equal(idDepuisLien(texte), "", texte);
  }
});

test("durées au format de YouTube", () => {
  assert.equal(dureeIso("PT3M33S"), 213);
  assert.equal(dureeIso("PT1H2M5S"), 3725);
  assert.equal(dureeIso("P0D"), 0);
  assert.equal(dureeIso("PT45S"), 45);
});

test("un groupe avec « & » est gardé entier, les invités sont séparés", () => {
  assert.deepEqual(nomsDeGroupes("Basile & Lou, Ora"), ["Basile & Lou", "Ora"]);
  assert.deepEqual(nomsDeGroupes("RDM feat. TLS"), ["RDM", "TLS"]);
  assert.deepEqual(listeArtistes("Basile & Lou"), ["Basile", "Lou"]);
});

test("un titre écrit en lettres fantaisie est lu comme les autres", () => {
  assert.equal(enLettresSimples("Solano - Kamil (𝕊𝕝𝕠𝕨𝕖𝕕 &amp; 𝗥𝗲𝘃𝗲𝗿𝗯)"), "Solano - Kamil (Slowed & Reverb)");
  assert.equal(enLettresSimples("Été à la mer, l'œuvre 🎵"), "Été à la mer, l'œuvre 🎵");
});
