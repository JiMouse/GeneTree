// Copies GeneTree's data/phenotype-catalog.json (HPO and Orphanet, made by scripts/build-phenotype-data.mjs)
// in public/data/, for GenoTree. Runs before `npm run dev` and `npm run build`; the copy is not versioned.
import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
mkdirSync(resolve(here, '..', 'public', 'data'), { recursive: true });
copyFileSync(resolve(here, '..', '..', 'data', 'phenotype-catalog.json'), resolve(here, '..', 'public', 'data', 'phenotype-catalog.json'));
