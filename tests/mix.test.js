import test from "node:test";
import assert from "node:assert/strict";
import { tirerMix, espacerArtistes } from "../js/mix.js";

function hasardFixe(graine) {
  let etat = graine;
  return function () {
    etat = (etat * 1103515245 + 12345) % 2147483648;
    return etat / 2147483648;
  };
}

function bibliotheque(artistes) {
  const titres = [];
  for (const [artiste, nombre] of Object.entries(artistes)) {
    for (let i = 0; i < nombre; i++) {
      titres.push({ id: artiste + i, a: artiste });
    }
  }
  return titres;
}

test("le mix a la bonne taille, sans doublon", () => {
  const titres = bibliotheque({ Ora: 300, Lazare: 100, PLM: 80, Mirko: 60, Timo: 40, KVN: 20 });
  for (let graine = 1; graine <= 50; graine++) {
    const mix = tirerMix(titres, { taille: 20, hasard: hasardFixe(graine) });
    assert.equal(mix.length, 20);
    assert.equal(new Set(mix.map((titre) => titre.id)).size, 20);
    for (let i = 1; i < mix.length; i++) {
      assert.notEqual(mix[i].a, mix[i - 1].a);
    }
    assert.ok(mix.filter((titre) => titre.a === "Ora").length <= 5);
  }
});

test("les titres récents passent en dernier", () => {
  const titres = bibliotheque({ A: 15, B: 15, C: 15, D: 15, E: 15, F: 15, G: 15 });
  const recents = new Set(titres.slice(0, 30).map((titre) => titre.id));
  const mix = tirerMix(titres, { taille: 20, recents, hasard: hasardFixe(3) });
  assert.equal(mix.filter((titre) => recents.has(titre.id)).length, 0);
});

test("peu de titres ou un seul artiste : le mix marche quand même", () => {
  assert.equal(tirerMix([], { taille: 20 }).length, 0);
  assert.equal(tirerMix(bibliotheque({ Ora: 3 }), { taille: 20 }).length, 3);
  assert.equal(tirerMix(bibliotheque({ Ora: 50 }), { taille: 20 }).length, 20);
  const tous = bibliotheque({ Ora: 5 });
  const recents = new Set(tous.map((titre) => titre.id));
  assert.equal(tirerMix(tous, { taille: 5, recents }).length, 5);
});

test("espacerArtistes garde tous les titres", () => {
  const titres = bibliotheque({ A: 5, B: 3, C: 2 });
  const resultat = espacerArtistes(titres);
  assert.equal(resultat.length, 10);
  for (let i = 1; i < resultat.length; i++) {
    assert.notEqual(resultat[i].a, resultat[i - 1].a);
  }
});
