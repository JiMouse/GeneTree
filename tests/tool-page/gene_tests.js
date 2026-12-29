// Genetic tests of the family (js/gene-tests.js): the variant, its class, a VUS, a test awaited, the repeats, the analyses
// that are not of one gene, who carries what, and what goes in the files.
//   node tests/tool-page/gene_tests.js [http://localhost:8000/GeneTree/tool.html]
// Without the url, only the tests without a browser.
const assert = require('assert');
const fs = require('fs');
const T = require('../../js/gene-tests.js');

const url = process.argv[2];
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.stack || String(e)).split('\n').slice(0, 7).join('\n     ')); }
}
const B2 = 'brca2_gene_test';
const V = 'c.68_69del';
const family = () => [
  { name: '1', display_name: 'Index', sex: 'F', father: '2', mother: '3', [B2]: { type: 'S', result: 'P', variant: V, acmg: 5 } },
  { name: '2', display_name: 'Père', sex: 'M', [B2]: { type: 'T', result: 'N', variant: V, acmg: 5 } },
  { name: '3', display_name: 'Mère', sex: 'F', [B2]: { type: 'T', result: 'P', variant: 'NM_000059.4:c.68_69delAG p.(Glu23fs)', acmg: 5 } },
  { name: '4', display_name: 'Sœur', sex: 'F', father: '2', mother: '3' }
];

(async () => {
  await test('1. result and class kept in agreement: class 3 is a VUS, 4 and 5 positive, 1 and 2 negative though the variant is there', () => {
    const ds = [{ name: '1' }], t = () => ds[0][B2];
    T.add(ds, '1', B2, 'brca2');
    assert.deepStrictEqual(t(), { type: 'S', result: '-' });
    T.set(ds, '1', B2, 'result', 'W');
    assert.deepStrictEqual(t(), { type: 'S', result: '-', pending: true }, 'awaited: no result for the older versions');
    T.set(ds, '1', B2, 'result', 'V');
    assert.deepStrictEqual(t(), { type: 'S', result: 'V', acmg: 3 });
    T.set(ds, '1', B2, 'acmg', '5');
    assert.deepStrictEqual(t(), { type: 'S', result: 'P', acmg: 5 });
    T.set(ds, '1', B2, 'acmg', '2');
    assert.deepStrictEqual(t(), { type: 'S', result: 'N', acmg: 2, present: true });
    T.set(ds, '1', B2, 'acmg', '3');
    assert.deepStrictEqual(t(), { type: 'S', result: 'V', acmg: 3 });
    T.set(ds, '1', B2, 'result', 'P');
    assert.deepStrictEqual(t(), { type: 'S', result: 'P' }, 'positive is not a class 3');
    T.set(ds, '1', B2, 'year', '3024'); assert.strictEqual(t().year, undefined);
    T.set(ds, '1', B2, 'year', '2024'); assert.strictEqual(t().year, '2024');
  });

  await test('2. a reclassified variant: everyone who carries it follows, however it was written; the one tested without it stays negative', () => {
    const ds = family();
    ['1', '3'].forEach((n, i) => { ds[i * 2][B2].result = 'V'; ds[i * 2][B2].acmg = 3; }); ds[1][B2].acmg = 3;
    assert.deepStrictEqual(T.set(ds, '1', B2, 'acmg', '4'), ['2', '3']);
    assert.deepStrictEqual(ds.slice(0, 3).map(p => p[B2].result + p[B2].acmg), ['P4', 'N4', 'P4']);
    // another variant of the same gene is not touched
    ds[3][B2] = { type: 'S', result: 'V', variant: 'c.7G>A', acmg: 3 };
    T.set(ds, '1', B2, 'acmg', '5');
    assert.strictEqual(ds[3][B2].acmg, 3);
  });

  await test('3. a relative tested after a known variant: targeted, with the variant and its class; the whole gene otherwise', () => {
    const ds = family();
    T.add(ds, '4', B2, 'BRCA2');
    assert.deepStrictEqual(ds[3][B2], { type: 'T', result: '-', variant: V, acmg: 5 });
    T.add(ds, '4', 'nkx25_gene_test', 'NKX2-5');
    assert.strictEqual(T.list(ds[3])[1].gene, 'NKX2-5');
    assert.strictEqual(T.geneOf('c9orf72_gene_test'), 'C9orf72');
  });

  await test('4. CanRisk: a VUS, an awaited test and the targeted search of a VUS are never positive nor negative', () => {
    const f = t => { const r = T.canrisk(t); return r && r.type + r.result; };
    assert.strictEqual(f({ type: 'S', result: 'V', acmg: 3 }), null);
    assert.strictEqual(f({ type: 'S', result: '-', pending: true }), null);
    assert.strictEqual(f({ type: 'T', result: 'N', acmg: 3 }), null);
    assert.strictEqual(f({ type: 'T', result: 'N', acmg: 5 }), 'TN');
    assert.strictEqual(f({ type: 'T', result: 'N' }), 'TN');
    assert.strictEqual(f({ type: 'S', result: 'N', acmg: 2, present: true }), 'SN');
    assert.strictEqual(f({ type: 'S', result: 'P', acmg: 5 }), 'SP');
  });

  await test('5. who carries the variant: carriers, tested without it, and where it comes from; nothing said of who was not tested', () => {
    const [v, ...rest] = T.segregation(family());
    assert.deepStrictEqual([v.gene, v.carriers, v.without, v.origin, rest.length], ['BRCA2', ['1', '3'], ['2'], { 1: 'mother' }, 0]);
    const ds = family(); ds[2][B2].result = 'N';
    assert.deepStrictEqual(T.segregation(ds)[0].origin, { 1: 'none' });
    delete ds[1][B2];
    assert.deepStrictEqual(T.segregation(ds)[0].origin, {}, 'a parent not tested: no origin');
  });

  await test('6. Phenopacket: the variant, its class, no causality claimed', () => {
    const [g] = T.genomic(Object.assign(family()[2], { copy_number: 'het' }), '3');
    assert.strictEqual(g.interpretationStatus, 'UNKNOWN_STATUS');
    assert.strictEqual(g.variantInterpretation.acmgPathogenicityClassification, 'PATHOGENIC');
    assert.deepStrictEqual(g.variantInterpretation.variationDescriptor.expressions, [{ syntax: 'hgvs.c', value: 'NM_000059.4:c.68_69delAG' }]);
    assert.strictEqual(g.variantInterpretation.variationDescriptor.allelicState.id, 'GENO:0000135');
    assert.deepStrictEqual(T.genomic(family()[1], '2'), [], 'tested without the variant');
  });

  if (!url) { console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }

  const { chromium, openTool } = require('./harness');
  const browser = await chromium.launch();
  const rows = () => [
    { FamID: '1', Name: 'Claire', IndivID: '1', FathID: '2', MothID: '3', Sex: 'F', Affected: '1', Deceased: '0', Age: '40', Yob: '1986', proband: true, Disease1: 'cancer_sein', Age1: '38' },
    { FamID: '1', Name: 'Paul', IndivID: '2', FathID: '0', MothID: '0', Sex: 'M', Affected: '1', Deceased: '0', Age: '70', Yob: '1956' },
    { FamID: '1', Name: 'Anne', IndivID: '3', FathID: '0', MothID: '0', Sex: 'F', Affected: '1', Deceased: '0', Age: '68', Yob: '1958', Disease1: 'cancer_ovaire', Age1: '60' },
    { FamID: '1', Name: 'Julie', IndivID: '4', FathID: '2', MothID: '3', Sex: 'F', Affected: '1', Deceased: '0', Age: '36', Yob: '1990' }
  ];
  async function open(change, lang) {
    const t = await openTool(browser, url, lang), data = rows();
    if (change) change(data);
    await t.page.evaluate(d => { gtView.set({ draw: true }); hot.loadData(rowsInPageLanguage(d)); tableTreeSync.toTree(); }, data);
    await t.page.waitForTimeout(700);
    return t;
  }
  const click = async (page, name) => {
    const box = await page.evaluate(n => {
      const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data && g.__data__.data.display_name === n && !g.__data__.data.hidden);
      const r = g.querySelector('path').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, name);
    await page.mouse.click(box.x, box.y);
    await page.waitForSelector('#person_details'); await page.waitForTimeout(300);
  };
  const row = (page, name) => page.evaluate(n => { tableTreeSync.toTable(); return hot.getSourceData().find(r => r.Name === n); }, name);
  const labels = (page, id) => page.evaluate(i => [...document.querySelectorAll(`#pedigree .gt-labels[data-person="${i}"] text`)].map(t => t.textContent), id);
  const gene = f => `#person_details .nm-gene[data-gene="brca2_gene_test"] ${f}`;
  const story = page => page.evaluate(() => { tableTreeSync.toTable(); loadStory(); return document.getElementById('story').innerText; });
  const settle = page => page.waitForTimeout(400);

  await test('7. the form: a VUS typed with its variant and its year, drawn, told, one Undo step each; then reclassified in the list for the family', async () => {
    const { ctx, page, errors } = await open();
    assert.ok(!await page.isVisible('.gt-tests-btn'), 'no button without a test');
    await click(page, 'Claire');
    await page.fill('#id_gene_new', 'brca2'); await page.press('#id_gene_new', 'Enter'); await settle(page);
    await page.selectOption(gene('.nm-gene-result'), 'W'); await settle(page);
    assert.ok((await labels(page, '1')).includes('BRCA2 en cours'));
    assert.match(await page.textContent('.gt-tests-btn'), /Tests \(1 en attente\)/);
    await page.selectOption(gene('.nm-gene-result'), 'V'); await settle(page);
    await page.fill(gene('[data-field="variant"]'), 'c.7G>A <b>x</b>'); await page.press(gene('[data-field="variant"]'), 'Tab'); await settle(page);
    assert.match(await story(page), /BRCA2 \(c\.7G>A <b>x<\/b>\)/, 'written as text, not as HTML');
    await page.fill(gene('[data-field="variant"]'), 'c.7G>A'); await page.press(gene('[data-field="variant"]'), 'Tab'); await settle(page);
    await page.fill(gene('[data-field="year"]'), '2024'); await page.press(gene('[data-field="year"]'), 'Tab'); await settle(page);
    await page.selectOption(gene('[data-field="method"]'), 'panel'); await settle(page);
    assert.deepStrictEqual((await row(page, 'Claire'))[B2], { type: 'S', result: 'V', acmg: 3, variant: 'c.7G>A', year: '2024', method: 'panel' });
    assert.ok((await labels(page, '1')).includes('BRCA2 VUS'));
    assert.match(await story(page), /variation de signification incertaine de BRCA2 \(c\.7G>A\)/);
    await page.click('#pedigree_history .fa-undo'); await settle(page);
    assert.strictEqual((await row(page, 'Claire'))[B2].method, undefined, 'one step back');
    await page.click('#pedigree_history .fa-repeat, #pedigree_history .fa-redo'); await settle(page);
    // the mother: targeted, the variant of the family proposed
    await click(page, 'Anne');
    await page.fill('#id_gene_new', 'BRCA2'); await page.press('#id_gene_new', 'Enter'); await settle(page);
    assert.deepStrictEqual((await row(page, 'Anne'))[B2], { type: 'T', result: '-', variant: 'c.7G>A', acmg: 3 });
    await page.selectOption(gene('.nm-gene-result'), 'V'); await settle(page);
    await page.click('.gt-tests-btn');
    assert.match(await page.textContent('.gt-tests-variant'), /Porteurs : Anne \(.*ovaire 60\), Claire \(.*sein 38\)/);
    await page.selectOption('.gt-tests-variant select', '5'); await settle(page);
    assert.deepStrictEqual([(await row(page, 'Claire'))[B2].result, (await row(page, 'Anne'))[B2].result], ['P', 'P']);
    assert.ok(await page.isVisible('#gtTestsPanel'), 'the list stays open');
    assert.match(await story(page), /BRCA2\+ \(c\.7G>A, classe 5\)/);
    await page.click('#gtTestsPanel tbody tr:has-text("Claire") .gt-tests-person'); await settle(page);
    assert.strictEqual(await page.inputValue('#id_display_name'), 'Claire');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('8. analyses that are not of one gene, repeats, source of a diagnosis: typed, drawn, kept by a save of the form and a reload of the file', async () => {
    const { ctx, page, errors } = await open();
    await click(page, 'Claire');
    await page.selectOption('#id_analysis_new', 'exome'); await settle(page);
    assert.ok((await labels(page, '1')).includes('Exome en cours'));
    await page.selectOption('.nm-analysis [data-field="result"]', 'N'); await settle(page);
    await page.fill('.nm-analysis [data-field="note"]', 'trio'); await page.press('.nm-analysis [data-field="note"]', 'Tab'); await settle(page);
    await page.fill('#id_gene_new', 'HTT'); await page.press('#id_gene_new', 'Enter'); await settle(page);
    await page.selectOption('.nm-gene[data-gene="htt_gene_test"] .nm-gene-result', 'P'); await settle(page);
    await page.fill('.nm-gene[data-gene="htt_gene_test"] [data-field="repeats"]', '17/42'); await page.press('.nm-gene[data-gene="htt_gene_test"] [data-field="repeats"]', 'Tab'); await settle(page);
    await page.click('.nm-disease.nm-filled .nm-dx-proof'); await settle(page);
    await page.fill('#id_comment', 'note'); await page.press('#id_comment', 'Tab'); await settle(page);
    const r = await row(page, 'Claire');
    assert.deepStrictEqual([r.genetic_analyses, r.htt_gene_test, r.cancer_sein_diagnosis_proof, r.comment],
      [[{ method: 'exome', result: 'N', note: 'trio' }], { type: 'S', result: 'P', repeats: '17/42' }, 'doc', 'note']);
    const said = (await labels(page, '1')).join(' | ');
    assert.match(said, /HTT\+ 17\/42, Exome\u2212/); assert.match(said, /38\*/);
    await page.click('.nm-disease.nm-filled .nm-dx-proof'); await settle(page);
    assert.doesNotMatch((await labels(page, '1')).join(' | '), /38\*/, 'told by the family: no mark');
    // the file, opened again in English: the source follows the disease
    const en = await page.evaluate(() => familyInLanguage(hot.getSourceData(), [], 'fr', 'eng', {}).rows[0]);
    assert.strictEqual(en.breast_cancer_diagnosis_proof, 'said');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('8b. a panel: which one and where, for a gene and for an analysis; offered again, shown in the list, gone with the technique', async () => {
    const { ctx, page, errors } = await open();
    await click(page, 'Claire');
    await page.selectOption('#id_analysis_new', 'exome'); await settle(page);
    assert.ok(!(await page.$('.nm-analysis [data-field="panel"]')), 'an exome has no panel');
    await page.click('.nm-analysis-del'); await settle(page);
    await page.selectOption('#id_analysis_new', 'panel'); await settle(page);
    const which = '.nm-analysis [data-field="panel"]';
    await page.fill(which, 'digestif, Nancy <b>'); await page.press(which, 'Tab'); await settle(page);
    assert.deepStrictEqual((await row(page, 'Claire')).genetic_analyses, [{ method: 'panel', result: '-', pending: true, panel: 'digestif, Nancy <b>' }]);
    assert.strictEqual(await page.inputValue(which), 'digestif, Nancy <b>');
    assert.deepStrictEqual(await page.$$eval('#id_panel_list option', l => l.map(o => o.value)), ['digestif, Nancy <b>']);
    await page.fill('#id_gene_new', 'ATM'); await page.press('#id_gene_new', 'Enter'); await settle(page);
    const atm = '.nm-gene[data-gene="atm_gene_test"] ';
    await page.click(atm + '.nm-gene-more'); await settle(page);
    assert.ok(!(await page.$(atm + '[data-field="panel"]')));
    await page.selectOption(atm + '[data-field="method"]', 'panel'); await settle(page);
    await page.fill(atm + '[data-field="panel"]', 'sein-ovaire, Lyon'); await page.press(atm + '[data-field="panel"]', 'Tab'); await settle(page);
    assert.strictEqual((await row(page, 'Claire')).atm_gene_test.panel, 'sein-ovaire, Lyon');
    const text = await page.textContent('#gtTestsPanel');
    assert.ok(text.includes('Panel (digestif, Nancy <b>)') && text.includes('Panel (sein-ovaire, Lyon)'), text);
    await page.selectOption(atm + '[data-field="method"]', 'sanger'); await settle(page);
    assert.deepStrictEqual((await row(page, 'Claire')).atm_gene_test, { type: 'S', result: '-', method: 'sanger' });
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('9. CanRisk and BOADICEA: a VUS is written as not tested, and said; the positive one is written', async () => {
    const { ctx, page, alerts, errors } = await open(d => {
      d[0].brca2_gene_test = { type: 'S', result: 'V', acmg: 3, variant: 'c.7G>A' }; d[0].brca1_gene_test = { type: 'S', result: 'P', variant: V, acmg: 5 };
      d[2].brca2_gene_test = { type: 'T', result: 'N', acmg: 3, variant: 'c.7G>A' };
    });
    for (const [button, line] of [['#save_canrisk_fromHot', /\tS:P\t0:0\t/], ['#exportBOADICEA', /\tS\tP\t0\t0\t/]]) {
      alerts.length = 0;
      const [d] = await Promise.all([page.waitForEvent('download'), page.evaluate(b => { tableTreeSync.toTable(); $(b).click(); }, button)]);
      const text = fs.readFileSync(await d.path(), 'utf8');
      assert.match(text, line, button); assert.doesNotMatch(text, /\tV\t|:V|T:N|\tT\tN\t/, button);
      await page.waitForTimeout(300);
      assert.match(alerts.join('\n'), /Claire : BRCA2 VUS/); assert.match(alerts.join('\n'), /Anne : BRCA2 recherche ciblée/);
    }
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('10. the detailed form (CanRisk) shows a VUS and keeps the variant when only the type changes; pedigree-mcp and the report keep it too', async () => {
    const { ctx, page, errors } = await open(d => { d[2].brca2_gene_test = { type: 'S', result: 'V', acmg: 3, variant: 'c.7G>A', year: '2023' }; d[2].palb2_gene_test = { type: 'S', result: 'P', variant: 'c.1del', acmg: 5 }; });
    await page.evaluate(() => openPersonInfoById('3', 'canrisk')); await settle(page);
    await page.click('#tablist a[href="#gene_test"]');
    assert.deepStrictEqual([await page.inputValue('#brca2_gene_test'), await page.inputValue('#brca2_gene_test_result')], ['S', 'V']);
    await page.selectOption('#brca2_gene_test', 'T');
    await page.click('.ui-dialog-buttonset button >> nth=0'); await settle(page);
    assert.deepStrictEqual((await row(page, 'Anne')).brca2_gene_test, { type: 'T', result: 'V', acmg: 3, variant: 'c.7G>A', year: '2023' });
    const [list, back] = await page.evaluate(() => {
      tableTreeSync.toTable();
      const file = gtGenoTree.toDataset(FormatToDrawing(JSON.parse(JSON.stringify(hot.getSourceData())), false), genoTreeEnv());
      const anne = p => p.display_name === 'Anne';
      return [file.individuals.find(anne).gene_tests, gtGenoTree.fromDataset(file, genoTreeEnv()).find(anne).brca2_gene_test];
    });
    assert.deepStrictEqual(list, [{ gene: 'BRCA2', type: 'T', result: '-' }, { gene: 'PALB2', type: 'S', result: 'P' }], 'no VUS in the file of another tool');
    assert.deepStrictEqual(back, { type: 'T', result: 'V', acmg: 3, variant: 'c.7G>A', year: '2023' });
    await page.waitForTimeout(500);
    assert.deepStrictEqual([await page.inputValue('#report_gene'), await page.inputValue('#report_variant')], ['PALB2', 'c.1del'], 'the report');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('11. in English; the texts of the list exist', async () => {
    const { ctx, page, errors } = await open(d => { d[0].atm_gene_test = { type: 'S', result: '-', pending: true }; d[0].brca2_gene_test = { type: 'S', result: 'P', variant: V, acmg: 5 }; }, 'eng');
    assert.ok((await labels(page, '1')).includes('BRCA2+, ATM pending'), (await labels(page, '1')).join('|'));
    await page.click('.gt-tests-btn');
    const text = await page.textContent('#gtTestsPanel');
    assert.match(text, /Awaited/); assert.match(text, /5: pathogenic/); assert.doesNotMatch(text, /undefined|gt_|ed_/);
    assert.match(await story(page), /BRCA2\+ \(c\.68_69del, class 5\), awaited for ATM/);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
