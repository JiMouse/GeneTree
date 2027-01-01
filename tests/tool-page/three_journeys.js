// Three people use GeneTree from end to end (audit of 2027-01-01): a secretary, a patient on a phone, a geneticist outside cancer.
// Each test is a mistake found on the way, and stays corrected.
//   node tests/tool-page/three_journeys.js http://localhost:8000/GeneTree/tool.html
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium, openTool } = require('./harness');

const url = process.argv[2] || 'http://localhost:8000/GeneTree/tool.html';
const only = process.argv[3] ? new RegExp('^(?:' + process.argv[3] + ')\\.') : null;
let pass = 0, fail = 0, browser;
async function test(name, fn) {
  if (only && !only.test(name)) return;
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
  await page.waitForTimeout(700);
}
async function clickPerson(page, name) {
  const b = await page.evaluate(n => {
    const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data && g.__data__.data.display_name === n);
    g.scrollIntoView({ block: 'center' });
    const r = g.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 12 };
  }, name);
  await page.mouse.click(b.x, b.y);
  await page.waitForSelector('#person_details');
}
const menu = (page, text) => page.locator('#node_menu button', { hasText: text }).first().click();
const rows = (page) => page.evaluate(() => { tableTreeSync.toTable(); return JSON.parse(JSON.stringify(hot.getSourceData())); });
const story = (page) => page.evaluate(() => { $('#loadStory').click(); return document.getElementById('story').innerText; });
async function hpoMode(page) { await page.evaluate(() => { if (!document.getElementById('myCheckHPO').checked) document.getElementById('myCheckHPO').click(); }); }
async function exported(page, id) {
  const [d] = await Promise.all([page.waitForEvent('download'), page.evaluate(i => document.getElementById(i).click(), id)]);
  return fs.readFileSync(await d.path(), 'utf8');
}
// a file opened in the tool, as a user does
async function open(page, name, content) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gt-')), name);
  fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
  await page.setInputFiles('#submitLoad', file);
  await page.waitForTimeout(900);
}
const freeText = async (page, text) => { await page.fill('#freeText', text); await page.click('#freeTextAnalyse'); return page.innerText('#freeTextResult'); };
const pedLines = (text) => text.trim().split(/\r?\n/).map(l => l.split('\t'));
const CLOSE = [[1, 'Index', 'F', 2, 3, { proband: true, Age: '40', Yob: '1986' }], [2, 'Père', 'M'], [3, 'Mère', 'F']];

(async () => {
  browser = await chromium.launch();

  // ---------- files and identity ----------
  await test('1. someone added on the drawing has the family number: PED, Phenopacket, the table', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await clickPerson(page, 'Index');
    await menu(page, 'Frère');
    await page.waitForTimeout(400);
    const ped = pedLines(await exported(page, 'savePed'));
    assert.deepStrictEqual(ped.map(l => l.length), [6, 6, 6, 6]);
    assert.deepStrictEqual([...new Set(ped.map(l => l[0]))], ['1']);
    await hpoMode(page);
    const persons = JSON.parse(await exported(page, 'exportPhenopacket')).pedigree.persons;
    assert.deepStrictEqual([...new Set(persons.map(p => p.familyId))], ['1']);
    assert.ok((await rows(page)).every(r => r.FamID === '1'));
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('2. a file saved before, with people without a family number: its PED is complete', async () => {
    const { ctx, page } = await openTool(browser, url);
    await open(page, 'old.json', [{ FamID: 'F7', Name: 'Index', IndivID: '1', FathID: '2', MothID: '3', Sex: 'F', proband: true }, { Name: 'Père', IndivID: '2', FathID: '0', MothID: '0', Sex: 'M' }, { Name: 'Mère', IndivID: '3', Sex: 'F' }]);
    assert.deepStrictEqual(pedLines(await exported(page, 'savePed')), [['F7', '1', '2', '3', '2', '0'], ['F7', '2', '0', '0', '1', '0'], ['F7', '3', '0', '0', '2', '0']]);
    await ctx.close();
  });

  await test('3. PED: unknown without an answer, unaffected once it is said, an adopted child without the adoptive parents', async () => {
    const { ctx, page, alerts } = await openTool(browser, url);
    await family(page, CLOSE.concat([[4, 'Rose', 'F', 2, 3, { Option: 'Adopté' }], [5, 'Marc', 'M', 2, 3, { Disease1: 'épilepsie' }]]));
    await clickPerson(page, 'Père');
    await page.click('label:has(#id_no_disease)');
    await clickPerson(page, 'Mère');
    await page.click('label:has(#id_normal_workup)');
    await page.fill('#id_normal_workup_age', '45');
    await page.press('#id_normal_workup_age', 'Tab');
    await page.waitForTimeout(300);
    const ped = pedLines(await exported(page, 'savePed')), of = id => ped.find(l => l[1] === id).slice(2);
    assert.deepStrictEqual([of('1')[3], of('2')[3], of('3')[3], of('5')[3]], ['0', '1', '1', '2']);
    assert.deepStrictEqual(of('4'), ['0', '0', '2', '0']);
    assert.ok(alerts.some(a => /adoptées.*Rose/s.test(a)), 'said after saving');
    const persons = JSON.parse(await exported(page, 'exportPhenopacket')).pedigree.persons, who = id => persons.find(p => p.individualId === id);
    assert.deepStrictEqual([who('1').affectedStatus, who('2').affectedStatus, who('4').paternalId], ['MISSING', 'UNAFFECTED', '0']);
    const ged = await exported(page, 'exportGEDCOM');
    assert.strictEqual((ged.match(/2 PEDI adopted/g) || []).length, 1);
    await open(page, 'back.ged', ged);
    assert.strictEqual((await rows(page)).find(r => r.Name === 'Rose').Option, 'Adopté');
    await ctx.close();
  });

  await test('4. a year of diagnosis without a year of birth is not an age: FHIR, Phenopacket, pedigree-mcp, the checks; read back', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, CLOSE.slice(0, 2).concat([[3, 'Mère', 'F', 0, 0, { Deceased: '1', Age: '58', Disease1: 'cancer_ovaire', Age1: '2012' }]]));
    const fhir = await exported(page, 'exportFHIR'), packet = await exported(page, 'exportPhenopacket'), mcp = await exported(page, 'exportGenoTree');
    assert.ok(!/"value":\s*2012/.test(fhir) && /"onsetPeriod":\s*{\s*"start":\s*"2012"/.test(fhir));
    assert.ok(!/P2012Y/.test(packet) && /"interval":\s*{\s*"start":\s*"2012-01-01T00:00:00Z"/.test(packet));
    assert.ok(!/"age":\s*2012/.test(mcp) && /"year":\s*2012/.test(mcp));
    assert.ok(!(await page.evaluate(() => $('#gtChecksPanel').text())).includes('2012'));
    for (const [name, file] of [['a.json', fhir], ['b.json', mcp]]) {
      await open(page, name, file);
      assert.strictEqual((await rows(page)).find(r => r.Name === 'Mère').Age1, '2012', name);
    }
    await ctx.close();
  });

  await test('5. a letter already added is emptied with the family; one not added yet is kept', async () => {
    const { ctx, page } = await openTool(browser, url);
    await freeText(page, 'Sa mère : cancer du sein à 50 ans.');
    await page.click('#freeTextApply');
    const other = [{ FamID: '1', Name: 'ROUX Tom', civil_name: 'ROUX Tom', dbirth: '15/09/2019', IndivID: '1', FathID: '2', MothID: '3', Sex: 'M', proband: true }, { FamID: '1', Name: 'Père', IndivID: '2', FathID: '0', MothID: '0', Sex: 'M' }, { FamID: '1', Name: 'Mère', IndivID: '3', FathID: '0', MothID: '0', Sex: 'F' }];
    await open(page, 'tom.json', other);
    assert.strictEqual(await page.inputValue('#freeText'), '');
    await page.fill('#freeText', 'Son père a une épilepsie.');
    await open(page, 'tom.json', other);
    assert.strictEqual(await page.inputValue('#freeText'), 'Son père a une épilepsie.');
    await ctx.close();
  });

  await test('6. the letter of someone else: said, and nothing added before the answer', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, [[1, 'ROUX Tom', 'M', 2, 3, { proband: true, civil_name: 'ROUX Tom', dbirth: '15/09/2019', Yob: '2019', Age: '7' }]].concat(CLOSE.slice(1)));
    for (const same of ['ROUX Tom, né le 15/09/2019. Sa mère a un diabète.', 'Monsieur ROUX Tom. Sa mère a un diabète.', 'Sa mère a un diabète.'])
      assert.ok(!/autre personne/.test(await freeText(page, same)), same);
    const said = await freeText(page, 'Madame MARTIN Élodie, née le 14/03/1979. Sa mère : cancer du sein à 50 ans.');
    assert.match(said, /autre personne[\s\S]*MARTIN Élodie, 14\/03\/1979[\s\S]*ROUX Tom, 15\/09\/2019/);
    await page.click('#freeTextApply');
    let r = await rows(page);
    assert.deepStrictEqual([r[0].Sex, r[2].Disease1 || ''], ['M', '']);
    await page.check('#freeTextSamePerson');
    await page.click('#freeTextApply');
    r = await rows(page);
    assert.strictEqual(r[2].Disease1, 'cancer_sein');
    await ctx.close();
  });

  await test('7. "en bonne santé" in a letter is kept: no known disease, no cancer; not for someone who has a disease', async () => {
    const { ctx, page } = await openTool(browser, url);
    const said = await freeText(page, 'Son père, 75 ans, est en bonne santé. Sa mère est indemne de tout cancer. Il a un frère épileptique.');
    assert.match(said, /Pas de maladie connue : Père\n?[\s\S]*Pas de cancer : Mère/);
    await page.click('#freeTextApply');
    const r = await rows(page), of = n => r.find(x => x.Name === n);
    assert.deepStrictEqual([of('Père').no_disease, of('Mère').no_cancer, of('Frère').no_disease], [true, true, undefined]);
    await ctx.close();
  });

  await test('8. explored with a normal result: under the symbol, in the FHIR file, emptied when unticked', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, CLOSE);
    await clickPerson(page, 'Père');
    await page.click('label:has(#id_normal_workup)');
    await page.fill('#id_normal_workup_age', '45');
    await page.fill('#id_normal_workup_type', 'cardiologique');
    await page.press('#id_normal_workup_type', 'Tab');
    await page.waitForTimeout(300);
    assert.match(await page.evaluate(() => [...document.querySelectorAll('#pedigree text')].map(t => t.textContent).join('|')), /bilan normal à 45 ans/);
    const fhir = await exported(page, 'exportFHIR');
    await open(page, 'f.json', fhir);
    const back = (await rows(page)).find(r => r.Name === 'Père');
    assert.deepStrictEqual([back.normal_workup, back.normal_workup_age, back.normal_workup_type], [true, '45', 'cardiologique']);
    await clickPerson(page, 'Père');
    await page.click('label:has(#id_normal_workup)');
    await page.waitForTimeout(300);
    const now = (await rows(page)).find(r => r.Name === 'Père');
    assert.deepStrictEqual([now.normal_workup, now.normal_workup_age, now.normal_workup_type], [undefined, undefined, undefined]);
    await ctx.close();
  });

  // ---------- drawing and print ----------
  const COUSINS = [[1, 'Léo', 'M', 2, 3, { proband: true, Age: '6', Yob: '2020', Disease1: 'Retard de développement global', Disease2: 'Microcéphalie', Disease3: 'Hypotonie',
    phenotype: { diseases: [], hpo: [['HP:0001263', 'Retard de développement global', 1], ['HP:0000252', 'Microcéphalie', 1], ['HP:0001252', 'Hypotonie', 1], ['HP:0001250', 'Épilepsie', 0], ['HP:0000486', 'Strabisme', 0]].map(h => ({ id: h[0], label: h[1], labelEn: h[1], status: 'present', pin: !!h[2] })) },
    comment: 'Épilepsie (HPO), Strabisme (HPO)' }],
    [2, 'Père', 'M', 4, 5, { Age: '38', Yob: '1988' }], [3, 'Mère', 'F', 6, 7, { Age: '36', Yob: '1990' }], [4, 'GPP', 'M'], [5, 'GMP', 'F', 8, 9], [6, 'GPM', 'M'], [7, 'GMM', 'F', 8, 9], [8, 'AGP', 'M'], [9, 'AGM', 'F'],
    [10, 'Oncle mat', 'M', 6, 7, { Age: '45', Yob: '1981', comment: 'bilan cardiologique et ophtalmologique normal à 45 ans' }],
    [13, 'IMG', 'U', 2, 3, { Option: 'IMG', Deceased: '1', comment: '22 SA' }], [14, 'Rose', 'F', 2, 3, { Option: 'Adopté', Age: '9', Yob: '2017' }],
    [11, 'Jules', 'M', 2, 3, { Option: 'JumMZ', Age: '3', Yob: '2023' }], [12, 'Hugo', 'M', 2, 3, { Option: 'JumMZ', Age: '3', Yob: '2023' }]];
  // the texts of a drawing over a line or a symbol of the generation below
  const overlaps = (root) => root.evaluate((g) => {
    const people = [...g.querySelectorAll(':scope > g')].filter(x => x.__data__ && x.__data__.data && !x.__data__.data.hidden), out = [];
    const box = (e) => e.getBoundingClientRect();
    people.forEach(a => a.querySelectorAll('text.ped_label').forEach(t => {
      const b = box(t);
      if (!b.width) return;
      people.forEach(o => { if (o === a || o.__data__.depth <= a.__data__.depth) return; const s = box(o.querySelector('path')); if (b.left < s.right && s.left < b.right && b.top < s.bottom && s.top < b.bottom) out.push(t.textContent + ' / ' + o.__data__.data.display_name); });
      g.querySelectorAll(':scope > path, :scope > g > path.twins, :scope > line').forEach(l => {
        if (!l.getTotalLength) return;
        const m = l.getScreenCTM(), n = l.getTotalLength();
        for (let i = 0; i <= 200; i++) { const q = l.getPointAtLength(n * i / 200), x = m.a * q.x + m.c * q.y + m.e, y = m.b * q.x + m.d * q.y + m.f; if (x > b.left + 1 && x < b.right - 1 && y > b.top + 1 && y < b.bottom - 1) { out.push(t.textContent + ' / line'); return; } }
      });
    }));
    return out;
  });

  await test('9. the texts of an uncle do not cover the twins below him: on the screen and on the A4 page', async () => {
    const { ctx, page } = await openTool(browser, url);
    for (const comment of ['bilan normal à 45 ans', 'bilan cardiologique et ophtalmologique normal à 45 ans']) {
      await family(page, COUSINS.map(r => r[1] === 'Oncle mat' ? [...r.slice(0, 5), Object.assign({}, r[5], { comment })] : r));
      assert.deepStrictEqual(await overlaps(page.locator('#pedigree .diagram')), [], 'screen, ' + comment);
      await page.evaluate(() => { gtExport.printRender(opts); });
      assert.deepStrictEqual(await overlaps(page.locator('#print_render .diagram')), [], 'A4, ' + comment);
    }
    await ctx.close();
  });

  await test('10. A4 page: the comment cut and the HPO signs only counted are written at its foot, the legend ticked or not', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, COUSINS);
    await page.evaluate(() => { const real = window.open; window.open = function () { const w = real.apply(this, arguments); w.print = function () {}; w.close = function () {}; return w; }; });
    const foot = async () => { const [pop] = await Promise.all([page.waitForEvent('popup'), page.evaluate(() => $('#print').click())]); await pop.waitForSelector('.print-footer'); const t = await pop.innerText('.print-footer'); await pop.close(); return t.replace(/\s+/g, ' '); };
    let text = await foot();
    assert.match(text, /bilan cardiologique et ophtalmologique normal à 45 ans/);
    assert.match(text, /Léo — Épilepsie, Strabisme/);
    assert.ok(!/Microcéphalie/.test(text), text);
    await page.evaluate(() => { if (!$('#a4_legend_box').prop('checked')) $('#a4_legend_box').click(); });
    text = await foot();
    assert.match(text, /Microcéphalie, Hypotonie — Épilepsie, Strabisme/);
    await ctx.close();
  });

  await test('11. the whole family in the frame, the texts of the last generation too: opened, then "Centrer l\'arbre"', async () => {
    const { ctx, page } = await openTool(browser, url);
    const low = () => page.evaluate(() => { const s = document.querySelector('#pedigree svg').getBoundingClientRect(); return Math.max(...[...document.querySelectorAll('#pedigree .diagram text')].map(t => t.getBoundingClientRect()).filter(r => r.height).map(r => r.bottom)) - s.bottom; });
    for (const size of [{ width: 1366, height: 768 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(size);
      await page.waitForTimeout(300);
      await open(page, 'cousins.json', COUSINS.map(r => Object.assign({ FamID: '1', Name: r[1], IndivID: String(r[0]), FathID: String(r[3] || 0), MothID: String(r[4] || 0), Sex: r[2], Affected: '1', Deceased: '0' }, r[5] || {})));
      assert.ok(await low() <= 0, size.width + ' opened: ' + await low());
      await page.evaluate(() => $('#pedigree_history .fa-arrows').click());
      await page.waitForTimeout(1200);
      assert.ok(await low() <= 0, size.width + ' centred: ' + await low());
    }
    await ctx.close();
  });

  await test('12. a long name of the record is cut in lines: the line of the children does not cross it', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, [[1, 'Index', 'F', 2, 3, { proband: true, civil_name: 'MARTIN-DUPONT Élodie', Age: '47', Yob: '1979' }], [2, 'Père', 'M'], [3, 'Mère', 'F'], [4, 'Conjoint', 'M'], [5, 'Fils', 'M', 4, 1], [6, 'Fille', 'F', 4, 1]]);
    assert.deepStrictEqual(await overlaps(page.locator('#pedigree .diagram')), []);
    await ctx.close();
  });

  // ---------- clinical history ----------
  await test('13. a patient with a disease of his own did not come for the variant of the family; a relative without one did', async () => {
    const { ctx, page } = await openTool(browser, url);
    await hpoMode(page);
    const tested = { GNB1_gene_test: { type: 'T', result: 'P', variant: 'c.239T>C', class: '5' } };
    await family(page, [[1, 'Index', 'M', 2, 3, { proband: true, Disease1: 'épilepsie', Age1: '2' }], [2, 'Père', 'M'], [3, 'Mère', 'F'], [4, 'Léo', 'M', 2, 3, tested]]);
    assert.ok(!/variation familiale/.test(await story(page)), await story(page));
    await family(page, [[1, 'Index', 'M', 2, 3, { proband: true }], [2, 'Père', 'M'], [3, 'Mère', 'F'], [4, 'Léo', 'M', 2, 3, tested]]);
    assert.match(await story(page), /variation familiale connue de GNB1/);
    await ctx.close();
  });

  await test('14. an HPO sign kept in the comment for the table is told once', async () => {
    const { ctx, page } = await openTool(browser, url);
    await hpoMode(page);
    const signs = { phenotype: { diseases: [], hpo: [{ id: 'HP:0000486', label: 'Strabisme', labelEn: 'Strabismus', status: 'present', pin: false }] }, comment: 'AVC, Strabisme (HPO)' };
    await family(page, CLOSE.concat([[4, 'Léo', 'M', 2, 3, signs]]));
    const text = await story(page);
    assert.ok(!/\(HPO\)/.test(text) && (text.match(/strabisme/gi) || []).length === 1 && /AVC/.test(text), text);
    await ctx.close();
  });

  await test('15. the file of a patient: his answers in the text, the questions left open and his own words beside it', async () => {
    const { ctx, page } = await openTool(browser, url);
    const P = (name, sex, more) => Object.assign({ name, display_name: 'P' + name, sex, famid: '1' }, more);
    await open(page, 'patient.json', [P('1', 'F', { proband: true, father: '2', mother: '3', no_cancer: true, comment: 'ma tante <b> avait peur, enfants : sans réponse', patient_note: 'ma tante <b> avait peur' }),
      P('2', 'M', { top_level: true, no_cancer: true }), P('3', 'F', { top_level: true, comment: 'cancer : sans réponse' })]);
    const text = await story(page);
    assert.match(text, /Son père ne présente pas de pathologie cancéreuse\./);
    assert.match(text, /Sa mère : antécédents non renseignés\./);
    assert.ok(!/sans réponse|peur|n'a pas d'enfant/.test(text), text);
    assert.ok(await page.isVisible('#storyToAsk'));
    assert.match((await page.innerText('#storyToAsk')).replace(/\s+/g, ' '), /À revoir avec le patient.*Mot du patient : ma tante <b> avait peur.*enfants : sans réponse : P1.*cancer : sans réponse : P3/);
    await open(page, 'other.json', [P('1', 'F', { proband: true, father: '2', mother: '3' }), P('2', 'M', { top_level: true }), P('3', 'F', { top_level: true })]);
    assert.ok(!await page.isVisible('#storyToAsk'));
    await ctx.close();
  });

  // ---------- ages, and the file of a patient who answered in the other language ----------
  await test('16. an age and a year of birth both typed, a year apart: both kept, in the table and in the record; a year worked out is not told', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, CLOSE);
    const year = await page.evaluate(() => new Date().getFullYear()), cell = (row, prop, v) => page.evaluate(([r, p, v]) => hot.setDataAtRowProp(r, p, v), [row, prop, v]);
    const of = async n => { const r = (await rows(page)).find(x => x.Name === n); return [String(r.Age), String(r.Yob)]; };
    await cell(1, 'Age', '70'); await page.waitForTimeout(300);
    assert.deepStrictEqual(await of('Père'), ['70', String(year - 70)]);
    assert.match(await story(page), /Son père est âgé de 70 ans\./);
    await cell(1, 'Yob', String(year - 71)); await page.waitForTimeout(300);
    assert.deepStrictEqual(await of('Père'), ['70', String(year - 71)]);
    assert.match(await story(page), new RegExp('Son père est né en ' + (year - 71) + ' \\(70 ans\\)'));
    await cell(1, 'Yob', '1940'); await page.waitForTimeout(300);
    assert.deepStrictEqual(await of('Père'), [String(year - 1940), '1940']);
    await clickPerson(page, 'Mère');
    await page.fill('#id_age', '60'); await page.press('#id_age', 'Tab');
    await page.fill('#id_yob', String(year - 61)); await page.press('#id_yob', 'Tab'); await page.waitForTimeout(400);
    assert.deepStrictEqual(await of('Mère'), ['60', String(year - 61)]);
    assert.match(await story(page), new RegExp('Sa mère est née en ' + (year - 61) + ' \\(60 ans\\)'));
    await ctx.close();
  });

  await test('17. "environ" beside the age in the record: "~60 ans", the text, the FHIR file and back; not for another age', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, CLOSE);
    const drawn = () => page.evaluate(() => [...document.querySelectorAll('#pedigree .ped_label')].map(t => t.textContent).join('|'));
    await clickPerson(page, 'Père');
    await page.fill('#id_age', '60'); await page.press('#id_age', 'Tab'); await page.click('.nm-about'); await page.waitForTimeout(400);
    assert.match(await drawn(), /~60 ans/); assert.match(await story(page), /Son père est âgé d'environ 60 ans|Son père est âgé de environ/);
    assert.ok(!/de environ/.test(await story(page)), await story(page));
    const fhir = await exported(page, 'exportFHIR');
    assert.match(fhir, /age-approx/);
    await open(page, 'back.json', fhir);
    assert.match(await drawn(), /~60 ans/);
    await page.evaluate(() => { const r = hot.getSourceData().findIndex(x => x.Name === 'Père'); hot.setDataAtRowProp(r, 'Age', '64'); }); await page.waitForTimeout(600);
    assert.ok(!/~/.test(await drawn()), await drawn());
    await ctx.close();
  });

  await test('18. what the questionnaire writes in English is read in French, and back; a comment typed is left', async () => {
    const { ctx, page } = await openTool(browser, url);
    const P = (name, sex, more) => Object.assign({ name, display_name: 'P' + name, sex, famid: '1' }, more);
    await open(page, 'patient.json', [P('1', 'F', { proband: true, father: '2', mother: '3', comment: 'children: not answered' }),
      P('2', 'M', { top_level: true, comment: 'stroke, cancer: does not know, brothers and sisters: does not know' }),
      P('3', 'F', { top_level: true, comment: 'diagnosed at about 45 years, cancer, type not given (45), to check, as typed: age at death “over 80”, age or year of diagnosis “1970” (breast cancer)' })]);
    const said = async () => (await rows(page)).map(r => r.Comment || r.comment || '');
    const FR = ['enfants : sans réponse', 'stroke, cancer : ne sait pas, frères et sœurs : ne sait pas', 'diagnostic à environ 45 ans, cancer, type non précisé (45), à vérifier, tel que saisi : âge au décès « over 80 », âge ou année du diagnostic « 1970 » (breast cancer)'];
    assert.deepStrictEqual(await said(), FR);
    await page.evaluate(() => document.getElementById('LangSetterEng').click()); await page.waitForTimeout(1500);
    assert.strictEqual((await said())[1], 'stroke, cancer: does not know, brothers and sisters: does not know');
    // the words of the page are those of the two lists
    const words = await page.evaluate(() => ({ marks: COMMENT_MARKS.map(m => m[1]), ui: ['ui_unknown_cancer', 'ui_unanswered_cancer', 'ui_unanswered_children', 'ui_unanswered_parent', 'ui_unknown_siblings', 'ui_related_unknown'].map(k => lang[k]).concat(lang.ui_general.ui_unknown_cancer, lang.ui_general.ui_unanswered_cancer), check: lang.ui_to_check === COMMENT_CHECK[1] }));
    assert.deepStrictEqual(words.ui.slice().sort(), words.marks.slice().sort()); assert.ok(words.check);
    await ctx.close();
  });

  // ---------- the mode HPO, the two languages ----------
  const SIGNS = { Disease1: 'Strabisme', Disease2: 'Syndrome Kabuki (?)', comment: 'AVC, Scoliose (HPO), pas de Surdité (HPO)', phenotype: {
    diseases: [{ id: 'ORPHA:2322', label: 'Syndrome Kabuki', labelEn: 'Kabuki syndrome', status: 'suspected', pin: true }],
    hpo: [{ id: 'HP:0000486', label: 'Strabisme', labelEn: 'Strabismus', status: 'present', pin: true }, { id: 'HP:0002650', label: 'Scoliose', labelEn: 'Scoliosis', status: 'present', pin: false }, { id: 'HP:0000365', label: 'Surdité', labelEn: 'Hearing impairment', status: 'excluded', pin: false }] } };
  await test('19. the HPO signs and the rare diseases in the language of the page: table, comment, symbols, legend; back in French; a file opened', async () => {
    const { ctx, page } = await openTool(browser, url);
    await hpoMode(page);
    await family(page, CLOSE.concat([[4, 'Léo', 'M', 2, 3, SIGNS], [5, 'IMG', 'U', 2, 3, { Option: 'IMG', comment: '22 SA' }]]));
    const seen = () => page.evaluate(() => { tableTreeSync.toTable(); const r = hot.getSourceData().find(x => x.Name === 'Léo'), lost = hot.getSourceData().find(x => String(x.IndivID) === '5');
      return { cells: [r.Disease1, r.Disease2, r.comment || r.Comment, lost.comment], legend: opts.diseases.map(d => d.type).filter(t => /strabism|kabuki/i.test(t)).sort() }; });
    const before = await seen();
    await page.evaluate(() => document.getElementById('LangSetterEng').click()); await page.waitForTimeout(1500);
    assert.deepStrictEqual(await seen(), { cells: ['Strabismus', 'Kabuki syndrome (?)', 'AVC, Scoliosis (HPO), no Hearing impairment (HPO)', '22 wk'], legend: before.legend.map(t => t.replace('Strabisme', 'Strabismus').replace('Syndrome Kabuki', 'Kabuki syndrome')).sort() });
    const told = await story(page);
    assert.match(told, /one termination \(22 weeks\)/); assert.match(told, /strabismus/i); assert.ok(!/trabisme|Scoliose/.test(told), told);
    const english = await exported(page, 'exportDrawing');
    await page.evaluate(() => document.getElementById('LangSetterFr').click()); await page.waitForTimeout(1500);
    assert.deepStrictEqual(await seen(), before);
    await open(page, 'english.json', english);
    assert.deepStrictEqual((await seen()).cells, before.cells);
    await ctx.close();
  });

  await test('20. the cross of a window is "Fermer", "Close" in English', async () => {
    const { ctx, page } = await openTool(browser, url);
    const cross = () => page.evaluate(() => $('.ui-dialog:visible .ui-dialog-titlebar-close').first().attr('title'));
    const ask = async () => { await page.evaluate(() => $('<div id="x">?</div>').dialog()); const t = await cross(); await page.evaluate(() => $('#x').dialog('destroy').remove()); return t; };
    assert.strictEqual(await ask(), 'Fermer');
    await page.evaluate(() => document.getElementById('LangSetterEng').click()); await page.waitForTimeout(1200);
    assert.strictEqual(await ask(), 'Close');
    await ctx.close();
  });

  await test('21. the record in the mode HPO: no cancer listed, no oncology, no cancer panel; all of it once there is a cancer, or in the mode Onco', async () => {
    const { ctx, page } = await openTool(browser, url);
    const shown = async () => { await clickPerson(page, 'Léo'); return page.evaluate(() => ({ onco: $('[data-info-tab=canrisk]').length, neuro: $('[data-info-tab=neurodev]').length, cancers: $('#person_details input[name^=cancer_]').length, panel: $('#id_analysis_new option[value=panel_nancy]').length })); };
    await family(page, CLOSE.concat([[4, 'Léo', 'M', 2, 3, SIGNS]]));
    assert.ok((await shown()).cancers > 5);
    await hpoMode(page); await page.waitForTimeout(500);
    assert.deepStrictEqual(await shown(), { onco: 0, neuro: 1, cancers: 0, panel: 0 });
    // what is filled in stays in view
    await family(page, CLOSE.concat([[4, 'Léo', 'M', 2, 3, Object.assign({}, SIGNS, { Disease3: 'cancer_rein', Age3: '40', alcohol: '10' })]]));
    const s = await shown(); assert.deepStrictEqual([s.onco, s.cancers], [1, 1]);
    await ctx.close();
  });

  await test('22. the name read in a letter takes the place of "Index" in the table', async () => {
    const { ctx, page } = await openTool(browser, url);
    await freeText(page, 'Madame DURAND Anne, née le 12/03/1980, consulte. Sa mère a eu un cancer du sein à 45 ans.');
    await page.click('#freeTextApply'); await page.waitForTimeout(600);
    const r = (await rows(page))[0];
    assert.strictEqual(r.Name, r.civil_name); assert.match(r.Name, /DURAND/);
    await ctx.close();
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
