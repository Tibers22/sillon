// Les fichiers audio de test sont fabriqués par ffmpeg au moment du test, puis effacés :
// le dépôt ne contient aucun fichier audio.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lireEtiquettes, devinerDepuisNom } from "../js/etiquettes.js";

const ffmpegAbsent = spawnSync("ffmpeg", ["-version"]).status !== 0;
const attendu = { titre: "Été à la montagne", artiste: "Test, Œuvre", album: "Deux rives" };

function fabriquer(dossier, nom, options, avecPochette) {
  const fichier = join(dossier, nom);
  const commande = ["-y", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=1"];
  if (avecPochette) {
    commande.push("-f", "lavfi", "-i", "color=c=red:s=64x64:d=1", "-map", "0:a", "-map", "1:v", "-frames:v", "1");
    commande.push("-disposition:v:0", "attached_pic");
  }
  commande.push("-metadata", "title=" + attendu.titre, "-metadata", "artist=" + attendu.artiste, "-metadata", "album=" + attendu.album);
  commande.push(...options, fichier);
  execFileSync("ffmpeg", commande);
  const contenu = readFileSync(fichier);
  return contenu.buffer.slice(contenu.byteOffset, contenu.byteOffset + contenu.length);
}

const cas = [
  ["v23.mp3", ["-id3v2_version", "3", "-c:v", "mjpeg"], true],
  ["v24.mp3", ["-id3v2_version", "4", "-c:v", "png"], true],
  ["sans.mp3", ["-id3v2_version", "3"], false],
  ["aac.m4a", ["-c:a", "aac", "-c:v", "mjpeg"], true],
  ["alac.m4a", ["-c:a", "alac"], false],
  ["son.flac", ["-c:v", "mjpeg"], true],
  ["son.ogg", ["-c:a", "libvorbis"], false],
  ["son.opus", ["-c:a", "libopus"], false],
  ["son.wav", [], false],
  ["son.aiff", ["-write_id3v2", "1"], false],
];

for (const [nom, options, avecPochette] of cas) {
  test("informations lues dans " + nom, { skip: ffmpegAbsent }, () => {
    const dossier = mkdtempSync(join(tmpdir(), "sillon-"));
    try {
      const lu = lireEtiquettes(fabriquer(dossier, nom, options, avecPochette));
      assert.equal(lu.titre, attendu.titre);
      assert.equal(lu.artiste, attendu.artiste);
      assert.equal(lu.album, attendu.album);
      if (avecPochette) {
        assert.ok(lu.pochette, "pochette absente");
        const debut = [...lu.pochette.donnees.slice(0, 2)];
        assert.deepEqual(debut, lu.pochette.type === "image/png" ? [0x89, 0x50] : [0xff, 0xd8]);
      }
    } finally {
      rmSync(dossier, { recursive: true });
    }
  });
}

test("un fichier abîmé ne fait pas planter la lecture", { skip: ffmpegAbsent }, () => {
  const dossier = mkdtempSync(join(tmpdir(), "sillon-"));
  try {
    for (const [nom, options, avecPochette] of cas) {
      const tampon = fabriquer(dossier, nom, options, avecPochette);
      const octets = new Uint8Array(tampon);
      for (let essai = 0; essai < 60; essai++) {
        const abime = octets.slice(0, essai % 3 === 0 ? 40 + essai * 13 : octets.length);
        for (let i = 0; i < 12; i++) {
          abime[Math.floor(Math.random() * Math.min(abime.length, 3000))] = Math.floor(Math.random() * 256);
        }
        const depart = Date.now();
        assert.equal(typeof lireEtiquettes(abime.buffer), "object");
        assert.ok(Date.now() - depart < 1000, "lecture trop longue pour " + nom);
      }
    }
  } finally {
    rmSync(dossier, { recursive: true });
  }
});

test("contenu vide ou quelconque", () => {
  assert.deepEqual(lireEtiquettes(new ArrayBuffer(0)), {});
  assert.deepEqual(lireEtiquettes(new TextEncoder().encode("bonjour").buffer), {});
});

test("sans information, le nom du fichier est utilisé", () => {
  assert.deepEqual(devinerDepuisNom("01 - Ora - La comète.mp3"), { titre: "La comète", artiste: "Ora" });
  assert.deepEqual(devinerDepuisNom("Ora - J'sors ma barque.m4a"), { titre: "J'sors ma barque", artiste: "Ora" });
  assert.deepEqual(devinerDepuisNom("memo_vocal.wav"), { titre: "memo vocal", artiste: "" });
});
