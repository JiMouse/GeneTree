// The menu "Affichage" of the tool page (js/view-settings.js): the parts of the page shown or hidden,
// and the drawing mode (the pedigree alone, as tall as the window, the person's editor on its right).
//   node tests/tool-page/view_settings.js http://localhost:8000/GeneTree/tool.html
const assert = require('assert');
const { chromium, openTool } = require('./harness');

const url = process.argv[2] || 'http://localhost:8000/GeneTree/tool.html';
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 4).join('\n     ')); }
}

// what can be seen: the parts of the page, the title, the footer, where the "Export ..." menu is
const shown = (page) => page.evaluate(() => {
  const vis = s => { const e = document.querySelector(s); return !!(e && e.offsetParent !== null && e.getBoundingClientRect().height > 0); };
  return {
    freetext: vis('#freeText'), table: vis('#dataTable'), pedigree: vis('#pedigrees'), story: vis('#story'),
    title: vis('.jumbotron'), footer: vis('.footer'),
    exportUnderDrawing: !!document.querySelector('#pedigreeButtons #exportMenu'),
    exportVisible: vis('#export'),
    boxes: [...document.querySelectorAll('#viewPanel input[data-gt-view]')].map(i => i.getAttribute('data-gt-view') + (i.checked ? '+' : '-')).join(' '),
    draw: document.getElementById('viewDrawMode').checked
  };
});
const openMenu = async (page) => { if (!(await page.isVisible('#viewPanel'))) await page.click('#viewMenu'); };
const closeMenu = (page) => page.keyboard.press('Escape').then(() => page.mouse.click(5, 300));

// the screen box of a person of the drawing, found by the name the table gives him/her
const personBox = (page, name) => page.evaluate(n => {
  const g = [...document.querySelectorAll('#pedigrees .diagram > g')].find(g => g.__data__ && g.__data__.data && g.__data__.data.display_name === n);
  if (!g) return null;
  const r = g.getBoundingClientRect();
  return { x: r.x, y: r.y, width: r.width, height: r.height };
}, name);

(async () => {
  const browser = await chromium.launch();

  await test('1. by default every part is shown, every box ticked, the drawing mode off', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await openMenu(page);
    const s = await shown(page);
    assert.deepStrictEqual([s.freetext, s.table, s.pedigree, s.story, s.title, s.footer], [true, true, true, true, true, true], JSON.stringify(s));
    assert.strictEqual(s.boxes, 'freetext+ table+ pedigree+ story+');
    assert.strictEqual(s.draw, false);
    assert.ok(!s.exportUnderDrawing, 'the Export menu under the table');
    assert.match(await page.textContent('#viewMenu'), /Affichage/);
    assert.match(await page.textContent('#viewDrawModeText'), /Mode dessin/);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('2. one part hidden at a time, the others kept; the choice kept after reloading', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await openMenu(page);
    await page.uncheck('#viewPanel input[data-gt-view="freetext"]');
    await page.uncheck('#viewPanel input[data-gt-view="story"]');
    assert.ok(await page.isVisible('#viewPanel'), 'the menu stays open while boxes are ticked');
    let s = await shown(page);
    assert.deepStrictEqual([s.freetext, s.table, s.pedigree, s.story, s.title], [false, true, true, false, true], JSON.stringify(s));
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    s = await shown(page);
    assert.deepStrictEqual([s.freetext, s.table, s.pedigree, s.story], [false, true, true, false], 'after reloading: ' + JSON.stringify(s));
    assert.strictEqual(s.boxes, 'freetext- table+ pedigree+ story-');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('3. the drawing mode: the pedigree alone, as tall as the window, nothing to scroll; the Export menu under the drawing', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await openMenu(page);
    await page.check('#viewDrawMode');
    await closeMenu(page);
    await page.waitForTimeout(300);
    const s = await shown(page);
    assert.deepStrictEqual([s.freetext, s.table, s.pedigree, s.story, s.title, s.footer], [false, false, true, false, false, false], JSON.stringify(s));
    assert.strictEqual(s.boxes, 'freetext- table- pedigree+ story-');
    assert.ok(s.exportUnderDrawing && s.exportVisible, 'the Export menu under the drawing');
    const m = await page.evaluate(() => ({
      svg: $('#pedigree > svg').height(), inner: innerHeight, page: document.documentElement.scrollHeight,
      buttons: document.getElementById('pedigreeButtons').getBoundingClientRect().bottom, fits: gtZoom.fitsInView(opts)
    }));
    // the window is 1000 px tall: the bar of the site, the menu bar and the buttons take less than 300 px
    assert.ok(m.svg >= m.inner - 300, 'the drawing as tall as the window allows: ' + m.svg);
    assert.ok(m.page <= m.inner, 'nothing to scroll: page ' + m.page + ', window ' + m.inner);
    assert.ok(m.buttons <= m.inner, 'the buttons under the drawing in view: ' + m.buttons);
    assert.ok(m.fits, 'the family inside the drawing');
    // the "Export ..." menu still works where it went: a PED file
    await page.click('#export');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#savePed')]);
    assert.match(dl.suggestedFilename(), /^GeneTree_ped_/);
    // kept after reloading
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    const r = await shown(page);
    assert.ok(r.draw && !r.title && !r.table && r.pedigree, 'after reloading: ' + JSON.stringify(r));
    const after = await page.evaluate(() => ({ page: document.documentElement.scrollHeight, inner: innerHeight, svg: $('#pedigree > svg').height(), dh: gtView.drawingHeight() }));
    assert.ok(after.page <= after.inner, 'nothing to scroll after reloading: ' + JSON.stringify(after));
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('4. in the drawing mode a click on a person opens his/her editor on the right; a son added reaches the hidden table and the text', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await openMenu(page);
    await page.check('#viewDrawMode');
    await closeMenu(page);
    const rows = await page.evaluate(() => hot.countRows());
    const b = await personBox(page, 'Index');
    assert.ok(b, 'the index case drawn');
    await page.mouse.click(b.x + b.width / 2, b.y + 12);
    await page.waitForTimeout(400);
    assert.ok(await page.isVisible('#pedigree_side .nm-editor'), 'the editor docked on the right');
    const side = await page.evaluate(() => ({ side: document.getElementById('pedigree_side').getBoundingClientRect().left,
      draw: document.querySelector('#pedigree > svg').getBoundingClientRect().right }));
    assert.ok(side.side >= side.draw, 'the editor on the right of the drawing: ' + JSON.stringify(side));
    await page.click('.nm-menu .nm-btn:has-text("Fils")');
    await page.waitForTimeout(500);
    assert.strictEqual(await page.evaluate(() => hot.countRows()), rows + 2, 'a son (and his mother) in the table');
    // shown again: the table and the text have the son
    await openMenu(page);
    await page.uncheck('#viewDrawMode');
    await closeMenu(page);
    await page.waitForTimeout(300);
    const s = await shown(page);
    assert.ok(s.table && s.story && s.freetext && s.title && !s.exportUnderDrawing, JSON.stringify(s));
    assert.match(await page.textContent('#story'), /fils/i);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('5. a part ticked in the drawing mode ends it; the pedigree hidden then shown is drawn and fitted again', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await openMenu(page);
    await page.check('#viewDrawMode');
    await page.check('#viewPanel input[data-gt-view="table"]');
    let s = await shown(page);
    assert.ok(!s.draw && s.table && s.pedigree && !s.story && !s.freetext && s.title, 'the drawing mode left: ' + JSON.stringify(s));
    assert.ok(!s.exportUnderDrawing, 'the Export menu back under the table');
    // the pedigree hidden, a family loaded meanwhile, the pedigree shown again
    await page.uncheck('#viewPanel input[data-gt-view="pedigree"]');
    await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, require('./fixtures/courrier-oncogenetique.json'));
    await page.waitForTimeout(500);
    await page.check('#viewPanel input[data-gt-view="pedigree"]');
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => ({ fits: gtZoom.fitsInView(opts), w: $('#pedigree > svg').width(),
      people: document.querySelectorAll('#pedigrees .diagram > g').length }));
    assert.ok(m.people > 5 && m.w > 300 && m.fits, JSON.stringify(m));
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('6. the free text works with the table hidden', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await openMenu(page);
    await page.uncheck('#viewPanel input[data-gt-view="table"]');
    await closeMenu(page);
    await page.fill('#freeText', 'Elle a 2 sœurs. Sa mère a eu un cancer du sein à 52 ans.');
    await page.click('#freeTextAnalyse');
    await page.click('#freeTextApply');
    await page.waitForTimeout(600);
    const rows = await page.evaluate(() => hot.getSourceData());
    assert.strictEqual(rows.filter(r => /S(œ|oe)ur/i.test(r.Name || '')).length, 2, rows.map(r => r.Name).join(', '));
    assert.ok(rows.some(r => r.Disease1 === 'cancer_sein' && String(r.Age1) === '52'), 'the mother\'s cancer');
    assert.match(await page.textContent('#story'), /sein/);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('7. in English', async () => {
    const { ctx, page, errors } = await openTool(browser, url, 'eng');
    await openMenu(page);
    assert.match(await page.textContent('#viewMenu'), /View/);
    const labels = await page.$$eval('#viewPanel .gt-view-item', ls => ls.map(l => l.textContent.trim()));
    assert.deepStrictEqual(labels.slice(0, 5), ['Free text', 'Table', 'Pedigree', 'Clinical history', 'Drawing mode']);   // then the section Drawing (drawing_settings.js)
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
