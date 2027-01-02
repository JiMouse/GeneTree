// The couple, the genetic tests and the ectopic pregnancy (js/nodes.js, js/node-menu.js), and the checks
// of the family (js/checks.js):
//   - the couple: divorced / separated (Bennett's two strokes), consanguineous (a double line), a couple related in
//     the tree shown as such, the box greyed;
//   - genetic tests: any gene, its test and result, drawn under the symbol ("BRCA2+");
//   - the ectopic pregnancy (GEU) of the floating menu: a triangle, "GEU 7 SA" under it, the table's option;
//   - the checks: same name twice, a child born before a parent or after his/her death, an age at diagnosis above
//     the age; a click on a line opens the person.
//   node tests/tool-page/person_extras.js [http://localhost:8000/GeneTree/tool.html]
// Without the url, only the tests without a browser.
const assert = require('assert');
const path = require('path');
const checks = require('../../js/checks.js');

const url = process.argv[2];
const MCP = path.join(__dirname, 'fixtures/pedigree-mcp-v1.json');
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 5).join('\n     ')); }
}

(async () => {
  await test('1. the checks, without a browser: each kind, with the people concerned', () => {
    const ds = [
      { name: '1', display_name: 'Claire', sex: 'F', father: '2', mother: '3', yob: '31/07/1986', age: '40', cancer_sein_diagnosis_age: '45' },
      { name: '2', display_name: 'Paul', sex: 'M', yob: '1950', status: '1', age: '30' },
      { name: '3', display_name: 'claire ', sex: 'F', yob: '1978' },
      { name: '4', display_name: 'Index', sex: 'M', father: '2', mother: '3' },
      { name: '5', display_name: 'Index', sex: 'F', father: '2', mother: '3' },
      { name: '6', display_name: 'Aïeul', sex: 'M', age: '125' },
      { name: '7', display_name: 'Mamie', sex: 'F', yob: '1920' },
      { name: '8', display_name: 'Tardif', sex: 'M', father: '2', mother: '7', yob: '1979' },
      { name: '9', display_name: 'FCS', sex: 'U', father: '2', mother: '3', miscarriage: true, yob: '1960' }
    ];
    const r = checks.run(ds, { year: 2026, isDefaultName: n => n === 'Index' });
    const kinds = r.map(c => c.kind + ':' + c.people.join('/'));
    assert.deepStrictEqual(kinds.sort(), ['after_death:1/2', 'dup:1/3', 'dx_age:1', 'mother_old:8/7', 'parent_young:1/3', 'too_old:6'].sort(), kinds.join(' '));
    assert.strictEqual(r.find(c => c.kind === 'after_death').level, 'error');
    assert.match(r.find(c => c.kind === 'dx_age').text, /Claire : cancer sein à 45 ans, au-delà de son âge \(40 ans\)/);
    // a father deceased the year before the birth: possible
    assert.deepStrictEqual(checks.run([{ name: '1', father: '2', mother: '3', yob: '1981' }, { name: '2', sex: 'M', yob: '1950', status: '1', age: '30' }, { name: '3', sex: 'F', yob: '1955' }], { year: 2026 }), []);
    assert.deepStrictEqual(checks.run([{ name: '1', father: '2', yob: '1960' }, { name: '2', sex: 'M', yob: '1960' }], { year: 2026 }).map(c => c.kind), ['child_older']);
  });

  if (!url) { console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }

  const { chromium, openTool } = require('./harness');
  const browser = await chromium.launch();
  async function open(file, lang) {
    const t = await openTool(browser, url, lang);
    await t.page.evaluate(() => gtView.set({ draw: true }));
    if (file) { await t.page.setInputFiles('#submitLoad', file); await t.page.waitForTimeout(1000); }
    return t;
  }
  const clickPerson = async (page, name) => {
    const box = await page.evaluate(n => {
      const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data && g.__data__.data.display_name === n && !g.__data__.data.hidden);
      const r = g.querySelector('path').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, name);
    await page.mouse.click(box.x, box.y);
    await page.waitForSelector('#person_details');
    await page.waitForTimeout(300);
  };
  const row = (page, name) => page.evaluate(n => { tableTreeSync.toTable(); return hot.getSourceData().find(r => r.Name === n); }, name);

  await test('2. the couple: divorced and consanguineous, one Undo step each, drawn, in the table; a related couple greyed and ticked', async () => {
    const { ctx, page, errors } = await open(MCP);
    await clickPerson(page, 'Père');
    assert.deepStrictEqual(await page.$$eval('#person_details .nm-couple .nm-couple-name', e => e.map(x => x.textContent)), ['Mère']);
    const box = f => `#person_details .nm-couple[data-partner="5"] input[data-field="${f}"]`;
    await page.click(box('divorced') + ' + span');
    await page.waitForTimeout(500);
    assert.strictEqual((await row(page, 'Père')).divorced, '5');
    await page.click(box('consanguineous') + ' + span');
    await page.waitForTimeout(500);
    assert.strictEqual((await row(page, 'Père')).consanguineous, '5');
    // the line of the couple: doubled and struck twice
    const line = await page.evaluate(() => {
      const ds = gtHistory.current(opts);
      const f = ds.find(p => p.display_name === 'Père'), m = ds.find(p => p.display_name === 'Mère');
      const path = [...document.querySelectorAll('#pedigree path.partner')].find(p => p.__data__ && p.__data__.father && p.__data__.mother &&
        p.__data__.father.data.name === f.name && p.__data__.mother.data.name === m.name);
      return (path.getAttribute('d').match(/M/g) || []).length;
    });
    assert.ok(line >= 4, 'two lines and two strokes: ' + line);
    assert.ok(await page.isChecked(box('divorced')) && await page.isChecked(box('consanguineous')), 'shown ticked again');
    await page.click('#pedigree_history .fa-undo');
    await page.waitForTimeout(500);
    assert.strictEqual((await row(page, 'Père')).consanguineous, undefined);
    assert.strictEqual((await row(page, 'Père')).divorced, '5');
    // seen from the other partner
    await clickPerson(page, 'Mère');
    assert.ok(await page.isChecked('#person_details .nm-couple[data-partner="4"] input[data-field="divorced"]'));
    assert.strictEqual(await page.locator('#person_details input[name="divorced"]').count(), 0, 'not in the other details');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('3. a couple related in the tree (first cousins): its box ticked and greyed', async () => {
    const { ctx, page, errors } = await open(path.join(__dirname, 'fixtures/layout/07-cousins-germains.json'));
    await clickPerson(page, 'Père');
    const sel = '#person_details .nm-couple[data-partner="11"] input[data-field="consanguineous"]';
    assert.ok(await page.isChecked(sel) && await page.isDisabled(sel));
    assert.match(await page.getAttribute('#person_details .nm-couple[data-partner="11"] .nm-chip.nm-ro', 'title'), /Apparentés dans l'arbre/);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('4. genetic tests: a gene added (FMR1), awaited by default, its result, drawn under the symbol (a panel saved gene by gene is counted), removed', async () => {
    const { ctx, page, errors } = await open(MCP);
    await clickPerson(page, 'Claire');
    assert.deepStrictEqual(await page.$$eval('#person_details .nm-gene .nm-gene-name', e => e.map(x => x.textContent)), ['BRCA2']);
    await page.fill('#id_gene_new', 'fmr1');
    await page.press('#id_gene_new', 'Enter');
    await page.waitForTimeout(500);
    assert.deepStrictEqual((await row(page, 'Claire')).fmr1_gene_test, { type: 'S', result: '-', pending: true });
    await page.selectOption('#person_details .nm-gene[data-gene="fmr1_gene_test"] .nm-gene-result', 'N');
    await page.waitForTimeout(500);
    assert.deepStrictEqual((await row(page, 'Claire')).fmr1_gene_test, { type: 'S', result: 'N' });
    // a family saved with the former button "Panel négatif": one test for each gene
    await page.evaluate(() => { tableTreeSync.toTable(); const d = hot.getSourceData().map(r => Object.assign({}, r)), me = d.find(r => r.Name === 'Claire'); ['brca1', 'palb2', 'chek2', 'atm', 'rad51c', 'rad51d', 'brip1'].forEach(g => { me[g + '_gene_test'] = { type: 'S', result: 'N' }; }); hot.loadData(d); tableTreeSync.toTree(); });
    await page.waitForTimeout(700);
    const under = await page.evaluate(() => [...document.querySelectorAll('#pedigree .gt-labels[data-person="1"] text')].map(t => t.textContent));
    assert.ok(under.indexOf('BRCA2+, Panel \u2212, 8 gènes') >= 0, under.join(' | '));
    await clickPerson(page, 'Claire');
    await page.click('#person_details .nm-gene[data-gene="brca2_gene_test"] .nm-gene-del');
    await page.waitForTimeout(500);
    assert.strictEqual((await row(page, 'Claire')).brca2_gene_test, undefined);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('5. the ectopic pregnancy (GEU) of the floating menu: a triangle, "GEU 7 SA" under it, the option of the table, the clinical history', async () => {
    const { ctx, page, errors } = await open(null);
    await clickPerson(page, 'Consultant(e)');
    await page.click('#node_menu .nm-fetus > button');
    await page.click('#node_menu .nm-choice[data-type="ectopic"]');
    await page.fill('#node_menu .nm-weeks', '7');
    await page.click('#node_menu .nm-confirm');
    await page.waitForTimeout(700);
    const rows = await page.evaluate(() => { tableTreeSync.toTable(); return hot.getSourceData().filter(r => r.Option === 'GEU').map(r => [r.Sex, r.Deceased, r.comment]); });
    assert.deepStrictEqual(rows, [['U', '0', '7 SA']]);
    const drawn = await page.evaluate(() => {
      const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data && g.__data__.data.ectopic);
      return { texts: [...g.querySelectorAll('text')].map(t => t.textContent), turned: g.querySelector('path').getAttribute('transform') };
    });
    assert.ok(drawn.texts.indexOf('GEU 7 SA') >= 0, drawn.texts.join(' | '));
    assert.ok(!drawn.turned, 'a triangle, not a turned square');
    await page.waitForTimeout(800);
    assert.match(await page.textContent('#story'), /1 GEU/);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('6. the checks above the drawing: the count, the list, a click opening the person; none for a family without a problem', async () => {
    const { ctx, page, errors } = await open(null);
    assert.strictEqual(await page.isVisible('#pedigree_history .gt-checks-btn'), false);
    await page.evaluate(() => {
      const ds = ptree.copy_dataset(gtHistory.current(opts));
      const idx = ds.find(p => p.proband), fa = ds.find(p => p.name === idx.father);
      idx.yob = '1980'; fa.yob = '1975'; fa.display_name = 'Jean'; idx.display_name = 'Jean';
      opts.dataset = ds; ptree.rebuild(opts);
    });
    assert.strictEqual(await page.textContent('#pedigree_history .gt-checks-btn .gt-checks-n'), '2');
    await page.click('#pedigree_history .gt-checks-btn');
    const items = await page.$$eval('#gtChecksPanel li', l => l.map(x => x.getAttribute('data-kind')));
    assert.deepStrictEqual(items.sort(), ['dup', 'parent_young']);
    await page.click('#gtChecksPanel li[data-kind="parent_young"]');
    await page.waitForTimeout(500);
    assert.strictEqual(await page.isVisible('#gtChecksPanel'), false);
    assert.strictEqual(await page.inputValue('#id_display_name'), 'Jean');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('7. in English: the couple, the tests, the menu\'s pregnancy, the checks', async () => {
    const { ctx, page, errors } = await open(MCP, 'eng');
    await clickPerson(page, 'Père');
    assert.deepStrictEqual(await page.$$eval('#person_details .nm-couple .nm-chip span', e => e.map(x => x.textContent)), ['Divorced / separated', 'Consanguineous']);
    assert.ok((await page.$$eval('#id_analysis_new option', l => l.map(o => o.textContent))).includes('Cancer panel, Nancy'));
    assert.ok(await page.locator('#node_menu .nm-choice[data-type="ectopic"]').count() === 1);
    assert.strictEqual(await page.textContent('#node_menu .nm-choice[data-type="ectopic"]'), 'Ectopic');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
