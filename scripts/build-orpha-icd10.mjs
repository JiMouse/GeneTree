#!/usr/bin/env node
/**
 * Builds data/orpha-icd10.json, read by js/icd10.js: the ICD-10 codes of the Orphanet diseases.
 *
 *   node scripts/build-orpha-icd10.mjs ORPHA_ICD10_mapping_fr_2025.xml
 *
 * The file is in Orphanet_Nomenclature_Pack_FR.zip (one pack a year, CC BY 4.0), on orphadata.com or
 * github.com/Orphanet/Orphadata_aggregated, "Orphanet nomenclature files for coding".
 *
 * { version, codes: { "558": ["Q87.4 E"], "586": ["E84.0 B", "E84.1 B", "E84.8 B"], … } }
 * Letter = relation given by Orphanet: E exact; N the disease is narrower than the code; B the disease is broader
 * than the code (one to choose); U undecided. Before it, + dagger (aetiology) or * asterisk (manifestation).
 * After it, "?" = mapping not validated yet by Orphanet.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const xml = readFileSync(process.argv[2], 'utf8');
const RELATION = { E: 'E', NTBT: 'N', BTNT: 'B', ND: 'U' };
const codes = {};
let links = 0;
for (const [, block] of xml.matchAll(/<Disorder id=([\s\S]*?)<\/Disorder>/g)) {
  const orpha = /<OrphaCode>(\d+)<\/OrphaCode>/.exec(block)[1], list = [];
  for (const [, ref] of block.matchAll(/<ExternalReference id=([\s\S]*?)<\/ExternalReference>/g)) {
    if (!/<Source>ICD-10<\/Source>/.test(ref)) continue;
    const raw = /<Reference>([^<]+)<\/Reference>/.exec(ref)[1];
    const code = /^([A-Z]\d\d(?:\.\d+)?)([+*]?),?$/.exec(raw.trim());      // one "A18.0," in 2025
    const relation = RELATION[/<DisorderMappingRelation [^>]*>\s*<Name[^>]*>(\w+)/.exec(ref)[1]];
    if (!code || !relation) throw new Error(`ORPHA:${orpha}: ${raw}`);
    if (code[1][0] === 'Z') continue;      // Z codes are not used (one in 2025, ORPHA:90053)
    const valid = /<DisorderMappingValidationStatus [^>]*>\s*<Name[^>]*>Valid/.test(ref);
    const item = `${code[1]}${code[2]} ${relation}${valid ? '' : '?'}`;
    if (!list.includes(item)) { list.push(item); links++; }
  }
  if (list.length) codes[orpha] = list.sort();
}
const version = /ExtractionDate="(\d{4}-\d\d-\d\d)/.exec(xml)[1];
writeFileSync(new URL('../data/orpha-icd10.json', import.meta.url),
  `{"version":"${version}","source":"Orphanet nomenclature pack, CC BY 4.0, INSERM US14","codes":{\n` +
  Object.entries(codes).map(([k, v]) => `"${k}":${JSON.stringify(v)}`).join(',\n') + '\n}}\n');
console.log(`${Object.keys(codes).length} diseases, ${links} codes, ${version}`);
