/**
 * GeneTree's phenotype engine (../../../js/phenotype-core.js) in GenoTree: HPO signs and Orphanet
 * diseases, in the browser, nothing sent anywhere. The catalogue (data/phenotype-catalog.json) is
 * copied from GeneTree by scripts/sync-phenotype.mjs and loaded at the first use.
 */
import '../../../js/phenotype-core.js';   // sets globalThis.GeneTreePhenotype
import '../../../js/phenotype-letter.js';
import { publicUrl } from '../config/staticMode.js';

export const PhenotypeEngine = globalThis.GeneTreePhenotype;

export const loadPhenotypeCatalog = () => PhenotypeEngine.loadCatalog(publicUrl('data/phenotype-catalog.json'));

/**
 * The conditions of an individual once the phenotype is edited: the pinned signs and diseases, then
 * nothing left of those removed. The other conditions stay as they were, with their colour.
 */
export function syncConditionsWithPhenotype(phenotype, individual, lang = 'fr') {
  const existing = individual.conditions || [];
  const previous = PhenotypeEngine.ensurePhenotype(individual.phenotype, existing);
  return PhenotypeEngine.buildPinnedConditions(phenotype, existing, lang, previous).map((c) => {
    const { age, ...rest } = c;
    const old = existing.find((x) => x.name === c.name);
    if (old?.color && !rest.color) rest.color = old.color;
    const n = age === undefined || age === null || age === '' ? NaN : Number(age);
    return n >= 0 ? { ...rest, age: n } : existing.includes(c) ? c : rest;
  });
}
