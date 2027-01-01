// The cosegregation files (js/segregation.js): the names of the cancers, what is proposed for each person, the files of
// shinyseg and COOL, and the window. The families are invented.
//   node tests/tool-page/segregation.js [http://localhost:8000/GeneTree/tool.html]
// Without the url, only the tests without a browser.
const assert = require('assert');
const fs = require('fs');
const S = require('../../js/segregation.js');

const url = process.argv[2];
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.stack || String(e)).split('\n').slice(0, 7).join('\n     ')); }
}
const table = text => text.trim().split('\n').map(l => l.split('\t'));

(async () => {
  await test('1. a cancer has the name COOL gives it, in French and in English; what is not one has none; another one is said', () => {
    const codes = { cancer_sein: 'BrCa', cancer_sein2: 'BrCa', breast_cancer2: 'BrCa', 'cancer_pancréas': 'PanCa', cancer_ovaire: 'OvCa', prostate_cancer: 'ProCa', cancer_colon: 'Colon', cancer_estomac: 'Stomach',
      cancer_poumon: 'Lung', 'cancer_utérus': 'Uterus', cancer_rein: 'Kidney', cancer_foie: 'Liver', 'mélanome': 'CM', cancer_orl: 'BCP', head_cancer: 'BCP', polypes: null,
      'Cancer colorectal': 'CRC', "Cancer de l'endomètre": 'Corpus', "Cancer du col de l'utérus": 'Cervix', 'carcinome médullaire de la thyroïde': 'MTC', 'cancer papillaire de la thyroïde': 'Thyroid', 'ostéosarcome': 'Osteo',
      'lymphome non hodgkinien': 'NH.lym', 'Hodgkin lymphoma': 'Hodgkin', corticosurrénalome: 'Adrenal', 'cancer de la surrénale': 'Adrenal', 'cancer de la vessie': 'Bladder', 'rhabdomyosarcome': 'STS', 'glioblastome': 'Brain',
      'leucémie aiguë myéloïde': 'M.leuk', "maladie d'Alzheimer": null, 'adénome du sein': null, 'sarcoïdose': null, 'insuffisance rénale': null, 'tumeur bénigne du rein': null, 'hépatite': null,
      // not "gliome" in "paragangliome"; a tumour that may be a cancer: to be specified; a cancer on a polyp
      'paragangliome': 'other', 'phéochromocytome': 'other', 'gangliogliome': 'Brain', 'tumeur cérébrale': 'other', 'brain tumour': 'other', 'GIST': 'other', 'carcinome in situ': 'other', 'méningiome': null,
      'cancer du côlon sur polype': 'Colon', 'antécédent de cancer du sein': 'other', 'risque de cancer du sein': null, 'leucémie aiguë lymphoblastique': 'L.leuk',
      'cancer': 'other', 'cancer primitif inconnu': 'other', 'métastases hépatiques': 'other', 'neuroblastome': 'other' };
    Object.keys(codes).forEach(k => assert.strictEqual(S.code(k), codes[k], k));
  });

  await test('2. what is proposed: the first cancer; an age missing, a cancer not specified, a doubt are shown, never decided', () => {
    const of = (p, target, kept) => { const c = S.choices(p, target || 'cool', kept || {}), x = c.list[c.pick]; return [x.value, x.age, c.check.length]; };
    assert.deepStrictEqual(of({ age: '70', cancer_sein_diagnosis_age: '56, 48', cancer_ovaire_diagnosis_age: '60' }), ['BrCa', 48, 0]);
    assert.deepStrictEqual(of({ age: '70', cancer_sein_diagnosis_age: '', cancer_ovaire_diagnosis_age: '60' }), ['OvCa', 60, 1], 'the other one may be the first');
    assert.deepStrictEqual(of({ age: '70', cancer_sein_diagnosis_age: 'AU' }), ['BrCa', null, 1]);
    assert.deepStrictEqual(of({ age: '70' }), ['unaff', 70, 0]);
    assert.deepStrictEqual(of({ age: '' }), ['unknown', null, 0], 'nothing known: not "unaffected"');
    assert.deepStrictEqual(of({ age: '70', 'cancer primitif inconnu_diagnosis_age': '60' }), ['unknown', 70, 1]);
    assert.deepStrictEqual(of({ age: '70', 'cancer_sein (?)_diagnosis_age': '60' }), ['unknown', 70, 1]);
    assert.deepStrictEqual(of({ age: '70', "maladie d'Alzheimer_diagnosis_age": '60' }), ['unaff', 70, 0], 'not a cancer: COOL has nothing to read');
    assert.deepStrictEqual(of({ age: '70', 'tumeur cérébrale_diagnosis_age': '60' }), ['unknown', 70, 1], 'perhaps a cancer: not "unaffected"');
    assert.deepStrictEqual(of({ age: '30', 'rétinoblastome_diagnosis_age': '0', cancer_sein_diagnosis_age: '28' }), ['Eye', 0, 0], 'before the first birthday: an age, and the first one');
    // shinyseg: the diseases ticked only
    const p = { age: '70', cancer_poumon_diagnosis_age: '50', "maladie d'Alzheimer_diagnosis_age": '60' };
    assert.deepStrictEqual(of(p, 'shinyseg', {}), ['unaff', 70, 0]);
    assert.deepStrictEqual(of(p, 'shinyseg', { maladie_d_alzheimer: true }), ['maladie_d_alzheimer', 60, 0]);
  });

  await test('3. the two files: their columns, their codes, a value missing', () => {
    const rows = [{ no: '1', father: '2', mother: '3', sex: 'F', value: 'BrCa', age: 44, geno: 'het', first: true, yob: '1980' }, { no: '2', father: 0, mother: 0, sex: 'M', value: 'unknown', age: null, geno: '' },
      { no: '3', father: 0, mother: 0, sex: 'F', value: 'unaff', age: 103, geno: 'neg' }];
    assert.deepStrictEqual(table(S.write('cool', rows)), [['PedID', 'IndID', 'Father', 'Mother', 'Sex', 'Aff', 'Age', 'Geno', 'FPTP', 'YOB'],
      ['ped1', '1', '2', '3', 'F', 'BrCa', '44', 'het', '1', '1980'], ['ped1', '2', '0', '0', 'M', 'UnknAff', '0', '0', '0', '.'], ['ped1', '3', '0', '0', 'F', 'Unaff', '103', 'neg', '0', '.']]);
    assert.deepStrictEqual(table(S.write('shinyseg', rows)), [['id', 'fid', 'mid', 'sex', 'phenotype', 'carrier', 'proband', 'age'],
      ['1', '2', '3', '2', 'BrCa', 'het', '1', '44'], ['2', '0', '0', '1', '.', '.', '0', '.'], ['3', '0', '0', '2', 'nonaff', 'neg', '0', '100']]);
    const baby = [Object.assign({}, rows[0], { value: 'Eye', age: 0 })];
    assert.deepStrictEqual([table(S.write('cool', baby))[1][6], table(S.write('shinyseg', baby))[1][7]], ['1', '1'], '0 would be read as an age not known');
    rows[0].twin = 1;
    assert.deepStrictEqual(table(S.write('cool', rows)).map(r => r[10]), ['Twin', '1', '0', '0']);
  });

  await test('3b. the parents come before their children, whatever the order of the table: shinyseg reads the positions', () => {
    const p = (name, father, mother, more) => Object.assign({ name, father, mother }, more);
    const order = S.parentsFirst([p('9', '7', '8'), p('12', '9', '10'), p('10', '4', '5', { noparents: true }), p('7', '1', '2'), p('8'), p('1'), p('2')]).map(x => x.name);
    assert.deepStrictEqual(order, ['1', '2', '7', '8', '9', '10', '12']);
  });

  if (!url) { console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }

  const { chromium, openTool } = require('./harness');
  const browser = await chromium.launch();
  const person = (id, name, sex, f, m, age, more) => Object.assign({ FamID: '1', Name: name, IndivID: id, FathID: f, MothID: m, Sex: sex, Affected: '1', Deceased: '0', Age: age, Yob: '', Option: '', Disease1: '', Age1: '', Disease2: '', Age2: '', Disease3: '', Age3: '', comment: '' }, more);
  const V = 'c.7G>A', G = 'palb2_gene_test';
  const rows = () => [
    person('1', 'Zoé', 'F', '2', '3', '50', { Disease1: 'cancer_sein', Age1: '41', [G]: { type: 'S', result: 'V', variant: V, acmg: 3 }, proband: true }),
    person('2', 'Hugues', 'M', '0', '0', ''),
    person('3', 'Odile', 'F', '0', '0', '74', { Disease1: 'cancer_ovaire', [G]: { type: 'T', result: 'V', variant: V, acmg: 3 } }),
    person('4', 'Irène', 'F', '2', '3', '47', { [G]: { type: 'T', result: 'N', variant: V, acmg: 3 } }),
    person('5', 'Ursule', 'F', '2', '3', '55', { Disease1: "maladie d'Alzheimer", Age1: '52' }),
    person('6', 'Basile', '', '2', '3', '40', { Disease1: 'cancer_colon', Age1: '39' })
  ];
  async function open(change, lang) {
    const t = await openTool(browser, url, lang), data = rows();
    if (change) change(data);
    await t.page.evaluate(d => { hot.loadData(rowsInPageLanguage(d)); tableTreeSync.toTree(); }, data);
    await t.page.waitForTimeout(700);
    return t;
  }
  const box = '.ui-dialog:has(#segregationDialog) ';
  async function save(page) {
    const [d] = await Promise.all([page.waitForEvent('download'), page.click(box + '.gt-tb-primary')]);
    return { name: d.suggestedFilename(), text: fs.readFileSync(await d.path(), 'utf8') };
  }

  await test('4. the window, from the menu: nothing is saved before the diseases are ticked; corrected by hand; no name in the file', async () => {
    const { ctx, page, errors, alerts } = await open();
    await page.evaluate(() => $('#exportSegregation').click()); await page.waitForSelector('#segregationDialog');
    assert.match(await page.evaluate(() => $('#segFirst option:selected').text()), /Zoé/, 'the one whose whole gene was read');
    assert.match(await page.textContent('#segLeft'), /Basile/, 'unknown sex');
    await page.click(box + '.gt-tb-primary');
    assert.match(await page.textContent('#segregationDialog .nm-warn'), /au moins une maladie/);
    await page.check('#segKept input[value="OvCa"]'); await page.click(box + '.gt-tb-primary');
    assert.match(await page.textContent('#segregationDialog .nm-warn'), /première personne testée positive est atteinte/);
    await page.check('#segKept input[value="BrCa"]');
    assert.match(await page.textContent('#segregationDialog tr[data-no="2"]'), /âge au diagnostic à saisir/);
    await page.fill('#segregationDialog tr[data-no="2"] input', '150'); await page.click(box + '.gt-tb-primary');
    assert.match(await page.textContent('#segregationDialog .nm-warn'), /n° 2/);
    await page.fill('#segregationDialog tr[data-no="2"] input', '66');
    await page.selectOption('#segregationDialog tr[data-no="5"] select', { label: 'Statut inconnu' });
    const f = await save(page);
    assert.match(f.name, /^segregation_PALB2_shinyseg_[\d-]+\.ped$/);
    assert.deepStrictEqual(table(f.text).slice(1), [['1', '0', '0', '1', '.', '.', '0', '.'], ['2', '0', '0', '2', 'OvCa', 'het', '0', '66'], ['3', '1', '2', '2', 'BrCa', 'het', '1', '41'],
      ['4', '1', '2', '2', 'nonaff', 'neg', '0', '47'], ['5', '1', '2', '2', '.', '.', '0', '55']], 'the parents first, 1 to n');
    await page.selectOption('#segTarget', 'cool');
    assert.ok(!await page.isVisible('#segKept'));
    const c = await save(page);
    assert.match(c.name, /^segregation_PALB2_cool_[\d-]+\.txt$/);
    assert.deepStrictEqual(table(c.text).map(r => r[5]), ['Aff', 'UnknAff', 'OvCa', 'BrCa', 'Unaff', 'Unaff'], 'Alzheimer is not a cancer');
    assert.doesNotMatch(f.text + c.text, /Zoé|Hugues|Odile|Irène|Ursule/);
    await page.click(box + '.gt-tb-btn:not(.gt-tb-primary)');
    assert.strictEqual(await page.locator('#segregationDialog').count(), 0);
    assert.deepStrictEqual([errors, alerts], [[], []]);
    assert.strictEqual(await page.evaluate(() => hot.getSourceData()[2].Age1 || ''), '', 'the family is not changed');
    await ctx.close();
  });

  await test('5. from the list of the tests, in English: the variant chosen; names hidden; an Id. that is a name becomes a number', async () => {
    const { ctx, page, errors } = await open(d => {
      const id = { 1: 'Zoe', 2: 'Hugo', 3: 'Odile', 4: 'Irene', 5: 'Ursula', 6: 'Basil' };
      d.forEach(r => { ['IndivID', 'FathID', 'MothID'].forEach(k => { r[k] = id[r[k]] || r[k]; }); });
      d[0].brca2_gene_test = { type: 'S', result: 'V', variant: 'c.9A>G', acmg: 3 };
    }, 'eng');
    await page.click('.gt-tests-btn');
    await page.locator('#gtTestsPanel .gt-tests-variant', { hasText: 'PALB2' }).locator('.gt-tests-seg').click(); await page.waitForSelector('#segregationDialog');
    assert.match(await page.evaluate(() => $('#segVariant option:selected').text()), /^PALB2 c\.7G>A$/);
    assert.doesNotMatch(await page.textContent(box), /undefined|\{\w\}|Prépare|Statut/);
    await page.selectOption('#segTarget', 'cool');
    const f = await save(page);
    assert.doesNotMatch(f.text, /Zoe|Hugo|Odile|Irene|Ursula/);
    assert.deepStrictEqual(table(f.text).slice(1).map(r => r.slice(1, 4).join()), ['1,0,0', '2,0,0', '3,1,2', '4,1,2', '5,1,2']);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('6. no variant in the family: said, no window', async () => {
    const { ctx, page, alerts } = await open(d => d.forEach(r => { delete r[G]; }));
    await page.evaluate(() => $('#exportSegregation').click());
    assert.match(alerts.join(), /Aucune variation présente/);
    assert.strictEqual(await page.locator('#segregationDialog').count(), 0);
    await ctx.close();
  });

  await test('7. on a phone: no wider than the screen', async () => {
    const { ctx, page } = await open();
    await page.setViewportSize({ width: 390, height: 800 });
    await page.evaluate(() => $('#exportSegregation').click()); await page.waitForSelector('#segregationDialog');
    const wide = await page.evaluate(() => { const r = document.querySelector('.ui-dialog:has(#segregationDialog)').getBoundingClientRect(); return [r.left >= 0, r.right <= 390, document.querySelector('#segregationDialog').scrollWidth <= document.querySelector('#segregationDialog').clientWidth + 1]; });
    assert.deepStrictEqual(wide, [true, true, true]);
    await ctx.close();
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
