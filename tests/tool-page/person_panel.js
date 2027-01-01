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
  await test('5. another consultand in the editor: after the question only, one whom the files are about', 'fr', async page => {
    const index = async () => (await rows(page)).filter(r => r.proband === true || r.proband === 'true').map(r => String(r.IndivID));
    await click(page, '1');
    assert.ok(await page.isChecked('#id_proband') && await page.isDisabled('#id_proband'));
    await click(page, '3'); await page.click('#person_details .nm-section[data-part="marks"] .nm-fold');
    await page.click('.nm-chip:has(#id_consultand)'); await page.click('.ui-dialog-buttonset button:visible:has-text("Annuler")'); await page.waitForTimeout(300);
    assert.ok(!(await page.isChecked('#id_consultand'))); assert.deepStrictEqual(await index(), ['1']);
    await page.click('.nm-chip:has(#id_consultand)'); await page.click('.ui-dialog-buttonset button:visible:has-text("Remplacer")'); await page.waitForTimeout(600);
    assert.deepStrictEqual(await index(), ['3']);
    assert.ok(await page.isChecked('#id_proband') && await page.isDisabled('#id_proband'));
    assert.strictEqual(await page.evaluate(() => gtHistory.current(opts).filter(p => p.proband).map(p => p.name).join()), '3');
  });
  await test('6. a test without its result yet, added in the editor: kept when the form is saved', 'fr', async page => {
    await click(page, '3');
    await page.fill('#id_gene_new', 'BRCA1'); await page.press('#id_gene_new', 'Enter'); await page.waitForTimeout(400);
    await open(page, 'canrisk'); await page.fill('#menarche', '13'); await save(page);
    const r = await row(page, '3');
    assert.deepStrictEqual([r.menarche, r.brca1_gene_test], ['13', { type: 'S', result: '-', pending: true }]);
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
  await test('8. "Autres informations": neither the CanRisk fields, nor Option, nor the position on the drawing, all kept when the editor saves; the rest of a file still there', 'fr', async page => {
    const kept = { menarche: '12', mdensity: 'b', oc_use: 'F:7', mht_use: 'C', mht_use_yrs: 3, mht_use_type: 'Unknown', alcohol: 10, tl: 'Y', ovary2: 'Y', er_bc_pathology: 'P', Option: 'Adopté', Position: '0.5,0' };
    await page.evaluate(k => { const r = hot.getSourceData().map(x => Object.assign({}, x)); Object.assign(r[2], k, { ashkenazi: '1' }); hot.loadData(r); tableTreeSync.toTree(); }, kept);
    await page.waitForTimeout(500); await click(page, '3');
    const names = await page.$$eval('#person_details [name]', l => l.map(e => e.name));
    for (const k of Object.keys(kept)) assert.ok(!names.includes(k), k);
    assert.ok(names.includes('ashkenazi'));
    assert.ok(!names.includes('Position') && !/Position/.test(await page.textContent('#person_details')), 'Position');
    await page.fill('#id_age', '60'); await page.press('#id_age', 'Tab'); await page.waitForTimeout(400);
    const r = await row(page, '3');
    assert.strictEqual(String(r.Age), '60');
    for (const k of Object.keys(kept)) assert.strictEqual(String(r[k]), String(kept[k]), k);
  });
  await test('9. in English', 'eng', async page => {
    await click(page, '3');
    assert.deepStrictEqual(await page.$$eval('#id_info_tabs button', l => l.map(b => b.textContent)), ['Cancer genetics', 'Neurodevelopment']);
    assert.match(await page.textContent('#person_details'), /Medical data.*Comment.*Consultand, index case/s);
    await open(page, 'canrisk'); assert.deepStrictEqual(await tabs(page), ['Risk factors', 'Genes', 'Anatomopathology', 'Operations']);
  });
  await test('10. the editor stays where it is scrolled to: a genetic test added, its result, its type, removed, the panel, a disease removed', 'fr', async page => {
    await page.setViewportSize({ width: 1400, height: 640 }); await page.waitForTimeout(400);		// (the whole record fits in a taller window)
    await click(page, '3');
    const top = () => page.$eval('#node_properties', e => e.scrollTop);
    const stays = async (what, fn) => { const was = await top(); assert.ok(was > 100, what + ': not scrolled'); await fn(); await page.waitForTimeout(400); assert.strictEqual(await top(), was, what); };
    const gene = '.nm-gene[data-gene="brca1_gene_test"] ';
    await page.locator('#id_gene_new').scrollIntoViewIfNeeded(); await page.fill('#id_gene_new', 'BRCA1');
    await stays('added', () => page.press('#id_gene_new', 'Enter'));
    for (const v of ['P', 'N']) await stays('result ' + v, () => page.selectOption(gene + '.nm-gene-result', v));
    await stays('type', () => page.selectOption(gene + '.nm-gene-type', 'T'));
    assert.deepStrictEqual((await row(page, '3')).brca1_gene_test, { type: 'T', result: 'N' });
    await page.locator('#id_analysis_new').scrollIntoViewIfNeeded();
    await stays('panel', () => page.selectOption('#id_analysis_new', 'panel_nancy'));
    await stays('panel negative', () => page.selectOption('.nm-analysis [data-field="result"]', 'N'));
    await page.$eval('#node_properties', e => { e.scrollTop -= 300; });       // not at the very bottom: the list gets shorter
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
  // the labels beside their fields, the box and its buttons in the window, whatever the tab
  const layout = page => page.evaluate(() => {
    const box = $('.gt-info-dialog')[0].getBoundingClientRect(), bad = [];
    if (box.left < 0 || box.right > innerWidth || box.top < 0 || box.bottom > innerHeight) bad.push('box ' + [box.left, box.top, box.right, box.bottom].map(Math.round));
    document.querySelectorAll('#info .row-std').forEach(r => {
      const label = r.querySelector('label'), field = r.querySelector('select, input');
      if (!label || !field || !field.offsetParent) return;
      const l = label.getBoundingClientRect(), f = field.getBoundingClientRect();
      if (l.right > f.left || Math.abs((l.top + l.bottom) / 2 - (f.top + f.bottom) / 2) > 3 || f.right > box.right || f.width < 48) bad.push(field.id);
    });
    document.querySelectorAll('#info input, #info select, #info button').forEach(e => { const r = e.getBoundingClientRect(); if (e.offsetParent && (r.left < box.left || r.right > box.right)) bad.push('out: ' + (e.id || e.className)); });
    return bad;
  });
  for (const [width, height] of [[360, 640], [411, 715], [820, 1100], [1100, 800], [1400, 1000]])
    await test(`12. ${width} px wide: each label beside its field, nothing out of the window`, 'fr', async page => {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => { const r = hot.getSourceData().map(x => Object.assign({}, x)); Object.assign(r[2], { surgeries: [{ type: 'mastectomy', side: 'B' }], cancer_colon_diagnosis_age: '45' }); hot.loadData(r); tableTreeSync.toTree(); });
      await page.waitForTimeout(400); await click(page, '3'); await open(page, 'canrisk');
      for (const t of ['canrisk', 'gene_test', 'bc_pathology', 'surgery']) { await tab(page, t); assert.deepStrictEqual(await layout(page), [], t); }
      await tab(page, 'canrisk');
      for (const list of ['#oc_use', '#mht_use', '#alcohol']) {
        await page.selectOption(list, 'Y'); await page.waitForTimeout(200);
        const [box, cut] = await page.evaluate(() => { const d = $('.ui-dialog:visible').last(), r = d[0].getBoundingClientRect(), c = d.find('.ui-dialog-content')[0];
          return [r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, c.scrollHeight - c.clientHeight]; });
        assert.ok(box && cut <= 1, list + ' ' + box + ' ' + cut);
        await page.evaluate(() => $('.ui-dialog:visible').last().find('.ui-dialog-buttonset button').last().trigger('click'));
      }
    });

  await test('13. a section folded by its title: for every person, after a reload, by the keyboard too; what is filled in it counted and kept, a warning still in view', 'fr', async page => {
    await page.evaluate(() => { const r = hot.getSourceData().map(x => Object.assign({}, x)); Object.assign(r[2], { Disease1: 'cancer_sein', Age1: '48', Disease2: 'cancer_colon', Age2: '', Age: '60', Yob: '1966', comment: 'à revoir', hgt: '165' }); hot.loadData(r); tableTreeSync.toTree(); });
    await page.waitForTimeout(500); await click(page, '3');
    const title = part => `#person_details .nm-section[data-part="${part}"] .nm-fold`;
    const state = async part => [await page.getAttribute(title(part), 'aria-expanded'), await page.isVisible(`#id_part_${part} > :not(.nm-warn)`), await page.textContent(title(part) + ' .nm-fold-n')];
    const parts = await page.$$eval('#person_details .nm-section', l => l.map(e => e.getAttribute('data-part')));
    // (pregnancy, consultand and index case: folded while empty, test 15)
    for (const p of ['pregnancy', 'marks']) { assert.deepStrictEqual(await state(p), ['false', false, ''], p); await page.click(title(p)); }
    for (const p of parts) assert.deepStrictEqual(await state(p), ['true', true, ''], p);
    // an age typed, then the title clicked at once: saved, folded
    await page.fill('#id_cancer_sein_diagnosis_age_0', '47'); await page.click(title('diseases')); await page.waitForTimeout(500);
    assert.deepStrictEqual(await state('diseases'), ['false', false, '2']); assert.strictEqual(String((await row(page, '3')).Age1), '47');
    // everything folded, then a change in one section: nothing else touched
    for (const p of parts.filter(p => p !== 'diseases' && p !== 'marks')) await page.click(title(p));
    assert.deepStrictEqual([await state('measures'), await state('identity')], [['false', false, '1'], ['false', false, '']]);
    const was = await row(page, '3');
    await page.click('#id_part_marks .nm-chip:has(#id_index_case)'); await page.waitForTimeout(500);
    const now = await row(page, '3'); assert.ok(now.index_case); delete now.index_case;
    assert.deepStrictEqual(now, was);
    await page.click(title('identity')); await page.fill('#id_age', '40'); await page.press('#id_age', 'Tab'); await page.waitForTimeout(500);
    assert.ok(await page.isVisible('#id_dx_warn'), 'an age at diagnosis above the age: said'); assert.strictEqual((await state('diseases'))[1], false);
    await click(page, '2'); assert.deepStrictEqual(await state('diseases'), ['false', false, '']);
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(800); await click(page, '2');
    assert.strictEqual((await state('diseases'))[0], 'false', 'after a reload');
    await page.focus(title('diseases')); await page.keyboard.press('Enter'); assert.strictEqual((await state('diseases'))[0], 'true');
    await page.keyboard.press('Space'); assert.strictEqual((await state('diseases'))[0], 'false');
  });
  await test('14. "Ajouter une pathologie" of the floating menu opens the diseases when they are folded', 'fr', async page => {
    await click(page, '3'); await page.click('#person_details .nm-section[data-part="diseases"] .nm-fold');
    await page.evaluate(() => gtNodes.current.open(gtNodes.current.people().find(d => d.data.name === '3'))); await page.waitForTimeout(400);
    await page.click(`#node_menu [title="${await page.evaluate(() => lang.nm_disease)}"]`); await page.waitForTimeout(300);
    assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'id_dx_new'); assert.ok(await page.isVisible('#id_dx_new'));
  });
  await test('15. the seldom used sections folded while empty, open once filled; a choice kept for everyone; not folded under the hand', 'fr', async page => {
    const title = part => `#person_details .nm-section[data-part="${part}"] .nm-fold`, seldom = ['pregnancy', 'marks', 'measures'];
    const open = () => page.evaluate(l => l.filter(p => document.querySelector(`#person_details .nm-section[data-part="${p}"] .nm-fold`).getAttribute('aria-expanded') === 'true'), seldom);
    const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('genetree_editor_folded') || '{}'));
    await page.evaluate(() => { const r = hot.getSourceData().map(x => Object.assign({}, x)); Object.assign(r[1], { hgt: '180', carrier: true }); hot.loadData(r); tableTreeSync.toTree(); });
    await page.waitForTimeout(500);
    // the consultand: the locked box alone does not open the section, its number says it
    await click(page, '1'); assert.deepStrictEqual(await open(), []); assert.strictEqual(await page.textContent(title('marks') + ' .nm-fold-n'), '1');
    await click(page, '3'); assert.deepStrictEqual(await open(), []);
    await click(page, '2'); assert.deepStrictEqual(await open(), ['marks', 'measures']);
    // emptied: still open for this person, folded for the next one and when the person is opened again
    await page.fill('#id_hgt', ''); await page.press('#id_hgt', 'Tab'); await page.waitForTimeout(400);
    await page.evaluate(() => gtNodes.refreshEditor(opts, '2')); assert.deepStrictEqual(await open(), ['marks', 'measures']);
    await click(page, '3'); await click(page, '2'); assert.deepStrictEqual(await open(), ['marks']);
    assert.deepStrictEqual(await kept(), {}, 'nothing was chosen');
    // what is folded is not lost when something else is saved
    await page.click(title('marks')); await page.fill('#id_comment', 'vu'); await page.press('#id_comment', 'Tab'); await page.waitForTimeout(400);
    assert.deepStrictEqual([(await row(page, '2')).carrier, (await row(page, '2')).comment, await open()], [true, 'vu', []]);
    await page.click(title('marks')); assert.deepStrictEqual(await kept(), {});
    // opened by hand: for everyone, after a reload too; folded again: as before
    await click(page, '3'); await page.click(title('measures')); await click(page, '1'); assert.deepStrictEqual(await open(), ['measures']);
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(800); await click(page, '3'); assert.deepStrictEqual(await open(), ['measures']);
    await page.click(title('measures')); await click(page, '1'); assert.deepStrictEqual([await open(), await kept()], [[], {}]);
  });
  await test('16. the cancers nobody of the family has: under one line; opened, they stay so; those of a relative in sight; the record without scrolling at 1920 x 1080', 'fr', async page => {
    const list = () => page.evaluate(() => ({ out: $('#person_details .nm-diseases > .nm-disease input').get().map(e => e.id), others: $('.nm-dx-more .nm-disease').length, open: $('.nm-dx-more').prop('open'), said: $('.nm-dx-more > summary').text() }));
    await page.setViewportSize({ width: 1920, height: 1080 }); await page.waitForTimeout(400);
    await click(page, '1'); const all = (await list()).others; assert.ok(all > 10);
    assert.deepStrictEqual(await list(), { out: [], others: all, open: false, said: `Autres pathologies de la liste (${all})` });
    assert.ok(await page.evaluate(() => { const e = document.getElementById('node_properties'); return e.scrollHeight <= e.clientHeight; }), 'the record scrolls');
    const line = await page.$$eval('.nm-when .nm-input', l => l.map(e => [e.id, Math.round(e.getBoundingClientRect().top)]));
    assert.deepStrictEqual(line.map(x => x[0]), ['id_dbirth', 'id_age', 'id_yob']); assert.strictEqual(new Set(line.map(x => x[1])).size, 1, 'on one line');
    // an age typed in the list: saved, the list still open for the next person
    await page.click('.nm-dx-more > summary'); await page.fill('#id_cancer_sein_diagnosis_age_0', '45'); await page.press('#id_cancer_sein_diagnosis_age_0', 'Tab'); await page.waitForTimeout(400);
    const r = await row(page, '1'); assert.deepStrictEqual([r.Disease1, String(r.Age1)], ['cancer_sein', '45']);
    await click(page, '3');
    assert.deepStrictEqual(await list(), { out: ['id_cancer_sein_diagnosis_age_0'], others: all - 1, open: true, said: `Autres pathologies de la liste (${all - 1})` });
    await page.click('.nm-dx-more > summary'); await page.waitForTimeout(100); await click(page, '2'); assert.strictEqual((await list()).open, false);
    // the field above finds them all the same
    await page.fill('#id_dx_new', 'Cancer du côlon'); await page.fill('#id_dx_new_age', '60'); await page.click('#id_dx_add'); await page.waitForTimeout(400);
    assert.deepStrictEqual((await list()).out, ['id_cancer_colon_diagnosis_age_0', 'id_cancer_sein_diagnosis_age_0']);
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
