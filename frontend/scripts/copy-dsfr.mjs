// Copie le dist du DSFR dans public/dsfr pour le servir en statique.
// Évite que le bundler ne traite (et n'inline) les centaines d'icônes SVG.
import { cp, rm, access } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, "../node_modules/@gouvfr/dsfr/dist");
const dest = resolve(here, "../public/dsfr");

try {
  await access(src);
} catch {
  console.error(
    "[copy-dsfr] @gouvfr/dsfr introuvable. Lancez `npm install` d'abord."
  );
  process.exit(1);
}

// Nettoyage best-effort (certains systèmes de fichiers refusent l'unlink :
// on n'échoue pas, `cp` écrasera les fichiers existants).
try {
  await rm(dest, { recursive: true, force: true });
} catch (e) {
  console.warn(`[copy-dsfr] nettoyage ignoré (${e.code || e.message})`);
}

try {
  await cp(src, dest, { recursive: true, force: true });
  console.log(`[copy-dsfr] DSFR copié vers ${dest}`);
} catch (e) {
  // Si la copie échoue mais que le dist est déjà présent, on continue.
  try {
    await access(resolve(dest, "dsfr.min.css"));
    console.warn(`[copy-dsfr] copie partielle (${e.code || e.message}), dist existant conservé`);
  } catch {
    throw e;
  }
}
