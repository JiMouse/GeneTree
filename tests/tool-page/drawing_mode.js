// The drawing mode's own layout (js/view-settings.js, css/main.css): one bar, the drawing as
// large as the window, larger symbols with the names under them, the wheel zooming alone; the colour of a disease
// changed by a click on it (js/disease-colour.js), and the patterns as a setting.
//   node tests/tool-page/drawing_mode.js http://localhost:8000/GeneTree/tool.html
const assert = require('assert');
const path = require('path');
const { chromium, openTool } = require('./harness');

const url = process.argv[2] || 'http://localhost:8000/GeneTree/tool.html';
const FAMILY = path.join(__dirname, 'fixtures/layout/02-oncles-tantes-maries.json');
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 6).join('\n     ')); }
}

(async () => {
  const browser = await chromium.launch();
  async function open({ draw = true, file, lang, size = { width: 1288, height: 671 } } = {}) {
    const t = await openTool(browser, url, lang);
    await t.page.setViewportSize(size);
    if (draw) await t.page.evaluate(() => gtView.set({ draw: true }));
    await t.page.waitForTimeout(400);
    if (file) { await t.page.setInputFiles('#submitLoad', file); await t.page.waitForTimeout(1200); }
    return t;
  }
  const end = async t => { assert.deepStrictEqual(t.errors, []); await t.ctx.close(); };
  const box = (page, sel) => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom }; }, sel);
  const clickIndex = async page => {
    const p = await page.evaluate(() => { const r = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data.proband).querySelector('path').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await page.mouse.click(...p); await page.waitForTimeout(500);
    await page.evaluate(() => NodeMenu.close());
  };
  const scale = page => page.evaluate(() => d3.zoomTransform(document.querySelector('#pedigree > svg')).k);

  await test('1. one bar, the drawing from side to side and at least 80 % of a laptop window, nothing to scroll', async () => {
    const t = await open(), { page } = t;
    assert.ok(await page.isVisible('#barHome') && await page.isVisible('#barGuide'));
    const b = await box(page, '#pedigree > svg'), bar = await box(page, '.gt-topbar');
    assert.ok(b.h >= 0.8 * 671 && b.w >= 1260, JSON.stringify(b));
    assert.ok(bar.h < 60, 'one line: ' + bar.h);
    assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth));
    assert.ok((await box(page, '#pedigreeButtons')).bottom <= 671);
    await page.evaluate(() => gtView.set({ draw: false }));
    // the whole page: the same bar in one line, the free text right under it
    const whole = await box(page, '.gt-topbar'), text = await box(page, '#freeTextTitle');
    assert.ok(await page.isVisible('#barHome') && whole.h < 60 && text.y < 110, JSON.stringify([whole, text]));
    assert.strictEqual(await page.locator('.navbar.header, .jumbotron').count(), 0);
    await end(t);
  });
  await test('1b. the examples and the note on the data at the right end of the bar, "Réinitialiser" with the actions; one line on a laptop of 1366 px', async () => {
    const t = await open({ draw: false, size: { width: 1366, height: 768 } }), { page } = t;
    for (const draw of [false, true]) {
      await page.evaluate(d => gtView.set({ draw: d }), draw); await page.waitForTimeout(300);
      const [bar, reset, demo, note] = [await box(page, '.gt-topbar'), await box(page, '#reset'), await box(page, '#demoMenu'), await box(page, '#barPrivacy')];
      assert.ok(bar.h < 60, 'one line: ' + bar.h);
      assert.ok(bar.x + bar.w - (note.x + note.w) < 25 && note.x - (demo.x + demo.w) < 10, 'at the right end: ' + JSON.stringify([bar, demo, note]));
      assert.ok(demo.x - (reset.x + reset.w) > 40, 'apart from the actions: ' + JSON.stringify([reset, demo]));
    }
    await end(t);
  });
  await test('2. large symbols, the partners close, the names under the symbols: the same on the whole page and in the drawing mode', async () => {
    const t = await open({ draw: false }), { page } = t;
    const m = () => page.evaluate(() => { const g = n => [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data.display_name === n);
      const r = g('Père').querySelector('path').getBoundingClientRect(), q = g('Mère').querySelector('path').getBoundingClientRect(), n = g('Mère').querySelector('.ped_name').getBoundingClientRect();
      return { size: r.width, gap: ((q.x + q.width / 2) - (r.x + r.width / 2)) / r.width, below: n.top >= q.bottom - 2 }; });
    const whole = await m();
    await page.evaluate(() => gtView.set({ draw: true })); await page.waitForTimeout(300);
    for (const d of [whole, await m()]) assert.ok(d.size >= 38 && d.gap < 3.2 && d.below, JSON.stringify(d));
    await end(t);
  });
  await test('2b. the page opened, in either mode: the family in the middle of the drawing', async () => {
    for (const draw of [true, false]) {
      const t = await open({ draw }), { page } = t;
      await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(800);
      const r = await page.evaluate(() => { const s = document.querySelector('#pedigree > svg').getBoundingClientRect(), p = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data.proband).querySelector('path').getBoundingClientRect();
        return { draw: gtView.drawMode(), off: Math.abs((p.x + p.width / 2) - (s.x + s.width / 2)), fits: gtZoom.fitsInView(opts) }; });
      assert.ok(r.draw === draw && r.off < 5 && r.fits, JSON.stringify(r));
      await end(t);
    }
  });
  await test('3. the wheel zooms alone in the drawing mode; on the page it still needs Ctrl', async () => {
    const t = await open(), { page } = t;
    await page.mouse.move(600, 350);
    const k = await scale(page);
    await page.mouse.wheel(0, -200); await page.waitForTimeout(200);
    assert.ok(await scale(page) > k * 1.1, 'zoomed: ' + await scale(page));
    await page.evaluate(() => { gtView.set({ draw: false }); document.getElementById('pedigree').scrollIntoView(); }); await page.waitForTimeout(300);
    const k2 = await scale(page);
    await page.mouse.wheel(0, -200); await page.waitForTimeout(200);
    assert.strictEqual(await scale(page), k2);
    await end(t);
  });
  await test('4. the editor opened: the whole family still in view', async () => {
    const t = await open({ file: FAMILY }), { page } = t;
    await clickIndex(page);
    assert.ok(await page.isVisible('#pedigree_side .nm-editor') && await page.evaluate(() => gtZoom.fitsInView(opts)));
    await end(t);
  });
  await test('5. a click on a colour of the legend, or beside a disease of the editor, changes it; no Undo step, kept after a reload', async () => {
    const t = await open({ file: FAMILY }), { page } = t;
    const colour = () => page.evaluate(() => opts.diseases.find(d => d.type === 'cancer_sein').colour);
    const steps = () => page.evaluate(() => gtHistory.size(opts));
    await clickIndex(page);
    const n = await steps();
    await page.click('.gt-legend-colour[data-type="cancer_sein"]');
    await page.click('.gt-colour-swatch[data-colour="#3cb44b"]');
    assert.strictEqual(await colour(), '#3cb44b');
    const fills = await page.evaluate(() => [...document.querySelectorAll('#pedigree .pienode')].map(e => e.style.fill).filter(f => f === 'rgb(60, 180, 75)').length);
    assert.ok(fills >= 3, 'drawn: ' + fills);
    await page.click('#node_properties .nm-dot-btn[data-type="cancer_sein"]');
    await page.keyboard.press('Escape');
    assert.strictEqual(await page.locator('.gt-colour-box').count(), 0);
    assert.ok(await page.isVisible('#pedigree_side .nm-editor'), 'Escape closes the box, not the editor');
    await page.click('#node_properties .nm-dot-btn[data-type="cancer_sein"]');
    await page.evaluate(() => $('.gt-colour-any input').val('#123456').trigger('change'));
    assert.strictEqual(await colour(), '#123456');
    assert.strictEqual(await steps(), n);
    await page.evaluate(() => sessionStorage.setItem('__keep', '1')); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(800);
    assert.strictEqual(await colour(), '#123456');
    await end(t);
  });
  await test('6. the patterns: a different one for each disease, on the drawing, in the legend and the print; the colours back when unticked', async () => {
    const t = await open({ file: FAMILY }), { page } = t;
    const before = await page.evaluate(() => JSON.stringify(opts.diseases));
    await page.click('#viewMenu'); await page.check('#viewPanel input[data-gt-draw="use_patterns"]'); await page.waitForTimeout(300);
    const r = await page.evaluate(() => { gtExport.printRender(opts); return { legend: [...document.querySelectorAll('.gt-legend-colour')].map(e => e.style.fill),
      drawn: [...document.querySelectorAll('#pedigree .pienode')].filter(e => /url/.test(e.style.fill)).length, print: gtExport.keyPlace(Object.assign({}, opts, { targetDiv: 'print_render' })).entries.map(e => /url/.test(e.fill)), same: JSON.stringify(opts.diseases) }; });
    assert.ok(r.legend.length === 3 && new Set(r.legend).size === 3 && r.legend.every(f => /url/.test(f)) && r.drawn >= 5 && r.print.length === 3 && r.print.every(x => x), JSON.stringify(r));
    assert.strictEqual(r.same, before, 'the colours are kept');
    await page.uncheck('#viewPanel input[data-gt-draw="use_patterns"]'); await page.waitForTimeout(300);
    assert.strictEqual(await page.evaluate(() => [...document.querySelectorAll('#pedigree .pienode')].filter(e => /url/.test(e.style.fill)).length), 0);
    await end(t);
  });
  await test('7. Format A4 turned on and off in the drawing mode: the drawing of the mode is back', async () => {
    const t = await open(), { page } = t;
    await page.click('#viewMenu');
    const toggle = async () => { await page.click('#viewA4'); await page.waitForFunction(() => !window.a4Busy); await page.waitForTimeout(400); };
    await toggle(); assert.ok(await page.evaluate(() => opts.a4 && opts.compact));
    await toggle(); assert.deepStrictEqual(await page.evaluate(() => [opts.compact, opts.symbol_size, opts.name_below]), [false, 40, true]);
    await end(t);
  });
  await test('8. the language changed from the bar; "Maladies et couleurs…" in the menu', async () => {
    const t = await open(), { page } = t;
    await page.click('#barLanguage'); await page.waitForFunction(() => /Fran/.test(document.getElementById('barLanguageText').textContent)); await page.waitForTimeout(600);
    assert.match(await page.textContent('#loadFileShort'), /Open/);
    await page.click('#viewMenu'); await page.click('#fh_edit_settings');
    assert.ok(await page.isVisible('#disease_table') && !(await page.isVisible('#viewPanel')));
    await end(t);
  });
  await test('9. someone added on the drawing is still drawn after entering and leaving the drawing mode', async () => {
    const t = await open(), { page } = t;
    const drawn = () => page.evaluate(() => [...document.querySelectorAll('#pedigree .diagram > g')].map(g => g.__data__ && g.__data__.data && g.__data__.data.name).filter(n => /^\d+$/.test(n)).length);
    const family_ = () => page.evaluate(() => gtHistory.current(opts).length);
    const add = async (label) => {
      await page.keyboard.press('Escape');
      const at = await page.evaluate(() => { const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data && g.__data__.data.proband); g.scrollIntoView({ block: 'center' }); const r = g.querySelector('.indi_rect').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      await page.mouse.click(...at); await page.waitForTimeout(300);
      await page.locator('#node_menu .nm-btn', { hasText: label }).first().click(); await page.waitForTimeout(500);
    };
    const n = await family_(), mode = async (draw) => { await page.evaluate(d => gtView.set({ draw: d }), draw); await page.waitForTimeout(500); };
    await add('Frère'); await mode(await page.evaluate(() => !gtView.drawMode()));
    assert.strictEqual(await family_(), n + 1); assert.strictEqual(await drawn(), n + 1, 'first change of mode');
    await add('Sœur'); await mode(await page.evaluate(() => !gtView.drawMode()));
    assert.strictEqual(await drawn(), n + 2, 'second change of mode');
    await end(t);
  });
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
