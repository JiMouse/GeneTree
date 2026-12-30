// Operations, MMR / MSI of each cancer and polyps (js/oncology.js): the two tabs of the detailed form, the clinical history,
// the CanRisk file, the drawing when the menu Affichage asks for them.
//   node tests/tool-page/oncology.js [http://localhost:8000/GeneTree/tool.html]
// Without the url, only the tests without a browser.
const assert = require('assert');
const fs = require('fs');
const O = require('../../js/oncology.js');

const url = process.argv[2];
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.stack || String(e)).split('\n').slice(0, 9).join('\n     ')); }
}

(async () => {
  await test('1. a tumour follows its cancer: two cancers of the colon, an age corrected, a cancer taken off', () => {
    const t = [{ disease: 'cancer_colon', age: '45', mlh1: 'lost' }, { disease: 'cancer_colon', age: '60', msi: 'MSS' }];
    const said = p => O.tumours(p).map(x => [x.disease, x.age, x.mlh1 || x.msi || ''].join('|'));
    assert.deepStrictEqual(said({ Disease1: 'cancer_colon', Age1: '60', Disease2: 'cancer_colon', Age2: '45', tumours: t }), ['cancer_colon|60|MSS', 'cancer_colon|45|lost']);
    assert.deepStrictEqual(said({ cancer_colon_diagnosis_age: '45, 60', tumours: t }), ['cancer_colon|45|lost', 'cancer_colon|60|MSS'], 'as the drawing writes it');
    assert.deepStrictEqual(said({ Disease1: 'cancer_colon', Age1: '46', Disease2: 'cancer_colon', Age2: '60', tumours: t }), ['cancer_colon|46|lost', 'cancer_colon|60|MSS'], 'corrected');
    assert.deepStrictEqual(said({ Disease1: 'cancer_colon', Age1: '60', tumours: t }), ['cancer_colon|60|MSS'], 'not given to the other one');
    assert.deepStrictEqual(said({ Disease1: 'cancer_sein', Age1: '45', tumours: t }), ['cancer_sein|45|']);
    assert.deepStrictEqual(said({ Disease1: 'épilepsie', Age1: '4', Disease2: 'polypes', Age2: '50' }), [], 'cancers only');
  });
  await test('2. both ovaries removed: one bilateral operation or one on each side; not the tubes alone', () => {
    const f = (...l) => O.both(l.map(([type, side]) => ({ type, side })), 'oophorectomy');
    assert.deepStrictEqual([f(['salpingo_oophorectomy', 'B']), f(['oophorectomy', 'R'], ['salpingo_oophorectomy', 'L']), f(['oophorectomy', 'R']), f(['salpingectomy', 'B']), f(['oophorectomy', undefined])],
      [true, true, false, false, false]);
    assert.deepStrictEqual(O.surgeries({ ovary2: 'Y', mast2: 'N' }), [{ type: 'oophorectomy', side: 'B' }], 'an older family, a CanRisk file');
    assert.strictEqual(O.surgeries({ ovary2: 'Y', surgeries: [{ type: 'salpingo_oophorectomy', side: 'B', age: '42' }] }).length, 1, 'once');
  });

  if (!url) { console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }

  const { chromium, openTool } = require('./harness');
  const browser = await chromium.launch();
  const R = (Name, IndivID, FathID, MothID, Sex, Age, Yob, more) => Object.assign({ FamID: '1', Name, IndivID, FathID, MothID, Sex, Affected: '1', Deceased: '0', Age, Yob }, more);
  const rows = () => [
    R('Claire', '1', '2', '3', 'F', '40', '1986', { proband: true, Disease1: 'cancer_sein', Age1: '38' }),
    R('Paul', '2', '4', '5', 'M', '70', '1956', { Disease1: 'cancer_colon', Age1: '45', Disease2: 'cancer_colon', Age2: '60' }),
    R('Anne', '3', '0', '0', 'F', '68', '1958'),
    R('Jean', '4', '0', '0', 'M', '90', '1936'), R('Rose', '5', '0', '0', 'F', '88', '1938'),
    R('Lise', '6', '4', '5', 'F', '66', '1960')
  ];
  async function open(change, lang) {
    const t = await openTool(browser, url, lang), data = rows();
    if (change) change(data);
    await t.page.evaluate(d => { gtView.set({ draw: true }); hot.loadData(rowsInPageLanguage(d)); tableTreeSync.toTree(); }, data);
    await t.page.waitForTimeout(600);
    return t;
  }
  const form = async (page, id, tab) => {
    await page.evaluate(i => openPersonInfoById(i, 'canrisk'), id); await page.waitForTimeout(300);
    await page.click(`#tablist a[href="#${tab}"]`); await page.waitForTimeout(100);
  };
  const tabs = page => page.$$eval('#tablist a', l => l.filter(a => a.offsetParent).map(a => a.textContent.trim()));
  const save = async page => { await page.click('.gt-info-dialog:visible .gt-tb-primary'); await page.waitForTimeout(500); };
  const row = (page, id) => page.evaluate(i => JSON.parse(JSON.stringify(hot.getSourceData().find(r => String(r.IndivID) === i))), id);
  const story = page => page.evaluate(() => { loadStory(); return document.getElementById('story').innerText; });
  const labels = (page, id) => page.evaluate(i => [...document.querySelectorAll(`#pedigree .gt-labels[data-person="${i}"] text`)].map(t => t.textContent).join(' | '), id);
  const add = async (page, n, values) => {
    await page.click('#surgery .on-add');
    for (const [k, v] of Object.entries(values)) {
      const el = page.locator(`#surgery .on-surgery >> nth=${n} >> [data-on="${k}"]`);
      if (/type|side|aim/.test(k)) await el.selectOption(v); else await el.fill(v);
    }
  };

  await test('3. operations: typed, a year turned into an age, told, not drawn unless asked; a man too; Undo', async () => {
    const { ctx, page, errors } = await open();
    await form(page, '1', 'surgery');
    assert.deepStrictEqual(await tabs(page), ['Facteurs de risque', 'Gènes', 'Anatomopathologie', 'Chirurgies']);
    await add(page, 0, { type: 'mastectomy', side: 'R', age: '38', aim: 'treatment' });
    await add(page, 1, { type: 'salpingo_oophorectomy', side: 'B', age: '2025', aim: 'risk' });
    await add(page, 2, { type: 'colectomy', note: 'subtotale <b>' });
    assert.ok(!await page.isVisible('#surgery .on-surgery >> nth=2 >> .on-side'), 'no side for a colectomy');
    await save(page);
    const r = await row(page, '1');
    assert.deepStrictEqual(r.surgeries, [{ type: 'mastectomy', side: 'R', age: '38', aim: 'treatment' }, { type: 'salpingo_oophorectomy', side: 'B', age: '39', aim: 'risk' }, { type: 'colectomy', note: 'subtotale <b>' }]);
    assert.deepStrictEqual([r.ovary2, r.mast2], ['Y', undefined], 'the two operations of CanRisk');
    assert.match(await story(page), /Chirurgie : mastectomie droite à 38 ans \(traitement\) ; annexectomie bilatérale à 39 ans \(réduction de risque\) ; colectomie \(subtotale <b>\)\./);
    assert.doesNotMatch(await labels(page, '1'), /ectomie/);
    await page.evaluate(() => gtView.setDrawing({ show_onco: true })); await page.waitForTimeout(400);
    assert.match(await labels(page, '1'), /annexectomie bilat\.: 39/);
    await form(page, '2', 'surgery'); assert.deepStrictEqual(await tabs(page), ['Gènes', 'Anatomopathologie', 'Chirurgies'], 'a man');
    await page.click('.gt-info-dialog:visible .ui-dialog-buttonset button:last-child');
    await page.click('#pedigree_history .fa-undo'); await page.waitForTimeout(400);
    assert.strictEqual(await page.evaluate(() => { tableTreeSync.toTable(); return hot.getSourceData()[0].surgeries; }), undefined);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('4. an operation that cannot be: said, nothing saved; one taken off: CanRisk follows', async () => {
    const { ctx, page, errors } = await open(d => { d[0].ovary2 = 'Y'; });
    assert.match(await story(page), /Chirurgie : ovariectomie bilatérale\./);
    await form(page, '1', 'surgery');
    assert.strictEqual(await page.locator('#surgery .on-surgery').count(), 1, 'the one of an older family');
    await add(page, 1, { age: '42' }); await save(page);
    assert.match(await page.textContent('#surgery .on-msg'), /Choisissez le type/);
    await page.selectOption('#surgery .on-surgery >> nth=1 >> [data-on="type"]', 'hysterectomy'); await page.fill('#surgery .on-surgery >> nth=1 >> [data-on="age"]', '1950'); await save(page);
    assert.match(await page.textContent('#surgery .on-msg'), /pas possible/); assert.strictEqual((await row(page, '1')).surgeries, undefined);
    await page.fill('#surgery .on-surgery >> nth=1 >> [data-on="age"]', '39'); await page.click('#surgery .on-remove >> nth=0'); await save(page);
    const r = await row(page, '1');
    assert.deepStrictEqual([r.surgeries, r.ovary2], [[{ type: 'hysterectomy', age: '39' }], 'N']);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('5. MMR and MSI: one part for each cancer, of a man too, told without a conclusion; the receptors for women only; polyps in free text', async () => {
    const { ctx, page, errors } = await open();
    await form(page, '2', 'bc_pathology');
    assert.ok(!await page.isVisible('#receptors'));
    assert.deepStrictEqual(await page.$$eval('.on-tumour summary', l => l.map(x => x.textContent)), ['Cancer du côlon à 45 ans · MMR / MSI', 'Cancer du côlon à 60 ans · MMR / MSI']);
    const t = '.on-tumour[data-age="45"] ';
    for (const [k, v] of [['mlh1', 'lost'], ['pms2', 'lost'], ['msh2', 'kept'], ['msh6', 'kept'], ['msi', 'MSI'], ['braf', 'N']]) await page.selectOption(t + `[data-on="${k}"]`, v);
    await page.fill('[data-on="polyps_note"]', '12, adénomes'); await save(page);
    const r = await row(page, '2');
    assert.deepStrictEqual(r.tumours, [{ disease: 'cancer_colon', age: '45', mlh1: 'lost', msh2: 'kept', msh6: 'kept', pms2: 'lost', msi: 'MSI', braf: 'N' }]);
    assert.strictEqual(r.polyps_note, '12, adénomes');
    const said = await story(page);
    assert.match(said, /Tumeur \(cancer du côlon à 45 ans\) : perte de MLH1 et PMS2, MSH2 et MSH6 conservées, MSI, BRAF V600E absente\. Polypes : 12, adénomes\./);
    assert.doesNotMatch(said, /sporadique|Lynch/);
    const en = await page.evaluate(() => familyInLanguage(hot.getSourceData(), [], 'fr', 'eng', {}).rows[1]);
    assert.strictEqual(en.tumours[0].disease, en.Disease1, 'the other language');
    await page.evaluate(() => gtView.setDrawing({ show_onco: true })); await page.waitForTimeout(400);
    assert.match(await labels(page, '2'), /perte MLH1\/PMS2/);
    await form(page, '1', 'bc_pathology');
    assert.ok(await page.isVisible('#er_bc_pathology')); assert.ok(!await page.isVisible('.on-tumour [data-on="mlh1"]'), 'folded for a breast cancer');
    await page.click('.gt-info-dialog:visible .ui-dialog-buttonset button:last-child');
    await form(page, '3', 'bc_pathology'); assert.match(await page.textContent('#tumours'), /Ajoutez d'abord le cancer/);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('5b. "MSS": the four proteins of this cancer retained and its microsatellites stable in one click, emptied by a second', async () => {
    const { ctx, page, errors } = await open();
    await form(page, '2', 'bc_pathology');
    const t = '.on-tumour[data-age="45"] ', b = t + '.on-mss', pressed = () => page.getAttribute(b, 'aria-pressed');
    const values = () => page.$$eval(t + 'select', l => l.map(x => x.value).join());
    await page.selectOption(t + '[data-on="mlh1"]', 'lost');
    await page.click(b); assert.deepStrictEqual([await values(), await pressed()], ['kept,kept,kept,kept,MSS,,', 'true']);
    for (const [k, v] of [['msi', 'MSI'], ['pms2', 'lost']]) { await page.selectOption(t + `[data-on="${k}"]`, v); assert.strictEqual(await pressed(), 'false', k); }
    await page.click(b); await page.click(b); assert.deepStrictEqual([await values(), await pressed()], [',,,,,,', 'false']);
    await page.click(b); await save(page);
    assert.deepStrictEqual((await row(page, '2')).tumours, [{ disease: 'cancer_colon', age: '45', mlh1: 'kept', msh2: 'kept', msh6: 'kept', pms2: 'kept', msi: 'MSS' }]);
    assert.match(await story(page), /cancer du côlon à 45 ans\) : quatre protéines MMR conservées, MSS\./);
    await form(page, '2', 'bc_pathology'); assert.strictEqual(await pressed(), 'true', 'opened again');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('6. an aunt of whom only an operation is known is told; the box opened and saved changes nothing; the CanRisk file', async () => {
    const { ctx, page, errors } = await open(d => { d[5].surgeries = [{ type: 'mastectomy', side: 'B', age: '50', aim: 'risk' }]; d[0].surgeries = [{ type: 'salpingectomy', side: 'B', age: '39' }, { type: 'mastectomy', side: 'R' }, { type: 'mastectomy', side: 'L' }]; d[0].mast2 = 'Y'; });
    assert.match(await story(page), /mastectomie bilatérale à 50 ans \(réduction de risque\)/);
    const was = JSON.stringify(await row(page, '1'));
    await form(page, '1', 'surgery'); await save(page);
    const now = await row(page, '1'); ['parity'].forEach(k => delete now[k]);
    assert.deepStrictEqual(now, JSON.parse(was));
    const [d] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => $('#save_canrisk_fromHot').click())]);
    const head = fs.readFileSync(await d.path(), 'utf8').split('\n')[0];
    assert.match(head, /MAST2=y/); assert.doesNotMatch(head, /OVARY2/, 'the tubes alone');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('7. the part is called "Oncogénétique", "Cancer genetics" in English; its texts exist', async () => {
    for (const [lang, name] of [['fr', 'Oncogénétique'], ['eng', 'Cancer genetics']]) {
      const { ctx, page, errors } = await open(d => { d[0].surgeries = [{ type: 'mastectomy', side: 'L', age: '38' }]; d[1].tumours = [{ disease: 'cancer_colon', age: '45', msh2: 'lost', msi: 'MSI' }]; }, lang);
      assert.strictEqual(await page.evaluate(() => $('#viewTabCanrisk').text()), name);
      await form(page, '2', 'surgery'); await page.click('#surgery .on-add');
      const text = await page.textContent('#supp_info');
      assert.doesNotMatch(text, /undefined|\bon_/); assert.match(await page.textContent('.gt-info-dialog .ui-dialog-title >> nth=0'), new RegExp(name));
      if (lang === 'eng') assert.match(await story(page), /Operation: left mastectomy at the age of 38\./);
      if (lang === 'eng') assert.match(await story(page), /loss of MSH2, MSI/);
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    }
  });

  await test('8. a letter pasted in the free text: the operations, the tumour and the polyps are in the record, the history and the CanRisk file', async () => {
    const { ctx, page, errors } = await open();
    const text = 'Madame Rose AUBIN, 50 ans, a eu un cancer du côlon à 45 ans, perte de MSH2 et MSH6, MSI. Annexectomie bilatérale prophylactique à 47 ans. Son frère, 42 ans, a >100 polypes coliques. Sa sœur, 40 ans, a refusé une mastectomie.';
    await page.evaluate(() => { gtView.set({ draw: false }); $('#nuclear').click(); }); await page.waitForTimeout(400);
    await page.fill('#freeText', text); await page.click('#freeTextAnalyse');
    assert.match(await page.textContent('#freeTextResult'), /Annexectomie bilatérale prophylactique \(47 ans\).*>100 polypes coliques/s);
    await page.click('#freeTextApply'); await page.waitForTimeout(600);
    const r = await row(page, '1');
    assert.deepStrictEqual(r.surgeries, [{ type: 'salpingo_oophorectomy', side: 'B', age: '47', aim: 'risk' }]);
    assert.deepStrictEqual(r.tumours, [{ disease: 'cancer_colon', age: '45', msh2: 'lost', msh6: 'lost', msi: 'MSI' }]);
    assert.ok(!/ectomie|perte|MSI/.test(r.comment || ''), 'not in the comment as well: ' + r.comment);
    const told = await story(page);
    assert.match(told, /annexectomie bilatérale à 47 ans \(réduction de risque\)/); assert.match(told, /perte de MSH2 et MSH6, MSI/);
    assert.match(told, /des polypes \(>100 polypes coliques\)/); assert.match(told, /a refusé une mastectomie/);
    await form(page, '1', 'surgery');
    assert.strictEqual(await page.inputValue('#surgery .on-surgery [data-on="type"]'), 'salpingo_oophorectomy');
    await save(page);
    const [d] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => $('#save_canrisk_fromHot').click())]);
    assert.match(fs.readFileSync(await d.path(), 'utf8').split('\n')[0], /OVARY2=y/);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
