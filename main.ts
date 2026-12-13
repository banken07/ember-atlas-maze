// EMBER ATLAS — dossier entrypoint.
// Builds the make.fun dossier for this repo and writes it to stdout.
// Read-only: it never writes into the repository tree.
import { dirname, join } from 'node:path';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoDir = dirname(fileURLToPath(import.meta.url));
const TEXT_CAP = 1572864;
const dossier = buildDossier(repoDir, {
  text_max_bytes: TEXT_CAP,
  screenshots: { max: 4, max_bytes: 262144 },
});
if (dossier.byteLength > TEXT_CAP) {
  throw new Error(`dossier ${dossier.byteLength} bytes exceeds cap ${TEXT_CAP}`);
}
const shots = readdirSync(join(repoDir, 'screenshots')).sort();
console.error(`ember-atlas dossier: ${dossier.byteLength} bytes, screenshots: ${shots.join(', ')}`);
process.stdout.write(dossier);
