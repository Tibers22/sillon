// Met à jour la liste des fichiers et le numéro de version dans sw.js.
// Utilisation : npm run version

import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const racine = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const DOSSIERS = ["css", "icones", "js", "polices"];

function lister(dossier) {
  const resultat = [];
  for (const element of readdirSync(dossier, { withFileTypes: true })) {
    const chemin = join(dossier, element.name);
    if (element.isDirectory()) {
      resultat.push(...lister(chemin));
    } else if (!element.name.startsWith(".") && !element.name.endsWith(".txt")) {
      resultat.push(relative(racine, chemin).replaceAll("\\", "/"));
    }
  }
  return resultat;
}

export function calculer() {
  const fichiers = ["index.html", "manifest.json"];
  for (const dossier of DOSSIERS) {
    fichiers.push(...lister(join(racine, dossier)));
  }
  fichiers.sort();
  const empreinte = createHash("sha256");
  for (const fichier of fichiers) {
    empreinte.update(fichier).update(readFileSync(join(racine, fichier)));
  }
  return { version: empreinte.digest("hex").slice(0, 12), fichiers };
}

export function lireSw() {
  return readFileSync(join(racine, "sw.js"), "utf8");
}

export function ecrireDansSw(texte, { version, fichiers }) {
  const liste = "[\n" + fichiers.map((fichier) => "  " + JSON.stringify(fichier) + ",\n").join("") + "]";
  return texte
    .replace(/const VERSION = "[^"]*";/, 'const VERSION = "' + version + '";')
    .replace(/const FICHIERS = \[[^\]]*\];/, "const FICHIERS = " + liste + ";");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const resultat = calculer();
  writeFileSync(join(racine, "sw.js"), ecrireDansSw(lireSw(), resultat));
  console.log("Version " + resultat.version + ", " + resultat.fichiers.length + " fichiers.");
}
