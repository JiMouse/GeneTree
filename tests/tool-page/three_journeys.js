// Three people use GeneTree from end to end (audits of 2027-01-01 and 2027-01-02, and of the version 0.11.1): a secretary, a patient on a phone, a geneticist outside cancer.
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
    await clickPerson(page, 'Consultant(e)');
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

  await test('22. the name read in a letter takes the place of "Consultant(e)" in the table', async () => {
    const { ctx, page } = await openTool(browser, url);
    await freeText(page, 'Madame DURAND Anne, née le 12/03/1980, consulte. Sa mère a eu un cancer du sein à 45 ans.');
    await page.click('#freeTextApply'); await page.waitForTimeout(600);
    const r = (await rows(page))[0];
    assert.strictEqual(r.Name, r.civil_name); assert.match(r.Name, /DURAND/);
    await ctx.close();
  });

  // ---------- second audit (2027-01-02) ----------
  const P = (name, sex, more) => Object.assign({ name, display_name: 'P' + name, sex, famid: '1' }, more);
  const TRIO = (one, two, three) => [P('1', 'F', Object.assign({ proband: true, father: '2', mother: '3' }, one)), P('2', 'M', Object.assign({ top_level: true }, two)), P('3', 'F', Object.assign({ top_level: true }, three))];
  const cell = (page, row, prop, v) => page.evaluate(([r, p, v]) => hot.setDataAtRowProp(r, p, v), [row, prop, v]).then(() => page.waitForTimeout(300));
  const texts = (page) => page.evaluate(() => [...document.querySelectorAll('#pedigree svg text')].map(t => t.textContent).join('|'));
  const downloadName = async (page, id) => { const [d] = await Promise.all([page.waitForEvent('download'), page.evaluate(i => document.getElementById(i).click(), id)]); return d.suggestedFilename(); };

  await test('23. the questionnaire and the tool in one tab: two families, neither takes the place of the other', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await page.evaluate(() => sessionStorage.setItem('__keep', '1'));
    await family(page, CLOSE.concat([[4, 'Zoé', 'F', 2, 3]])); await page.waitForTimeout(400);
    await page.goto(url.replace('tool.html', 'docs/patient.html'), { waitUntil: 'networkidle' });
    await page.evaluate(() => document.getElementById('index_id_sex_1').click());
    await page.fill('#civil_last', 'moreau'); await page.fill('#civil_first', 'camille'); await page.keyboard.press('Tab'); await page.waitForTimeout(700);
    assert.match(await page.evaluate(() => document.querySelector('#pedigrees svg').textContent), /MOREAU/i);
    await page.goto(url, { waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
    const drawn = await texts(page), names = (await page.evaluate(() => hot.getSourceData().map(r => r.Name))).filter(Boolean);
    assert.ok(!/MOREAU/i.test(drawn + names), drawn);
    for (const n of names) assert.ok(drawn.includes(n), n + ' not in ' + drawn);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('24. the year of a diagnosis is told when it was given, in the table, in the record, in a letter; not worked out from the age', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, [[1, 'Index', 'F', 2, 3, { proband: true, dbirth: '04/12/1985', Yob: '1985', Age: '40' }], [2, 'Père', 'M', 0, 0, { Yob: '1950', Age: '76' }], [3, 'Mère', 'F', 0, 0, { Yob: '1955', Age: '71' }]]);
    await cell(page, 0, 'Disease1', 'cancer_sein'); await cell(page, 0, 'Age1', '38');
    assert.match(await story(page), /cancer du sein diagnostiqué à 38 ans/);
    await cell(page, 1, 'Disease1', 'cancer_colon'); await cell(page, 1, 'Age1', '2012');
    assert.match(await story(page), /cancer du côlon en 2012, à 62 ans/);
    await cell(page, 1, 'Age1', '60');                       // another age: the year typed is no longer the one
    assert.match(await story(page), /cancer du côlon à 60 ans/);
    await clickPerson(page, 'Mère');
    await page.evaluate(() => $('#id_cancer_sein_diagnosis_age_0').val('2001').trigger('input').change()); await page.waitForTimeout(500);
    assert.strictEqual(String((await rows(page))[2].Age1), '46');
    assert.match(await story(page), /cancer du sein en 2001, à 46 ans/);
    await ctx.close();
  });

  await test('25. "cancer : sans réponse" goes with the answer, and is neither drawn nor printed', async () => {
    const { ctx, page } = await openTool(browser, url);
    await open(page, 'patient.json', TRIO({ comment: 'enfants : sans réponse' }, { comment: 'goitre, cancer : sans réponse' }, { comment: 'cancer : sans réponse' }));
    const drawn = await texts(page);
    assert.ok(/goitre/.test(drawn) && !/sans réponse/.test(drawn), drawn);
    await cell(page, 2, 'Disease1', 'cancer_sein'); await cell(page, 2, 'Age1', '50');
    assert.strictEqual((await rows(page))[2].comment || '', '');
    await clickPerson(page, 'P2');
    await page.evaluate(() => $('#id_no_cancer').prop('checked', true).change()); await page.waitForTimeout(500);
    assert.strictEqual((await rows(page))[1].comment, 'goitre');
    assert.ok(!/cancer : sans réponse/.test(await page.innerText('#storyToAsk')));
    await ctx.close();
  });

  await test('26. the file of a general consultation answered in English, opened in French: health problems and names; the mode HPO comes with signs and no cancer', async () => {
    const { ctx, page } = await openTool(browser, url);
    await open(page, 'en.json', [P('1', 'F', { display_name: 'Camille', proband: true, father: '2', mother: '3', consultation: 'generale', epilepsy_diagnosis_age: '4' }),
      P('2', 'M', { display_name: 'Father', father: '4', mother: '5' }), P('3', 'F', { display_name: 'Mother', top_level: true, 'heart disease_diagnosis_age': '60' }),
      P('4', 'M', { display_name: 'Paternal grandfather', top_level: true }), P('5', 'F', { display_name: 'Paternal grandmother', top_level: true }), P('6', 'F', { display_name: 'Sister 2', father: '2', mother: '3' })]);
    const r = await rows(page);
    assert.deepStrictEqual(r.map(x => x.Name), ['Camille', 'Père', 'Mère', 'Grand-père paternel', 'Grand-mère paternelle', 'Sœur 2']);
    assert.deepStrictEqual([r[0].Disease1, r[2].Disease1], ['épilepsie', 'maladie du cœur']);
    await ctx.close();
    const t = await openTool(browser, url), mode = () => t.page.evaluate(() => document.getElementById('myCheckHPO').checked);
    await open(t.page, 'hpo.json', TRIO({ phenotype: SIGNS.phenotype, microcéphalie_diagnosis_age: '' }));
    assert.ok(await mode(), 'the signs: HPO');
    await t.ctx.close();
    const u = await openTool(browser, url);
    await open(u.page, 'onco.json', TRIO({ cancer_sein_diagnosis_age: '40', phenotype: SIGNS.phenotype }));
    assert.ok(!await u.page.evaluate(() => document.getElementById('myCheckHPO').checked), 'a cancer: Onco');
    await u.ctx.close();
  });

  await test('27. a year of birth worked out from the age: not drawn, grey in the record, "ABT" in GEDCOM, the age in FHIR; a full date of birth in GEDCOM; both read back', async () => {
    const { ctx, page, alerts } = await openTool(browser, url);
    await family(page, CLOSE.concat([[4, 'Léo', 'M', 2, 3, { dbirth: '17/03/2020', Yob: '2020', Age: '6' }]]));
    await cell(page, 1, 'Age', '70');
    const year = await page.evaluate(() => new Date().getFullYear()) - 70, drawn = await texts(page);
    assert.ok(/70 ans/.test(drawn) && !drawn.includes(String(year)), drawn);
    await clickPerson(page, 'Père');
    assert.deepStrictEqual(await page.evaluate(() => [$('#id_yob').val(), $('#id_yob').hasClass('nm-worked')]), [String(year), true]);
    assert.ok(!/yob_from_age|age_approx|patient_note/.test(await page.innerText('#person_details')), 'the keys of the program in the record');
    const ged = await exported(page, 'exportGEDCOM');
    assert.match(ged, new RegExp('DATE ABT ' + year)); assert.match(ged, /DATE 17 MAR 2020/);
    assert.ok(!alerts.some(a => /GEDCOM/.test(a)), 'nothing is left out: nothing said');
    const fhir = await exported(page, 'exportFHIR'), dad = JSON.parse(fhir).entry.map(e => e.resource).find(x => x.name === 'Père');
    assert.ok(!dad.bornDate && dad.ageAge.value === 70, JSON.stringify(dad));
    for (const [name, text] of [['back.json', fhir], ['back.ged', ged]]) {
      await open(page, name, text);
      const r = await rows(page), of = n => r.find(x => x.Name === n);
      assert.strictEqual(String(of('Père').Yob), String(year), name); assert.strictEqual(of('Léo').dbirth, '17/03/2020', name);
    }
    await ctx.close();
  });

  await test('28. an HPO sign of the record that is in the table: one condition in the FHIR file, with its code; GEDCOM and FHIR say what they leave out', async () => {
    const { ctx, page, alerts } = await openTool(browser, url);
    const sign = { id: 'HP:0000252', label: 'Microcéphalie', labelEn: 'Microcephaly', status: 'present' };
    await family(page, [[1, 'Léo', 'M', 2, 3, { proband: true, Age: '6', Disease1: 'Microcéphalie', Age1: '1', phenotype: { hpo: [sign, { id: 'HP:0001250', label: 'Épilepsie', labelEn: 'Seizure', status: 'excluded' }], diseases: [] } }], [2, 'Père', 'M'], [3, 'Mère', 'F', 0, 0, { MECP2_gene_test: { type: 'S', result: 'P' } }]]);
    const fhir = await exported(page, 'exportFHIR'), leo = JSON.parse(fhir).entry.map(e => e.resource).find(x => x.name === 'Léo');
    assert.strictEqual(leo.condition.length, 1, JSON.stringify(leo.condition));
    assert.strictEqual(leo.condition[0].code.coding[0].code, 'HP:0000252');
    assert.match(alerts.pop(), /tests génétiques.*signes exclus/);
    await exported(page, 'exportGEDCOM'); assert.match(alerts.pop(), /données médicales n'y sont pas/);
    await open(page, 'back.json', fhir);
    const r = (await rows(page))[0];
    assert.deepStrictEqual([r.Disease1, String(r.Age1), r.phenotype.hpo.map(h => h.id).join()], ['Microcéphalie', '1', 'HP:0000252']);
    await ctx.close();
  });

  await test('29. after a change of language: the hint of the date of birth, the date of the free text, the text of the PNG export', async () => {
    const { ctx, page } = await openTool(browser, url);
    const shown = () => page.evaluate(() => [$('#freeTextUpdated').text(), $('#exportDrawingText').text()]);
    const fr = await shown();
    assert.match(fr[0], /^\d\d\/\d\d\/\d{4}$/);
    await page.evaluate(() => document.getElementById('LangSetterEng').click()); await page.waitForTimeout(1500);
    const en = await shown();
    assert.match(en[0], /^\d{4}-\d\d-\d\d$/); assert.notStrictEqual(en[1], fr[1]);
    await ctx.close();
  });

  await test('30. Phenopacket: alive is the person seen, or an age of today; nothing said is unknown', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, [[1, 'Index', 'F', 2, 3, { proband: true }], [2, 'Père', 'M', 0, 0, { Age: '70' }], [3, 'Mère', 'F', 4, 5], [4, 'Grand-Père mat', 'M', 0, 0, { Deceased: '1' }], [5, 'Grand-Mère mat', 'F']]);
    await hpoMode(page);
    const text = await exported(page, 'exportPhenopacket'), found = {};
    (function walk(o) { if (!o || typeof o !== 'object') return; if (o.vitalStatus && o.id) found[o.id] = o.vitalStatus.status; Object.values(o).forEach(walk); })(JSON.parse(text));
    const values = Object.values(found);
    assert.deepStrictEqual([values.filter(v => v === 'ALIVE').length, values.filter(v => v === 'DECEASED').length, values.filter(v => v === 'UNKNOWN_STATUS').length], [2, 1, 2], JSON.stringify(found));
    await ctx.close();
  });

  await test('31. cosegregation: the HPO signs the drawing only counts are choices of phenotype too, an excluded one is not', async () => {
    const { ctx, page } = await openTool(browser, url);
    const ev = await page.evaluate(() => gtSegregation.events({ 'Microcéphalie_diagnosis_age': '', phenotype: { hpo: [{ label: 'Microcéphalie', status: 'present' }, { label: 'Hypotonie', status: 'present' }, { label: 'Épilepsie', status: 'excluded' }] } }).map(e => e.key));
    assert.deepStrictEqual(ev, ['Microcéphalie', 'Hypotonie']);
    await ctx.close();
  });

  await test('32. CanRisk: a year asked for a deceased relative, and in the same window for an affected one of whom no age is known', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, [[1, 'Index', 'F', 2, 3, { proband: true, Age: '45', Yob: '1981', Disease1: 'cancer_sein', Age1: '44' }], [2, 'Père', 'M', 4, 5, { Deceased: '1', Age: '70', Disease1: 'cancer_prostate', Age1: '65' }], [3, 'Mère', 'F'],
      [4, 'Grand-Père pat', 'M'], [5, 'Grand-Mère pat', 'F'], [6, 'Tante pat', 'F', 4, 5, { Disease1: 'cancer_sein', Age1: '49' }]]);
    await page.evaluate(() => $('#save_canrisk_fromHot').click()); await page.waitForTimeout(500);
    const fields = () => page.$$eval('#canrisk_yob input', l => l.map(i => [i.dataset.name, i.value !== '']));
    const asked = await fields();
    assert.deepStrictEqual(asked.map(a => a[1]), [true, false], JSON.stringify(asked));       // the one alive: nothing proposed
    await page.locator('#canrisk_yob input').nth(1).fill('1955');
    const [d] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => $('#canrisk_yob').closest('.ui-dialog').find('.ui-dialog-buttonset button').first().click())]);
    const line = fs.readFileSync(await d.path(), 'utf8').split(/\r?\n/).find(l => /\t1955\t/.test(l));
    assert.ok(line && /\t49\t/.test(line), line);
    await ctx.close();
  });

  await test('33. twins: the full date of birth is the one of both', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, CLOSE.concat([[4, 'Léo', 'M', 2, 3, { dbirth: '17/03/2020', Yob: '2020', Age: '6' }]]));
    await clickPerson(page, 'Léo'); await menu(page, 'Ajouter un jumeau'); await menu(page, 'Vrai jumeau'); await page.waitForTimeout(500);
    const twins = (await rows(page)).filter(r => /^Jum/.test(r.Option));
    assert.deepStrictEqual(twins.map(r => r.dbirth), ['17/03/2020', '17/03/2020'], JSON.stringify(twins));
    await ctx.close();
  });

  await test('34. a pregnancy from a child of six is the one of the mother', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, [[1, 'Léo', 'M', 2, 3, { proband: true, Age: '6' }], [2, 'Père', 'M'], [3, 'Mère', 'F']]);
    await clickPerson(page, 'Léo');
    await menu(page, 'Grossesse de sa mère'); await page.click('#node_menu .nm-confirm'); await page.waitForTimeout(500);
    const r = await rows(page);
    const baby = r.find(x => x.Option === 'Grossesse'); assert.strictEqual(r.length, 4); assert.deepStrictEqual([baby.FathID, baby.MothID].map(String), ['2', '3']);
    assert.match(await story(page), /Sa mère est enceinte\./);
    await clickPerson(page, 'Mère');
    assert.ok(await page.locator('#node_menu button', { hasText: 'Ajouter une grossesse' }).count());
    await ctx.close();
  });

  await test('35. the files saved carry the name of the patient and the day', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, [[1, 'DURAND Anne', 'F', 2, 3, { proband: true, civil_name: 'DURAND Anne', Age: '45', Yob: '1981' }], [2, 'Père', 'M'], [3, 'Mère', 'F']]);
    for (const id of ['savePed', 'exportGEDCOM', 'exportFHIR', 'export_file', 'exportDrawing']) assert.match(await downloadName(page, id), /DURAND_Anne.*2026-11-11/, id);
    await ctx.close();
  });

  await test('36. the record opened beside a wide family: all of it in the room left, as before once closed; the floating menu is not on its person', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, CLOSE.concat(Array.from({ length: 16 }, (_, i) => i + 4).map(i => [i, 'Sœur' + i, 'F', 2, 3])));
    await page.evaluate(() => { gtZoom.fit(opts, 0, 1); gtZoom.userMoved = false; }); await page.waitForTimeout(300);
    const k = () => page.evaluate(() => [gtZoom.fitsInView(opts), d3.zoomTransform($('#pedigree svg')[0]).k]);
    const before = await k();
    await clickPerson(page, 'Sœur9'); await page.waitForTimeout(900);
    const open = await k();
    assert.ok(open[0] && open[1] < before[1], JSON.stringify([before, open]));
    assert.ok(await page.evaluate(() => { const a = document.querySelector('#node_menu').getBoundingClientRect(), b = document.querySelector('.nm-selected').getBoundingClientRect(); return a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom; }), 'the menu is on the person');
    await page.evaluate(() => { NodeMenu.close(); $('#node_properties .nm-close, #person_details .nm-close').first().click(); }); await page.waitForTimeout(700);
    if (!await page.isVisible('#person_details')) assert.ok(Math.abs((await k())[1] - before[1]) < 0.02, JSON.stringify([before, await k()]));
    await ctx.close();
  });

  await test('37. the box of the free text grows with a letter, and its preview has room; both as before once emptied', async () => {
    const { ctx, page } = await openTool(browser, url);
    const h = () => page.evaluate(() => document.getElementById('freeText').offsetHeight), small = await h();
    await page.fill('#freeText', 'Sa mère a eu un cancer du sein à 48 ans.\n'.repeat(40));
    const tall = await h(); assert.ok(tall > 2.5 * small && tall <= 510, small + ' ' + tall);
    await page.click('#freeTextClear'); assert.strictEqual(await h(), small);
    await ctx.close();
  });

  await test('38. the clinical history in full words: a fetal death, a baby of eight months, the partner of Élise', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, CLOSE.concat([[4, 'MFIU', 'U', 2, 3, { Option: 'MFIU', comment: '31 SA' }], [5, 'Tom', 'M', 6, 1, { Age: '0', comment: 'âge : 8 mois' }], [6, 'Marc', 'M'], [7, 'Élise', 'F', 2, 3]]));
    const text = await story(page);
    assert.match(text, /Ses parents ont eu une mort fœtale in utero à 31 SA\./);
    assert.ok(/un fils \(8 mois\)/.test(text) && !/moins d'un an/.test(text), text);
    await clickPerson(page, 'Élise'); await menu(page, 'Conjoint sans enfant'); await page.waitForTimeout(500);
    assert.ok((await rows(page)).some(r => r.Name === "Conjoint(e) d'Élise"), JSON.stringify((await rows(page)).map(r => r.Name)));
    await ctx.close();
  });

  // ---------- audit of the version 0.11.1 (2027-01-02) ----------
  const HPO = (id, label, labelEn, more) => Object.assign({ id: 'HP:' + id, label, labelEn, status: 'present', pin: false }, more);
  const SIX_SIGNS = { diseases: [], hpo: [HPO('0001250', 'Épilepsie', 'Seizure', { pin: true }), HPO('0001252', 'Hypotonie musculaire', 'Hypotonia', { pin: true }), HPO('0000252', 'Microcéphalie', 'Microcephaly', { pin: true }),
    HPO('0001263', 'Retard de développement global', 'Global developmental delay'), HPO('0000407', 'Hypoacousie de perception', 'Sensorineural hearing impairment'), HPO('0000175', 'Fente palatine', 'Cleft palate', { status: 'excluded' })] };
  const LEO = [[1, 'GARNIER Léo', 'M', 2, 3, { proband: true, civil_name: 'GARNIER Léo', last_name: 'GARNIER', first_name: 'Léo', dbirth: '15/03/2021', Yob: '2021', Age: '5', Disease1: 'Épilepsie', Disease2: 'Hypotonie musculaire', Disease3: 'Microcéphalie',
    comment: 'Retard de développement global (HPO), Hypoacousie de perception (HPO)', phenotype: SIX_SIGNS }], [2, 'Père', 'M'], [3, 'Mère', 'F', 0, 0, { carrier: true, copy_number: 'het' }]];
  const drawn = (page, id) => page.evaluate(n => [...document.querySelectorAll('#pedigree .diagram > g')].filter(g => g.__data__ && g.__data__.data && g.__data__.data.name === n).map(g => [...g.querySelectorAll('text')].map(t => t.textContent).join('|'))[0], String(id));
  // typed in a cell of the table, as a user does: the ages and the years follow each other then
  const type = async (page, row, title, value) => {
    const col = await page.evaluate(t => [...document.querySelectorAll('#dataTable thead th')].map(e => e.innerText.trim()).indexOf(t), title);
    const cell = page.locator('#dataTable tbody tr').nth(row).locator('th,td').nth(col);
    await cell.scrollIntoViewIfNeeded(); await cell.click(); await page.keyboard.type(value); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
  };

  await test('39. the report and the ICD-10 codes have all the signs of the record, not the three drawn; the excluded one is in neither', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, LEO);
    assert.strictEqual(await page.evaluate(() => { gtReport.show(); return gtReport.value('pathologies').text; }), 'épilepsie, hypotonie musculaire, microcéphalie, retard de développement global, hypoacousie de perception');
    const list = await page.evaluate(() => icd10List(hot.getSourceData(), 'fr'));
    assert.deepStrictEqual(list.people[0].diseases.map(d => d.code), ['G40.9', 'Q02', 'H90.5']);
    assert.deepStrictEqual(list.uncoded.map(d => d.disease), ['Hypotonie musculaire', 'Retard de développement global']);
    await ctx.close();
  });

  await test('40. an age of 0 is drawn: "< 1 an", or in months from the date of birth', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, CLOSE.concat([[4, 'Frère', 'M', 2, 3], [5, 'Sœur', 'F', 2, 3]]));
    await type(page, 3, 'Âge', '0'); await page.evaluate(() => hot.setDataAtRowProp(3, 'Deceased', '1')); await page.waitForTimeout(400);
    await type(page, 4, 'Ddn', '01/08/2026');
    assert.match(await drawn(page, 4), /< 1 an/); assert.match(await drawn(page, 5), /3 mois/);
    await ctx.close();
  });

  await test('41. an age worked out from the year alone is about; one typed, or from a full date, is exact (table, record)', async () => {
    const { ctx, page } = await openTool(browser, url);
    await type(page, 0, 'Ddn', '1970');
    assert.strictEqual((await rows(page))[0].age_approx, '56');
    assert.match(await drawn(page, 1), /~56 ans/); assert.match(await story(page), /née en 1970 \(environ 56 ans\)/);
    await type(page, 0, 'Ddn', '12/03/1970');
    assert.ok(!(await rows(page))[0].age_approx); assert.match(await story(page), /née le 12\/03\/1970 \(56 ans\)/);
    await type(page, 1, 'Âge', '80'); assert.ok(!(await rows(page))[1].age_approx);
    await clickPerson(page, 'Mère');
    await page.fill('#id_yob', '1950'); assert.ok(await page.isChecked('#id_age_about'));
    await page.press('#id_yob', 'Tab'); await page.waitForTimeout(500);
    assert.strictEqual((await rows(page)).find(r => r.IndivID === '3').age_approx, '76');
    await page.fill('#id_age', '75'); assert.ok(!await page.isChecked('#id_age_about'), 'still "environ"');
    await ctx.close();
  });

  await test('42. the year of a diagnosis is told: of someone whose age only is known, and in English', async () => {
    for (const [lang, breast, mother] of [['fr', /diagnostiqué en 2016, à 46 ans/, /cancer de l'ovaire en 2012, vers 56 ans/], ['eng', /diagnosed in 2016, at the age of 46/, /diagnosed in 2012, at about 56/]]) {
      const [AGE, BORN] = lang === 'fr' ? ['Âge', 'Ddn'] : ['Age', 'Yob'];
      const { ctx, page } = await openTool(browser, url, lang);
      const [sein, ovaire] = await page.evaluate(() => [onco_full()[0], onco_full()[2]]);
      await type(page, 0, BORN, '1970'); await page.evaluate(d => hot.setDataAtRowProp(0, 'Disease1', d), sein); await type(page, 0, AGE + '1', '2016');
      await type(page, 2, AGE, '70'); await page.evaluate(d => hot.setDataAtRowProp(2, 'Disease1', d), ovaire); await type(page, 2, AGE + '1', '2012');
      const text = await story(page); assert.match(text, breast); assert.match(text, mother);
      await ctx.close();
    }
  });

  await test('43. homozygous: in the clinical history and on the drawing, as in the Phenopacket', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, CLOSE);
    await clickPerson(page, 'Index'); await page.fill('#id_gene_new', 'PEX1 c.2528G>A homozygote classe 5'); await page.press('#id_gene_new', 'Enter'); await page.waitForTimeout(600);
    assert.match(await story(page), /PEX1\+ \(c\.2528G>A, homozygote, classe 5\)/); assert.match(await drawn(page, 1), /PEX1\+ hom/);
    await ctx.close();
  });

  await test('44. the files written and not read are said as such, and not taken for a letter; the PED is a .ped', async () => {
    const { ctx, page, alerts } = await openTool(browser, url);
    await family(page, LEO);
    assert.match(await downloadName(page, 'savePed'), /\.ped$/);
    const ped = await exported(page, 'savePed'), pheno = await exported(page, 'exportPhenopacket'); alerts.length = 0;
    for (const [name, text, word] of [['a.ped', ped, 'PED'], ['a.txt', ped, 'PED'], ['a.json', pheno, 'Phenopacket']]) {
      await open(page, name, text);
      assert.match(alerts.pop() || '', new RegExp('GeneTree écrit les fichiers ' + word), name);
    }
    assert.strictEqual(await page.inputValue('#freeText'), ''); assert.strictEqual((await rows(page)).length, 3);
    await ctx.close();
  });

  await test('45. GEDCOM: the surname between slashes; read again, a child is a child, an "ABT" year is about', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, [LEO[0], LEO[1], [3, 'Mère', 'F', 0, 0, { Age: '36', Yob: '1990', yob_from_age: '1990' }]]);
    const text = await exported(page, 'exportGEDCOM');
    assert.match(text, /1 NAME \/GARNIER\/ Léo\r/); assert.match(text, /2 DATE ABT 1990/);
    await open(page, 'family.ged', text);
    const said = await story(page); assert.match(said, /^L'enfant GARNIER Léo est né le 15\/03\/2021 \(5 ans\)/); assert.match(said, /Sa mère est âgée d'environ 36 ans/);
    await ctx.close();
  });

  await test('46. BOADICEA: the monozygotic twins are read again; no letter lost in the names', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, CLOSE.concat([[4, 'Sœur', 'F', 2, 3, { Option: 'JumMZ', mztwin: '1', Age: '30', Yob: '1996' }], [5, 'Sœur2', 'F', 2, 3, { Option: 'JumMZ', mztwin: '1', Age: '30', Yob: '1996' }]]));
    const text = await page.evaluate(() => { let out; const made = URL.createObjectURL; return new Promise(done => { document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[download]'); if (a) { e.preventDefault(); done(decodeURIComponent(a.href.replace(/^data:[^,]*,/, ''))); } }, true); ExportBOADICEv4(JSON.stringify(gtHistory.current(opts))); }); }).catch(() => '');
    assert.match(text, /\tSoeur\t/); assert.match(text, /\tPere\t/);
    await open(page, 'b.txt', text);
    assert.match(await story(page), /deux sœurs jumelles monozygotes/);
    await ctx.close();
  });

  await test('47. FHIR: the name of the patient and the copy number come back; a name kept out of the drawing is not in the file', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, [LEO[0], [2, 'Père', 'M', 0, 0, { civil_name: 'SECRET Marc', last_name: 'SECRET', first_name: 'Marc' }], LEO[2]]);
    const text = await exported(page, 'exportFHIR'); assert.ok(!/SECRET/.test(text));
    await open(page, 'a.json', text);
    const said = await story(page); assert.match(said, /^L'enfant GARNIER Léo est né/); assert.match(said, /conductrice, à l'état hétérozygote/);
    await ctx.close();
  });

  await test('48. Phenopacket: what is not in it, and the adopted child written without parents, said once', async () => {
    const { ctx, page, alerts } = await openTool(browser, url);
    await family(page, LEO.concat([[4, 'Lou', 'F', 2, 3, { Option: 'Adopté' }]]));
    await exported(page, 'exportPhenopacket'); await page.waitForTimeout(300);
    assert.match(alerts.join(), /le statut de conducteur/); assert.match(alerts.join(), /sans leurs parents adoptifs.*: Lou\./);
    alerts.length = 0; await exported(page, 'exportPhenopacket'); await page.waitForTimeout(300); assert.deepStrictEqual(alerts, []);
    await ctx.close();
  });

  await test('49. the names GeneTree gives are known in both languages: a French family on the English page has none on its drawing', async () => {
    const fr = await openTool(browser, url), texts = () => { const out = DEFAULT_NAME_KEYS.map(k => lang[k]); [myData, myDataExtended1, myDataExtended2].forEach(t => t.forEach(r => out.push(r.Name))); return out.filter(n => n && !DEFAULT_NAMES.includes(n)); };
    assert.deepStrictEqual(await fr.page.evaluate(texts), []); await fr.ctx.close();
    const { ctx, page } = await openTool(browser, url, 'eng');
    assert.deepStrictEqual(await page.evaluate(texts), []);
    assert.deepStrictEqual(await page.evaluate(() => ['Grand-Mère pat', 'Conjoint(e) de Paul', "Conjoint(e) d'Élise", 'Oncle paternel 2', 'Partner of Paul', 'Paul', 'Conjointeau', 'DUPONT Marie'].map(n => isDefaultName(n))), [true, true, true, true, true, false, false, false]);
    await ctx.close();
  });

  await test('50. children of two unions, in English too; one miscarriage in words; no title before a first name alone', async () => {
    const people = [[1, 'Index', 'F', 2, 3, { proband: true, Age: '40', Yob: '1986' }], [2, 'Père', 'M'], [3, 'Mère', 'F', 0, 0, { civil_name: 'Monique', Age: '70' }], [4, 'A', 'M'], [5, 'B', 'M'], [6, 'Léa', 'F', 4, 1, { Age: '12' }], [7, 'Tom', 'M', 5, 1, { Age: '8' }]];
    const a = await openTool(browser, url, 'eng'); await family(a.page, people);
    assert.match(await story(a.page), /She has two children from two unions: a daughter \(12 years old\); a son \(8 years old\)/); assert.match(await story(a.page), /Her mother, Monique, is 70/); await a.ctx.close();
    const b = await openTool(browser, url); await family(b.page, people.concat([[8, 'FCS', 'U', 2, 3, { Option: 'FCS' }]]));
    const text = await story(b.page); assert.match(text, /Ses parents ont eu une fausse-couche\./); assert.match(text, /Sa mère, Monique, est âgée/); await b.ctx.close();
  });

  await test('51. CanRisk, a consultand under one year: an age of 0 means "unknown" there, and the message says it', async () => {
    const { ctx, page, alerts } = await openTool(browser, url);
    await family(page, [[1, 'Index', 'F', 2, 3, { proband: true, Age: 0, Yob: '2026', dbirth: '10/10/2026' }], CLOSE[1], CLOSE[2]]);
    await exported(page, 'save_canrisk'); await page.waitForTimeout(300);
    assert.match(alerts.join(), /moins de 1 an/); assert.ok(!/manque/.test(alerts.join()), alerts.join());
    await ctx.close();
  });

  await test('52. the drawing: centred again once the record is closed; the words of the patient left out, also in print; a comment read from its start in the table', async () => {
    const { ctx, page } = await openTool(browser, url);
    const note = "Je suis séparée du père de Léa.\nMa demi-sœur vit à l'étranger.";
    await open(page, 'p.json', [{ name: '1', display_name: 'ROY Anne', civil_name: 'ROY Anne', sex: 'F', proband: true, father: '2', mother: '3', age: 40, yob: 1986, patient_note: note, comment: 'diagnostic à environ 38 ans, ' + note, cancer_sein_diagnosis_age: '38' },
      { name: '2', display_name: 'Père', sex: 'M', top_level: true }, { name: '3', display_name: 'Mère', sex: 'F', top_level: true }]);
    assert.match(await drawn(page, 1), /38 ans/); assert.ok(!/séparée|étranger/.test(await page.evaluate(() => document.querySelector('#pedigree').textContent)));
    assert.match(await page.innerText('#storyToAsk'), /séparée/);
    assert.ok(!/séparée/.test(await page.evaluate(() => { gtExport.printRender(opts); return JSON.stringify(ptree.legends) + $('#print_render').text(); })));
    const cell = page.locator('#dataTable td.gt-comment').first();
    assert.deepStrictEqual(await cell.evaluate(e => [getComputedStyle(e).textAlign, e.scrollWidth > e.offsetWidth, /séparée/.test(e.title)]), ['left', true, true]);
    await page.evaluate(() => { const g = gtZoom; g.fit(opts, 0, 1); g.userMoved = false; });
    const off = () => page.evaluate(() => { const g = document.querySelector('#pedigree .diagram').getBoundingClientRect(), s = document.querySelector('#pedigree svg').getBoundingClientRect(); return Math.abs(g.x + g.width / 2 - s.x - s.width / 2); });
    await clickPerson(page, 'ROY Anne'); await menu(page, 'Frère'); await page.waitForTimeout(600);
    await page.evaluate(() => { NodeMenu.close(); gtNodes.closeEditor ? gtNodes.closeEditor() : $('.nm-close').last().click(); }); await page.waitForTimeout(700);
    if (!await page.isVisible('#person_details')) assert.ok(await off() < 6, 'off centre: ' + await off());
    await ctx.close();
  });

  await test('53. the mode HPO: the same outline for everyone; two signs never have two greens', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, [LEO[0], LEO[1], LEO[2]]); await hpoMode(page); await page.waitForTimeout(600);
    const widths = () => page.evaluate(() => [...new Set([...document.querySelectorAll('#pedigree .diagram > g')].filter(g => g.__data__ && g.__data__.data && !g.__data__.data.hidden).map(g => g.querySelector('path').style.strokeWidth))]);
    assert.strictEqual((await widths()).length, 1, JSON.stringify(await widths()));
    const gaps = await page.evaluate(() => { const c = opts.diseases.filter(d => /pilepsie|ypotonie|crocéphalie/.test(d.type)).map(d => d.colour); return c.flatMap((a, i) => c.slice(i + 1).map(b => colourGap(a, b))); });
    assert.ok(gaps.length === 3 && gaps.every(g => g >= 33), JSON.stringify(gaps));
    await ctx.close();
  });

  await test('54. "crises" finds the epilepsy first; the gastroesophageal reflux has its name', async () => {
    const { ctx, page } = await openTool(browser, url);
    await hpoMode(page); await page.click('#pheno_edit_btn'); await page.waitForSelector('#gtpSearchInput');
    for (const [typed, id] of [['crises', 'HP:0001250'], ['crise', 'HP:0001250'], ['RGO', 'HP:0002020Reflux gastro-œsophagien']]) {
      await page.fill('#gtpSearchInput', typed);
      await page.waitForFunction(x => { const e = document.querySelector('#gtpCatalogList > *'); return e && e.textContent.replace(/\s/g, '').startsWith(x.replace(/\s/g, '')); }, id, { timeout: 15000 });
    }
    await ctx.close();
  });

  await test('55. the year of a diagnosis is known and the year of birth is corrected: the age at diagnosis follows, in the table, the record and the CanRisk file; one that still agrees is left', async () => {
    const age = async (page, i) => { const r = (await rows(page))[i]; return [String(r.Age1), r.cancer_sein_diagnosis_year]; };
    const { ctx, page, errors } = await openTool(browser, url);
    await freeText(page, 'Madame DURAND Anne, 56 ans, a eu un cancer du sein en 2016.'); await page.click('#freeTextApply'); await page.waitForTimeout(600);
    assert.deepStrictEqual(await age(page, 0), ['46', '2016']);
    await type(page, 0, 'Ddn', '15/12/1969'); assert.deepStrictEqual(await age(page, 0), ['46', '2016'], 'a year apart: left');
    await type(page, 0, 'Ddn', '15/12/1965'); assert.deepStrictEqual(await age(page, 0), ['51', '2016']);
    assert.match(await story(page), /cancer du sein diagnostiqué en 2016, à 51 ans/);
    assert.match(await exported(page, 'save_canrisk_fromHot'), /\t1965\t51\t/);
    await page.evaluate(() => hot.undo()); await page.waitForTimeout(500);
    assert.deepStrictEqual([String((await rows(page))[0].Yob), ...await age(page, 0)], ['1969', '46', '2016'], 'one undo');
    // the age of someone alive gives the year of birth
    await type(page, 2, 'Âge', '70'); await cell(page, 2, 'Disease1', 'cancer_sein'); await type(page, 2, 'Âge1', '2012'); assert.deepStrictEqual(await age(page, 2), ['56', '2012']);
    await type(page, 2, 'Âge', '75'); assert.deepStrictEqual(await age(page, 2), ['61', '2012']);
    // in the record: the field too, and the next change keeps it; an age at diagnosis typed has no year and does not move
    await clickPerson(page, 'Mère');
    const field = () => page.inputValue('#node_properties [name="cancer_sein_diagnosis_age_0"]');
    await page.fill('#id_yob', '1940'); await page.press('#id_yob', 'Tab'); await page.waitForTimeout(500);
    assert.strictEqual(await field(), '72'); assert.deepStrictEqual(await age(page, 2), ['72', '2012']);
    await page.fill('#id_comment', 'suivie'); await page.press('#id_comment', 'Tab'); await page.waitForTimeout(500);
    assert.deepStrictEqual(await age(page, 2), ['72', '2012']);
    await page.evaluate(() => $('#node_properties [name="cancer_sein_diagnosis_age_0"]').val('60').trigger('input').change()); await page.waitForTimeout(500);
    await page.fill('#id_yob', '1945'); await page.press('#id_yob', 'Tab'); await page.waitForTimeout(500);
    assert.deepStrictEqual(await age(page, 2), ['60', undefined]);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('56. the same disease twice, in two columns; twins; a family saved with an age at diagnosis that does not agree: said by the checks', async () => {
    const { ctx, page } = await openTool(browser, url);
    await family(page, CLOSE.concat([[4, 'Léa', 'F', 2, 3, { Yob: '1970', Age: '56', Disease1: 'mélanome', Age1: '40', Disease2: 'cancer_sein', Age2: '45', Disease3: 'mélanome', Age3: '46', 'mélanome_diagnosis_year': '2010, 2016' }],
      [5, 'Zoé', 'F', 2, 3, { Yob: '1960', Age: '66', Option: 'JumMZ', mztwin: '1', Disease1: 'cancer_sein', Age1: '2010' }], [6, 'Ève', 'F', 2, 3, { Yob: '1960', Age: '66', Option: 'JumMZ', mztwin: '1', Disease1: 'cancer_sein', Age1: '55', cancer_sein_diagnosis_year: '2015' }]]));
    const ages = async i => { const r = (await rows(page))[i]; return [r.Age1, r.Age2, r.Age3].map(String); };
    await type(page, 3, 'Ddn', '1965');
    assert.deepStrictEqual(await ages(3), ['45', '45', '51']);
    await clickPerson(page, 'Zoé'); await page.fill('#id_yob', '1955'); await page.press('#id_yob', 'Tab'); await page.waitForTimeout(500);
    const eve = (await rows(page)).find(r => r.Name === 'Ève'); assert.deepStrictEqual([String(eve.Yob), String(eve.Age1)], ['1955', '60']);
    await open(page, 'before.json', TRIO({ yob: '1965', age: '61', cancer_sein_diagnosis_age: '45', cancer_sein_diagnosis_year: '2016' }, { yob: '1950', age: '76', cancer_colon_diagnosis_age: '61', cancer_colon_diagnosis_year: '2012' }));
    const said = await page.evaluate(() => $('#gtChecksPanel li[data-kind=dx_year]').map((i, x) => $(x).text()).get());
    assert.strictEqual(said.length, 1, said.join()); assert.match(said[0], /P1 : .*sein à 45 ans, mais diagnostic en 2016 et naissance en 1965/i);
    await ctx.close();
  });

  await test('57. the record: the name shown on the tree and the identifier each have their own label, in both languages', async () => {
    for (const [l, who, name, id] of [['fr', 'Consultant(e)', "Nom affiché sur l'arbre", 'Identifiant'], ['eng', 'Consultand', 'Name shown on the pedigree', 'Identifier']]) {
      const { ctx, page } = await openTool(browser, url, l);
      await clickPerson(page, who);
      assert.deepStrictEqual(await page.evaluate(() => $('#node_properties .nm-name-id .nm-field > span').map((i, x) => $(x).text()).get()), [name, id]);
      await ctx.close();
    }
  });

  await test('58. the person seen is "Consultant(e)" in the table, "Consultand" in English; "Index" of a file saved before stays as it is, and is no name typed', async () => {
    const { ctx, page } = await openTool(browser, url);
    const first = () => page.evaluate(() => [...new Set([myData, myDataExtended1, myDataExtended2].map(t => t[0].Name).concat(hot.getSourceData()[0].Name))]);
    assert.deepStrictEqual(await first(), ['Consultant(e)']);
    await page.evaluate(() => $('#LangSetterEng').click()); await page.waitForTimeout(2000);
    assert.deepStrictEqual(await first(), ['Consultand']);
    await page.evaluate(() => $('#LangSetterFr').click()); await page.waitForTimeout(2000);
    assert.deepStrictEqual(await first(), ['Consultant(e)']);
    // the CanRisk file says "Consultant": read again, still the name GeneTree gave
    const seen = () => page.evaluate(() => { const p = gtHistory.current(opts).find(q => q.proband); return [p.display_name, isDefaultName(p.display_name, { IndivID: p.name }), gtExport.patientName(opts)]; });
    const canrisk = () => page.evaluate(() => { const d = gtHistory.current(opts); return get_non_anon_pedigree(withoutTypedNames(d), get_meta(d)); });
    const text = await canrisk();
    assert.ok(/\tConsultant\t1\t/.test(text), text);
    await open(page, 'canrisk.txt', text);
    assert.deepStrictEqual(await seen(), ['Consultant', true, '']);
    await open(page, 'old.json', require('./fixtures/famille-noms-par-defaut.json'));
    assert.deepStrictEqual(await seen(), ['Index', true, '']);
    assert.ok((await rows(page)).some(r => r.Name === 'Index') && /\tIndex\t1\t/.test(await canrisk()));
    await ctx.close();
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
