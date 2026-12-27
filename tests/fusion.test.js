import test from "node:test";
import assert from "node:assert/strict";
import { bibliothequeVide, fusionner, serialiser, lireBibliotheque } from "../js/fusion.js";

function exemple() {
  const b = bibliothequeVide();
  b.titres.t1 = { t: "La comète", a: "Ora", al: "Vol 120", d: 160, m: 1 };
  b.titres.t2 = { t: "Tandem", a: "KVN, Toma", al: "NUEVE", d: 203, m: 1 };
  b.coeurs.t1 = { le: 1, m: 1 };
  b.playlists.p1 = {
    nom: "été", mNom: 1, m: 1, ordre: ["t1", "t2"], mOrdre: 1,
    entrees: { t1: { le: 1, m: 1 }, t2: { le: 1, m: 1 } },
  };
  return b;
}

function copie(objet) {
  return structuredClone(objet);
}

function verifierSymetrie(a, b) {
  const ab = serialiser(fusionner(a, b));
  const ba = serialiser(fusionner(b, a));
  assert.equal(ab, ba, "la fusion doit donner le même résultat dans les deux sens");
  assert.equal(serialiser(fusionner(fusionner(a, b), b)), ab, "refaire la fusion ne doit rien changer");
}

test("fusionner deux copies identiques ne change rien", () => {
  const a = exemple();
  assert.equal(serialiser(fusionner(a, copie(a))), serialiser(a));
});

test("un cœur ajouté sur le Mac et un autre sur l'iPhone sont gardés tous les deux", () => {
  const mac = exemple();
  const iphone = exemple();
  mac.coeurs.t2 = { le: 5, m: 5 };
  iphone.titres.t3 = { t: "58", a: "Valdo", al: "", d: 167, m: 6 };
  iphone.coeurs.t3 = { le: 6, m: 6 };
  const resultat = fusionner(mac, iphone);
  assert.deepEqual(Object.keys(resultat.coeurs).sort(), ["t1", "t2", "t3"]);
  verifierSymetrie(mac, iphone);
});

test("un cœur retiré ne revient pas", () => {
  const mac = exemple();
  const iphone = exemple();
  mac.coeurs.t1 = { le: 1, m: 9, x: 1 };
  assert.equal(fusionner(mac, iphone).coeurs.t1.x, 1);
  verifierSymetrie(mac, iphone);
});

test("un cœur retiré puis remis plus tard sur l'autre appareil est gardé", () => {
  const mac = exemple();
  const iphone = exemple();
  mac.coeurs.t1 = { le: 1, m: 9, x: 1 };
  iphone.coeurs.t1 = { le: 12, m: 12 };
  assert.equal(fusionner(mac, iphone).coeurs.t1.x, undefined);
  verifierSymetrie(mac, iphone);
});

test("la vidéo trouvée sur un appareil et le fichier importé sur l'autre sont gardés ensemble", () => {
  const mac = exemple();
  const iphone = exemple();
  mac.titres.t1.yt = { v: "abc", le: 4, m: 4 };
  iphone.titres.t1.f = { e: "hash", m: 5 };
  const titre = fusionner(mac, iphone).titres.t1;
  assert.equal(titre.yt.v, "abc");
  assert.equal(titre.f.e, "hash");
  verifierSymetrie(mac, iphone);
});

test("un fichier effacé d'un appareil n'est plus annoncé à l'autre", () => {
  const mac = exemple();
  const iphone = exemple();
  mac.titres.t1.f = { e: "hash", m: 5 };
  iphone.titres.t1.f = { e: "", m: 8 };
  assert.equal(fusionner(mac, iphone).titres.t1.f.e, "");
  verifierSymetrie(mac, iphone);
});

test("deux ajouts différents à la même playlist sont gardés", () => {
  const mac = exemple();
  const iphone = exemple();
  mac.titres.t3 = { t: "58", a: "Valdo", d: 1, m: 5 };
  mac.playlists.p1.entrees.t3 = { le: 5, m: 5 };
  mac.playlists.p1.ordre = ["t1", "t2", "t3"];
  mac.playlists.p1.mOrdre = 5;
  iphone.titres.t4 = { t: "BFKR", a: "Ora", d: 1, m: 6 };
  iphone.playlists.p1.entrees.t4 = { le: 6, m: 6 };
  iphone.playlists.p1.ordre = ["t4", "t1", "t2"];
  iphone.playlists.p1.mOrdre = 6;
  assert.deepEqual(fusionner(mac, iphone).playlists.p1.ordre, ["t4", "t1", "t2", "t3"]);
  verifierSymetrie(mac, iphone);
});

test("renommer d'un côté et retirer un titre de l'autre", () => {
  const mac = exemple();
  const iphone = exemple();
  mac.playlists.p1.nom = "été 2026";
  mac.playlists.p1.mNom = 7;
  iphone.playlists.p1.entrees.t2 = { le: 1, m: 8, x: 1 };
  iphone.playlists.p1.ordre = ["t1"];
  iphone.playlists.p1.mOrdre = 8;
  const playlist = fusionner(mac, iphone).playlists.p1;
  assert.equal(playlist.nom, "été 2026");
  assert.deepEqual(playlist.ordre, ["t1"]);
  verifierSymetrie(mac, iphone);
});

test("une playlist supprimée reste supprimée", () => {
  const mac = exemple();
  const iphone = exemple();
  mac.playlists.p1.x = 1;
  mac.playlists.p1.m = 10;
  assert.equal(fusionner(mac, iphone).playlists.p1.x, 1);
  verifierSymetrie(mac, iphone);
});

test("le compteur de recherches additionne les appareils et oublie les vieux jours", () => {
  const mac = exemple();
  const iphone = exemple();
  mac.recherches = { "2026-12-20": { mac: 9 }, "2026-12-24": { mac: 1 }, "2026-12-25": { mac: 2 }, "2026-12-26": { mac: 12 } };
  iphone.recherches = { "2026-12-26": { iphone: 3, mac: 10 } };
  const recherches = fusionner(mac, iphone).recherches;
  assert.deepEqual(Object.keys(recherches), ["2026-12-24", "2026-12-25", "2026-12-26"]);
  assert.deepEqual({ ...recherches["2026-12-26"] }, { mac: 12, iphone: 3 });
  verifierSymetrie(mac, iphone);
});

test("écrire puis relire redonne la même bibliothèque", () => {
  const a = exemple();
  assert.equal(serialiser(lireBibliotheque(serialiser(a))), serialiser(a));
  assert.throws(() => lireBibliotheque("[]"));
  assert.throws(() => lireBibliotheque("{\"autre\":1}"));
});

test("des modifications au hasard sur deux appareils finissent toujours par converger", () => {
  let graine = 42;
  function hasard() {
    graine = (graine * 1103515245 + 12345) % 2147483648;
    return graine / 2147483648;
  }
  function modifier(b, date) {
    const id = "t" + Math.floor(hasard() * 6);
    const action = Math.floor(hasard() * 5);
    b.titres[id] = b.titres[id] || { t: id, a: "A", al: "", d: 100, m: date };
    if (action === 0) {
      b.coeurs[id] = { le: date, m: date };
    } else if (action === 1) {
      b.coeurs[id] = { le: 1, m: date, x: 1 };
    } else {
      const p = b.playlists.p1;
      if (action === 2) {
        p.entrees[id] = { le: date, m: date };
        p.ordre = p.ordre.filter((autre) => autre !== id).concat(id);
      } else if (action === 3) {
        p.entrees[id] = { le: 1, m: date, x: 1 };
        p.ordre = p.ordre.filter((autre) => autre !== id);
      } else {
        p.ordre = [...p.ordre].reverse();
      }
      p.mOrdre = date;
    }
  }
  for (let essai = 0; essai < 200; essai++) {
    let mac = exemple();
    let iphone = exemple();
    for (let date = 2; date < 30; date++) {
      modifier(hasard() < 0.5 ? mac : iphone, date);
      if (hasard() < 0.1) {
        mac = fusionner(mac, iphone);
      }
    }
    verifierSymetrie(mac, iphone);
  }
});

test("la photo choisie sur un appareil et la chaîne trouvée sur l'autre sont gardées toutes les deux", () => {
  const mac = exemple();
  const iphone = exemple();
  mac.artistes.ora = { p: "", c: "", m: 0, a: "UCora", ma: 9 };
  iphone.artistes.ora = { p: "empreinte", c: "", m: 5 };
  const resultat = fusionner(mac, iphone).artistes.ora;
  assert.deepEqual(resultat, { p: "empreinte", c: "", m: 5, a: "UCora", ma: 9 });
  verifierSymetrie(mac, iphone);

  iphone.artistes.ora = { p: "", c: "", m: 12 }; // la personne remet la photo d'origine
  assert.equal(fusionner(mac, iphone).artistes.ora.a, "UCora");
  assert.equal(fusionner(mac, iphone).artistes.ora.p, "");
});
