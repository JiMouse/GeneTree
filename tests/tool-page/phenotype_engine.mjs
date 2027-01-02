#!/usr/bin/env node
/**
 * The phenotype engine (js/phenotype-core.js) without a browser: a small invented catalogue, then
 * clinical sentences read with the real one (data/phenotype-catalog.json).
 * Run with: node phenotype_engine.mjs
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../../js/phenotype-core.js';

const Engine = globalThis.GeneTreePhenotype;

// Synthetic mini-ontology covering FR/EN, untranslated terms, DAG hierarchy, replaced IDs, and Orphanet HOOM links
const FIXTURE_CATALOG = {
  version: '2026-test',
  systems: [
    ['0000707', 'Système nerveux', 'Nervous system'],
    ['0001626', 'Système cardiovasculaire', 'Cardiovascular system'],
    ['0000924', 'Système squelettique', 'Skeletal system'],
  ],
  replaced: {
    '0099999': '0001250',
  },
  hpo: {
    '0000707': { fr: 'Anomalie du système nerveux', en: 'Abnormality of the nervous system', p: [], sys: ['0000707'], ic: 0.5 },
    '0001263': { fr: 'Retard global de développement', en: 'Global developmental delay', sFr: ['Retard psychomoteur'], p: ['0000707'], sys: ['0000707'], ic: 3.1 },
    '0001250': { fr: "Crises d'épilepsie", en: 'Seizure', sFr: ['Épilepsie', 'Convulsions'], p: ['0000707'], sys: ['0000707'], ic: 2.8 },
    '0000252': { fr: 'Microcéphalie', en: 'Microcephaly', p: ['0000707'], sys: ['0000707'], ic: 3.4 },
    '0001627': { fr: 'Anomalie morphologique cardiaque', en: 'Abnormal heart morphology', p: [], sys: ['0001626'], ic: 1.4 },
    '0001631': { fr: 'Communication interauriculaire', en: 'Atrial septal defect', p: ['0001627'], sys: ['0001626'], ic: 3.9 },
    '0001166': { fr: 'Arachnodactylie', en: 'Arachnodactyly', p: [], sys: ['0000924'], ic: 4.5 },
    '0002650': { fr: 'Scoliose', en: 'Scoliosis', p: [], sys: ['0000924'], ic: 2.2 },
    '0001083': { fr: '', en: 'Ectopia lentis', sEn: ['Lens dislocation'], p: [], sys: ['0000924'], ic: 5.1 }, // Untranslated FR term
  },
  orpha: {
    '558': {
      fr: 'Syndrome de Marfan',
      en: 'Marfan syndrome',
      syn: ['MFS'],
      omim: ['154700'],
      hpo: [
        ['0001166', 4], // Arachnodactyly: Very frequent
        ['0001083', 4], // Ectopia lentis: Very frequent
        ['0002650', 3], // Scoliosis: Frequent
      ],
    },
    '778': {
      fr: 'Syndrome de Rett',
      en: 'Rett syndrome',
      syn: ['RTT'],
      omim: ['312750'],
      hpo: [
        ['0001263', 5], // GDD: Obligate
        ['0000252', 4], // Microcephaly: Very frequent
        ['0001250', 3], // Seizure: Frequent
      ],
    },
  },
};

const EXPRESSIONS = readFileSync(new URL('../../data/hpo-expressions.txt', import.meta.url), 'utf8');
Engine.setCatalog(FIXTURE_CATALOG, EXPRESSIONS);

// 1. Untranslated HPO fallback in French
{
  const res = Engine.searchCatalog('Ectopia lentis', { lang: 'fr' });
  assert.ok(res.length > 0, 'Should find untranslated English HPO term when searching in French');
  assert.equal(res[0].id, 'HP:0001083');
  assert.equal(res[0].untranslated, true);
}

// 2. Obsolete HPO ID resolution
{
  const term = Engine.getTerm('HP:0099999', 'fr');
  assert.equal(term.id, 'HP:0001250', 'Deprecated HPO ID should transparently migrate to replacement ID');
}

// 3. Orphanet search by acronym / OMIM & checklist generation
{
  const byOmim = Engine.searchCatalog('154700', { lang: 'fr', kind: 'orpha' });
  assert.equal(byOmim[0].id, 'ORPHA:558');

  const checklist = Engine.getDiseaseChecklist('ORPHA:558', 'fr');
  assert.equal(checklist.totalTerms, 3);
  assert.equal(checklist.groups[0].freqCode, 4);
}

// 4. Bidirectional suggestion + NOT HPO penalty
{
  const matches = Engine.suggestDiseases(['HP:0001166', 'HP:0002650'], ['HP:0001263'], { lang: 'fr' });
  assert.equal(matches[0].id, 'ORPHA:558', 'Marfan should rank #1 for arachnodactyly + scoliosis');

  // Excluding an obligate sign of Rett (HP:0001263) must heavily penalize Rett even if microcephaly is present
  const rettPenalized = Engine.suggestDiseases(['HP:0000252'], ['HP:0001263'], { lang: 'fr' });
  assert.equal(rettPenalized.some((m) => m.id === 'ORPHA:778'), false, 'Rett should be filtered out when its obligate sign is excluded');
}

// 5. Serverless Free-Text Extraction (Abbreviations, Negation, Adversative Break, Ontological Pruning, Relative Context)
{
  const note =
    "Enfant adressé pour retard psychomoteur et microcéphalie. " +
    "Présente une anomalie cardiaque de type CIA. " +
    "Pas d'épilepsie mais présente une arachnodactylie. " +
    "Sa mère présente une scoliose.";

  const ext = Engine.extractHpoFromText(note, { lang: 'fr' });
  const byId = new Map(ext.terms.map((t) => [t.id, t]));

  assert.equal(byId.get('HP:0001263')?.status, 'present', 'Retard psychomoteur -> HP:0001263 present');
  assert.equal(byId.get('HP:0000252')?.status, 'present', 'Microcéphalie -> HP:0000252 present');
  assert.equal(byId.get('HP:0001631')?.status, 'present', 'CIA -> HP:0001631 present');
  assert.equal(byId.has('HP:0001627'), false, 'Generic parent "anomalie cardiaque" pruned in favor of specific child CIA');
  assert.equal(byId.get('HP:0001250')?.status, 'excluded', 'Negated "Pas d’épilepsie" -> HP:0001250 excluded');
  assert.equal(byId.get('HP:0001166')?.status, 'present', 'Adversative "mais présente une arachnodactylie" -> HP:0001166 present');
  assert.equal(byId.get('HP:0002650')?.isRelative, true, 'Maternal sentence flagged as relative context');
}

// 6. GA4GH Phenopacket v2 & Prescription Export
{
  const proband = {
    IndivID: '1',
    Name: 'Index',
    Sex: 'F',
    Age: '8',
    Deceased: '0',
    proband: true,
    phenotype: {
      diseases: [{ id: 'ORPHA:558', label: 'Syndrome de Marfan', labelEn: 'Marfan syndrome', status: 'suspected', age: 7 }],
      hpo: [
        { id: 'HP:0001166', label: 'Arachnodactylie', labelEn: 'Arachnodactyly', status: 'present', pin: true },
        { id: 'HP:0001250', label: "Crises d'épilepsie", labelEn: 'Seizure', status: 'excluded', pin: false },
      ],
    },
  };

  assert.equal(Engine.formatPrescriptionHpo(proband.phenotype), 'HP:0001166');
  assert.equal(Engine.formatPrescriptionHpo(proband.phenotype, { includeExcluded: true }), 'HP:0001166; NOT HP:0001250');

  const pkt = Engine.buildPhenopacket(proband);
  assert.equal(pkt.metaData.phenopacketSchemaVersion, '2.0');
  assert.equal(pkt.subject.sex, 'FEMALE');
  assert.equal(pkt.phenotypicFeatures.length, 2);
  assert.equal(pkt.phenotypicFeatures[1].excluded, true);
}

// 7. Conditions shown on the pedigree: a removed one goes, the age of the table is kept, a doubt stays a doubt
{
  const rec = Engine.ensurePhenotype(null, [{ name: 'Syndrome de Marfan (?)' }, { name: 'Scoliose', age: '12' }, { name: 'cancer_sein', age: '45' }]);
  assert.equal(rec.diseases[0].status, 'suspected');
  const after = { diseases: [], hpo: rec.hpo };
  const shown = Engine.buildPinnedConditions(after, [{ name: 'Syndrome de Marfan (?)' }, { name: 'Scoliose', age: '12' }, { name: 'cancer_sein', age: '45' }], 'fr', rec);
  assert.deepEqual(shown.map((c) => [c.name, c.age]), [['cancer_sein', '45'], ['Scoliose', '12']]);
  assert.equal(Engine.ensurePhenotype(rec, []).hpo[0].pin, false, 'removed from the table: kept in the record, not shown');
  const pk = Engine.buildPhenopacket({ name: 'p1', age: 0, phenotype: rec });
  assert.equal(pk.subject.timeAtLastEncounter.age.iso8601duration, 'P0Y');
  assert.equal(pk.diseases.length, 0);
  assert.equal(pk.interpretations[0].diagnosis.disease.id, 'ORPHA:558');
}

// 8. Sentences read with the real catalogue. "+" present, "-" excluded, "?" doubt, "r" relative
Engine.setCatalog(JSON.parse(readFileSync(new URL('../../data/phenotype-catalog.json', import.meta.url))), EXPRESSIONS);
const SENTENCES = [
  ["Pas d'épilepsie.", '-0001250'],
  ["Absence d’épilepsie, d’hypotonie ou de scoliose.", '-0001250 -0001252 -0002650'],
  ['Pas de scoliose, microcéphalie.', '-0002650 ?0000252'],
  ['Retard psychomoteur sans épilepsie ni cardiopathie, mais présentant une microcéphalie.', '+0001263 -0001250 -0001627 +0000252'],
  ['Fente labio-palatine et taches café-au-lait.', '+0000202 +0000957'],
  ['Scoliose chez la mère. Le patient présente une scoliose.', '+0002650'],
  ['Mère : scoliose, surdité.', 'r0002650 r0000365'],
  ["Sa mère rapporte qu'il présente une hypotonie axiale.", '+0008936'],
  ['PC à -2,5 DS, taille -3 DS, poids à +1 DS.', '+0000252 +0004322'],
  ['PC > -2 DS.', ''],
  ['DI modérée, CIA opérée. La di vision.', '+0002342 +0001631'],
  ['Épilepsie : non. Scoliose absente.', '-0001250 -0002650'],
  ['Suspicion de scoliose.', '?0002650'],
  ["Elle a une hypo-\nacousie.", '+0000365'],
  ["Pas d'épilepsie. Épilepsie depuis 2020.", '?0001250'],
  ['NOT HP:0001250, HP:0001166', '-0001250 +0001166'],
  // what is shared between two signs, qualifiers, words that belong to the sign
  ['Syndrome pyramidal et cérébelleux.', '+0007256 +0001251'],
  ['Pas de syndrome pyramidal ni cérébelleux.', '-0007256 -0001251'],
  ['Retard moteur, langage correct.', '+0001270'],
  ['Retard de langage, marche à 13 mois.', '+0000750'],
  ['Retard important de langage.', '+0000750'],
  ['Oreilles bas implantées, décollées.', '+0000369 +0000411'],
  ['Corps calleux non vu, hypotonie.', '+0001274 +0001252'],
  ['Syndrome pyramidal avec signe de Babinski.', '+0007256 +0003487'],
  // figures
  ['Clarté nucale à 4,2 mm, carrefours à 12 mm.', '+0010880 +0002119'],
  ['Clarté nucale à 1,2 mm, carrefours à 7 mm.', ''],
  ['Marche acquise à 22 mois, tenue assise à 11 mois, premiers mots à 3 ans.', '+0031936 +0025336 +0000750'],
  ['Marche à 13 mois, assis à 7 mois, premiers mots à 12 mois.', ''],
  ['PC à 31 cm (-2,5 DS), taille < 3e percentile.', '+0000252 +0004322'],
  ['QIT 62.', '?0001256'],
  ['Reins de petite taille. Communication non verbale de qualité.', ''],
  ["Absence d'épilepsie. EEG : absences.", '-0001250 +0002121'],
  ['No seizures. Her brother has scoliosis.', '-0001250 r0002650'],
  ['Clarté nucale à 4.2 mm, taille à -2.5 DS.', '+0010880 +0004322'],                 // a point as the decimal mark
  // the term of a pregnancy is not an amenorrhea
  ["Vue à vingt-six semaines d'aménorrhée, hydramnios.", '+0001561'],
  ["À 26 semaines et 3 jours d’aménorrhée. Terme : 12 sem. d'aménorrhée.", ''],
  ['Scanned at 12 weeks of amenorrhea.', ''],
  ['Aménorrhée depuis 6 mois.', '+0000141'],
  ["Pas d'aménorrhée. Suivie à 8 semaines d'aménorrhée.", '-0000141'],
  // the adjective after the verb: "narrow chest", "grande bouche" are the names of HPO
  ['Her chest is narrow, her head is large.', '+0000774 +0000256'],
  ["La bouche est grande. La voix n'est pas nasale.", '+0000154'],
  ['His chest is not narrow. The head is of normal size.', ''],
  // plain words, the organ named first, fever, first name, a normal finding that ends the negation
  ['Il fuit le regard, bat des mains et ne fait pas de phrases.', '+0000817 +0100023 +0000750'],
  ['Kidney scan: small cysts on both sides. Echocardiogram: several rhabdomyomas.', '+0000107 +0009729'],
  ['Reins normaux, kystes du plexus choroïde.', '+0002190'],
  ['Première crise à 5 mois dans un contexte fébrile.', '+0002373'],
  ['No fits. This fits with the diagnosis.', '-0001250'],
  ['Thank you for sending Amelia, 6 years. She had an interrupted aortic arch.', '+0011611'],
  ['No hernia, normal palate, flat feet.', '-0100790 +0001763'],
  ["Il ne transpire pas et fait des fièvres.", '+0001945'],
  ["La cavité du septum pellucidum n'est pas visible.", '+0001331'],
  ['Cavité du septum pellucidum visible, estomac en place.', ''],
  ['La maman a une dépression.', 'r0000716'],
  ['Birth weight 1.6 kg (below the 3rd centile).', '+0001518'], ['PN 1600 g (< 3e percentile). Taille au 25e percentile.', '+0001518'],
  // English letters: negation, doubt, relatives
  ['He has never had seizures.', '-0001250'],
  ['Bilateral ventriculomegaly, absent corpus callosum.', '+0002119 +0001274'],
  ['Microcephaly: absent. Cataract was not found.', '-0000252 -0000518'],
  ['Scoliosis cannot be excluded. Possible hypotonia.', '?0002650 ?0001252'],
  ['La scoliose ne peut être exclue.', '?0002650'],
  ['Her maternal grandmother had scoliosis.', 'r0002650'],
  ['Attends the epilepsy clinic.', ''],
  ['There was no nystagmus, dysarthria or ataxia.', '-0000639 -0001260 -0001251'],
  ['No scoliosis, hypotonia.', '-0002650 ?0001252'],
  ['Severe ID, non verbal.', '+0010864 +0001344'],
  ['DI sévère, non verbal.', '+0010864 +0001344'],
  // abbreviations with two meanings
  ['ID (mod), ASD, ADHD.', '+0002342 +0000717 +0007018'],
  ['Echo: ASD, no VSD.', '+0001631 -0001629'],
  ['Newborn with ASD.', '?0000717'],
  ['Patient ID: 48213. The HPO ID is deprecated.', ''],
  // figures
  ['OFC -3 SD, height below the 3rd centile, birth weight on the 1st centile.', '+0000252 +0004322 +0001518'],
  ['Head circumference 2.5 SD above the mean. Height on the 25th centile.', '+0000256'],
  ['He sat at 11 months, did not walk until 24 months, first words at 3 years.', '+0025336 +0031936 +0000750'],
  ['He sat at 7 months, walked at 13 months, first words at 12 months.', ''],
  ['Nuchal translucency was 4.1 mm. CK is markedly elevated. FSIQ 62.', '+0010880 +0003236 ?0001256'],
  ['Nuchal translucency was 1.8 mm. CK is not elevated.', ''],
];
for (const [text, want] of SENTENCES) {
  const res = Engine.extractHpoFromText(text, { lang: 'fr' });
  const got = res.terms.map((t) => (t.isRelative ? 'r' : t.uncertain ? '?' : t.status === 'excluded' ? '-' : '+') + t.code);
  assert.deepEqual(got.sort(), want.split(' ').filter(Boolean).sort(), text);
  for (const sp of res.spans) assert.ok(sp.start >= 0 && sp.end <= text.length && sp.start < sp.end, 'span: ' + text);
}
{ // every abbreviation finds its sign first
  for (const [q, id] of [['DI', '0001249'], ['cia', '0001631'], ['rciu', '0001511'], ['tdah', '0007018'], ['épileps', '0001250']])
    assert.equal(Engine.searchCatalog(q, { lang: 'fr', kind: 'hpo' })[0].code, id, q);
  // the Orphanet diseases, by their French name, a synonym or an OMIM number
  for (const [q, id] of [['marfan', '558'], ['mucoviscidose', '586'], ['neurofibromatose type 1', '636'], ['MFS', '558'], ['154700', '558']])
    assert.equal(Engine.searchCatalog(q, { lang: 'fr', kind: 'orpha' })[0].code, id, q);
  assert.equal(Engine.getTerm('ORPHA:558', 'fr').label, 'Syndrome de Marfan');
}
{ // a French name for one sign: not the one of the opposite sign, or of another organ; every system in French; the general sign first
  const fr = (code) => Engine.getTerm('HP:' + code, 'fr').label;
  assert.deepEqual(['0025068', '0025069', '0040049', '0100748', '0012738', '0012739', '0008959', '0009053', '0040332'].map(fr), ['Strabisme incomitant', 'Strabisme concomitant', 'Œdème maculaire', 'Oedème musculaire',
    "Agénésie d'une canine", "Agénésie de l'intestin grêle", 'Faiblesse musculaire distale du membre supérieur', 'Faiblesse musculaire distale du membre inférieur', 'Hyposignal multifocal de la substance blanche cérébrale en IRM']);
  assert.ok(Engine.getSystems('fr').every((s) => !/^Abnormal/.test(s.label || s.fr || s)), JSON.stringify(Engine.getSystems('fr')));
  for (const [q, lang, id] of [['hypotonie', 'fr', '0001252'], ['hypotonia', 'en', '0001252'], ['strabisme', 'fr', '0000486'], ['oedeme maculaire', 'fr', '0040049']])
    assert.equal(Engine.searchCatalog(q, { lang, kind: 'hpo' })[0].code, id, q);
}
{ // a French name shared by two signs: the code recorded is that of the first sign the search shows, and the one the name means
  const code = (t) => Engine.resolveByLabel(t).id, cat = Engine.getCatalog(), byName = {};
  for (const [t, id] of [['Microcéphalie', '0000252'], ['Macrocéphalie', '0000256'], ['Micropénis', '0000054'], ['Tremblement', '0001337'], ['Cécité', '0000618'], ['Spasmes infantiles', '0012469'],
    ['Occlusion intestinale', '0005214'], ['Hyporéflexie des membres supérieurs', '0012391'], ['Hyporéflexie des membres inférieurs', '0002600']]) assert.equal(code(t), 'HP:' + id, t);
  for (const [k, e] of Object.entries(cat.hpo)) if (e.fr) (byName[Engine.normalizeText(e.fr)] ??= []).push(k);
  for (const [name, all] of Object.entries(byName)) {
    if (all.length < 2 || /^ORPHA/.test(code(name))) continue;
    assert.equal(code(name), Engine.searchCatalog(name, { lang: 'fr', kind: 'hpo', limit: 1 })[0].id, name);
  }
}
{ // the diagnoses of the tab Neurodéveloppement: a code when HPO has the sign, shown under the name of the tab; the name of HPO in the files
  const { createRequire } = await import('node:module'), ND = createRequire(import.meta.url)('../../js/neurodev.js').DIAGNOSES;
  const ids = { asd: '0000717', adhd: '0007018', global_delay: '0001263', behavioral_disorder: '0000708', intellectual_disability: '0001249', epilepsy: '0001250', speech_delay: '0002463', motor_delay: '0002312', learning_disability: '0001328' };
  for (const d of ND) {
    const t = Engine.resolveByLabel(d.fr);
    assert.equal(t ? t.id : null, ids[d.field] && 'HP:' + ids[d.field], d.fr);
    if (t) assert.equal(t.labelFr, d.fr);
    // in English too: "Epilepsy" and "Language disorder" had no code
    const e = Engine.resolveByLabel(d.en);
    assert.deepEqual(e && [e.id, e.labelFr, e.labelEn, e.term || e.labelEn], t && [t.id, d.fr, d.en, Engine.getTerm(t.id, 'en').labelEn], d.en);
  }
  const rec = Engine.ensurePhenotype(undefined, [{ name: 'Trouble du spectre autistique', age: '4' }, { name: 'Trouble inconnu' }]);
  assert.deepEqual(rec.hpo.map((h) => [h.id, h.label, h.labelEn, h.pin]), [['HP:0000717', 'Trouble du spectre autistique', 'Autism spectrum disorder', true]]);
  assert.deepEqual(Engine.buildPinnedConditions(rec, [{ name: 'Trouble du spectre autistique', age: '4' }], 'fr', rec).map((c) => c.name), ['Trouble du spectre autistique'], 'not renamed');
  assert.deepEqual(Engine.buildPhenopacket({ name: 'p', phenotype: rec }).phenotypicFeatures.map((f) => f.type), [{ id: 'HP:0000717', label: 'Autism' }]);
}
{ // data/hpo-expressions.txt: each code exists, its label is that of HPO, and each expression alone gives its sign
  const cat = JSON.parse(readFileSync(new URL('../../data/phenotype-catalog.json', import.meta.url)));
  const lines = EXPRESSIONS.split('\n').filter((l) => l.trim() && !/^\s*#/.test(l));
  const read = Engine.parseExpressions(EXPRESSIONS), owner = new Map();
  assert.equal(read.length, lines.length, 'every line is read');
  for (const l of lines) {
    const m = /^HP:(\d{7}) (.*?) = /.exec(l);
    if (m) assert.equal(cat.hpo[m[1]]?.en, m[2], l);
  }
  for (const { code, phrases } of read) for (const p of phrases) {
    assert.ok(!owner.has(p) , 'given twice: ' + p);
    owner.set(p, code);
    const got = Engine.extractHpoFromText(p.replace(/"/g, ''), { lang: 'fr' }).terms.map((t) => `${t.status} ${t.code}${t.uncertain || t.isRelative ? ' ?' : ''}`);
    const second = /anxio-?d/.test(p) ? ['present 0000739'] : /^phot\S*phono\S*phobie|^phono\S*photo\S*phobie/.test(p) ? ['present 0002183'] : /^déficit sensitivo-?moteur/.test(p) ? ['present 0003474'] : [];   // one word for two signs
    assert.deepEqual(got, code ? ['present ' + code + (p === 'ASD' || p === 'ID' ? ' ?' : '')].concat(second) : [], p);   // "ASD", "ID" alone: to check
  }
  // without the file, the terms of HPO are still read
  Engine.setCatalog(cat);
  assert.equal(Engine.extractHpoFromText('Scoliose.', { lang: 'fr' }).terms[0].code, '0002650');
  Engine.setCatalog(cat, EXPRESSIONS);
}
{ // hospital reports (PLAN.md §10): headings, instructions, words with two senses, who tells
  const read = (t, lang = 'fr') => Engine.extractHpoFromText(t, { lang }).terms.map((x) => (x.isRelative ? 'r' : '') + (x.uncertain ? '?' : '') + (x.status === 'excluded' ? '-' : '+') + ' ' + x.labelEn).join(', ');
  for (const [t, want, lang] of [
    ['Allergies : aucune', ''], ['Allergies : 0', ''], ['Allergies\n\nNC', ''], ['Pas d’allergie connue.', ''], ['Allergies: none', '', 'en'], ['No known allergies', '', 'en'],
    ['Antécédents médicaux, chirurgicaux, familiaux, allergies', ''], ['Allergies : pénicilline', '+ Allergy'], ['Allergies: penicillin', '+ Allergy', 'en'], ['Allergie aux protéines du lait de vache', '+ Allergy'],
    ['Murmure vésiculaire diminué à droite', ''], ['LA diminué', '+ Oligohydramnios'], ['Utérus augmenté de volume', ''], ['LA augmenté', '+ Polyhydramnios'],
    ['Zyma D 2 gouttes/j', ''], ['Crise de goutte', '+ Gout'], ['Angioscanner des TSA', ''], ['TSA sans déficience intellectuelle', '+ Autism, - Intellectual disability'],
    ['RPM à 36 SA', '+ Premature rupture of membranes'], ['RPM et hypotonie', '+ Global developmental delay, + Hypotonia'], ['Paires crâniennes normales, RPM +/+', ''],
    ['Angine à SGA', '+ Pharyngitis'], ['Col ouvert à un doigt large', ''], ['Sans défense ni contracture', ''], ['Contracture des genoux', '+ Flexion contracture'],
    ['Sérologies VIH, hépatites B, C négatives', ''], ['Hépatite C : négative', ''], ['Prélèvement du DI et du DT', ''], ['Cataracte bilatérale opérée', '+ Cataract'],
    ['Crises tonico-cloniques généralisées non fébriles', '+ Bilateral tonic-clonic seizure'], ['Céphalées non fébriles', '+ Headache'], ['Surdité : non', '- Hearing impairment'], ['HTA : 0', '- Hypertension'],
    ['Doliprane si fièvre ou douleurs', ''], ['Reconsulter en cas de vomissements, céphalées', ''], ['Même si hypotonie', '+ Hypotonia'],
    ['La famille rapporte des troubles du sommeil et une impulsivité', '+ Sleep disturbance, + Impulsivity'], ['Sa mère a une épilepsie', 'r+ Seizure'], ['Père : HTA', 'r+ Hypertension'],
    ["Maladie d'Alzheimer probable", '+ Alzheimer disease'], ["Suspicion d'épilepsie", '?+ Seizure'], ['Épilepsie possible', '?+ Seizure'],
    ['Né à 35 SA', '+ Premature birth'], ['Née à 39 SA', ''], ['Syndrome anxio-dépressif', '+ Depression, + Anxiety'], ['Sans phonophotophobie', '- Photophobia, - Phonophobia'],
    ["Pas de souffle, pas d'organomégalie", '- Heart murmur, - Hepatosplenomegaly'], ['Souffle court', ''], ['Marche à petits pas, pas de syndrome pyramidal', '+ Short stepped shuffling gait, - Abnormal pyramidal sign'],
    ['Pas de déficit sensitivo-moteur', '- Muscle weakness, - Somatic sensory dysfunction'], ['Impotence fonctionnelle du genou', ''], ['Bilan de thrombophilie en attente', ''],
    ['Insuffisance rénale chronique', '+ Chronic kidney disease'], ['Insuffisance mitrale minime', '+ Mitral regurgitation'], ['Vit avec son épouse atteinte de la maladie de Parkinson', 'r+ Parkinsonism'],
    ['Hypertension intracrânienne', '+ Increased intracranial pressure'], ['Pas de neuropathie diabétique', '- Peripheral neuropathy'],
    ['G2P1. Une césarienne en 2015. Grossesse actuelle : présentation du siège', ''], ['Né par césarienne, présentation du siège', '+ Caesarean section, + Breech presentation'],
  ]) assert.equal(read(t, lang), want, t);
}

console.log('✓ All phenotype-engine tests passed!');