// The CanRisk questionnaire of a file, the windows of the drawing mode and the editor of a person:
//   - a file ({individuals}) with its CanRisk questionnaire: every answer in GeneTree's CanRisk and pathology tabs, and back;
//   - the drawing mode: the free text and the clinical history in windows, without leaving it;
//   - height, weight and head circumference in the editor of a person, with their standard deviations;
//   - the end of a pregnancy in one click (born, miscarriage, termination, stillbirth);
//   - every name hidden; the tabs of oncology and NeuroDev hidden.
//   node tests/tool-page/one_tool.js [http://localhost:8000/GeneTree/tool.html]
// Without the url, only the tests without a browser.
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const G = require('../../js/genotree-json.js');

const url = process.argv[2];
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 8).join('\n     ')); }
}
const env = { lang: 'fr' };
const CR = { menarche_age: 12, menopause_age: 51, height_cm: 165, weight_kg: 60, ocp_ever: true, ocp_duration: '5-9', ocp_recent: false,
  ths_years: 4, ths_recent: true, ths_type: 'estrogen', alcohol_ever: true, alcohol_grams_day: 11.5, alcohol_drinks: { wine: { freq: 'daily', qty: 1 } },
  birads: '2', tubal_ligation: true, endometriosis: true, oophorectomy: true, mastectomy: null, anapath: { er: 'positif', pr: 'negatif', her2: 'inconnu' } };
const file = (canrisk, more) => ({ familyId: 'T', individuals: [
  Object.assign({ name: 'p', display_name: 'Claire', sex: 'F', proband: true, father: 'a', mother: 'b', yob: 1970, age: 56, conditions: [{ name: 'Breast cancer', age: 44 }], canrisk }, more),
  { name: 'a', display_name: 'Paul', sex: 'M', conditions: [] }, { name: 'b', display_name: 'Anne', sex: 'F', conditions: [] }] });
const read = c => G.fromDataset(file(c), env)[0];
const back = p => G.toDataset([p], env).individuals[0].canrisk;

(async () => {
  await test("1. GenoTree's CanRisk questionnaire read into GeneTree's fields", () => {
    const p = read(CR);
    assert.deepStrictEqual([p.menarche, p.menopause, p.hgt, p.wgt, p.bmi], ['12', '51', '165', '60', '22.04']);
    assert.deepStrictEqual([p.oc_use, p.mht_use, p.mht_use_yrs, p.mht_use_type, p.alcohol, p.mdensity], ['F:7', 'E', 4, 'KnownEtype', 11.5, 'b']);
    assert.deepStrictEqual([p.tl, p.endo, p.ovary2, p.mast2], ['Y', 'Y', 'Y', undefined]);
    assert.deepStrictEqual([p.er_bc_pathology, p.pr_bc_pathology, p.her2_bc_pathology], ['P', 'N', undefined]);
    for (const [d, r, want] of [['<1', true, 'C:<1'], ['1-4', true, 'C:2'], ['10-14', false, 'F:12'], ['15+', false, 'F:15']])
      assert.strictEqual(read({ ocp_ever: true, ocp_duration: d, ocp_recent: r }).oc_use, want);
    assert.strictEqual(read({ ocp_ever: false }).oc_use, 'N');
    assert.strictEqual(read({ ths_years: 3, ths_recent: false, ths_type: 'combined' }).mht_use, 'F');
    assert.strictEqual(read({ ths_years: 3, ths_recent: true, ths_type: 'combined' }).mht_use, 'C');
    assert.strictEqual(read({ alcohol_ever: false }).alcohol, 0);
  });
  await test('2. what cannot be said is not guessed, and is written back', () => {
    const c = { ocp_ever: true, alcohol_ever: 'unknown', ths_years: 0 }, p = read(c);
    assert.deepStrictEqual([p.oc_use, p.alcohol, p.mht_use], [undefined, undefined, undefined]);
    assert.deepStrictEqual(back(p), c);
  });
  await test("3. written back as it was; a group changed in GeneTree written again, the others untouched", () => {
    const p = read(CR);
    assert.deepStrictEqual(back(p), CR);
    p.oc_use = 'C:12'; p.mdensity = 'd'; delete p.tl;
    const c = back(p), want = Object.assign({}, CR, { ocp_duration: '10-14', ocp_recent: true, birads: '4' });
    delete want.tubal_ligation;
    assert.deepStrictEqual(c, want);
  });
  await test("4. the measurements of GenoTree's NeuroDev tab", () => {
    const p = G.fromDataset(file(undefined, { height: 110, weight: 18.5, hc: 51 }), env)[0];
    assert.deepStrictEqual([p.hgt, p.wgt, p.hc], ['110', '18.5', 51]);
    const o = G.toDataset([p], env).individuals[0];
    assert.deepStrictEqual([o.height, o.weight, o.hc], [110, 18.5, 51]);
  });
  if (!url) { console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }

  const { chromium, openTool } = require('./harness');
  const browser = await chromium.launch();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'one-tool-'));
  async function open(data, lang) {
    const t = await openTool(browser, url, lang);
    await t.page.evaluate(() => gtView.set({ draw: true }));
    if (data) {
      const f = path.join(tmp, 'f.json'); fs.writeFileSync(f, JSON.stringify(data));
      await t.page.setInputFiles('#submitLoad', f); await t.page.waitForTimeout(1000);
    }
    return t;
  }
  const click = async (page, pred) => {
    const b = await page.evaluate(src => {
      const f = eval(src), g = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data && !g.__data__.data.hidden && f(g.__data__.data));
      const r = g.querySelector('path').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, String(pred));
    await page.mouse.click(b.x, b.y); await page.waitForTimeout(700);
  };
  const rows = page => page.evaluate(() => JSON.parse(JSON.stringify(hot.getSourceData())));
  const end = async t => { assert.deepStrictEqual(t.errors, []); await t.ctx.close(); };

  await test('5. a GenoTree file opened: the CanRisk and pathology tabs filled, saved unchanged', async () => {
    const t = await open(file(CR)), { page } = t;
    await click(page, p => p.proband);
    await page.click('#id_info_tabs [data-info-tab="canrisk"]'); await page.waitForTimeout(500);
    const v = await page.evaluate(() => Object.fromEntries(['menarche', 'hgt', 'wgt', 'bmi', 'oc_use', 'mht_use', 'alcohol', 'mdensity', 'tl', 'endo', 'er_bc_pathology', 'pr_bc_pathology'].map(i => [i, document.querySelector('#supp_info #' + i).value])));
    assert.deepStrictEqual(v, { menarche: '12', hgt: '165', wgt: '60', bmi: '22.04', oc_use: 'Y', mht_use: 'Y', alcohol: 'Y', mdensity: 'b', tl: 'Y', endo: 'Y', er_bc_pathology: 'P', pr_bc_pathology: 'N' });
    assert.deepStrictEqual(await page.$$eval('#surgery .on-surgery', l => l.map(e => [...e.querySelectorAll('select')].slice(0, 2).map(x => x.value))), [['oophorectomy', 'B']]);
    assert.match(await page.textContent('#story'), /pendant\s+5-9 ans/);
    await end(t);
  });
  await test('6. the drawing mode: the two windows, the mode kept, the parts back in their place', async () => {
    const t = await open(), { page } = t;
    assert.ok(await page.isVisible('#popFreeText') && !(await page.isVisible('#freeText')));
    await page.click('#popFreeText');
    assert.ok(await page.isVisible('.gt-pop #freeText'));
    await page.fill('#freeText', 'Elle a une sœur décédée à 45 ans.');
    await page.click('#freeTextAnalyse'); await page.waitForSelector('#freeTextApply', { state: 'visible' });
    await page.click('#freeTextApply'); await page.waitForTimeout(800);
    assert.strictEqual((await rows(page)).length, 4);
    await page.click('#popStory');
    assert.match(await page.textContent('.gt-pop #story'), /sœur/);
    assert.ok(await page.evaluate(() => gtView.drawMode()));
    await page.click('#popStory');
    assert.ok(!(await page.isVisible('#story')));
    await page.evaluate(() => gtView.set({ draw: false }));
    const order = await page.evaluate(() => ({ pops: document.querySelectorAll('.gt-pop').length, prev: document.getElementById('freeTextBlock').previousElementSibling.id, story: !!document.querySelector('.container-fluid #storyBlock, .container #storyBlock') }));
    assert.strictEqual(order.pops, 0); assert.strictEqual(order.prev, 'freeTextPanel');
    assert.ok(await page.isVisible('#freeText') && await page.isVisible('#story') && !(await page.isVisible('#popStory')));
    await end(t);
  });
  await test('7. height, weight, head: the SD at the day of the measurement, kept in the table', async () => {
    const t = await open(file(undefined, { conditions: [], yob: 2020, age: 6 })), { page } = t;
    await click(page, p => p.proband);
    await page.fill('#id_dbirth', '11/11/2020'); await page.press('#id_dbirth', 'Tab'); await page.waitForTimeout(400);
    await page.click('#person_details .nm-section[data-part="measures"] .nm-fold');
    for (const [k, v] of [['hgt', '105'], ['wgt', '16'], ['hc', '48']]) { await page.fill('#id_' + k, v); await page.press('#id_' + k, 'Tab'); await page.waitForTimeout(300); }
    const want = await page.evaluate(() => { const s = (k, v) => GTBio.formatSD(GTBio.computeSD(GTBio.REFS[k].F, GTBio.calcAge('2020-11-11', '2026-11-11').decimal, v), 'DS').replace('.', ','); return [s('height', 105), s('weight', 16), s('hc', 48)]; });
    assert.deepStrictEqual(await page.$$eval('#id_measures .nm-ds', l => l.map(e => e.textContent)), want);
    let r = (await rows(page))[0];
    assert.deepStrictEqual([r.hgt, r.wgt, r.hc, r.bmi, r.measured_on], ['105', '16', '48', '14.51', '2026-11-11']);
    // measured a year before: compared with the age then
    await page.fill('#id_measured_on', '2025-11-11'); await page.waitForTimeout(400);
    assert.notStrictEqual(await page.textContent('#id_measures .nm-ds >> nth=0'), want[0]);
    assert.strictEqual((await rows(page))[0].measured_on, '2025-11-11');
    assert.match(await page.textContent('#story'), /Mensurations le 11\/11\/2025, à l.âge de 5 ans : taille 105 cm \(.*périmètre crânien 48 cm \(/);
    await end(t);
  });
  await test('8. the SD without a full date of birth are approximate; none without an age; no weight SD for an adult', async () => {
    const t = await open(), { page } = t;
    const m = o => page.evaluate(o => gtNodes.measureSD(Object.assign({ sex: 'M', hgt: '110', wgt: '18', hc: '51', measured_on: '2026-11-11' }, o)), o);
    let r = await m({ yob: '2020' }); assert.ok(r.approx && r.sd.hgt !== null);
    r = await m({}); assert.strictEqual(r.reason, 'age');
    r = await m({ yob: '2026' }); assert.strictEqual(r.reason, 'age');
    r = await m({ sex: 'U', yob: '2020' }); assert.strictEqual(r.reason, 'sex');
    r = await m({ yob: '1980', hgt: '180', wgt: '80', hc: '58' }); assert.ok(r.sd.wgt === null && r.sd.bmi === null && r.sd.hgt !== null && !r.approx);
    await end(t);
  });
  for (const [out, option, sex] of [['F', '', 'F'], ['M', '', 'M'], ['miscarriage', 'FCS', 'U'], ['termination', 'IMG', 'U'], ['stillbirth', 'MFIU', 'U']])
    await test('9. end of a pregnancy: ' + out, async () => {
      const t = await open(file()), { page } = t;
      await click(page, p => p.proband);
      await page.click('#node_menu .nm-fetus > .nm-btn'); await page.fill('#node_menu .nm-weeks', '20'); await page.click('#node_menu .nm-confirm');
      await page.waitForTimeout(600);
      assert.strictEqual(await page.locator('#node_menu [data-end]').count(), 0, 'not for the mother');
      await page.evaluate(() => NodeMenu.close());
      await click(page, p => p.sex === 'U');
      const n = (await rows(page)).length;
      await page.click(`#node_menu [data-end="${out}"]`); await page.waitForTimeout(600);
      const all = await rows(page), c = all.find(r => r.MothID === '1');
      assert.deepStrictEqual([all.length, c.Sex, c.Option || ''], [n, sex, option], JSON.stringify(c));
      assert.strictEqual(c.comment || '', option ? '20 SA' : '');
      await page.evaluate(() => $('.fa-undo').first().click()); await page.waitForTimeout(600);
      assert.strictEqual((await rows(page)).find(r => r.MothID === '1').Option, 'Grossesse', 'one Undo step');
      await end(t);
    });
  await test('10. every name hidden: the screen, the print, its title and its legend; the choice kept', async () => {
    const t = await open(file()), { page } = t;
    const has = sel => page.evaluate(s => /Claire|Paul|Anne|DUPONT/.test(document.querySelector(s).textContent), sel);
    await page.evaluate(() => { const r = hot.getSourceData(); r[0].civil_name = 'DUPONT Claire'; hot.loadData(r); tableTreeSync.toTree(); }); await page.waitForTimeout(400);
    assert.ok(await has('#pedigree'));
    await page.click('#viewMenu'); await page.check('#viewPanel input[data-gt-draw="hide_names"]'); await page.waitForTimeout(400);
    assert.ok(!(await has('#pedigree')));
    const print = mode => page.evaluate(m => { const o = gtExport.printRender(Object.assign(opts, { name_mode: m, print_legend: true })); return document.getElementById('print_render').textContent + JSON.stringify(ptree.legends.print_render); }, mode);
    for (const m of ['name', 'number']) assert.doesNotMatch(await print(m), /Claire|Paul|Anne|DUPONT/, m);
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(800);
    assert.ok(await page.evaluate(() => gtView.drawing().hide_names && opts.hide_names));
    await end(t);
  });
  await test('11. the tabs of oncology and NeuroDev hidden, their values kept', async () => {
    const t = await open(file(CR)), { page } = t;
    await page.click('#viewMenu');
    await page.uncheck('#viewPanel input[data-gt-tab="canrisk"]'); await page.uncheck('#viewPanel input[data-gt-tab="neurodev"]');
    await page.keyboard.press('Escape'); await page.mouse.click(5, 300);
    await click(page, p => p.proband);
    assert.ok(!(await page.isVisible('#id_info_part')), 'no button left in the editor');
    await page.evaluate(() => { NodeMenu.close(); hot.selectCell(0, 0); $('#cancerList').dialog('close'); $('#supp_edit_info').click(); }); await page.waitForTimeout(500);
    assert.deepStrictEqual(await page.$$eval('#tablist a', l => l.filter(a => a.offsetParent).map(a => a.getAttribute('href'))), ['#gene_test']);
    const before = (await rows(page))[0];
    await page.locator('.gt-info-dialog .ui-dialog-buttonset button').first().click(); await page.waitForTimeout(500);
    const after = (await rows(page))[0];
    for (const k of ['menarche', 'oc_use', 'mht_use', 'alcohol', 'mdensity', 'tl']) assert.deepStrictEqual(after[k], before[k], k);
    await end(t);
  });
  await test('12. in English', async () => {
    const t = await open(null, 'eng'), { page } = t;
    assert.match(await page.textContent('#popFreeText'), /Free text/);
    await click(page, p => p.proband);
    assert.match(await page.textContent('#id_measures'), /Height \(cm\)/);
    await end(t);
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
