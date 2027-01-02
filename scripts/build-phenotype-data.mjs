#!/usr/bin/env node
/**
 * scripts/build-phenotype-data.mjs
 *
 * Builds data/phenotype-catalog.json, read by js/phenotype-core.js:
 * the HPO terms (English, French, synonyms, hierarchy), the Orphanet diseases and their signs
 * with frequencies.
 *
 *   node scripts/build-phenotype-data.mjs             # downloads once (kept in .cache/phenotype/)
 *   node scripts/build-phenotype-data.mjs --refresh   # downloads again
 *
 * Sources: hp.json and phenotype.hpoa (HPO releases; the ORPHA lines of phenotype.hpoa are
 * Orphadata's disease-sign links), hp-fr.babelon.tsv (HPO translations), data/HPO_fr_CISMeF
 * (French synonyms), and Orphadata's fr_product1.xml / en_product1.xml for the names. Without
 * the latter two, the diseases have English names only: the script says so. They can also be
 * put by hand in .cache/phenotype/.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const CACHE_DIR = resolve(ROOT, '.cache', 'phenotype');

const OUT = resolve(ROOT, 'data', 'phenotype-catalog.json');
const LOCAL_HPO_FR = resolve(ROOT, 'data', 'HPO_fr_CISMeF_1611083.txt');

const SOURCES = {
  hpJson: 'https://github.com/obophenotype/human-phenotype-ontology/releases/latest/download/hp.json',
  babelonFr: 'https://github.com/obophenotype/hpo-translations/raw/main/babelon/hp-fr.babelon.tsv',
  orphaFr1: 'https://www.orphadata.com/data/xml/fr_product1.xml',
  orphaEn1: 'https://www.orphadata.com/data/xml/en_product1.xml',
  hpoa: 'https://github.com/obophenotype/human-phenotype-ontology/releases/latest/download/phenotype.hpoa',
};

const args = new Set(process.argv.slice(2));
const FORCE_REFRESH = args.has('--refresh');

// Normalize "http://purl.obolibrary.org/obo/HP_0001250" or "HP:0001250" -> "0001250"
function toHpoCode(raw) {
  if (!raw) return null;
  const m = /(?:HP[_:]|^)(\d{7})$/i.exec(String(raw).trim());
  return m ? m[1] : null;
}

function decodeXmlEntities(str) {
  if (!str) return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .trim();
}

// Orphadata XML files sometimes declare ISO-8859-1 in their header
function decodeXmlBuffer(buf) {
  const head = buf.subarray(0, 250).toString('ascii');
  const encMatch = /encoding=["']([^"']+)["']/i.exec(head);
  const enc = encMatch ? encMatch[1].toLowerCase() : 'utf-8';
  const decoder = new TextDecoder(enc.includes('8859-1') || enc.includes('latin1') ? 'iso-8859-1' : 'utf-8');
  return decoder.decode(buf);
}

async function fetchCached(key, url, isXml = false) {
  mkdirSync(CACHE_DIR, { recursive: true });
  const ext = url.endsWith('.json') ? '.json' : url.endsWith('.tsv') ? '.tsv' : url.endsWith('.hpoa') ? '.hpoa' : '.xml';
  const cachePath = resolve(CACHE_DIR, `${key}${ext}`);

  if (!FORCE_REFRESH && existsSync(cachePath)) {
    console.log(`  [cache] ${key}${ext}`);
    const buf = readFileSync(cachePath);
    return isXml ? decodeXmlBuffer(buf) : buf.toString('utf8');
  }

  console.log(`  [download] ${url}`);
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} on ${url}`);
  const arrayBuf = await res.arrayBuffer();
  const buf = Buffer.from(arrayBuf);
  writeFileSync(cachePath, buf);
  return isXml ? decodeXmlBuffer(buf) : buf.toString('utf8');
}

function addUnique(arr, val, excludeVal = '') {
  const clean = String(val || '').trim();
  if (!clean) return;
  const low = clean.toLowerCase();
  if (excludeVal && low === String(excludeVal).trim().toLowerCase()) return;
  if (!arr.some((x) => x.toLowerCase() === low)) arr.push(clean);
}

// Slips of the French translation of HPO, put right in the labels shown: "Tâches café-au-lait" (a spot is "une tache"),
// "prématuréé", two spaces; the usual word where the translation has another one ("Cataracte": its synonym)
const FRENCH_LABELS = { '0000518': 'Cataracte', '0002020': 'Reflux gastro-œsophagien' };
// Labels of another sign, or none (2027-01-01, from the French names shared by two codes): "Incomitant strabismus" was
// "Strabisme concomitant", "Macular edema" was "Oedème musculaire". The wrong name is not kept as a synonym
const WRONG_FRENCH_LABELS = {
  '0008587': "Déficit auditif neurosensoriel léger",
  '0008959': "Faiblesse musculaire distale du membre supérieur",
  '0009205': "Épiphyses en forme de cône de la phalange moyenne du cinquième doigt",
  '0009522': "Calcifications ponctuées de l'épiphyse de la phalange moyenne du deuxième doigt",
  '0012298': "Phalange moyenne du doigt anormalement longue",
  '0012391': "Hyporéflexie des membres supérieurs",
  '0012721': "Malformation veineuse",
  '0012738': "Agénésie d'une canine",
  '0012749': "Lésion en hyposignal T2 focal du tronc cérébral",
  '0025068': "Strabisme incomitant",
  '0033127': "Anomalie du système musculosquelettique",
  '0040049': "Œdème maculaire",
  '0040332': "Hyposignal multifocal de la substance blanche cérébrale en IRM",
  '0100438': "Phalange proximale du quatrième orteil en forme de balle de fusil",
  '0500060': "Rétinopathie de prématurité zone II",
};
function fixFrenchLabels(hpo) {
  for (const [code, entry] of Object.entries(hpo)) {
    if (WRONG_FRENCH_LABELS[code]) {
      entry.fr = WRONG_FRENCH_LABELS[code];
      if (code === '0008959') delete entry.sFr;
      if (entry.sFr) entry.sFr = entry.sFr.filter((x) => x.toLowerCase() !== entry.fr.toLowerCase());
      if (entry.sFr && !entry.sFr.length) delete entry.sFr;
    }
    if (!entry.fr) continue;
    const before = entry.fr;
    if (FRENCH_LABELS[code]) {
      entry.fr = FRENCH_LABELS[code];
      entry.sFr = [before, ...(entry.sFr || [])].filter((x, i, all) => x.toLowerCase() !== entry.fr.toLowerCase() && all.indexOf(x) === i);
    } else {
      entry.fr = before.replace(/([Tt])âche(s?)(?![a-zà-ÿ])/g, '$1ache$2').replace('prématuréé', 'prématurée').replace(/ {2,}/g, ' ');
      if (entry.sFr) entry.sFr = entry.sFr.filter((x) => x.toLowerCase() !== entry.fr.toLowerCase());
      if (entry.sFr && !entry.sFr.length) delete entry.sFr;
    }
  }
}

// 1. French terms of the CISMeF list, as synonyms only: the official translation and the current
// terms of HPO come first, an obsolete code goes to its replacement, an unknown one is left out
function addCismefSynonyms(hpoMap, replacedMap) {
  for (const line of readFileSync(LOCAL_HPO_FR, 'utf8').split(/\r?\n/).slice(1)) {
    const cols = line.split('\t');
    let code = toHpoCode(cols[0]);
    const label = cols[1]?.trim();
    if (!code || !label) continue;
    if (!hpoMap.has(code)) code = replacedMap[code];
    const entry = code && hpoMap.get(code);
    if (!entry) continue;
    if (!entry.fr) entry.fr = label;
    else addUnique(entry.sFr, label, entry.fr);
  }
}

// 2. Parse official hp.json (OBO Graph)
function parseHpJson(jsonText, hpoMap, replacedMap) {
  const parsed = JSON.parse(jsonText);
  const graph = parsed.graphs?.[0];
  if (!graph) throw new Error('Invalid hp.json: missing graphs[0]');

  const rawParents = new Map();
  for (const edge of graph.edges || []) {
    if (edge.pred !== 'is_a') continue;
    const sub = toHpoCode(edge.sub);
    const obj = toHpoCode(edge.obj);
    if (!sub || !obj) continue;
    if (!rawParents.has(sub)) rawParents.set(sub, []);
    rawParents.get(sub).push(obj);
  }

  const deprecatedSet = new Set();
  for (const node of graph.nodes || []) {
    const code = toHpoCode(node.id);
    if (!code) continue;
    if (node.meta?.deprecated) {
      deprecatedSet.add(code);
      const repl = (node.meta.basicPropertyValues || []).find((p) =>
        String(p.pred || '').includes('IAO_0100001')
      );
      const replCode = toHpoCode(repl?.val);
      if (replCode) replacedMap[code] = replCode;
      continue;
    }

    const lbl = String(node.lbl || '').trim();
    if (!lbl) continue;
    if (!hpoMap.has(code)) hpoMap.set(code, { fr: '', en: lbl, sFr: [], sEn: [], p: [], sys: [], ic: 0 });
    const entry = hpoMap.get(code);
    entry.en = lbl;

    for (const syn of node.meta?.synonyms || []) {
      if (syn.pred === 'hasExactSynonym' || syn.pred === 'hasRelatedSynonym' || syn.pred === 'hasNarrowSynonym') {
        addUnique(entry.sEn, syn.val, entry.en);
      }
    }
  }

  // Remove deprecated nodes if local txt had them
  for (const dep of deprecatedSet) hpoMap.delete(dep);

  // Attach active parents
  for (const [code, entry] of hpoMap.entries()) {
    const parents = (rawParents.get(code) || []).filter((p) => hpoMap.has(p));
    entry.p = [...new Set(parents)];
  }

  // Keep descendants of Phenotypic abnormality (0000118) + Onset (0003674)
  const PHENO_ROOT = '0000118';
  const ONSET_ROOT = '0003674';
  const childrenMap = new Map();
  for (const [code, entry] of hpoMap.entries()) {
    for (const p of entry.p) {
      if (!childrenMap.has(p)) childrenMap.set(p, []);
      childrenMap.get(p).push(code);
    }
  }

  const collectDescendants = (root) => {
    const seen = new Set();
    const stack = [root];
    while (stack.length) {
      const cur = stack.pop();
      if (seen.has(cur)) continue;
      seen.add(cur);
      for (const ch of childrenMap.get(cur) || []) stack.push(ch);
    }
    return seen;
  };

  const validPheno = collectDescendants(PHENO_ROOT);
  const validOnset = collectDescendants(ONSET_ROOT);

  for (const code of [...hpoMap.keys()]) {
    if (!validPheno.has(code) && !validOnset.has(code)) {
      hpoMap.delete(code);
    } else if (validOnset.has(code) && code !== ONSET_ROOT) {
      hpoMap.get(code).isOnset = 1;
    }
  }

  // Direct children of 0000118 are the top-level anatomical systems
  const systemCodes = (childrenMap.get(PHENO_ROOT) || []).filter((c) => hpoMap.has(c));
  const systemSet = new Set(systemCodes);

  // Memoized top-system resolution for every phenotypic term
  const sysMemo = new Map();
  const resolveSystems = (code, visiting = new Set()) => {
    if (sysMemo.has(code)) return sysMemo.get(code);
    if (visiting.has(code)) return [];
    visiting.add(code);
    if (systemSet.has(code)) {
      sysMemo.set(code, [code]);
      return [code];
    }
    const entry = hpoMap.get(code);
    if (!entry) return [];
    const acc = new Set();
    for (const p of entry.p) {
      if (p === PHENO_ROOT) continue;
      for (const s of resolveSystems(p, visiting)) acc.add(s);
    }
    const res = [...acc];
    sysMemo.set(code, res);
    return res;
  };

  for (const [code, entry] of hpoMap.entries()) {
    entry.p = entry.p.filter((p) => hpoMap.has(p));
    if (validPheno.has(code) && code !== PHENO_ROOT) {
      entry.sys = resolveSystems(code);
    }
  }

  return systemCodes;
}

// 3. Parse official French Babelon translation TSV
function parseBabelonFr(tsvText, hpoMap) {
  const lines = tsvText.split(/\r?\n/);
  if (!lines.length) return;
  const headers = lines[0].split('\t').map((h) => h.trim());
  const idxSub = headers.indexOf('subject_id');
  const idxPred = headers.indexOf('predicate_id');
  const idxTrans = headers.indexOf('translation_value');
  if (idxSub < 0 || idxTrans < 0) return;

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const cols = line.split('\t');
    const code = toHpoCode(cols[idxSub]);
    const trans = cols[idxTrans]?.trim().replace(/Epilépsie/g, 'Épilepsie');   // typing mistake of the source
    const pred = idxPred >= 0 ? cols[idxPred]?.trim() : 'rdfs:label';
    if (!code || !trans || !hpoMap.has(code)) continue;

    const entry = hpoMap.get(code);
    if (!pred || pred.endsWith('label')) {
      if (entry.fr && entry.fr !== trans) addUnique(entry.sFr, entry.fr, trans);
      entry.fr = trans;
    } else if (pred.includes('Synonym')) {
      addUnique(entry.sFr, trans, entry.fr);
    }
  }
}

// 4. Parse Orphadata Product 1 (Nomenclature FR or EN)
function parseOrphaProduct1(xmlText, langKey, orphaMap, obsolete) {
  const disorderRe = /<Disorder\b[^>]*>([\s\S]*?)<\/Disorder>/g;
  let match;
  while ((match = disorderRe.exec(xmlText)) !== null) {
    const block = match[1];
    const codeMatch = /<OrphaCode>(\d+)<\/OrphaCode>/.exec(block);
    if (!codeMatch) continue;
    const orphaCode = codeMatch[1];

    // Extract OMIM references before stripping sub-blocks
    const omim = [];
    const extListMatch = /<ExternalReferenceList\b[^>]*>([\s\S]*?)<\/ExternalReferenceList>/.exec(block);
    if (extListMatch) {
      const refRe = /<ExternalReference\b[^>]*>([\s\S]*?)<\/ExternalReference>/g;
      let rm;
      while ((rm = refRe.exec(extListMatch[1])) !== null) {
        const src = /<Source>([^<]+)<\/Source>/.exec(rm[1])?.[1]?.trim();
        const ref = /<Reference>([^<]+)<\/Reference>/.exec(rm[1])?.[1]?.trim();
        if (src === 'OMIM' && ref && !omim.includes(ref)) omim.push(ref);
      }
    }

    // Strip metadata sub-elements that also contain <Name> tags (DisorderType, DisorderGroup, etc.)
    const cleaned = block
      .replace(/<DisorderType\b[\s\S]*?<\/DisorderType>/g, '')
      .replace(/<DisorderGroup\b[\s\S]*?<\/DisorderGroup>/g, '')
      .replace(/<DisorderFlagList\b[\s\S]*?<\/DisorderFlagList>/g, '')
      .replace(/<ExternalReferenceList\b[\s\S]*?<\/ExternalReferenceList>/g, '');

    const nameMatch = /<Name\b[^>]*>([\s\S]*?)<\/Name>/.exec(cleaned);
    const name = decodeXmlEntities(nameMatch?.[1] || '');
    if (!name) continue;

    if (/^obsol[eè]te\s*:/i.test(name)) { obsolete.add(orphaCode); continue; }

    if (!orphaMap.has(orphaCode)) {
      orphaMap.set(orphaCode, { fr: '', en: '', syn: [], omim: [], hpo: [] });
    }
    const entry = orphaMap.get(orphaCode);
    entry[langKey] = name;
    for (const o of omim) if (!entry.omim.includes(o)) entry.omim.push(o);

    const synListMatch = /<SynonymList\b[^>]*>([\s\S]*?)<\/SynonymList>/.exec(cleaned);
    if (synListMatch) {
      const synRe = /<Synonym\b[^>]*>([\s\S]*?)<\/Synonym>/g;
      let sm;
      while ((sm = synRe.exec(synListMatch[1])) !== null) {
        const synVal = decodeXmlEntities(sm[1]);
        addUnique(entry.syn, synVal, entry.fr || entry.en);
      }
    }
  }
}

// 5. Orphadata's disease-sign links, in HPO's phenotype.hpoa (ORPHA:… lines)
const FREQ = { 'HP:0040280': 5, 'HP:0040281': 4, 'HP:0040282': 3, 'HP:0040283': 2, 'HP:0040284': 1, 'HP:0040285': 0 };
function parseHpoa(text, orphaMap, hpoMap, replacedMap, obsolete) {
  const links = new Map();
  for (const line of text.split(/\r?\n/)) {
    if (!line.startsWith('ORPHA:')) continue;
    const c = line.split('\t');
    const orpha = c[0].slice(6);
    if (obsolete.has(orpha)) continue;
    let code = toHpoCode(c[3]);
    if (!hpoMap.has(code)) code = replacedMap[code];
    if (!hpoMap.has(code) || hpoMap.get(code).isOnset) continue;
    const freq = c[2] === 'NOT' ? 0 : FREQ[c[7]];
    if (freq === undefined) throw new Error('Unknown frequency: ' + line);
    if (!orphaMap.has(orpha)) orphaMap.set(orpha, { fr: '', en: c[1], syn: [], omim: [], hpo: [] });
    if (!links.has(orpha)) links.set(orpha, new Map());
    const m = links.get(orpha);
    if (!m.has(code) || m.get(code) < freq) m.set(code, freq);
  }
  for (const [orpha, m] of links)
    orphaMap.get(orpha).hpo = [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

// 6. Compute Information Content (IC) for every HPO term from Orphanet annotations + DAG propagation
function computeInformationContent(hpoMap, orphaMap) {
  const ancMemo = new Map();
  const getAncestors = (code, visiting = new Set()) => {
    if (ancMemo.has(code)) return ancMemo.get(code);
    if (visiting.has(code)) return [];
    visiting.add(code);
    const entry = hpoMap.get(code);
    if (!entry) return [];
    const acc = new Set([code]);
    for (const p of entry.p) {
      for (const a of getAncestors(p, visiting)) acc.add(a);
    }
    const res = [...acc];
    ancMemo.set(code, res);
    return res;
  };

  const counts = new Map();
  let annotatedDiseases = 0;

  for (const disorder of orphaMap.values()) {
    const present = disorder.hpo.filter(([, freq]) => freq > 0);
    if (!present.length) continue;
    annotatedDiseases++;
    const propagated = new Set();
    for (const [hpoCode] of present) {
      for (const anc of getAncestors(hpoCode)) propagated.add(anc);
    }
    for (const code of propagated) {
      counts.set(code, (counts.get(code) || 0) + 1);
    }
  }

  const denom = Math.max(1, annotatedDiseases) + 1;
  const defaultIc = Number((-Math.log(1 / denom)).toFixed(2));

  for (const [code, entry] of hpoMap.entries()) {
    const c = counts.get(code) || 0;
    entry.ic = c > 0 ? Number((-Math.log((c + 1) / denom)).toFixed(2)) : defaultIc;
  }
}

function cleanSystemLabel(label, lang) {
  if (!label) return '';
  if (lang === 'fr') {
    return label
      .replace(/^Anomalie (?:du |de la |de l'|des )/i, '')
      .replace(/^Anomalie /i, '')
      .replace(/^./, (c) => c.toUpperCase());
  }
  return label
    .replace(/^Abnormality of (?:the )?/i, '')
    .replace(/^./, (c) => c.toUpperCase());
}

async function main() {
  console.log('Building GeneTree phenotype catalog...');
  const hpoMap = new Map();
  const replacedMap = {};
  const orphaMap = new Map();
  let systemCodes = [];

  const hpJson = await fetchCached('hp', SOURCES.hpJson);
  systemCodes = parseHpJson(hpJson, hpoMap, replacedMap);
  parseBabelonFr(await fetchCached('hp-fr.babelon', SOURCES.babelonFr), hpoMap);
  addCismefSynonyms(hpoMap, replacedMap);

  const obsolete = new Set();
  let orphaNames = true;
  for (const [key, lang] of [['en_product1', 'en'], ['fr_product1', 'fr']]) {
    try {
      parseOrphaProduct1(await fetchCached(key, lang === 'en' ? SOURCES.orphaEn1 : SOURCES.orphaFr1, true), lang, orphaMap, obsolete);
    } catch (e) {
      orphaNames = false;
      console.warn(`  ! ${key}.xml unavailable (${e.message}): the diseases will lack these names`);
    }
  }
  for (const code of obsolete) orphaMap.delete(code);
  const hpoa = await fetchCached('phenotype', SOURCES.hpoa);
  parseHpoa(hpoa, orphaMap, hpoMap, replacedMap, obsolete);

  computeInformationContent(hpoMap, orphaMap);

  const systems = systemCodes
    .filter((code) => hpoMap.has(code) && code !== '0000118')
    .map((code) => {
      const e = hpoMap.get(code);
      return [
        code,
        cleanSystemLabel(WRONG_FRENCH_LABELS[code] || e.fr || e.en, 'fr'),
        cleanSystemLabel(e.en || e.fr, 'en'),
      ];
    })
    .sort((a, b) => a[1].localeCompare(b[1], 'fr'));

  const hpoOut = {};
  let translatedFr = 0;
  for (const [code, e] of [...hpoMap.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (e.fr) translatedFr++;
    const compact = { en: e.en || e.fr };
    if (e.fr) compact.fr = e.fr;
    if (e.sFr.length) compact.sFr = e.sFr;
    if (e.sEn.length) compact.sEn = e.sEn;
    if (e.p.length) compact.p = e.p;
    if (e.sys.length) compact.sys = e.sys;
    if (e.ic) compact.ic = e.ic;
    if (e.isOnset) compact.onset = 1;
    hpoOut[code] = compact;
  }

  const orphaOut = {};
  let linkedDiseases = 0;
  for (const [code, d] of [...orphaMap.entries()].sort((a, b) => Number(a[0]) - Number(b[0]))) {
    if (!d.fr && !d.en) continue;
    if (d.hpo.length) linkedDiseases++;
    const compact = { en: d.en || d.fr };
    if (d.fr) compact.fr = d.fr;
    if (d.syn.length) compact.syn = d.syn.slice(0, 12);
    if (d.omim.length) compact.omim = d.omim;
    if (d.hpo.length) compact.hpo = d.hpo;
    orphaOut[code] = compact;
  }

  const catalog = {
    version: /#version:\s*(\S+)/.exec(hpoa)?.[1] || '',   // HPO release
    generatedAt: new Date().toISOString().slice(0, 10),
    stats: {
      hpoTotal: Object.keys(hpoOut).length,
      hpoTranslatedFr: translatedFr,
      orphaNames,
      orphaTotal: Object.keys(orphaOut).length,
      orphaWithHpo: linkedDiseases,
    },
    systems,
    hpo: hpoOut,
    replaced: replacedMap,
    orpha: orphaOut,
  };

  fixFrenchLabels(catalog.hpo);
  const serialized = JSON.stringify(catalog);
  writeFileSync(OUT, serialized, 'utf8');
  const mb = (Buffer.byteLength(serialized, 'utf8') / (1024 * 1024)).toFixed(2);
  console.log(`Done: ${mb} MB in ${OUT}`);
  console.log(`Stats:`, catalog.stats);
}

main().catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
});