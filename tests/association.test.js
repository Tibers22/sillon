import test from "node:test";
import assert from "node:assert/strict";
import { noter, meilleure, classer, titrePropre, SEUIL_SUR, SEUIL_POSSIBLE } from "../js/association.js";

const comete = { t: "La comète", a: "Ora", d: 160 };
const videosComete = [
  { id: "remix", titre: "La comète (Remix) - Ora", chaine: "DJ Machin", duree: 180 },
  { id: "karaoke", titre: "Ora - La comète (Karaoké)", chaine: "Karaoké FR", duree: 160 },
  { id: "paroles", titre: "ORA - La Comète (Paroles)", chaine: "Paroles Rap", duree: 161 },
  { id: "clip", titre: "Ora - La comète // Clip officiel // 2019", chaine: "Ora", duree: 174 },
  { id: "topic", titre: "La comète", chaine: "Ora - Topic", duree: 160 },
  { id: "autre", titre: "Ora - Caravane // Clip officiel", chaine: "Ora", duree: 200 },
];

test("la version audio officielle passe avant le clip, puis les paroles, puis le reste", () => {
  const ordre = classer(comete, videosComete).map((video) => video.id);
  assert.deepEqual(ordre.slice(0, 3), ["topic", "clip", "paroles"]);
  const choix = meilleure(comete, videosComete);
  assert.equal(choix.video.id, "topic");
  assert.equal(choix.sure, true);
});

test("sans version audio, le clip officiel est accepté comme sûr", () => {
  const clip = videosComete.find((video) => video.id === "clip");
  assert.ok(noter(comete, clip) >= SEUIL_SUR, String(noter(comete, clip)));
});

test("un autre titre du même artiste est refusé", () => {
  const autre = videosComete.find((video) => video.id === "autre");
  assert.ok(noter(comete, autre) < SEUIL_POSSIBLE, String(noter(comete, autre)));
});

test("remix et karaoké ne sont jamais « sûrs »", () => {
  for (const id of ["remix", "karaoke"]) {
    const video = videosComete.find((candidate) => candidate.id === id);
    assert.ok(noter(comete, video) < SEUIL_SUR, id + " " + noter(comete, video));
  }
});

test("un remix voulu trouve le remix, pas l'original", () => {
  const voulu = { t: "Titre (Remix)", a: "Ora", d: 180 };
  const choix = meilleure(voulu, [
    { id: "original", titre: "Titre", chaine: "Ora - Topic", duree: 178 },
    { id: "remix", titre: "Titre (Remix)", chaine: "Ora - Topic", duree: 180 },
  ]);
  assert.equal(choix.video.id, "remix");
});

test("les numéros comptent", () => {
  const voulu = { t: "Quai à quai 8", a: "Mirko", d: 200 };
  const sept = { id: "7", titre: "Mirko - Quai à quai 7 (Clip officiel)", chaine: "Mirko", duree: 205 };
  const huit = { id: "8", titre: "Mirko - Quai à quai 8 (Clip officiel)", chaine: "Mirko", duree: 230 };
  assert.equal(meilleure(voulu, [sept, huit]).video.id, "8");
  assert.ok(noter(voulu, sept) < SEUIL_SUR);
});

test("un titre qui est un nombre", () => {
  const voulu = { t: "58", a: "Valdo", d: 167 };
  const video = { id: "ok", titre: "Valdo - 58 (Clip officiel)", chaine: "ValdoVEVO", duree: 170 };
  assert.ok(noter(voulu, video) >= SEUIL_SUR, String(noter(voulu, video)));
});

test("plusieurs artistes : la chaîne de l'un d'eux suffit", () => {
  const voulu = { t: "Depeches", a: "RDM, TLS", d: 202 };
  const video = { id: "ok", titre: "RDM - Dépêches feat. TLS (Clip Officiel)", chaine: "RDM OFFICIEL", duree: 210 };
  assert.ok(noter(voulu, video) >= SEUIL_SUR, String(noter(voulu, video)));
});

test("apostrophes et accents ne gênent pas", () => {
  const voulu = { t: "T'as tout rangé", a: "Ora", d: 190 };
  const video = { id: "ok", titre: "OrA - Tas tout range [Clip Officiel]", chaine: "OrA", duree: 200 };
  assert.ok(noter(voulu, video) >= SEUIL_SUR, String(noter(voulu, video)));
});

test("un homonyme d'un autre artiste n'est pas sûr", () => {
  const voulu = { t: "Destin", a: "Mirko", d: 200 };
  const video = { id: "non", titre: "Clara Dune - Destin (Audio)", chaine: "ClaraDuneVEVO", duree: 254 };
  assert.ok(noter(voulu, video) < SEUIL_POSSIBLE, String(noter(voulu, video)));
});

test("les vidéos refusées sont ignorées", () => {
  const choix = meilleure(comete, videosComete, ["topic"]);
  assert.equal(choix.video.id, "clip");
  assert.equal(meilleure(comete, []), null);
});

test("titre et artiste sont déduits d'une vidéo", () => {
  assert.deepEqual(titrePropre("Ora - La comète // Clip officiel // 2019", "Ora"), { t: "La comète", a: "Ora" });
  assert.deepEqual(titrePropre("La comète", "Ora - Topic"), { t: "La comète", a: "Ora" });
  assert.deepEqual(titrePropre("Mirko - Lettre à une ville (Clip Officiel)", "Mirko"), { t: "Lettre à une ville", a: "Mirko" });
  assert.deepEqual(titrePropre("Tandem (feat. Toma) [Official Video]", "KVNVEVO"), { t: "Tandem (feat. Toma)", a: "KVN" });
  assert.deepEqual(titrePropre("Kestrel – Northern Rhapsody (Official Video Remastered)", "Kestrel Official"), { t: "Northern Rhapsody", a: "Kestrel" });
  assert.deepEqual(titrePropre("Clip", ""), { t: "Clip", a: "" });
});

/* ---------- Vraies vidéos renvoyées par YouTube ---------- */

function videos(lignes) {
  return lignes.map(([titre, chaine, duree]) => ({ id: titre, titre, chaine, duree }));
}

test("même artiste et même durée ne suffisent jamais : le titre doit être là", () => {
  const chaine = videos([
    ["C'est le son de la vague", "Ora - Topic", 178], ["Il me faut des bougies", "Ora - Topic", 203], ["La cloche", "Ora - Topic", 192],
    ["La manette (feat. Walid)", "Ora - Topic", 219], ["Comme les gens du port", "Ora - Topic", 191], ["Parfum canal", "Ora - Topic", 227],
    ["Je fais mes bains", "Ora - Topic", 249], ["Oh loup (feat. Ariel)", "Ora - Topic", 181], ["Monde Martin", "Ora - Topic", 210],
  ]);
  const absents = [
    ["Glace à la noix de pécan", 176], ["Cap Me", 199], ["La noisette", 186], ["La mission", 219], ["Comme un loup", 195],
    ["Au canal", 199], ["Baïna", 182], ["Pour un marin", 254], ["Son if", 188],
  ];
  for (const [t, d] of absents) {
    const choix = meilleure({ t, a: "Ora", d }, chaine);
    assert.equal(choix, null, t + " => " + (choix && choix.video.titre));
  }
});

test("le numéro d'un impro compte, même répété", () => {
  const voulu = { t: "Impro 5 min #5 (Bonus Track)", a: "Vlk", d: 302 };
  const choix = meilleure(voulu, videos([
    ["Vlk - Impro 5 min #8", "Vlk", 304], ["Vlk - Impro 5min #11", "Vlk", 328], ["Impro 5 min #4", "Vlk - Topic", 300],
    ["VLK - Impro 5 min #5 I Microstudio", "MICROSTUDIO", 310],
  ]));
  assert.equal(choix.video.titre, "VLK - Impro 5 min #5 I Microstudio");
  assert.equal(choix.sure, true);
});

test("ce qui est entre parenthèses dans le titre voulu peut manquer", () => {
  const seance = { t: "Bon qu'à voir (Enregistré à Nantes)", a: "Mirko", d: 168 };
  const choix = meilleure(seance, videos([["Mirko - Tout en velours (Clip officiel)", "Mirko", 170], ["Mirko - Bon qu'à voir I Studio Sessions", "Studio France", 178]]));
  assert.equal(choix.video.chaine, "Studio France");
  const pilule = { t: "Tout garder (Face bleue)", a: "BALT", d: 203 };
  const ordre = classer(pilule, videos([
    ["BALT - Tout garder (Clip officiel)", "GrandBaltVEVO", 267], ["BALT - Loin (face bleue) (Audio officiel)", "GrandBaltVEVO", 203],
    ["BALT - Tout garder (face bleue) (Audio officiel)", "GrandBaltVEVO", 205],
  ]));
  assert.equal(ordre[0].duree, 205);
  assert.ok(ordre[2].note < SEUIL_POSSIBLE, "un autre titre du même album");
});

test("extraits, boucles et versions longues sont refusés", () => {
  const voulu = { t: "Tout garder", a: "BALT", d: 203 };
  for (const video of videos([["Grand Balt - Tout garder", "Videotv", 20], ["Grand Balt Tout garder Version Originale", "B-alt Harmony", 471], ["BALT - Tout garder", "Ciel", 61]])) {
    assert.ok(noter(voulu, video) < SEUIL_POSSIBLE, video.duree + " s");
  }
});

test("les invités cités avant le tiret ne cachent pas le titre", () => {
  const voulu = { t: "Grand Large (L'Appel)", a: "Corsaire, Nina Holm", d: 200 };
  const [clip] = videos([["Corsaire feat Nina Holm - Grand Large (L'Appel) [Official Video]", "Happy Music", 206]]);
  assert.ok(noter(voulu, clip) >= SEUIL_SUR, String(noter(voulu, clip)));
});

test("un nom de groupe avec « & » reste entier", () => {
  const voulu = { t: "Sans toi (Bonus track - édition Nuit)", a: "Basile & Lou", d: 147 };
  const [officielle, autre] = classer(voulu, videos([["[EXCLU] BASILE LOU: SANS TOI", "FanDuDuo", 140], ["Basile & Lou - Sans toi [Audio Officiel]", "Basile & Lou", 147]]));
  assert.equal(officielle.chaine, "Basile & Lou");
  assert.ok(officielle.note > 0.9 && autre.note < SEUIL_SUR);
});

test("un invité ne suffit pas, et l'ordre des petits mots compte", () => {
  const homonyme = { t: "La digue", a: "Fado, Ora", d: 215 };
  const [dOra] = videos([["La digue (feat. Face Nord)", "Ora - Topic", 193]]);
  assert.ok(noter(homonyme, dOra) < SEUIL_SUR, String(noter(homonyme, dOra)));
  const inverse = { t: "On part où", a: "L'Horloger, Ora", d: 171 };
  const [ouOnVa] = videos([["OrA - Où on part ? // 2025", "LABELVINYLE", 192]]);
  assert.ok(noter(inverse, ouOnVa) < SEUIL_POSSIBLE, String(noter(inverse, ouOnVa)));
});

test("karaoké, instrumental et versions ralenties ne sont jamais choisis", () => {
  const voulu = { t: "Kamil", a: "Solano", d: 199 };
  const liste = videos([["Solano - Kamil (Karaoké)", "Karaoké FR", 199], ["Solano - Kamil [INSTRUMENTAL]", "Prod", 199], ["Kamil –Solano Slowed Reverb", "Anon", 200]]);
  assert.equal(meilleure(voulu, liste), null);
});

test("le clip officiel passe avant une copie, sauf si son introduction est longue", () => {
  const voulu = { t: "Gratte Ciel", a: "Toma", d: 164 };
  const [clip, copie, clipLong] = videos([["Toma - Gratte Ciel", "TomaVEVO", 194], ["Toma - Gratte Ciel (paroles)", "TRIANGLE LYRICS", 165], ["Toma - Gratte Ciel (Clip officiel)", "TomaVEVO", 260]]);
  assert.ok(noter(voulu, clip) > noter(voulu, copie));
  assert.ok(noter(voulu, clipLong) < noter(voulu, copie));
});
