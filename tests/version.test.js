import test from "node:test";
import assert from "node:assert/strict";
import { calculer, lireSw, ecrireDansSw } from "../outils/version.mjs";

test("sw.js connaît tous les fichiers et leur dernière version (sinon : npm run version)", () => {
  assert.equal(ecrireDansSw(lireSw(), calculer()), lireSw());
});
