import test from "node:test";
import assert from "node:assert/strict";
import { separerArtistes, sansDoublons, sansSinglesRepetes, sortiesDesArtistes } from "../js/apple.js";
import { bibliothequeVide, fusionner, serialiser, lireBibliotheque } from "../js/fusion.js";

test("les artistes d'un disque sont séparés par des virgules, sans couper les duos connus", () => {
  const estUnGroupe = (nom) => nom === "Basile & Lou";
  assert.equal(separerArtistes("Ora", estUnGroupe), "Ora");
  assert.equal(separerArtistes("Fado, Ora & Lune", estUnGroupe), "Fado, Ora, Lune");
  assert.equal(separerArtistes("Basile & Lou", estUnGroupe), "Basile & Lou");
  assert.equal(separerArtistes("Ora, Basile & Lou & Fado", estUnGroupe), "Ora, Basile & Lou, Fado");
  assert.equal(separerArtistes("", estUnGroupe), "");
});

test("une sortie en deux versions n'apparaît qu'une fois, dans sa version d'origine", () => {
  const sortie = (id, nom, date, autres = {}) => ({ id, nom, artiste: "Ora", date, nombre: 10, genre: "album", explicite: 1, ...autres });
  const liste = sansDoublons([
    sortie("1", "Vol 120", "2026-12-01", { explicite: 0 }), sortie("2", "Vol 120", "2026-12-01"),
    sortie("3", "Caravane", "2026-12-20", { genre: "single", nombre: 1 }), sortie("4", "Caravane (feat. Lune)", "2026-12-20", { genre: "single", nombre: 1 }),
    sortie("5", "Caravane", "2026-12-22"), sortie("6", "Vol 120", "2026-12-01", { artiste: "Fado" }),
  ]);
  assert.deepEqual(liste.map(({ id }) => id), ["5", "3", "2", "6"], "la plus récente d'abord ; à la même date, l'ordre reçu");
});

test("un single qui figure sur un album de la liste n'est pas répété", () => {
  const sortie = (id, genre, cles, ...titres) => ({ id, genre, cles, pistes: titres.map((t) => ({ t })) });
  const liste = sansSinglesRepetes([
    sortie("album", "album", ["ora"], "La comète", "Caravane (feat. Lune)", "Tandem"),
    sortie("repris", "single", ["ora"], "Caravane"), sortie("remix", "single", ["ora"], "Caravane (Remix)"),
    sortie("autre artiste", "single", ["fado"], "La comète"), sortie("duo", "single", ["fado", "ora"], "Tandem (feat. Fado)"),
    sortie("deux titres", "single", ["ora"], "Tandem", "Inédit"), sortie("sans titres", "single", ["ora"]),
  ]);
  assert.deepEqual(liste.map(({ id }) => id), ["album", "remix", "autre artiste", "deux titres", "sans titres"]);
});

test("les sorties sont rendues à leur artiste, sans les compilations", async () => {
  const album = (id, nom, artiste, date, titres) => ({ wrapperType: "collection", collectionId: id, collectionName: nom, artistName: artiste, trackCount: titres, releaseDate: date + "T08:00:00Z", collectionExplicitness: "notExplicit", collectionViewUrl: "https://music.apple.com/fr/album/x/" + id + "?uo=4" });
  const demandes = [];
  globalThis.fetch = async function (adresse) {
    demandes.push(new URL(adresse));
    return { ok: true, json: async () => ({ results: [
      { wrapperType: "artist", artistId: 11, artistName: "Ora" },
      album(1, "Ciel ouvert - Single", "Ora & Fado", "2026-12-20", 1), album(2, "Les tubes de l'hiver", "Multi-interprètes", "2026-12-12", 40),
      { wrapperType: "artist", artistId: 12, artistName: "Fado" },
      album(1, "Ciel ouvert - Single", "Ora & Fado", "2026-12-20", 1), album(3, "Quatre saisons - EP", "Fado", "2026-11-02", 5), album(4, "Un seul titre", "Fado", "2026-01-02", 2),
      { wrapperType: "artist", artistId: 13, artistName: "Lune" },
    ] }) };
  };
  const sorties = await sortiesDesArtistes(["11", "12", "13"], 12);
  assert.equal(demandes.length, 1, "une seule demande pour plusieurs artistes");
  assert.equal(demandes[0].searchParams.get("id"), "11,12,13");
  assert.deepEqual(sorties.get("11"), [{ id: "1", nom: "Ciel ouvert", artiste: "Ora & Fado", date: "2026-12-20", nombre: 1, genre: "single", explicite: 0, lien: "https://music.apple.com/fr/album/x/1" }]);
  assert.deepEqual(sorties.get("12").map(({ nom, genre }) => nom + ", " + genre), ["Ciel ouvert, single", "Quatre saisons, ep", "Un seul titre, single"]);
  assert.deepEqual(sorties.get("13"), []);
});

/* ---------- Deux appareils ---------- */

function verifierSymetrie(a, b) {
  const ab = serialiser(fusionner(a, b));
  assert.equal(serialiser(fusionner(b, a)), ab);
  assert.equal(serialiser(fusionner(fusionner(a, b), b)), ab);
}

test("suivre un artiste sur l'iPhone garde ce que le Mac savait déjà de lui", () => {
  const mac = bibliothequeVide();
  const iphone = bibliothequeVide();
  mac.artistes.ora = { p: "", c: "", m: 0, a: "UCora", ma: 9, i: "11", mi: 10 };
  iphone.artistes.ora = { p: "", c: "", m: 0, s: 1, n: "Ora", ms: 12 };
  assert.deepEqual(fusionner(mac, iphone).artistes.ora, { p: "", c: "", m: 0, a: "UCora", ma: 9, i: "11", mi: 10, s: 1, n: "Ora", ms: 12 });
  verifierSymetrie(mac, iphone);

  mac.artistes.ora = { ...mac.artistes.ora, s: 0, n: "", ms: 20 }; // le Mac ne le suit plus, plus tard
  assert.equal(fusionner(mac, iphone).artistes.ora.s, 0);
  verifierSymetrie(mac, iphone);
});

test("les sorties des deux appareils sont réunies, et les vieilles disparaissent", () => {
  const mac = bibliothequeVide();
  const iphone = bibliothequeVide();
  mac.sorties = { 1: { n: "Vol 120", d: "2026-09-01", c: ["ora"], p: [], m: 1 }, 2: { n: "Caravane", d: "2026-12-01", c: ["ora"], p: [{ t: "Caravane" }], m: 1 } };
  iphone.sorties = { 2: { n: "Caravane", d: "2026-12-01", c: ["ora"], p: [{ t: "Caravane", yt: { v: "abc" } }], m: 5 }, 3: { n: "Tandem", d: "2026-12-20", c: ["fado"], p: [], m: 2 } };
  const { sorties } = fusionner(mac, iphone);
  assert.deepEqual(Object.keys(sorties), ["2", "3"]);
  assert.equal(sorties[2].p[0].yt.v, "abc");
  verifierSymetrie(mac, iphone);
});

test("une bibliothèque écrite avant les nouveautés se relit sans rien perdre", () => {
  const { sorties, ...ancienne } = bibliothequeVide();
  ancienne.titres.t1 = { t: "La comète", a: "Ora", al: "", d: 160, m: 1 };
  ancienne.artistes.ora = { p: "", c: "", m: 0, a: "UCora", ma: 9 };
  const relue = fusionner(bibliothequeVide(), lireBibliotheque(JSON.stringify(ancienne)));
  assert.deepEqual(relue.sorties, {});
  assert.deepEqual(relue.artistes.ora, { p: "", c: "", m: 0, a: "UCora", ma: 9 });
  assert.equal(relue.titres.t1.t, "La comète");
});
