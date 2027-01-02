// The modes Onco and HPO in the record (what is proposed, the link to the window "Phénotype HPO"), the signs recorded in that
// window, the measurements in the tab Neurodéveloppement, the exports under the drawing.
//   node tests/tool-page/modes_and_exports.js http://localhost:8000/GeneTree/tool.html
const assert = require('assert');
const fs = require('fs');
const { chromium, openTool } = require('./harness');

const url = process.argv[2] || 'http://localhost:8000/GeneTree/tool.html';
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 6).join('\n     ')); }
}
const open = async (page, name) => {
  const b = await page.evaluate(n => {
    const g = [...document.querySelectorAll('#pedigrees .diagram > g')].find(g => g.__data__ && g.__data__.data && g.__data__.data.display_name === n);
    g.scrollIntoView({ block: 'center' });
    const r = g.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + 12 };
  }, name);
  await page.mouse.click(b.x, b.y);
  await page.locator('#id_dx_new').waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
};
const offered = async (page, text) => {
  await page.click('#id_dx_new'); await page.fill('#id_dx_new', text); await page.waitForTimeout(200);
  return page.evaluate(() => [...document.querySelectorAll('#id_dx_list option')].map(o => o.value));
};
const add = async (page, text) => { await page.fill('#id_dx_new', text); await page.press('#id_dx_new', 'Enter'); await page.waitForTimeout(400); };
const mode = async (page, id) => { await page.evaluate(i => document.getElementById(i).click(), id); await page.waitForTimeout(400); };
const row = (page, i) => page.evaluate(n => { tableTreeSync.toTable(); return hot.getSourceData()[n]; }, i);
const saveForm = async page => { await page.locator('.ui-dialog-buttonset button:visible').first().click(); await page.waitForTimeout(500); };
const ND = 9;

(async () => {
  const browser = await chromium.launch();

  await test('1. mode Onco: nothing typed, only the diseases of the family; the cancers are in the list below; typed, everything is found', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await open(page, 'Mère');
    assert.deepStrictEqual(await offered(page, ''), []);
    assert.match(await page.textContent('.nm-dx-more > summary'), /^Cancers de la liste \(\d+\)$/);
    assert.strictEqual(await page.locator('#id_hpo').count(), 0, 'the link is not for cancer genetics');
    await add(page, 'Cancer du sein');
    await open(page, 'Père');
    assert.deepStrictEqual(await offered(page, ''), ['Cancer du sein'], 'that of the family');
    assert.ok((await offered(page, 'estom')).includes("Cancer de l'estomac"));
    assert.ok((await offered(page, 'épil')).includes('Épilepsie'));
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('2. mode HPO, or neither: the neurodevelopmental diagnoses, no cancer unless typed; the record open follows the mode', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await open(page, 'Mère');
    for (const id of ['myCheckHPO', 'myCheckHPO']) {           // HPO, then neither
      await mode(page, id);
      const list = await offered(page, '');
      assert.strictEqual(list.length, ND, list.join(', ')); assert.ok(!list.some(x => /cancer|mélanome|polypes/i.test(x)));
      assert.ok((await offered(page, 'sein')).includes('Cancer du sein'));
      assert.strictEqual(await page.locator('.nm-dx-more').count(), 0);
      assert.strictEqual(await page.locator('#id_hpo').count(), 1);
    }
    await mode(page, 'myCheckOnco');
    assert.strictEqual(await page.locator('#id_hpo').count(), 0);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('3. the link opens the window on what is recorded; one taken off; "Appliquer" neither renames nor doubles the others', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await page.evaluate(() => GeneTreePhenotypeUI.ensureCatalog());
    await mode(page, 'myCheckHPO');
    await open(page, 'Mère');
    for (const d of ['Microcéphalie', 'Trouble du spectre autistique', 'Scoliose']) await add(page, d);
    assert.match(await page.textContent('#id_hpo'), /Phénotype HPO \(3\)/);
    await page.click('#id_hpo'); await page.waitForTimeout(400);
    const shown = () => page.evaluate(() => [...document.querySelectorAll('.gtp-recorded .gtp-row-main')].map(x => x.textContent));
    assert.deepStrictEqual(await shown(), ['HP:0000252Microcéphalie', 'HP:0000717Trouble du spectre autistique', 'HP:0002650Scoliose']);
    await page.fill('#gtpSearchInput', 'hypotonie'); await page.waitForTimeout(200);
    assert.deepStrictEqual(await shown(), [], 'a search: its results only');
    await page.fill('#gtpSearchInput', ''); await page.waitForTimeout(200);
    await page.click('.gtp-recorded [data-gtp-action="remove-hpo"][data-id="HP:0002650"]');
    assert.strictEqual((await shown()).length, 2);
    await page.click('#gtpFooter [data-gtp-action=save]'); await page.waitForTimeout(500);
    const r = await row(page, 2);
    assert.deepStrictEqual([r.Disease1, r.Disease2, r.Disease3].filter(Boolean).sort(), ['Trouble du spectre autistique', 'microcéphalie'].sort());
    assert.deepStrictEqual(r.phenotype.hpo.map(h => h.id).sort(), ['HP:0000252', 'HP:0000717']);
    const legend = await page.evaluate(() => opts.diseases.map(d => d.type.toLowerCase()));
    assert.strictEqual(legend.filter(t => t === 'microcéphalie').length, 1, legend.join());
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('4. FHIR: the code and the name of HPO, and both names of the tab once read again', async () => {
    const { ctx, page } = await openTool(browser, url);
    const back = await page.evaluate(() => {
      const rows = hot.getSourceData().map(r => Object.assign({}, r));
      rows[0].phenotype = { diseases: [], hpo: [{ id: 'HP:0000717', label: 'Trouble du spectre autistique', labelEn: 'Autism spectrum disorder', term: 'Autism', status: 'present', pin: true }] };
      const env = {}, file = gtFhir.toBundle(rows, env);
      return { said: JSON.stringify(file).match(/"code":"HP:0000717","display":"([^"]*)"/)[1], row: gtFhir.fromBundle(file, env) };
    });
    assert.strictEqual(back.said, 'Autism');
    assert.match(JSON.stringify(back.row), /"label":"Trouble du spectre autistique","labelEn":"Autism spectrum disorder"/);
    await ctx.close();
  });

  const DAY = '2026-11-11', OLD = '2025-11-11';       // today, for the harness
  const child = (page, more) => page.evaluate(m => { const r = hot.getSourceData(); Object.assign(r[0], m); hot.loadData(r); tableTreeSync.toTree(); },
    Object.assign({ Sex: 'M', dbirth: '11/05/2021', Yob: '2021', Age: '5' }, more));
  const neuro = async page => { await page.click('[data-info-tab=neurodev]'); await page.locator('[data-measure=hgt]').waitFor({ state: 'visible' }); };

  await test('5. the measurements in Neurodéveloppement: those of the record, with their SD; a boy too; of today', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await child(page, {}); await open(page, 'Consultant(e)'); await neuro(page);
    await page.fill('[data-measure=hgt]', '100'); await page.fill('[data-measure=hc]', '50');
    assert.match(await page.textContent('#measuresData .nd-field:first-child .nd-sd'), /DS$/);
    assert.strictEqual(await page.inputValue('[data-measure=on]'), DAY);
    await page.fill('[data-measure=wgt]', '900'); assert.match(await page.textContent('#measuresData'), /attendu entre 0,3 et 300/);
    await page.fill('[data-measure=wgt]', '17'); await saveForm(page);
    const r = await row(page, 0);
    assert.deepStrictEqual([r.hgt, r.wgt, r.hc, r.measured_on, r.bmi], ['100', '17', '50', DAY, '17.00']);
    assert.strictEqual(await page.inputValue('#id_hgt'), '100');
    // opened again, nothing changed there: nothing changes
    await neuro(page); assert.strictEqual(await page.inputValue('[data-measure=hc]'), '50'); await saveForm(page);
    assert.deepStrictEqual(await row(page, 0), r);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('6. a height typed over the one of last year: a new visit, the earlier one kept, and said; its day put back: a correction', async () => {
    const { ctx, page } = await openTool(browser, url);
    await child(page, { hgt: '100', hc: '50', measured_on: OLD }); await open(page, 'Consultant(e)'); await neuro(page);
    await page.fill('[data-measure=hgt]', '107');
    assert.match(await page.textContent('#measuresData .nd-hint:not(.nd-ds-note)'), /Celle du 11\/11\/2025 est gardée/);
    await saveForm(page);
    let r = await row(page, 0);
    assert.deepStrictEqual([r.hgt, r.hc, r.measured_on, r.earlier_measures], ['107', undefined, DAY, [{ on: OLD, hgt: '100', hc: '50' }]]);
    await child(page, { hgt: '100', hc: '50', measured_on: OLD, earlier_measures: undefined }); await open(page, 'Consultant(e)'); await neuro(page);
    await page.fill('[data-measure=hgt]', '101'); await page.fill('[data-measure=on]', OLD); await saveForm(page);
    r = await row(page, 0);
    assert.deepStrictEqual([r.hgt, r.hc, r.measured_on, r.earlier_measures], ['101', '50', OLD, undefined]);
    await ctx.close();
  });

  await test('7. the form open on every tab: one height, typed in either tab', async () => {
    const { ctx, page } = await openTool(browser, url);
    await child(page, { Sex: 'F', dbirth: '11/05/1980', Yob: '1980', Age: '46' });
    await page.evaluate(() => hot.selectCell(0, 0)); await page.click('#supp_edit_info'); await page.waitForTimeout(300);
    await page.fill('#hgt', '165'); await page.click('#tablist a[href="#neurodev"]');
    assert.strictEqual(await page.inputValue('[data-measure=hgt]'), '165');
    await page.fill('[data-measure=hgt]', '166'); await page.fill('[data-measure=wgt]', '60');
    assert.deepStrictEqual(await page.evaluate(() => [$('#hgt').val(), $('#wgt').val(), $('#bmi').val()]), ['166', '60', '21.77']);
    await saveForm(page);
    const r = await row(page, 0); assert.deepStrictEqual([r.hgt, r.wgt, r.measured_on], ['166', '60', DAY]);
    await ctx.close();
  });

  await test('8. "Exporter ..." under the drawing too: the same lines as under the table, in the language and the mode of now; a file comes out', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    const lines = async (button, box) => {
      await page.click(button); await page.waitForTimeout(200);
      const l = await page.evaluate(b => $(b + ' .dropdown-menu .btn:visible').map(function () { return $(this).text().trim(); }).get(), box);
      await page.click(button); await page.waitForTimeout(100); return l;
    };
    for (const change of [null, 'myCheckHPO']) {
      if (change) await mode(page, change);
      const table = await lines('#export', '#exportMenu'), tree = await lines('#exportCopy', '#exportMenuCopy');
      assert.ok(table.length >= 9); assert.deepStrictEqual(tree, table);
    }
    await page.click('#exportCopy');
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#exportMenuCopy .btn', { hasText: /^PED$/ }).click()]);
    assert.ok(fs.readFileSync(await file.path(), 'utf8').length > 20);
    // the table hidden: one menu only under the drawing
    await page.evaluate(() => gtView.set({ table: false })); await page.waitForTimeout(300);
    assert.deepStrictEqual(await page.evaluate(() => [$('#exportCopy').is(':visible'), $('#pedigreeButtons #export').is(':visible')]), [false, true]);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
