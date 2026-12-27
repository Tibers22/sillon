import test from "node:test";
import assert from "node:assert/strict";
import { lireListe, lireDuree, decouperCsv } from "../js/importer.js";

test("une liste collée, une ligne par titre", () => {
  const { titres, ignorees, tableau } = lireListe("Ora - La comète\n\n2. Fado, Lune – Grand large\nune ligne sans tiret\nVal-d'Or - Demi-tour - Live\n");
  assert.equal(tableau, false);
  assert.deepEqual(titres.map((titre) => [titre.a, titre.t]), [["Ora", "La comète"], ["Fado, Lune", "Grand large"], ["Val-d'Or", "Demi-tour - Live"]]);
  assert.deepEqual(ignorees, ["une ligne sans tiret"]);
});

test("le titre peut être écrit avant l'artiste", () => {
  const { titres } = lireListe("La comète - Ora", { titreDAbord: true });
  assert.deepEqual([titres[0].a, titres[0].t], ["Ora", "La comète"]);
});

test("un CSV avec des guillemets, des virgules et une durée en millisecondes", () => {
  const csv = '\uFEFF"Track URI","Track Name","Album Name","Artist Name(s)","Track Duration (ms)"\r\n"x:1","Un, deux","Compte, tome ""2""","Ora;Fado","225400"\r\n"x:2","","Vide","Ora","1000"\r\n';
  const { titres, ignorees, tableau } = lireListe(csv);
  assert.equal(tableau, true);
  assert.deepEqual(titres, [{ t: "Un, deux", a: "Ora, Fado", al: 'Compte, tome "2"', d: 225, liste: "" }]);
  assert.equal(ignorees.length, 1);
});

test("un CSV avec des points-virgules, des en-têtes en français et plusieurs playlists", () => {
  const { titres } = lireListe("Titre;Artiste;Album;Durée;Playlist\nLa comète;Ora;Vol 120;2:40;été\nTandem;KVN, Toma;;203;route\n");
  assert.deepEqual(titres.map((titre) => [titre.t, titre.a, titre.d, titre.liste]), [["La comète", "Ora", 160, "été"], ["Tandem", "KVN, Toma", 203, "route"]]);
});

test("une première ligne avec une virgule n'est pas prise pour un CSV", () => {
  const { titres, tableau } = lireListe("KVN, Toma - Tandem\nOra - La comète");
  assert.equal(tableau, false);
  assert.equal(titres.length, 2);
  assert.equal(titres[0].a, "KVN, Toma");
});

test("durées de toutes les formes", () => {
  assert.equal(lireDuree("3:45"), 225);
  assert.equal(lireDuree("1:02:03"), 3723);
  assert.equal(lireDuree("225"), 225);
  assert.equal(lireDuree("225000"), 225);
  assert.equal(lireDuree(""), 0);
  assert.equal(lireDuree("inconnue"), 0);
});

test("un retour à la ligne entre guillemets reste dans la case", () => {
  assert.deepEqual(decouperCsv('a,"b\nc"\nd,e', ","), [["a", "b\nc"], ["d", "e"]]);
});
