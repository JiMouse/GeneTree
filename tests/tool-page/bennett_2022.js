// Symbols and lines of Bennett 2022 (figures 1 and 3): twins whose zygosity is not known, infertility, several people in one symbol. Drawing, table, record of the person, files.
//   node tests/tool-page/bennett_2022.js http://localhost:8000/GeneTree/tool.html
const assert = require('assert');
const { chromium, openTool } = require('./harness');

const url = process.argv[2] || 'http://localhost:8000/GeneTree/tool.html';
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 14).join('\n     ')); }
}

// an invented family in the table: [Id., name, sex, father, mother, more]
async function family(page, rows) {
  await page.evaluate((rows) => {
    const base = JSON.parse(JSON.stringify(hot.getSourceData()))[1];
    hot.loadData(rows.map(r => Object.assign({}, base, { IndivID: String(r[0]), Name: r[1], Sex: r[2], FathID: String(r[3] || 0), MothID: String(r[4] || 0), Age: '', Yob: '', Option: '' }, r[5] || {})));
    tableTreeSync.toTree();
  }, rows);
  await page.waitForTimeout(900);
}
const CLOSE = [[1, 'Index', 'F', 2, 3, { proband: true, Age: '40', Yob: '1986' }], [2, 'Père', 'M'], [3, 'Mère', 'F']];
async function clickPerson(page, name) {
  const b = await page.evaluate(n => {
    const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data && g.__data__.data.display_name === n);
    g.scrollIntoView({ block: 'center' });
    const r = g.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 12 };
  }, name);
  await page.mouse.click(b.x, b.y);
  await page.waitForSelector('#person_details');
}
const row = (page, name) => page.evaluate(n => { tableTreeSync.toTable(); return hot.getSourceData().find(r => r.Name === n); }, name);
const dataset = (page) => page.evaluate(() => JSON.parse(JSON.stringify(gtHistory.current(opts))));
const story = (page) => page.evaluate(() => { $('#loadStory').click(); return document.getElementById('story').innerText; });

(async () => {
  const browser = await chromium.launch();

  await test('1. twins, zygosity unknown: "?" between the two lines, no bar; the table, the history, CanRisk', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await family(page, CLOSE.concat([[4, 'Rose', 'F', 2, 3, { Option: 'Jum?' }], [5, 'Lise', 'F', 2, 3, { Option: 'Jum?' }], [6, 'Marc', 'M', 2, 3]]));
    const q = await page.evaluate(() => [...document.querySelectorAll('#pedigree text.twin-unknown')].map(t => {
      const at = n => [...document.querySelectorAll('#pedigree .diagram > g')].map(g => g.__data__).find(d => d && d.data && d.data.display_name === n);
      return [t.textContent, +t.getAttribute('x') === (at('Rose').x + at('Lise').x) / 2, +t.getAttribute('y') < at('Rose').y];
    }));
    assert.deepStrictEqual(q, [['?', true, true]]);
    assert.strictEqual((await row(page, 'Rose')).Option, 'Jum?');
    const text = await story(page);
    assert.match(text, /jumelle/);
    assert.ok(!/zygote/.test(text), text);
    const mz = await page.evaluate(() => { const p = canriskMembers(gtHistory.current(opts)).people; return canriskTwins(p); });
    assert.deepStrictEqual(mz, {}, 'not written as identical twins');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('2. twins, zygosity unknown: from the menu and the record; refused for a brother and a sister', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, CLOSE.concat([[4, 'Rose', 'F', 2, 3], [6, 'Marc', 'M', 2, 3]]));
    await clickPerson(page, 'Index');
    const list = n => page.locator('.nm-twin', { hasText: n }).locator('select');
    await list('Marc').selectOption('utwin');
    assert.match(await page.textContent('#id_twin_warn'), /dizygotes/);
    await list('Rose').selectOption('utwin');
    await page.waitForTimeout(400);
    let ds = await dataset(page);
    assert.deepStrictEqual(ds.filter(p => p.utwin).map(p => p.display_name).sort(), ['Index', 'Rose']);
    await list('Rose').selectOption('mztwin');        // the answer known later
    await page.waitForTimeout(400);
    ds = await dataset(page);
    assert.deepStrictEqual([ds.filter(p => p.utwin).length, ds.filter(p => p.mztwin).length], [0, 2]);
    await clickPerson(page, 'Marc');
    await page.locator('#node_menu button', { hasText: 'Ajouter un jumeau' }).click();
    await page.locator('#node_menu button', { hasText: 'Jumeau (?)' }).click();
    await page.waitForTimeout(500);
    ds = await dataset(page);
    assert.deepStrictEqual(ds.filter(p => p.utwin).map(p => p.sex), ['M', 'M']);
    await ctx.close();
  });

  await test('3. twins, zygosity unknown: kept by the GenoTree file', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, CLOSE.concat([[4, 'Rose', 'F', 2, 3, { Option: 'Jum?' }], [5, 'Lise', 'F', 2, 3, { Option: 'Jum?' }]]));
    const back = await page.evaluate(() => {
      const file = gtGenoTree.toDataset(JSON.parse(JSON.stringify(gtHistory.current(opts))), genoTreeEnv());
      return FormatToTable(gtGenoTree.fromDataset(JSON.parse(JSON.stringify(file)), genoTreeEnv())).filter(r => r.Option === 'Jum?').map(r => r.Name);
    });
    assert.deepStrictEqual(back, ['Rose', 'Lise']);
    await ctx.close();
  });

  const COUPLES = CLOSE.concat([[4, 'Rose', 'F', 2, 3], [5, 'Conjoint', 'M'], [6, 'Infertilité', 'U', 5, 4, { Option: 'Infertilité', comment: 'azoospermie' }],
    [7, 'Marc', 'M', 2, 3], [8, 'Conjointe', 'F'], [9, 'Sans enfant', 'U', 7, 8, { Option: 'SansEnfant', comment: 'vasectomie' }]]);
  // the bars (horizontal strokes) and the reason of each couple with no children
  const bars = (page) => page.evaluate(() => [...document.querySelectorAll('#pedigree path.link')].filter(p => p.__data__.target.data.no_children).map(p => {
    const id = p.__data__.target.data.name, why = [...document.querySelectorAll('#pedigree text.nochild-reason')].find(t => t.__data__.reason_of === id);
    return [(p.getAttribute('d').match(/M[^ML]+L/g) || []).length, why ? why.textContent : ''];
  }));

  await test('4. infertility: two bars, one for a couple with no children, the reason under them; not a person', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await family(page, COUPLES);
    assert.deepStrictEqual((await bars(page)).sort(), [[1, 'vasectomie'], [2, 'azoospermie']]);
    assert.strictEqual((await row(page, 'Infertilité')).Option, 'Infertilité');
    assert.strictEqual((await row(page, 'Infertilité')).comment, 'azoospermie');
    const text = await story(page);
    assert.match(text, /une sœur \(infertilité du couple : azoospermie\)/);
    assert.ok(!/vasectomie/.test(text), text);
    assert.deepStrictEqual(await page.evaluate(() => canriskMembers(gtHistory.current(opts)).people.map(p => p.display_name)), ['Index', 'Père', 'Mère', 'Rose', 'Marc']);
    await page.click('#comments_toggle');        // the comments hidden: the reasons too
    await page.waitForTimeout(400);
    assert.deepStrictEqual((await bars(page)).map(b => b[1]), ['', '']);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('5. infertility: from the record of a partner, one Undo step each; gone with the first child; said of the index case', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, CLOSE.concat([[5, 'Conjoint', 'M'], [6, 'Sans enfant', 'U', 5, 1, { Option: 'SansEnfant' }]]));
    await clickPerson(page, 'Index');
    await page.click('label.nm-chip:has(.nm-infertility)');
    await page.waitForTimeout(400);
    await page.fill('.nm-nochild-why', 'endométriose');
    await page.press('.nm-nochild-why', 'Tab');
    await page.waitForTimeout(400);
    assert.deepStrictEqual(await bars(page), [[2, 'endométriose']]);
    assert.match(await story(page), /Elle n'a pas d'enfant \(infertilité du couple : endométriose\)\./);
    await page.evaluate(() => $('#pedigree_history .fa-undo').first().click());
    await page.waitForTimeout(400);
    assert.deepStrictEqual(await bars(page), [[2, '']]);
    await clickPerson(page, 'Index');
    await page.locator('#node_menu button', { hasText: 'Fils' }).first().click();
    await page.waitForTimeout(500);
    assert.deepStrictEqual(await bars(page), []);
    assert.ok(!(await dataset(page)).some(p => p.no_children));
    await clickPerson(page, 'Père');
    await clickPerson(page, 'Index');
    await page.waitForTimeout(300);
    assert.strictEqual(await page.locator('.nm-infertility').count(), 0);
    await ctx.close();
  });

  await test('6. infertility: the GenoTree file (its mark on both partners, read back), the English page, a person without the couple', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, COUPLES);
    const r = await page.evaluate(() => {
      const file = gtGenoTree.toDataset(JSON.parse(JSON.stringify(gtHistory.current(opts))), genoTreeEnv());
      const ours = FormatToTable(gtGenoTree.fromDataset(JSON.parse(JSON.stringify(file)), genoTreeEnv()));
      const theirs = JSON.parse(JSON.stringify(file)); theirs.individuals = theirs.individuals.filter(p => !p.no_children);
      const marks = theirs.individuals.filter(p => p.infertility).map(p => p.display_name), choice = theirs.individuals.filter(p => p.no_children_by_choice).map(p => p.display_name);
      theirs.individuals = theirs.individuals.filter(p => !p.no_children_by_choice);
      return { marks, choice, ours: ours.map(o => [o.Option, o.comment || '']).filter(o => /^(Inf|Sans)/.test(o[0])), theirs: FormatToTable(gtGenoTree.fromDataset(theirs, genoTreeEnv())).map(o => o.Option).filter(Boolean) };
    });
    assert.deepStrictEqual(r, { marks: ['Rose', 'Conjoint'], choice: ['Marc', 'Conjointe'], ours: [['Infertilité', 'azoospermie'], ['SansEnfant', 'vasectomie']], theirs: ['Infertilité'] });
    await ctx.close();
    const eng = await openTool(browser, url, 'eng');
    await family(eng.page, COUPLES);              // a French file on the English page
    assert.deepStrictEqual((await bars(eng.page)).sort(), [[1, 'vasectomie'], [2, 'azoospermie']]);
    assert.match(await story(eng.page), /infertility of the couple: azoospermie/);
    await eng.ctx.close();
  });

  const GROUPS = [[1, 'Index', 'F', 2, 3, { proband: true, Age: '40', Yob: '1986' }], [2, 'Père', 'M', 20, 21], [3, 'Mère', 'F'],
    [4, 'Frère', 'M', 2, 3, { count: '3' }], [5, 'Sœur', 'F', 2, 3, { count: '2', Age: '45', Yob: '1981', Disease1: 'cancer_sein', Age1: '40' }],
    [20, 'GPP', 'M'], [21, 'GMP', 'F'], [22, 'Oncle', 'M', 20, 21, { count: 'n' }]];
  const counts = (page) => page.evaluate(() => [...document.querySelectorAll('#pedigree text.group-count')].map(t => t.textContent).sort());

  await test('7. several people in one symbol: the number, "n"; numbered II-3–5; the clinical history counts them', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await family(page, GROUPS);
    assert.deepStrictEqual(await counts(page), ['2', '3', 'n']);
    assert.strictEqual((await row(page, 'Frère')).count, '3');
    const text = await story(page);
    assert.match(text, /fratrie de six enfants : deux sœurs nées en 1981 \(45 ans\) ayant présenté un cancer du sein[^,]*, à 40 ans, trois frères\./);
    assert.match(text, /Il est issu d'une fratrie d'au moins trois enfants : plusieurs frères\./);
    const n = await page.evaluate(() => { opts.name_mode = 'number'; opts.screen_names = false; ptree.rebuild(opts); return [...document.querySelectorAll('#pedigree .ped_label')].map(t => t.textContent).filter(t => /^III-/.test(t)); });
    assert.deepStrictEqual(n.sort(), ['III-1', 'III-2–4', 'III-5–6']);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('8. several people in one symbol: one line each in CanRisk, GEDCOM, PED and FHIR; "n" one line, told', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, GROUPS);
    const r = await page.evaluate(() => {
      const ds = gtHistory.current(opts), lines = get_non_anon_pedigree(ds, '').split('\n').filter(l => !/^##/.test(l)).map(l => l.split('\t'));
      const rows = family.expandGroups(JSON.parse(JSON.stringify(hot.getSourceData())));
      return {
        ids: lines.map(l => l[3]), names: lines.map(l => l[1]), sisters: lines.filter(l => l[11] === '40').map(l => [l[4], l[5], l[6], l[9], l[10]]),
        rows: rows.length, left: rows.some(x => 'count' in x), fhir: gtFhir.toBundle(rows, fhirEnv()).entry.filter(e => e.resource.resourceType === 'FamilyMemberHistory').length,
        table: hot.getSourceData().length
      };
    });
    assert.strictEqual(r.ids.length, 11);              // 8 rows: + 2 brothers, + 1 sister; "n" once
    assert.strictEqual(new Set(r.ids).size, 11);
    assert.deepStrictEqual(r.sisters, [['2', '3', 'F', '45', '1981'], ['2', '3', 'F', '45', '1981']]);
    assert.deepStrictEqual([r.rows, r.left, r.fhir, r.table], [11, false, 11, 8]);
    const told = await page.evaluate(() => { const said = []; const was = window.alert; window.alert = t => said.push(t); tellAfterSaving(gtHistory.current(opts)); window.alert = was; return said.join(); });
    assert.match(told, /une seule est écrite dans le fichier :\s+- Oncle/);
    await ctx.close();
  });

  await test('9. several people in one symbol: from the record; separated from the menu; refused for a parent; one Undo step', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, CLOSE.concat([[4, 'Marc', 'M', 2, 3]]));
    await clickPerson(page, 'Père');
    assert.strictEqual(await page.locator('#id_count').count(), 0, 'a father is one person');
    await clickPerson(page, 'Index');
    assert.strictEqual(await page.locator('#id_count').count(), 0, 'the index case is one person');
    await clickPerson(page, 'Marc');
    await page.fill('#id_count', 'x'); await page.press('#id_count', 'Tab');
    assert.ok(await page.isVisible('#id_count_warn'));
    await page.fill('#id_count', '3'); await page.press('#id_count', 'Tab');
    await page.waitForTimeout(400);
    assert.deepStrictEqual(await counts(page), ['3']);
    await clickPerson(page, 'Père'); await clickPerson(page, 'Marc');
    assert.strictEqual(await page.inputValue('#id_count'), '3');
    assert.strictEqual(await page.locator('#node_menu .nm-nochild').count(), 0, 'no partner for three people');
    await page.click('#node_menu .nm-group-split');
    await page.waitForTimeout(500);
    assert.deepStrictEqual(await counts(page), []);
    let ds = await dataset(page);
    assert.strictEqual(ds.filter(p => p.father === '2' && p.sex === 'M').length, 3);
    assert.strictEqual(new Set(ds.map(p => p.display_name)).size, ds.length, 'each with a name');
    await page.evaluate(() => $('#pedigree_history .fa-undo').first().click());
    await page.waitForTimeout(400);
    assert.deepStrictEqual(await counts(page), ['3']);
    // a child given to them in the table: said in the checks
    const kinds = await page.evaluate(() => gtChecks.run([{ name: '1', sex: 'F', proband: true, father: '2', mother: '3' }, { name: '2', sex: 'M', count: '2', top_level: true }, { name: '3', sex: 'F', top_level: true }]).map(c => c.kind));
    assert.deepStrictEqual(kinds, ['group']);
    await ctx.close();
  });

  await test('10. several people in one symbol: kept by the GenoTree file; the English page', async () => {
    const { ctx, page } = await openTool(browser, url, 'eng');
    await family(page, GROUPS);
    const back = await page.evaluate(() => {
      const file = gtGenoTree.toDataset(JSON.parse(JSON.stringify(gtHistory.current(opts))), genoTreeEnv());
      return FormatToTable(gtGenoTree.fromDataset(JSON.parse(JSON.stringify(file)), genoTreeEnv())).map(r => r.count).filter(Boolean).map(String);
    });
    assert.deepStrictEqual(back, ['3', '2', 'n']);
    const text = await story(page);
    assert.match(text, /one of six children: two sisters born in 1981 \(45 years old\) with a history of[^.]*, three brothers\./);
    assert.match(text, /one of at least three children: several brothers\./);
    await ctx.close();
  });

  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
