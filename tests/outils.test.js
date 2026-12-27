import test from "node:test";
import assert from "node:assert/strict";
import {
  normaliser, compacter, identifiantTitre, sansInvites, listeArtistes, artistePrincipal,
  formaterDuree, formaterPosition, formaterDureeLongue, formaterTaille, pluriel, decoderEntites, espacer,
} from "../js/outils.js";

test("normaliser enlève accents, casse et ponctuation", () => {
  assert.equal(normaliser("L'Été (Remix)"), "l ete remix");
  assert.equal(normaliser("Coups de cœur !"), "coups de coeur");
  assert.equal(normaliser("مرحبا"), "مرحبا");
  assert.equal(normaliser(undefined), "");
  assert.equal(compacter("T'as tout rangé"), "tastoutrange");
});

test("les invités sont retirés du titre", () => {
  assert.equal(sansInvites("Salut Commandant (feat. Numéro 1.9, RAF & Dune)"), "Salut Commandant");
  assert.equal(sansInvites("Titre [ft. Ora]"), "Titre");
  assert.equal(sansInvites("Titre feat. Ora & TLS"), "Titre");
  assert.equal(sansInvites("Feater"), "Feater");
});

test("les artistes sont découpés sans casser les noms", () => {
  assert.deepEqual(listeArtistes("RDM, TLS"), ["RDM", "TLS"]);
  assert.deepEqual(listeArtistes("TLS x Ora feat. Nils"), ["TLS", "Ora", "Nils"]);
  assert.deepEqual(listeArtistes("Duo Rex X"), ["Duo Rex X"]);
  assert.equal(artistePrincipal("Basile & Lou"), "Basile");
  assert.equal(artistePrincipal(""), "");
});

test("un même morceau a le même identifiant, quelle que soit la source", () => {
  const depuisListe = identifiantTitre("KVN, Toma", "Tandem");
  assert.equal(depuisListe, identifiantTitre("KVN feat. Toma", "TANDEM"));
  assert.equal(depuisListe, identifiantTitre("kvn", "Tandem (feat. Toma)"));
  assert.notEqual(depuisListe, identifiantTitre("KVN", "Tandem (Remix)"));
  assert.notEqual(identifiantTitre("Ora", "🌊"), identifiantTitre("Ora", "🔥"));
});

test("durées, tailles et pluriels", () => {
  assert.equal(formaterDuree(202), "3:22");
  assert.equal(formaterDuree(3725), "1:02:05");
  assert.equal(formaterDuree(0), "");
  assert.equal(formaterPosition(0), "0:00");
  assert.equal(formaterDureeLongue(182167), "50 h 36 min");
  assert.equal(formaterTaille(4200000), "4,2 Mo");
  assert.equal(formaterTaille(1500000000), "1,5 Go");
  assert.equal(pluriel(1, "titre"), "1 titre");
  assert.equal(pluriel(0, "titre"), "0 titre");
  assert.equal(pluriel(9, "titre"), "9 titres");
});

test("les entités HTML sont décodées", () => {
  assert.equal(decoderEntites("J&#39;sors &amp; j&quot;rentre &#x1F3B5;"), "J'sors & j\"rentre 🎵");
  assert.equal(decoderEntites("&inconnue; &#99999999999;"), "&inconnue; &#99999999999;");
});

test("espacer : la fonction passe à intervalles réguliers, même si les appels ne s'arrêtent pas", (contexte) => {
  contexte.mock.timers.enable({ apis: ["setTimeout"] });
  let passages = 0;
  const fonction = espacer(() => passages++, 100);
  for (let i = 0; i < 30; i++) {
    fonction();
    contexte.mock.timers.tick(10);
  }
  assert.equal(passages, 3);
  contexte.mock.timers.tick(500);
  assert.equal(passages, 3, "rien de plus quand les appels cessent");
});
