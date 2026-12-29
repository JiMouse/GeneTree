// The editor of a person beside the drawing (js/nodes.js) and the detailed form (js/indexWidgets.js): the button Oncogénétique opens
// the risk factors, the genes and the pathology in three tabs, the button NeuroDev the neurodevelopment, without the
// identity, which is in the editor with the comment and the index case.
// usage: node person_panel.js http://localhost:8000/GeneTree/tool.html
const assert = require('assert');
const { chromium, openTool } = require('./harness');
const url = process.argv[2] || 'http://localhost:8000/GeneTree/tool.html';

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  async function test(name, lang, fn) {
    const t = await openTool(browser, url, lang);
    try { await fn(t.page); assert.deepStrictEqual(t.errors, []); assert.deepStrictEqual(t.alerts, []); pass++; console.log('  ok   ' + name); }
    catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + String(e.message).split('\n').slice(0, 12).join('\n       ')); }
    await t.ctx.close();
  }
  const click = async (page, id) => {
    const at = await page.evaluate(i => {
      const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data && String(g.__data__.data.name) === i);
      g.scrollIntoView({ block: 'center' }); const r = g.querySelector('.indi_rect').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2];
    }, id);
    await page.mouse.click(...at); await page.waitForTimeout(500);
    assert.strictEqual(await page.inputValue('#id_name'), id);
    await page.evaluate(() => NodeMenu.close());
  };
  const rows = page => page.evaluate(() => JSON.parse(JSON.stringify(hot.getSourceData())));
  const row = async (page, id) => (await rows(page)).find(r => String(r.IndivID) === id);
  const buttons = page => page.$$eval('#id_info_tabs button', l => l.filter(b => b.offsetParent).map(b => b.getAttribute('data-info-tab')));
  const open = async (page, tab) => { await page.click(`#id_info_tabs [data-info-tab="${tab}"]`); await page.waitForTimeout(300); };
  const shown = page => page.$$eval('#info > .hideTab', l => l.filter(e => e.offsetParent).map(e => e.id));
  const save = async page => { await page.click('.gt-info-dialog:visible .gt-tb-primary'); await page.waitForTimeout(500); };
  const tabs = page => page.$$eval('#tablist a', l => l.filter(a => a.offsetParent).map(a => a.textContent.trim()));
  const tab = (page, id) => page.click(`#tablist a[href="#${id}"]`);
  const cancel = page => page.click('.gt-info-dialog:visible .ui-dialog-buttonset button:last-child');
  const boxTitle = page => page.textContent('.gt-info-dialog:visible .ui-dialog-title');

  // 1: index case (woman), 2: father, 3: mother
  await test('1. a woman: Oncogénétique (four tabs) and NeuroDev, the identity not shown a second time', 'fr', async page => {
    await click(page, '3');
    assert.deepStrictEqual(await page.$$eval('#id_info_tabs button', l => l.map(b => b.textContent)), ['Oncogénétique', 'Neurodéveloppement']);
    const identity = async () => { for (const f of ['#form_id_name', '#civil_last', '#dbirth', '#form_id_comment', '#proband']) assert.ok(!(await page.isVisible(f)), f); };
    await open(page, 'canrisk'); await identity();
    assert.strictEqual(await boxTitle(page), 'Mère · Oncogénétique');
    assert.deepStrictEqual(await tabs(page), ['Facteurs de risque', 'Gènes', 'Anatomopathologie', 'Chirurgies']);
    for (const t of ['canrisk', 'gene_test', 'bc_pathology', 'surgery']) { await tab(page, t); assert.deepStrictEqual(await shown(page), [t]); }
    await cancel(page);
    await open(page, 'neurodev'); await identity();
    assert.strictEqual(await boxTitle(page), 'Mère · Neurodéveloppement');
    assert.deepStrictEqual([await tabs(page), await shown(page)], [[], ['neurodev']]);
  });
  await test('2. a man, an unknown sex: neither the risk factors nor the receptors; saved; a button hidden with its tab in the menu "Affichage"', 'fr', async page => {
    await click(page, '2');
    assert.deepStrictEqual(await buttons(page), ['canrisk', 'neurodev']);
    await open(page, 'canrisk');
    assert.deepStrictEqual([await tabs(page), await shown(page)], [['Gènes', 'Anatomopathologie', 'Chirurgies'], ['gene_test']]);
    await page.selectOption('#brca2_gene_test', 'S'); await page.selectOption('#brca2_gene_test_result', 'P'); await save(page);
    assert.deepStrictEqual((await row(page, '2')).brca2_gene_test, { type: 'S', result: 'P' });
    await page.evaluate(() => gtView.setTabs({ neurodev: false }));
    assert.deepStrictEqual(await buttons(page), ['canrisk']);
    await page.evaluate(() => gtView.setTabs({ neurodev: true, canrisk: false }));
    assert.deepStrictEqual(await buttons(page), ['neurodev']);
    await page.evaluate(() => gtView.setTabs({ canrisk: true }));
    await click(page, '1');
    await page.click('#id_sex .nm-seg-item:last-child'); await page.waitForTimeout(400);
    await open(page, 'canrisk'); assert.deepStrictEqual(await tabs(page), ['Gènes', 'Anatomopathologie', 'Chirurgies']);
  });
  await test('3. from one tab or button to another, the editor in sight beside the form: what is typed is kept, then saved', 'fr', async page => {
    await click(page, '3');
    await page.fill('#id_comment', 'suivie à Lyon'); await page.press('#id_comment', 'Tab'); await page.waitForTimeout(300);
    await open(page, 'canrisk');
    const gap = await page.evaluate(() => $('#node_properties')[0].getBoundingClientRect().left - $('.gt-info-dialog')[0].getBoundingClientRect().right);
    assert.ok(gap >= 0, 'the form covers the editor: ' + gap);
    await page.fill('#menarche', '12');
    await tab(page, 'bc_pathology'); await page.selectOption('#er_bc_pathology', 'P');
    await open(page, 'neurodev'); assert.deepStrictEqual(await shown(page), ['neurodev']);
    await open(page, 'canrisk'); assert.strictEqual(await page.inputValue('#menarche'), '12');
    await save(page);
    const r = await row(page, '3');
    assert.deepStrictEqual([r.menarche, r.er_bc_pathology, r.comment, r.Name], ['12', 'P', 'suivie à Lyon', 'Mère']);
  });
  await test('4. the comment in the editor: written in the table, on several lines, emptied, undone', 'fr', async page => {
    await click(page, '3');
    await page.fill('#id_comment', 'ligne 1\nligne 2'); await page.press('#id_comment', 'Tab'); await page.waitForTimeout(400);
    assert.strictEqual((await row(page, '3')).comment, 'ligne 1\nligne 2');
    await page.fill('#id_comment', ''); await page.press('#id_comment', 'Tab'); await page.waitForTimeout(400);
    assert.ok(!(await row(page, '3')).comment);
    await page.evaluate(() => $('#pedigrees .fa-undo').click()); await page.waitForTimeout(500);
    assert.strictEqual((await row(page, '3')).comment, 'ligne 1\nligne 2');
  });
  await test('5. the index case changed in the editor: after the question only, one index case', 'fr', async page => {
    const index = async () => (await rows(page)).filter(r => r.proband === true || r.proband === 'true').map(r => String(r.IndivID));
    await click(page, '1');
    assert.ok(await page.isChecked('#id_proband') && await page.isDisabled('#id_proband'));
    await click(page, '3');
    await page.click('.nm-chip:has(#id_proband)'); await page.click('.ui-dialog-buttonset button:visible:has-text("Non")'); await page.waitForTimeout(300);
    assert.ok(!(await page.isChecked('#id_proband'))); assert.deepStrictEqual(await index(), ['1']);
    await page.click('.nm-chip:has(#id_proband)'); await page.click('.ui-dialog-buttonset button:visible:has-text("OK")'); await page.waitForTimeout(600);
    assert.deepStrictEqual(await index(), ['3']);
    assert.ok(await page.isChecked('#id_proband') && await page.isDisabled('#id_proband'));
    assert.strictEqual(await page.evaluate(() => gtHistory.current(opts).filter(p => p.proband).map(p => p.name).join()), '3');
  });
  await test('6. a test without its result yet, added in the editor: kept when the form is saved', 'fr', async page => {
    await click(page, '3');
    await page.fill('#id_gene_new', 'BRCA1'); await page.press('#id_gene_new', 'Enter'); await page.waitForTimeout(400);
    await open(page, 'canrisk'); await page.fill('#menarche', '13'); await save(page);
    const r = await row(page, '3');
    assert.deepStrictEqual([r.menarche, r.brca1_gene_test], ['13', { type: 'S', result: '-' }]);
  });
  await test('7. the form opened from the table: the identity as before', 'fr', async page => {
    await click(page, '3'); await open(page, 'neurodev'); await page.click('.gt-info-dialog:visible .ui-dialog-buttonset button:last-child');
    await page.evaluate(() => { hot.selectCell(1, 0); $('#cancerList').dialog('close'); $('#supp_edit_info').click(); }); await page.waitForTimeout(400);
    for (const f of ['#form_id_name', '#civil_last', '#dbirth', '#form_id_comment', '#proband']) assert.ok(await page.isVisible(f), f);
    assert.strictEqual(await page.inputValue('#form_id_name'), 'Père');
    assert.deepStrictEqual(await tabs(page), ['Gènes', 'Anatomopathologie', 'Chirurgies', 'Neurodéveloppement']);
    await cancel(page);
    await page.evaluate(() => { hot.selectCell(2, 0); $('#cancerList').dialog('close'); $('#supp_edit_info').click(); }); await page.waitForTimeout(400);
    assert.deepStrictEqual([await tabs(page), await boxTitle(page)], [['Facteurs de risque', 'Gènes', 'Anatomopathologie', 'Chirurgies', 'Neurodéveloppement'], 'Mère']);
  });
  await test('8. "Autres informations": neither the CanRisk fields nor Option, all kept when the editor saves; the rest of a file still there', 'fr', async page => {
    const kept = { menarche: '12', mdensity: 'b', oc_use: 'F:7', mht_use: 'C', mht_use_yrs: 3, mht_use_type: 'Unknown', alcohol: 10, tl: 'Y', ovary2: 'Y', er_bc_pathology: 'P', Option: 'Adopté' };
    await page.evaluate(k => { const r = hot.getSourceData().map(x => Object.assign({}, x)); Object.assign(r[2], k, { ashkenazi: '1' }); hot.loadData(r); tableTreeSync.toTree(); }, kept);
    await page.waitForTimeout(500); await click(page, '3');
    const names = await page.$$eval('#person_details [name]', l => l.map(e => e.name));
    for (const k of Object.keys(kept)) assert.ok(!names.includes(k), k);
    assert.ok(names.includes('ashkenazi'));
    await page.fill('#id_age', '60'); await page.press('#id_age', 'Tab'); await page.waitForTimeout(400);
    const r = await row(page, '3');
    assert.strictEqual(String(r.Age), '60');
    for (const k of Object.keys(kept)) assert.strictEqual(String(r[k]), String(kept[k]), k);
  });
  await test('9. in English', 'eng', async page => {
    await click(page, '3');
    assert.deepStrictEqual(await page.$$eval('#id_info_tabs button', l => l.map(b => b.textContent)), ['Cancer genetics', 'Neurodevelopment']);
    assert.match(await page.textContent('#person_details'), /Medical data.*Comment.*Index case/s);
    await open(page, 'canrisk'); assert.deepStrictEqual(await tabs(page), ['Risk factors', 'Genes', 'Anatomopathology', 'Operations']);
  });
  await test('10. the editor stays where it is scrolled to: a genetic test added, its result, its type, removed, the panel, a disease removed', 'fr', async page => {
    await click(page, '3');
    const top = () => page.$eval('#node_properties', e => e.scrollTop);
    const stays = async (what, fn) => { const was = await top(); assert.ok(was > 100, what + ': not scrolled'); await fn(); await page.waitForTimeout(400); assert.strictEqual(await top(), was, what); };
    const gene = '.nm-gene[data-gene="brca1_gene_test"] ';
    await page.locator('#id_gene_new').scrollIntoViewIfNeeded(); await page.fill('#id_gene_new', 'BRCA1');
    await stays('added', () => page.press('#id_gene_new', 'Enter'));
    for (const v of ['P', 'N']) await stays('result ' + v, () => page.selectOption(gene + '.nm-gene-result', v));
    await stays('type', () => page.selectOption(gene + '.nm-gene-type', 'T'));
    assert.deepStrictEqual((await row(page, '3')).brca1_gene_test, { type: 'T', result: 'N' });
    await page.locator('#id_gene_panel').scrollIntoViewIfNeeded();
    await stays('panel', () => page.click('#id_gene_panel'));
    await page.locator(gene + '.nm-gene-del').scrollIntoViewIfNeeded();
    await stays('removed', () => page.click(gene + '.nm-gene-del'));
    assert.ok(!(await page.$(gene)));
    await page.fill('#id_dx_new', 'épilepsie'); await page.press('#id_dx_new', 'Enter'); await page.waitForTimeout(400);
    await page.$eval('#node_properties', e => { e.scrollTop = 150; });
    await stays('disease removed', () => page.$eval('#node_properties .nm-dx-del', b => b.click()));
    assert.ok(!(await page.$('#node_properties .nm-dx-del')));
  });
  await test('11. the measurements above the genetic tests', 'fr', async page => {
    await click(page, '3');
    const sections = await page.$$eval('#person_details .nm-section', l => l.map(e => e.textContent));
    const at = sections.indexOf('Tests génétiques');
    assert.ok(at > 0, sections.join()); assert.strictEqual(sections[at - 1], await page.evaluate(() => lang.ed_measures));
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
