// NeuroDev (js/neurodev.js): the tab of "Fiche détaillée", its diagnoses
// as diseases of the person (drawn in their colours, in the legend and the text), the clinical history, the file.
//   node tests/tool-page/neurodev.js [http://localhost:8000/GeneTree/tool.html]
const assert = require('assert');
const N = require('../../js/neurodev.js');
const url = process.argv.slice(2).find(a => /^https?:/.test(a));
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 4).join('\n     ')); }
}
const row = () => ({ Name: 'Index', Disease1: 'cancer_sein', Age1: '40', Disease2: '', Age2: '', Disease3: '', Age3: '' });

(async () => {
  await test('1. the diagnoses as diseases: added in the free columns, then kept as the drawing keeps more; removed when unticked', async () => {
    const r = row();
    N.syncDiseases(r, undefined, { asd: true, epilepsy: true, adhd: true }, 'fr');
    assert.deepStrictEqual([r.Disease1, r.Disease2, r.Disease3, r.Age2], ['cancer_sein', 'Trouble du spectre autistique', 'TDAH', '']);
    assert.strictEqual(r['Épilepsie_diagnosis_age'], '', 'a fourth disease: kept by the drawing');
    N.syncDiseases(r, { asd: true, epilepsy: true, adhd: true }, { adhd: true }, 'fr');
    assert.deepStrictEqual([r.Disease2, r.Disease3, 'Épilepsie_diagnosis_age' in r], ['', 'TDAH', false]);
    // already there (in the other language, or typed in the table): not added twice
    const s = row(); s.Disease2 = 'Epilepsy';
    N.syncDiseases(s, {}, { epilepsy: true }, 'fr');
    assert.deepStrictEqual([s.Disease2, s.Disease3], ['Epilepsy', '']);
    // a diagnosis unchanged is left alone, even if the user removed its disease from the table
    const u = row();
    N.syncDiseases(u, { asd: true }, { asd: true, id_severity: 'mild' }, 'fr');
    assert.strictEqual(u.Disease2, '');
  });

  await test('2. the clinical history, as GenoTree writes it; the colours and the names in both languages', async () => {
    assert.strictEqual(N.narrative({ asd: true, intellectual_disability: true, id_severity: 'moderate', walking_age_months: 20, first_words_months: 30, regression: true, regression_age_months: 24 }, 'fr'),
      'Sur le plan neurodéveloppemental : diagnostic de trouble du spectre autistique, déficience intellectuelle modérée. Jalons : marche autonome à 20 mois, premiers mots à 30 mois, régression développementale à 24 mois.');
    assert.strictEqual(N.narrative({ adhd: true }, 'en'), 'From a neurodevelopmental standpoint: diagnosis of ADHD.');
    assert.strictEqual(N.narrative({ neurodev_notes: 'x' }, 'fr'), '');
    assert.strictEqual(N.colourOf('Épilepsie'), '#059669');
    assert.strictEqual(N.colourOf('Epilepsy'), '#059669');
    assert.strictEqual(N.colourOf('cancer_sein'), null);
    // the English name of the learning disability until 0.11.1, in a family already saved: the same diagnosis
    const old = Object.assign(row(), { Disease2: 'Learning disability' });
    N.syncDiseases(old, {}, { learning_disability: true }, 'en');
    assert.deepStrictEqual([old.Disease2, old.Disease3, N.colourOf('Learning disability')], ['Learning disability', '', '#4f46e5']);
    N.syncDiseases(old, { learning_disability: true }, {}, 'en');
    assert.strictEqual(old.Disease2, '');
    assert.deepStrictEqual(N.keyPairs().asd, ['Trouble du spectre autistique', 'Autism spectrum disorder']);
  });

  await test('5. a diagnosis ticked is recorded with its HPO code, without the catalogue; unticked, taken out; the other signs kept', async () => {
    const P = require('../../js/phenotype-core.js'), r = row();
    r.phenotype = { diseases: [], hpo: [{ id: 'HP:0000252', label: 'Microcéphalie', labelEn: 'Microcephaly', status: 'present', pin: false }, { id: 'HP:0001250', label: 'Épilepsie', labelEn: 'Seizure', status: 'excluded' }] };
    r['TDAH_diagnosis_age'] = '8';                            // already a disease of the person, with its age
    const all = Object.fromEntries(N.DIAGNOSES.map(d => [d.field, true]));
    N.syncDiseases(r, {}, all, 'fr', P);
    assert.deepStrictEqual(r.phenotype.hpo.map(h => h.id.slice(3)).sort(), ['0000252', '0000708', '0000717', '0001249', '0001250', '0001263', '0001328', '0002312', '0002463', '0007018']);
    const of = id => r.phenotype.hpo.find(h => h.id === 'HP:' + id);
    assert.deepStrictEqual(of('0002312'), { id: 'HP:0002312', label: 'Trouble DCD', labelEn: 'Developmental coordination disorder', term: 'Clumsiness', status: 'present', pin: true });
    assert.deepStrictEqual([of('0001250').status, of('0007018').age], ['present', '8']);
    N.syncDiseases(r, all, { asd: true }, 'fr', P);
    assert.deepStrictEqual(r.phenotype.hpo.map(h => h.id), ['HP:0000252', 'HP:0000717']);
    const s = row();
    N.syncDiseases(s, {}, { asd: true }, 'en', P); N.syncDiseases(s, { asd: true }, {}, 'en', P);
    assert.ok(!('phenotype' in s));
  });

  if (url) {
    const { chromium, openTool } = require('./harness');
    const browser = await chromium.launch();
    const fill = async (page) => {
      await page.click('#supp_edit_info');                      // the index case (first row)
      await page.click('#tablist a[href="#neurodev"]');
      await page.fill('#neurodev input[data-nd="walking_age_months"]', '20');
      await page.check('#neurodev input[data-nd="asd"]');
      await page.check('#neurodev input[data-nd="intellectual_disability"]');
      await page.selectOption('#neurodev select[data-nd="id_severity"]', 'moderate');
      await page.click('#neurodev .nd-add');
      await page.selectOption('#neurodev .nd-assessment select', 'WISC');
      await page.fill('#neurodev .nd-assessment input[type=number]', '62');
      await page.fill('#neurodev textarea[data-nd="neurodev_notes"]', 'Suivi en CAMSP');
      await page.click('.gt-info-dialog .ui-dialog-buttonset button:first-child');
      await page.waitForTimeout(600);
    };

    await test('3. the tab: saved in the row, the diagnoses drawn in their colours, in the legend and the text', async () => {
      const { ctx, page, errors } = await openTool(browser, url);
      await fill(page);
      const r = await page.evaluate(() => hot.getSourceData()[0]);
      assert.deepStrictEqual(r.neurodev, { walking_age_months: 20, asd: true, intellectual_disability: true, id_severity: 'moderate',
        neurodev_notes: 'Suivi en CAMSP', assessments: [{ type: 'WISC', score: 62 }] });
      assert.deepStrictEqual([r.Disease1, r.Disease2], ['Trouble du spectre autistique', 'Déficience intellectuelle']);
      const legend = await page.evaluate(() => opts.diseases.filter(d => /Trouble du spectre|Déficience/.test(d.type)).map(d => d.type + ' ' + d.colour));
      assert.deepStrictEqual(legend, ['Trouble du spectre autistique #7c3aed', 'Déficience intellectuelle #6d28d9']);
      const fills = await page.evaluate(() => [...document.querySelectorAll('#pedigree .pienode')].map(p => p.style.fill));
      assert.ok(fills.includes('rgb(124, 58, 237)'), 'drawn in its colour: ' + fills.join(', '));
      assert.match(await page.textContent('#story'), /Sur le plan neurodéveloppemental : diagnostic de trouble du spectre autistique, déficience intellectuelle modérée\. Jalons : marche autonome à 20 mois\./);
      // opened again: the values shown; one unticked: its disease removed
      await page.click('#supp_edit_info');
      await page.click('#tablist a[href="#neurodev"]');
      assert.strictEqual(await page.inputValue('#neurodev input[data-nd="walking_age_months"]'), '20');
      assert.ok(await page.isVisible('#neurodev select[data-nd="id_severity"]'));
      assert.strictEqual(await page.inputValue('#neurodev .nd-assessment input[type=number]'), '62');
      await page.uncheck('#neurodev input[data-nd="asd"]');
      await page.click('.gt-info-dialog .ui-dialog-buttonset button:first-child');
      await page.waitForTimeout(500);
      const r2 = await page.evaluate(() => hot.getSourceData()[0]);
      assert.ok(!r2.neurodev.asd && r2.Disease1 === '' && r2.Disease2 === 'Déficience intellectuelle', JSON.stringify(r2));
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    });

    await test('4. kept in the GeneTree file; the language switched: the diseases translated, the tab in English', async () => {
      const { ctx, page, errors } = await openTool(browser, url);
      await fill(page);
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportJson0')]);
      const saved = JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8'));
      assert.strictEqual(saved[0].neurodev.id_severity, 'moderate');
      await page.click('#barLanguage');
      await page.waitForTimeout(1200);
      const r = await page.evaluate(() => hot.getSourceData()[0]);
      assert.deepStrictEqual([r.Disease1, r.Disease2], ['Autism spectrum disorder', 'Intellectual disability']);
      assert.match(await page.textContent('#story'), /From a neurodevelopmental standpoint: diagnosis of autism spectrum disorder, moderate intellectual disability/);
      await page.click('#supp_edit_info');
      await page.click('#tablist a[href="#neurodev"]');
      assert.match(await page.textContent('#neurodev'), /Developmental milestones/);
      assert.ok(await page.isChecked('#neurodev input[data-nd="asd"]'));
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    });

    await test('6. every box ticked: the nine codes in the FHIR file and the Phenopacket, without opening the HPO window', async () => {
      const { ctx, page, errors } = await openTool(browser, url);
      await page.click('#supp_edit_info');
      await page.click('#tablist a[href="#neurodev"]');
      for (const d of N.DIAGNOSES) await page.check(`#neurodev input[data-nd="${d.field}"]`);
      await page.click('.gt-info-dialog .ui-dialog-buttonset button:first-child');
      await page.waitForTimeout(600);
      const r = await page.evaluate(() => {
        tableTreeSync.toTable();                              // through the drawing and back
        const rows = hot.getSourceData(), codes = o => [...new Set(JSON.stringify(o).match(/HP:\d{7}/g) || [])].sort().join();
        const env = { diseaseName: () => null, icd: () => null, diseaseKey: () => null };
        return { loaded: GeneTreePhenotype.isLoaded(), fhir: codes(gtFhir.toBundle(rows, env)), packet: codes(GeneTreePhenotype.buildPhenopacket(rows[0])) };
      });
      const nine = 'HP:0000708,HP:0000717,HP:0001249,HP:0001250,HP:0001263,HP:0001328,HP:0002312,HP:0002463,HP:0007018';
      assert.deepStrictEqual(r, { loaded: false, fhir: nine, packet: nine });
      assert.match(await page.innerText('#story'), /Elle présente un trouble du spectre autistique.*, un TDAH.*, un trouble DCD.* et un trouble du comportement/);
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    });
    await browser.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
