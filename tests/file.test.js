import test from "node:test";
import assert from "node:assert/strict";
import * as file from "../js/file.js";

/** Une liste de cinq titres lancée au deuxième. */
function jeu(index = 1) {
  const resultat = { file: [], index: -1, attente: 0, initial: [], ancre: -1 };
  file.lancer(resultat, ["a", "b", "c", "d", "e"], index);
  return resultat;
}

test("un titre ajouté à la file passe juste après le titre en cours, avant la suite de la liste", () => {
  const j = jeu();
  assert.deepEqual(file.ajouter(j, ["x"]), ["x"]);
  assert.deepEqual(file.ajouter(j, ["y"]), ["y"]);
  assert.deepEqual(j.file, ["a", "b", "x", "y", "c", "d", "e"]);
  assert.equal(j.attente, 2);
});

test("un titre déjà dans la file n'est pas ajouté deux fois", () => {
  const j = jeu();
  file.ajouter(j, ["x"]);
  assert.deepEqual(file.ajouter(j, ["x", "y", "y"]), ["y"]);
  assert.deepEqual(j.file, ["a", "b", "x", "y", "c", "d", "e"]);
});

test("« Lire ensuite » passe devant la file, et déplace un titre qui y attendait", () => {
  const j = jeu();
  file.ajouter(j, ["x", "y"]);
  file.lireEnsuite(j, "z");
  assert.deepEqual(j.file, ["a", "b", "z", "x", "y", "c", "d", "e"]);
  file.lireEnsuite(j, "y");
  assert.deepEqual(j.file, ["a", "b", "y", "z", "x", "c", "d", "e"]);
  assert.equal(j.attente, 3);
});

test("la file se vide au fur et à mesure de la lecture", () => {
  const j = jeu();
  file.ajouter(j, ["x", "y"]);
  file.placer(j, 2);
  assert.equal(j.file[j.index], "x");
  assert.equal(j.attente, 1);
  file.placer(j, 3);
  assert.equal(j.attente, 0);
  file.placer(j, 4);
  assert.equal(j.file[j.index], "c");
  assert.equal(j.ancre, 2);
});

test("choisir un titre plus loin dans la liste garde la file pour juste après", () => {
  const j = jeu();
  file.ajouter(j, ["x", "y"]);
  file.placer(j, j.file.indexOf("d"));
  assert.equal(j.file[j.index], "d");
  assert.deepEqual(j.file.slice(j.index + 1), ["x", "y", "e"]);
  assert.equal(j.attente, 2);
});

test("revenir au titre précédent garde aussi la file", () => {
  const j = jeu();
  file.ajouter(j, ["x"]);
  file.placer(j, 0);
  assert.equal(j.file[j.index], "a");
  assert.deepEqual(j.file, ["a", "x", "b", "c", "d", "e"]);
  assert.equal(j.attente, 1);
});

test("lancer une autre liste garde la file", () => {
  const j = jeu();
  file.ajouter(j, ["x"]);
  file.lancer(j, ["m", "n", "o"], 0);
  assert.deepEqual(j.file, ["m", "x", "n", "o"]);
  assert.equal(j.index, 0);
  file.lancer(j, ["p", "q", "r"], 2, { aleatoire: true });
  assert.equal(j.file[0], "r");
  assert.equal(j.file[1], "x");
  assert.deepEqual(j.file.slice(2).sort(), ["p", "q"]);
});

test("la lecture aléatoire ne mélange que la suite, et l'ordre d'origine revient quand on l'arrête", () => {
  const j = jeu();
  file.ajouter(j, ["x"]);
  file.changerAleatoire(j, true, () => 0);
  assert.deepEqual(j.file.slice(0, 3), ["a", "b", "x"]);
  assert.deepEqual(j.file.slice(3).sort(), ["c", "d", "e"]);
  file.placer(j, 2);
  file.placer(j, 3);
  const enCours = j.file[j.index];
  file.changerAleatoire(j, false);
  const attendu = ["a", "b", "c", "d", "e"];
  assert.deepEqual(j.file.slice(j.index + 1), attendu.slice(attendu.indexOf(enCours) + 1));
});

test("arrêter l'aléatoire pendant un titre de la file reprend la liste là où elle en était", () => {
  const j = jeu();
  file.changerAleatoire(j, true, () => 0);
  file.ajouter(j, ["x"]);
  file.placer(j, 2);
  assert.equal(j.file[j.index], "x");
  file.changerAleatoire(j, false);
  assert.deepEqual(j.file.slice(j.index + 1), ["c", "d", "e"]);
});

test("retirer un titre de la file, de la suite ou du passé", () => {
  const j = jeu();
  file.ajouter(j, ["x", "y"]);
  file.retirer(j, 2);
  assert.deepEqual(j.file, ["a", "b", "y", "c", "d", "e"]);
  assert.equal(j.attente, 1);
  file.retirer(j, j.file.indexOf("d"));
  assert.deepEqual(j.initial, ["a", "b", "c", "e"]);
  assert.equal(j.attente, 1);
  file.retirer(j, 0);
  assert.equal(j.file[j.index], "b");
  file.retirer(j, j.index);
  assert.equal(j.file[j.index], "b", "le titre en cours ne se retire pas");
});

test("vider la file garde la suite de la liste", () => {
  const j = jeu();
  file.ajouter(j, ["x", "y"]);
  file.vider(j);
  assert.deepEqual(j.file, ["a", "b", "c", "d", "e"]);
  assert.equal(j.attente, 0);
});

test("déplacer un titre de la suite change aussi l'ordre d'origine", () => {
  const j = jeu();
  file.ajouter(j, ["x", "y"]);
  file.deplacer(j, 2, 3, false);
  assert.deepEqual(j.file.slice(2, 4), ["y", "x"]);
  assert.deepEqual(j.initial, ["a", "b", "c", "d", "e"]);
  file.deplacer(j, 6, 4, false);
  assert.deepEqual(j.file.slice(4), ["e", "c", "d"]);
  file.changerAleatoire(j, false);
  assert.deepEqual(j.file.slice(4), ["e", "c", "d"]);
});

test("un mix qui continue s'ajoute tout à la fin", () => {
  const j = jeu(4);
  file.ajouter(j, ["x"]);
  file.prolonger(j, ["f", "g"]);
  assert.deepEqual(j.file.slice(4), ["e", "x", "f", "g"]);
});
