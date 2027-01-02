// The person editor of the drawing saved into the family (js/person-form.js) and the zoom of the drawing (js/zoom.js),
// in the tool: node person_form.js <tool url>
const assert = require('assert');
const { chromium, openTool } = require('./harness');
const [url] = process.argv.slice(2);
if (!url) { console.log('usage: node person_form.js <tool url>'); process.exit(0); }

// a family with twins, a woman with Ashkenazi origins (from a CanRisk file) and an approximate age at diagnosis
const FAMILY = [
  { name: 'f', display_name: 'Père', sex: 'M', top_level: true, status: '0' },
  { name: 'm', display_name: 'Mère', sex: 'F', top_level: true, status: '0', ashkenazi: 1, approx_diagnosis_age: true, cancer_sein_diagnosis_age: '45' },
  { name: 'a', display_name: 'Index', sex: 'F', mother: 'm', father: 'f', proband: true, status: '0', mztwin: '1', yob: '1980', age: '46' },
  { name: 'b', display_name: 'Jumelle', sex: 'F', mother: 'm', father: 'f', status: '0', mztwin: '1', yob: '1980', age: '46' },
  { name: 'c', display_name: 'Frère', sex: 'M', mother: 'm', father: 'f', status: '0', comment: 'vu en 2020' }
];

(async () => {
  const b = await chromium.launch();
  let failed = 0;
  const tests = [];
  const test = (name, fn) => tests.push({ name, fn });
  const ds = (page) => page.evaluate(() => JSON.parse(JSON.stringify(gtHistory.current(opts))));
  const person = async (page, n) => (await ds(page)).find(p => p.name === n);
  const load = (page) => page.evaluate(f => { opts.dataset = f; ptree.rebuild(opts); gtZoom.fit(opts, 0, 1); }, FAMILY).then(() => page.waitForTimeout(500));
  const edit = async (page, n) => {
    // the floating menu of the person before, placed where it hides the fewest people, can be over this one: closed
    await page.evaluate(() => window.NodeMenu && NodeMenu.close());
    await page.evaluate(n => $('#pedigree .diagram > g').filter(function () { const x = this.__data__; return x && x.data && !x.data.hidden && x.data.name === n; }).get(0).scrollIntoView({ block: 'center' }), n);
    await page.waitForTimeout(300);
    const s = await page.evaluate(n => { const g = $('#pedigree .diagram > g').filter(function () { const x = this.__data__; return x && x.data && !x.data.hidden && x.data.name === n; }).get(0); const r = g.querySelector('path').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, n);
    await page.mouse.dblclick(s.x, s.y);
    await page.waitForFunction(n => $('#node_properties').is(':visible') && $('#id_name').val() === n, n); await page.waitForTimeout(300);
  };
  const steps = (page) => page.evaluate(() => gtHistory.index(opts));

  test('editor: age, comment, status, a chip and an age at diagnosis saved, one Undo step each; the rest of the person and of the family kept', async (page) => {
    await load(page);
    await edit(page, 'c');
    const s0 = await steps(page);
    await page.evaluate(() => $('#id_age').val('50').trigger('input').change()); await page.waitForTimeout(300);
    await page.evaluate(() => $('#id_comment').val('vu en 2024').change()); await page.waitForTimeout(300);
    await page.evaluate(() => $('#id_status input[value="1"]').prop('checked', true).change()); await page.waitForTimeout(300);
    await page.evaluate(() => $('#id_adopted_in').prop('checked', true).change()); await page.waitForTimeout(300);
    await page.evaluate(() => $('#id_cancer_prostate_diagnosis_age_0').val('61').change()); await page.waitForTimeout(300);
    const c = await person(page, 'c');
    assert.deepStrictEqual([c.age, c.comment, c.status, c.adopted_in, c.cancer_prostate_diagnosis_age, c.display_name, c.sex], ['50', 'vu en 2024', '1', true, '61', 'Frère', 'M']);
    assert.strictEqual(await steps(page), s0 + 5);
    const m = await person(page, 'm');
    assert.deepStrictEqual([m.ashkenazi, m.approx_diagnosis_age, m.cancer_sein_diagnosis_age], [1, true, '45'], 'the mother changed: ' + JSON.stringify(m));
  });
  test('editor: a field emptied removes the value; the chip unticked removes it', async (page) => {
    await load(page);
    await edit(page, 'c');
    await page.evaluate(() => $('#id_comment').val('').change()); await page.waitForTimeout(300);
    const c = await person(page, 'c');
    assert.ok(!('comment' in c), JSON.stringify(c));
    await edit(page, 'm');
    await page.evaluate(() => $('#id_cancer_sein_diagnosis_age_0').val('').change()); await page.waitForTimeout(300);
    const m = await person(page, 'm');
    assert.ok(!('cancer_sein_diagnosis_age' in m), JSON.stringify(m));
  });
  test('editor: an identical twin follows the year of birth and the age of the other', async (page) => {
    await load(page);
    await edit(page, 'a');
    await page.evaluate(() => { $('#id_yob').val('1979').trigger('input').change(); }); await page.waitForTimeout(400);
    const a = await person(page, 'a'), t = await person(page, 'b');
    assert.deepStrictEqual([a.yob, t.yob, t.age], ['1979', '1979', a.age]);
  });
  test('editor: the name and the first name saved together', async (page) => {
    await load(page);
    await edit(page, 'c');
    await page.evaluate(() => { $('#id_civil_last').val('martin').trigger('input').change(); }); await page.waitForTimeout(300);
    await page.evaluate(() => { $('#id_civil_first').val('paul').trigger('input').change(); }); await page.waitForTimeout(300);
    const c = await person(page, 'c');
    assert.ok(/MARTIN/.test(c.civil_name || '') && /Paul/.test(c.civil_name || ''), JSON.stringify(c));
  });
  test('zoom: Centrer fits the family; zoom in leaves it, and the view is kept when the family is drawn again', async (page) => {
    await load(page);
    await page.evaluate(() => $('#center').click()); await page.waitForTimeout(1500);
    assert.ok(await page.evaluate(() => gtZoom.fitsInView(opts)) && !(await page.evaluate(() => gtZoom.userMoved)));
    const k0 = await page.evaluate(() => d3.zoomTransform($('#pedigree svg')[0]).k);
    await page.evaluate(() => gtZoom.zoomBy(opts, 3)); await page.waitForTimeout(400);
    const t1 = await page.evaluate(() => { const t = d3.zoomTransform($('#pedigree svg')[0]); return [t.x, t.y, t.k]; });
    assert.ok(Math.abs(t1[2] - Math.min(k0 * 3, 3)) < 0.01 && await page.evaluate(() => gtZoom.userMoved), JSON.stringify([k0, t1]));
    assert.deepStrictEqual(await page.evaluate(() => gtHistory.view(opts).map(v => Math.round(v * 100) / 100)), t1.map(v => Math.round(v * 100) / 100));
    await page.evaluate(() => { const d = ptree.copy_dataset(gtHistory.current(opts)); d[4].comment = 'x'; opts.dataset = d; ptree.rebuild(opts); }); await page.waitForTimeout(400);
    const t2 = await page.evaluate(() => { const t = d3.zoomTransform($('#pedigree svg')[0]); return [t.x, t.y, t.k]; });
    assert.deepStrictEqual(t2.map(v => Math.round(v)), t1.map(v => Math.round(v)));
  });
  test('zoom: the wheel alone scrolls the page and tells how to zoom; Ctrl + wheel zooms', async (page) => {
    await load(page);
    const box = await page.evaluate(() => { $('#pedigree svg')[0].scrollIntoView({ block: 'center' }); const r = $('#pedigree svg')[0].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const k = () => page.evaluate(() => d3.zoomTransform($('#pedigree svg')[0]).k);
    const k0 = await k();
    await page.mouse.move(box.x, box.y); await page.mouse.wheel(0, -200); await page.waitForTimeout(100);
    const where = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e && (e.closest('svg') ? 'svg' : e.tagName + '#' + e.id); }, [box.x, box.y]);
    assert.strictEqual(await k(), k0);
    assert.ok(await page.evaluate(() => $('#pedigrees .gt-wheel-hint').hasClass('gt-show')), 'no hint, under the mouse: ' + where);
    await page.keyboard.down('Control'); await page.mouse.wheel(0, -200); await page.keyboard.up('Control'); await page.waitForTimeout(300);
    assert.ok(await k() > k0);
  });

  for (const t of tests) {
    const { ctx, page, errors } = await openTool(b, url, 'fr');
    try { await t.fn(page); assert.ok(!errors.length, 'page errors: ' + errors.join(' | ')); console.log('PASS ' + t.name); }
    catch (e) { failed++; console.log('FAIL ' + t.name + '\n     ' + String(e.message).slice(0, 600)); }
    await ctx.close();
  }
  await b.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
