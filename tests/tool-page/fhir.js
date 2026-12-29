// FHIR R4 (js/fhir.js): the family written as a Bundle of FamilyMemberHistory and read back.
// Without a browser: the relationships to the index case, the resources written, a round trip, a file of an
// earlier version. With a url: the Export … menu, and a FHIR file opened in the tool.
//   node tests/tool-page/fhir.js [http://localhost:8000/GeneTree/tool.html]
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const F = require('../../js/fhir.js');

const url = process.argv.slice(2).find(a => /^https?:/.test(a));
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 4).join('\n     ')); }
}

// a family of the table: index 1 (F), parents 2-3, paternal grandparents 4-5, maternal 6-7, a brother 8, a half-sister 9
// (mother 3, father 10), a paternal aunt 11, her son 12 with 13, the index's husband 14 and daughter 15, a niece 16 (of 8, with 17)
const R = (id, name, sex, f, m, extra) => Object.assign({ FamID: '1', Name: name, IndivID: String(id), FathID: String(f), MothID: String(m), Sex: sex,
  Affected: '1', Deceased: '0', Age: '', Yob: '', Option: '', Disease1: '', Age1: '', Disease2: '', Age2: '', Disease3: '', Age3: '' }, extra || {});
const FAMILY = [
  R(1, 'Index', 'F', 2, 3, { proband: true, Yob: '1980', dbirth: '21/11/1980', Age: '46', Disease1: 'cancer_sein', Age1: '40', Disease2: 'cancer_ovaire', Age2: '45',
    comment: 'BRCA1+', consultand: true, phenotype: { hpo: [{ id: 'HP:0001250', label: "Crises d'épilepsie", labelEn: 'Seizure', status: 'present' }, { id: 'HP:0000252', label: 'Microcéphalie', labelEn: 'Microcephaly', status: 'excluded' }],
      diseases: [{ id: 'ORPHA:145', label: 'Syndrome HBOC', labelEn: 'HBOC syndrome', status: 'confirmed' }, { id: 'ORPHA:558', label: 'Syndrome de Marfan', labelEn: 'Marfan syndrome', status: 'suspected' }] } }),
  R(2, 'Père', 'M', 4, 5, { Deceased: '1', Age: '70', Disease1: 'cancer_prostate', Age1: '65' }),
  R(3, 'Mère', 'F', 6, 7, { obligate: true, Age: '72' }),
  R(4, 'Grand-Père pat', 'M', 0, 0), R(5, 'Grand-Mère pat', 'F', 0, 0, { Deceased: '1' }),
  R(6, 'Grand-Père mat', 'M', 0, 0), R(7, 'Grand-Mère mat', 'F', 0, 0),
  R(8, 'Frère', 'M', 2, 3, { Option: 'JumDZ' }), R(9, 'Demi-sœur', 'F', 10, 3), R(10, '', 'M', 0, 0),
  R(11, 'Tante pat', 'F', 4, 5, { Disease1: 'cancer_colon', Age1: '50', Disease2: 'cancer_sein', Age2: '52', Disease3: 'mélanome', Age3: '60', cancer_rein_diagnosis_age: '61, 70' }),
  R(12, 'Cousin pat', 'M', 13, 11), R(13, '', 'M', 0, 0),
  R(14, 'Mari', 'M', 0, 0), R(15, 'Fille', 'F', 14, 1), R(16, 'Nièce', 'F', 8, 17), R(17, '', 'F', 0, 0),
];
const ENV = {
  diseaseName: k => ({ cancer_sein: 'Cancer du sein', cancer_ovaire: "Cancer de l'ovaire", cancer_prostate: 'Cancer de la prostate', cancer_colon: 'Cancer du côlon', 'mélanome': 'Mélanome', cancer_rein: 'Cancer du rein' })[k] || null,
  icd: k => ({ cancer_sein: { code: 'C50.9', en: 'Malignant neoplasm of breast, unspecified' }, cancer_ovaire: { code: 'C56', en: 'Malignant neoplasm of ovary' } })[k] || null,
  diseaseKey: t => ({ 'breast cancer': 'cancer_sein', 'c50.9': 'cancer_sein', 'ovarian cancer': 'cancer_ovaire' })[String(t).toLowerCase()] || null,
};
const fmh = (b) => b.entry.map(e => e.resource).filter(r => r.resourceType === 'FamilyMemberHistory');

(async () => {
  await test('1. the relationship of each relative to the index case (v3-RoleCode)', async () => {
    const got = FAMILY.map(r => r.Name + ':' + F.relationship(FAMILY, r.IndivID).code);
    assert.deepStrictEqual(got, ['Index:ONESELF', 'Père:FTH', 'Mère:MTH', 'Grand-Père pat:PGRFTH', 'Grand-Mère pat:PGRMTH', 'Grand-Père mat:MGRFTH',
      'Grand-Mère mat:MGRMTH', 'Frère:BRO', 'Demi-sœur:HSIS', ':FAMMEMB', 'Tante pat:PAUNT', 'Cousin pat:PCOUSN', ':FAMMEMB', 'Mari:HUSB', 'Fille:DAU',
      'Nièce:NIECE', ':FAMMEMB']);
  });

  await test('2. the Bundle: a Patient and a FamilyMemberHistory each, parents, sex, ages, deaths, diseases with ICD-10, HPO, note', async () => {
    const b = F.toBundle(FAMILY, ENV);
    assert.strictEqual(b.resourceType, 'Bundle');
    assert.strictEqual(b.type, 'collection');
    const patient = b.entry[0].resource;
    assert.deepStrictEqual([patient.resourceType, patient.id, patient.gender, patient.birthDate], ['Patient', '1', 'female', '1980-11-21']);
    const all = fmh(b);
    assert.strictEqual(all.length, FAMILY.length);
    // rules of the HL7 validator (tests/formats/): true UUIDs, the references are those of the entries
    const urls = b.entry.map(e => e.fullUrl);
    assert.ok(urls.every(u => /^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(u)) && new Set(urls).size === urls.length, urls.join());
    assert.ok(all.every(r => r.patient.reference === urls[0] && r.status === 'completed'));
    // the date of birth or the age, not both (fhs-1); an age is above 0 (age-1)
    assert.ok(all.every(r => !(('ageAge' in r || 'ageString' in r) && 'bornDate' in r)));
    assert.ok(all.every(r => [r.ageAge, r.deceasedAge, ...(r.condition || []).map(c => c.onsetAge)].every(a => !a || a.value > 0)));
    assert.ok(!/example\.org/.test(JSON.stringify(b)));
    const index = all.find(r => r.id === '1'), father = all.find(r => r.id === '2'), aunt = all.find(r => r.id === '11');
    assert.deepStrictEqual(index.relationship.coding[0], { system: 'http://terminology.hl7.org/CodeSystem/v3-RoleCode', code: 'ONESELF', display: 'self' });
    assert.deepStrictEqual([index.bornDate, index.extension.find(e => /GeneTree\/fhir\/age$/.test(e.url)).valueDecimal], ['1980-11-21', 46]);
    assert.deepStrictEqual(all.find(r => r.id === '3').ageAge, { value: 72, unit: 'a', system: 'http://unitsofmeasure.org', code: 'a' });
    assert.deepStrictEqual(index.condition[0].code.coding, [{ system: 'http://hl7.org/fhir/sid/icd-10', code: 'C50.9', display: 'Malignant neoplasm of breast, unspecified' }]);
    assert.strictEqual(index.condition[0].code.text, 'Cancer du sein');
    assert.strictEqual(index.condition[0].onsetAge.value, 40);
    assert.deepStrictEqual(index.condition.map(c => c.code.text), ['Cancer du sein', "Cancer de l'ovaire", "Crises d'épilepsie", 'Syndrome HBOC'], 'the excluded sign and the suspected disease not written');
    assert.deepStrictEqual(index.note, [{ text: 'BRCA1+' }]);
    const parentOf = r => r.extension.filter(e => /family-member-history-genetics-parent$/.test(e.url)).map(e => e.extension[0].valueCodeableConcept.coding[0].code + '=' +
      b.entry.find(x => x.fullUrl === e.extension[1].valueReference.reference).resource.id);
    assert.deepStrictEqual(parentOf(father), ['FTH=4', 'MTH=5']);
    assert.strictEqual(father.deceasedAge.value, 70);
    assert.ok(!('ageAge' in father) && !('deceasedBoolean' in father));
    assert.strictEqual(all.find(r => r.id === '5').deceasedBoolean, true);
    assert.deepStrictEqual(aunt.condition.map(c => c.code.text + ':' + (c.onsetAge ? c.onsetAge.value : '')),
      ['Cancer du côlon:50', 'Cancer du sein:52', 'Mélanome:60', 'Cancer du rein:61', 'Cancer du rein:70']);
    assert.strictEqual(all.find(r => r.id === '10').name, '10', 'an unnamed person: his number');
  });

  await test('3. read back: the same table (numbers, parents, diseases, options, phenotype, consultand and carriers)', async () => {
    const back = F.fromBundle(JSON.parse(JSON.stringify(F.toBundle(FAMILY, ENV))), ENV);
    const strip = rows => rows.map(r => { const o = Object.assign({}, r); if (o.Name === o.IndivID) o.Name = ''; return o; });
    const expected = FAMILY.map(r => {
      const o = JSON.parse(JSON.stringify(r));
      if (o.phenotype) o.phenotype = { hpo: o.phenotype.hpo.filter(t => t.status === 'present'), diseases: o.phenotype.diseases.filter(t => t.status === 'confirmed') };
      return o;
    });
    assert.deepStrictEqual(strip(back), expected);
  });

  await test('4. a file written by GenoTree: relationships REL, the parents in its extensions, conditions by name', async () => {
    const geno = { resourceType: 'Bundle', type: 'collection', id: 'fam', entry: [
      { resource: { resourceType: 'FamilyMemberHistory', id: 'n_mum', status: 'completed', patient: { reference: 'Patient/n_me' }, name: 'Mum',
        sex: { coding: [{ code: 'female' }] }, relationship: { coding: [{ code: 'REL' }] }, condition: [{ code: { text: 'Breast cancer' }, onsetAge: { value: 52, unit: 'a' } }] } },
      { resource: { resourceType: 'FamilyMemberHistory', id: 'n_me', status: 'completed', patient: { reference: 'Patient/n_me' }, name: 'Me', bornDate: '1990',
        sex: { coding: [{ code: 'female' }] }, relationship: { coding: [{ code: 'ONESELF' }] },
        extension: [{ url: 'http://example.org/fhir/StructureDefinition/parent-relationship/father', valueReference: { reference: 'FamilyMemberHistory/n_dad' } },
                    { url: 'http://example.org/fhir/StructureDefinition/parent-relationship/mother', valueReference: { reference: 'FamilyMemberHistory/n_mum' } }] } },
      { resource: { resourceType: 'FamilyMemberHistory', id: 'n_dad', status: 'completed', patient: { reference: 'Patient/n_me' }, name: 'Dad', deceasedBoolean: true,
        sex: { coding: [{ code: 'male' }] }, relationship: { coding: [{ code: 'REL' }] }, condition: [{ code: { text: 'Glaucoma' }, onsetAge: { value: 0, unit: 'a' } }] } },
      { resource: { resourceType: 'FamilyMemberHistory', id: 'n_sis', status: 'completed', patient: { reference: 'Patient/n_me' }, name: 'Sis',
        sex: { coding: [{ code: 'other' }] }, relationship: { coding: [{ code: 'REL' }] },
        extension: [{ url: 'http://example.org/fhir/StructureDefinition/parent-relationship/mother', valueReference: { reference: 'FamilyMemberHistory/n_mum' } }] } },
    ] };
    const rows = F.fromBundle(geno, ENV);
    const by = n => rows.find(r => r.Name === n);
    assert.deepStrictEqual([by('Me').IndivID, by('Me').proband, by('Me').FathID, by('Me').MothID, by('Me').Yob], ['1', true, by('Dad').IndivID, by('Mum').IndivID, '1990']);
    assert.strictEqual(rows[0].Name, 'Me', 'the index case first');
    assert.deepStrictEqual([by('Mum').Disease1, by('Mum').Age1], ['cancer_sein', '52']);
    assert.deepStrictEqual([by('Dad').Disease1, by('Dad').Deceased], ['Glaucoma', '1']);
    // the sister had a mother only: the other parent is her father, the index case's father (Dad) is not assumed
    const sis = by('Sis');
    assert.strictEqual(sis.Sex, 'U');
    const added = rows.find(r => r.IndivID === sis.FathID);
    assert.ok(added && added.Sex === 'M' && added.Name === '', 'an unknown father added');
    assert.throws(() => F.fromBundle({ resourceType: 'Patient' }), /not a FHIR Bundle/);
  });

  const OPEN_PEDIGREE = path.join(__dirname, 'fixtures/open-pedigree-ga4gh.json');
  await test('4b. a file of Open Pedigree (GA4GH Pedigree profile): people, links, ages, deaths, diseases, HPO, carrier, separated couple', async () => {
    const rows = F.fromBundle(fs.readFileSync(OPEN_PEDIGREE, 'utf8'), Object.assign({ year: 2026 }, ENV));
    const by = n => rows.find(r => r.Name === n), id = n => by(n).IndivID;
    assert.strictEqual(rows.length, 12);
    assert.deepStrictEqual([rows[0].Name, rows[0].proband, rows[0].IndivID, rows[0].comment], ['Index', true, '1', 'suivie depuis 2020']);
    assert.deepStrictEqual([by('Index').FathID, by('Index').MothID, by('Mère').MothID, by('Fille').FathID, by('Fille').MothID], [id('Père'), id('Mère'), id('Grand-Mère mat'), id('Conjoint(e)'), '1']);
    assert.deepStrictEqual([by('Index').Yob, by('Index').Age, by('Index').dbirth], ['1984', '42', undefined], 'the 1st of January: a year only');
    assert.deepStrictEqual([by('Tante mat').Deceased, by('Tante mat').Age, by('Tante mat').Disease1], ['1', '57', 'cancer_ovaire']);
    assert.strictEqual(by('Mère').Disease1, 'cancer_sein');
    assert.deepStrictEqual([by('Oncle pat').Option, by('Oncle pat').comment], ['MFIU', '28 SA']);
    assert.strictEqual(by('Fille').carrier, true);
    assert.deepStrictEqual(by('Fille').phenotype.hpo.map(h => h.id), ['HP:0001250']);
    assert.strictEqual(by('Père').divorced, id('Mère'));
  });

  await test('4c. a FamilyMemberHistory that says nothing of the person is refused, not read as empty rows', async () => {
    const empty = { resourceType: 'Bundle', type: 'collection', entry: [1, 2].map(i => ({ resource: { resourceType: 'FamilyMemberHistory', id: 'x' + i, status: 'completed', patient: { reference: 'Patient/1' }, relationship: { coding: [{ code: 'FAMMEMB' }] } } })) };
    assert.throws(() => F.fromBundle(empty, ENV), /no family member found/);
  });

  if (url) {
    const { chromium, openTool } = require('./harness');
    const browser = await chromium.launch();

    await test('5. in the tool: Export … › FHIR (JSON), then the file opened again gives the same table and drawing', async () => {
      const { ctx, page, errors, alerts } = await openTool(browser, url);
      const fixture = require('./fixtures/courrier-oncogenetique.json');
      await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, fixture);
      await page.waitForTimeout(500);
      const before = await page.evaluate(() => hot.getSourceData());
      await page.click('#export');
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportFHIR')]);
      assert.match(dl.suggestedFilename(), /^GeneTree_fhir_.*\.json$/);
      const bundle = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
      const all = fmh(bundle);
      assert.strictEqual(all.length, before.filter(r => !/sans ?enfant/i.test(r.Option || '')).length);
      // the ICD-10 code of a breast cancer, written by the tool's own list (js/icd10.js)
      const codes = [].concat(...all.map(r => (r.condition || []).map(c => (c.code.coding || [])[0]).filter(Boolean).map(c => c.code)));
      assert.ok(codes.length > 0, 'ICD-10 codes');
      const texts = [].concat(...all.map(r => (r.condition || []).map(c => c.code.text)));
      assert.ok(texts.includes('Mélanome'), texts.join(', '));
      // opened again
      await page.evaluate(() => { hot.loadData(JSON.parse(myDataSafe)); tableTreeSync.toTree(); });
      await page.setInputFiles('#submitLoad', await dl.path());
      await page.waitForTimeout(800);
      const after = await page.evaluate(() => hot.getSourceData());
      const key = r => [r.Name, r.Sex, r.Deceased, r.Age, r.Yob, r.Disease1, r.Age1, r.Disease2, r.Age2, r.Disease3, r.Age3, r.comment || ''].map(v => String(v == null ? '' : v)).join('|');
      assert.deepStrictEqual(after.map(key).sort(), before.filter(r => !/sans ?enfant/i.test(r.Option || '')).map(key).sort());
      assert.strictEqual(await page.locator('#pedigree .diagram > g').count() > 5, true, 'drawn');
      assert.deepStrictEqual([errors, alerts], [[], []]);
      await ctx.close();
    });

    await test('6. in the tool: a file of Open Pedigree is opened and drawn; one that says nothing leaves the family as it is', async () => {
      const { ctx, page, errors, alerts } = await openTool(browser, url);
      await page.setInputFiles('#submitLoad', OPEN_PEDIGREE); await page.waitForTimeout(800);
      const names = await page.evaluate(() => hot.getSourceData().map(r => r.Name));
      assert.deepStrictEqual([names.length, names[0]], [12, 'Index']);
      assert.match(await page.textContent('#story'), /cancer du sein/);
      assert.deepStrictEqual([errors, alerts], [[], []]);
      const none = JSON.stringify({ resourceType: 'Bundle', entry: [{ resource: { resourceType: 'FamilyMemberHistory', id: 'a', relationship: { coding: [{ code: 'FAMMEMB' }] } } }] });
      await page.setInputFiles('#submitLoad', { name: 'autre.json', mimeType: 'application/json', buffer: Buffer.from(none) }); await page.waitForTimeout(500);
      assert.strictEqual(alerts.length, 1); assert.match(alerts[0], /illisible/);
      assert.strictEqual(await page.evaluate(() => hot.getSourceData().length), 12, 'the family shown is kept');
      await ctx.close();
    });

    await browser.close();
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
