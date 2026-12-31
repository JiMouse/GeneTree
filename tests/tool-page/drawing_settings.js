// The section "Dessin" of the menu Affichage (js/view-settings.js, js/pedigree.js):
// the generations numbered, the sibship by birth order, a person drawn twice, the legend of the diseases on
// the drawing (moved with the mouse, under the family in the picture), the spacing; and the block of the ages,
// diseases and comment of a person moved with the mouse (Labels), taken anywhere on it.
//   node tests/tool-page/drawing_settings.js http://localhost:8000/GeneTree/tool.html
const assert = require('assert');
const path = require('path');
const { chromium, openTool } = require('./harness');

const url = process.argv[2] || 'http://localhost:8000/GeneTree/tool.html';
const EX = path.join(__dirname, 'fixtures/genotree-examples');
const MCP = path.join(__dirname, 'fixtures/pedigree-mcp-v1.json');
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 5).join('\n     ')); }
}

const openMenu = async (page) => { if (!(await page.isVisible('#viewPanel'))) await page.click('#viewMenu'); };
async function open(browser, file) {
  const t = await openTool(browser, url);
  await t.page.evaluate(() => gtView.set({ draw: true }));
  if (file) { await t.page.setInputFiles('#submitLoad', file); await t.page.waitForTimeout(1000); }
  return t;
}
// the x of each person drawn, by name
const xs = (page) => page.evaluate(() => {
  const o = {};
  document.querySelectorAll('#pedigree .diagram > g').forEach(g => { const d = g.__data__; if (d && d.data && !d.data.hidden) o[d.data.display_name] = Math.round(d.x); });
  return o;
});

(async () => {
  const browser = await chromium.launch();

  await test('1. the section Dessin of the menu: its boxes as the defaults (numbers off, birth order, twice, legend on), the spacing at 100 %', async () => {
    const { ctx, page, errors } = await open(browser);
    await openMenu(page);
    const s = await page.evaluate(() => ({
      boxes: [...document.querySelectorAll('#viewPanel input[data-gt-draw][type=checkbox]')].map(i => i.getAttribute('data-gt-draw') + (i.checked ? '+' : '-')).join(' '),
      spacing: document.querySelector('#viewPanel input[data-gt-draw=spacing]').value,
      title: document.getElementById('viewDrawingTitle').textContent, value: document.getElementById('viewSpacingValue').textContent
    }));
    assert.deepStrictEqual(s, { boxes: 'generation_numbers- sort_by_birth+ draw_twice+ show_legend+ hide_names- use_patterns- show_onco-', spacing: '100', title: 'Dessin', value: '100 %' });
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('2. the generations numbered I to IV on the left of the drawing, in the picture too; kept after reloading; no Undo step', async () => {
    const { ctx, page, errors } = await open(browser, path.join(EX, '21-complex-pedigree.json'));
    const steps = await page.evaluate(() => gtHistory.size(opts));
    await openMenu(page);
    await page.check('#viewPanel input[data-gt-draw=generation_numbers]');
    await page.waitForTimeout(400);
    const nums = await page.$$eval('#pedigree .diagram text.gen-number', t => t.map(x => [x.textContent, +x.getAttribute('x'), +x.getAttribute('y')]));
    assert.deepStrictEqual(nums.map(n => n[0]), ['I', 'II', 'III', 'IV']);
    const left = Math.min(...Object.values(await xs(page)));
    assert.ok(nums.every(n => n[1] < left), 'on the left of everyone');
    assert.ok(nums[0][2] < nums[1][2] && nums[1][2] < nums[3][2]);
    assert.strictEqual(await page.evaluate(() => gtHistory.size(opts)), steps, 'no Undo step');
    const svg = await page.evaluate(() => new XMLSerializer().serializeToString(gtExport.exportSvg(opts).get(0)));
    assert.match(svg, /class="gen-number"[^>]*>IV</);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    assert.strictEqual(await page.locator('#pedigree text.gen-number').count() > 0, true, 'kept');
    await page.evaluate(() => gtView.setDrawing({ generation_numbers: false }));
    assert.strictEqual(await page.locator('#pedigree text.gen-number').count(), 0);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('3. the sibship by birth order: the eldest on the left; unticked, the order of the table', async () => {
    const { ctx, page, errors } = await open(browser, path.join(__dirname, 'fixtures/fratrie-annees.json'));
    const sibs = ['Index', 'Cadet', 'Aînée', 'Benjamin'];
    const order = async () => { const x = await xs(page); return sibs.slice().sort((a, b) => x[a] - x[b]); };
    assert.deepStrictEqual(await order(), ['Aînée', 'Index', 'Cadet', 'Benjamin'], 'by year of birth');
    await page.evaluate(() => gtView.setDrawing({ sort_by_birth: false }));
    assert.deepStrictEqual(await order(), ['Index', 'Cadet', 'Aînée', 'Benjamin'], 'the order of the table');
    await page.evaluate(() => gtView.setDrawing({ sort_by_birth: true }));
    assert.deepStrictEqual(await order(), ['Aînée', 'Index', 'Cadet', 'Benjamin']);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('4. a person drawn twice (Bennett) only while the box is ticked', async () => {
    const { ctx, page, errors } = await open(browser, path.join(__dirname, 'fixtures/layout/10-familles-croisees.json'));
    const ghosts = () => page.evaluate(() => Object.keys(ptree.ghosts[opts.targetDiv] || {}).length);
    assert.ok(await ghosts() > 0, 'a copy with the default');
    await page.evaluate(() => gtView.setDrawing({ draw_twice: false }));
    assert.strictEqual(await ghosts(), 0);
    await page.evaluate(() => gtView.setDrawing({ draw_twice: true }));
    assert.ok(await ghosts() > 0);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('5. the legend: the diseases of the family, moved with the mouse and kept there, hidden when unticked; under the family in the picture', async () => {
    const { ctx, page, errors } = await open(browser, MCP);
    const legend = () => page.evaluate(() => {
      const g = document.querySelector('#pedigree svg > g.gt-legend');
      return g && { items: [...g.querySelectorAll('text')].map(t => t.textContent), t: g.getAttribute('transform') };
    });
    const l = await legend();
    assert.deepStrictEqual(l.items, ['Légende', 'Cancer du sein', 'Cancer de la prostate', 'Type 2 diabetes', 'Conducteur/trice : BRCA2', 'Conducteur/trice', 'Test positif, pas de maladie : BRCA2', 'AFAB', 'Sexe féminin assigné à la naissance', 'D', "Don de gamètes ou d'embryon"]);
    assert.strictEqual(l.t, 'translate(12,12)');
    const box = await page.locator('#pedigree g.gt-legend').boundingBox();
    const view = await page.evaluate(() => d3.zoomTransform(document.querySelector('#pedigree svg')).toString());
    await page.mouse.move(box.x + 20, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + 120, box.y + 60, { steps: 6 });
    await page.mouse.up();
    assert.strictEqual((await legend()).t, 'translate(112,62)');
    assert.strictEqual(await page.evaluate(() => d3.zoomTransform(document.querySelector('#pedigree svg')).toString()), view, 'the drawing not moved');
    // drawn again (a person added): in the same place
    await page.evaluate(() => { opts.dataset = ptree.copy_dataset(gtHistory.current(opts)); ptree.rebuild(opts); });
    assert.strictEqual((await legend()).t, 'translate(112,62)');
    // the picture: the legend under the family, not where it is on the screen
    const svg = await page.evaluate(() => { const s = gtExport.exportSvg(opts).get(0); return { screen: !!s.querySelector('.gt-legend'), exp: [...s.querySelectorAll('.gt-legend-export text')].map(t => t.textContent) }; });
    assert.deepStrictEqual(svg, { screen: false, exp: ['Légende', 'Cancer du sein', 'Cancer de la prostate', 'Type 2 diabetes', 'Conducteur/trice : BRCA2', 'Conducteur/trice', 'Test positif, pas de maladie : BRCA2', 'AFAB', 'Sexe féminin assigné à la naissance', 'D', "Don de gamètes ou d'embryon"] });
    await page.evaluate(() => gtView.setDrawing({ show_legend: false }));
    assert.strictEqual(await legend(), null);
    assert.strictEqual(await page.evaluate(() => !!gtExport.exportSvg(opts).get(0).querySelector('.gt-legend-export')), false);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('6. no legend without a disease; none on the print\'s drawing', async () => {
    const { ctx, page, errors } = await open(browser);
    assert.strictEqual(await page.locator('#pedigree g.gt-legend').count(), 0);
    await page.evaluate(() => { const d = ptree.copy_dataset(gtHistory.current(opts)); d.find(p => p.proband).cancer_sein_diagnosis_age = '40'; opts.dataset = d; ptree.rebuild(opts); });
    assert.strictEqual(await page.locator('#pedigree g.gt-legend').count(), 1);
    await page.evaluate(() => gtExport.printRender(opts));
    assert.strictEqual(await page.locator('#print_render g.gt-legend').count(), 0);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('7. the spacing: wider at 150 %, tighter at 70 %, back at 100 %', async () => {
    const { ctx, page, errors } = await open(browser, path.join(EX, '21-complex-pedigree.json'));
    const width = async () => { const x = Object.values(await xs(page)); return Math.max(...x) - Math.min(...x); };
    const w100 = await width();
    await openMenu(page);
    await page.locator('#viewPanel input[data-gt-draw=spacing]').fill('150');
    assert.strictEqual(await page.textContent('#viewSpacingValue'), '150 %');
    await page.waitForTimeout(300);
    const w150 = await width();
    await page.evaluate(() => gtView.setDrawing({ spacing: 0.7 }));
    const w70 = await width();
    assert.ok(w150 > w100 * 1.3 && w70 < w100 * 0.8, [w70, w100, w150].join());
    assert.strictEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('genetree_drawing'))).spacing, 0.7);
    await page.evaluate(() => gtView.setDrawing({ spacing: 1 }));
    assert.strictEqual(await width(), w100);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('8. the block of the ages, diseases and comment: moved with the mouse (one Undo step, in the table), put back by a double-click', async () => {
    const { ctx, page, errors } = await open(browser, MCP);
    const at = () => page.evaluate(() => { const g = document.querySelector('#pedigree .gt-labels[data-person="5"]'); const r = g.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, t: g.getAttribute('transform'), texts: [...g.querySelectorAll('text')].map(t => t.textContent) }; });
    const b = await at();
    assert.deepStrictEqual(b.texts.slice(0, 2), ['56 ans', 'ca. sein: 45, 52']);
    const steps = await page.evaluate(() => gtHistory.size(opts));
    await page.mouse.move(b.x, b.y); await page.mouse.down(); const S = await page.evaluate(() => opts.symbol_size); await page.mouse.move(b.x + S, b.y + S, { steps: 5 }); await page.mouse.up();
    await page.waitForTimeout(700);
    assert.strictEqual(await page.evaluate(() => gtHistory.size(opts)), steps + 1);
    assert.strictEqual(await page.evaluate(() => hot.getSourceData().find(r => r.IndivID == '5').Labels), '1,1');
    assert.match((await at()).t, new RegExp('^translate\\(' + S + ',' + S + '\\)$'));
    assert.strictEqual(await page.isVisible('#node_properties'), false, 'no editor opened by the move');
    const c = await at();
    await page.mouse.dblclick(c.x, c.y);
    await page.waitForTimeout(700);
    assert.strictEqual((await at()).t, null);
    assert.strictEqual(await page.evaluate(() => hot.getSourceData().find(r => r.IndivID == '5').Labels), undefined);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('9. in English', async () => {
    const { ctx, page, errors } = await openTool(browser, url, 'eng');
    await page.evaluate(() => gtView.set({ draw: true }));
    await page.setInputFiles('#submitLoad', MCP); await page.waitForTimeout(1000);
    await openMenu(page);
    assert.deepStrictEqual(await page.evaluate(() => ['viewDrawingTitle', 'viewGenNumbers', 'viewBirthOrder', 'viewDrawTwice', 'viewLegend', 'viewSpacing'].map(i => document.getElementById(i).textContent)),
      ['Drawing', 'Generation numbers (I, II, III)', 'Sort siblings by birth order', 'Draw a person twice to avoid a crossing', 'Legend on the drawing', 'Spacing']);
    assert.deepStrictEqual((await page.$$eval('#pedigree g.gt-legend text', t => t.map(x => x.textContent))).slice(0, 3), ['Legend', 'Breast cancer', 'Prostate cancer']);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('10. the block of texts taken anywhere, the names not shown: never the person instead, never hidden under the mouse; a small shake is a click; moved over someone, taken again', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    // no name under the symbols: the block is high, on the box of the person
    await page.evaluate(() => { sessionStorage.setItem('__keep', '1'); sessionStorage.setItem('__a4_default', '1'); localStorage.removeItem('genetree_a4'); });
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
    await page.evaluate(() => {
      gtView.set({ draw: true });
      const d = ptree.copy_dataset(gtHistory.current(opts)), p = d.find(x => x.proband);
      gtNodes.addToLegend(opts, "Cancer de l'oesophage", true);
      d.find(x => x.name === p.father)["Cancer de l'oesophage_diagnosis_age"] = '';
      d.find(x => x.name === p.mother).cancer_sein_diagnosis_age = '60';
      opts.dataset = d; ptree.rebuild(opts);
    });
    await page.waitForTimeout(700);
    // the block of a person: its middle, the opacity of its texts, the points of it that the mouse gives to something else
    const block = (who) => page.evaluate(who => {
      const p = gtHistory.current(opts).find(x => x.proband), g = document.querySelector('#pedigree .gt-labels[data-person="' + p[who] + '"]'), r = g.getBoundingClientRect(), lost = [];
      for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) { const e = document.elementFromPoint(r.x + r.width * i / 10, r.y + r.height * j / 10); if (!g.contains(e)) lost.push(e && e.getAttribute('class')); }
      const q = gtHistory.current(opts).find(x => x.name === p[who]);
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, lost, seen: [...g.querySelectorAll('text')].every(t => getComputedStyle(t).opacity === '1'),
        box: +getComputedStyle(g.parentNode.querySelector('.indi_rect')).opacity, labels: q.Labels, position: q.Position };
    }, who);
    const drag = async (from, dx, dy) => { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(from.x + dx, from.y + dy, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(700); };
    for (const who of ['father', 'mother']) {
      const b = await block(who);
      assert.deepStrictEqual(b.lost, [], who);
      await page.mouse.move(b.x, b.y);
      const over = await block(who);
      assert.deepStrictEqual([over.seen, over.box], [true, 0], who + ': the texts seen, the box of the person not');
    }
    // on the symbol: the box of the person, the texts still there
    const symbol = await page.evaluate(() => { const p = gtHistory.current(opts).find(x => x.proband), r = document.querySelector('#pedigree .gt-labels[data-person="' + p.mother + '"]').parentNode.querySelector('.indi_rect').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await page.mouse.move(...symbol);
    const on = await block('mother');
    assert.deepStrictEqual([on.seen, on.box], [true, 0.2]);
    const steps = await page.evaluate(() => gtHistory.size(opts));
    await drag(on, 2, 1);
    assert.deepStrictEqual([(await block('mother')).labels, await page.evaluate(() => gtHistory.size(opts))], [undefined, steps], 'a shake moves nothing');
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    // the texts of the father put on the symbol of the mother, then taken from there
    const father = await block('father');
    const at = await page.evaluate(() => { const p = gtHistory.current(opts).find(x => x.proband), r = document.querySelector('#pedigree .gt-labels[data-person="' + p.mother + '"]').parentNode.querySelector('.indi_rect').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await drag(father, at.x - father.x, at.y - father.y);
    const moved = await block('father');
    assert.ok(moved.labels && !moved.position, JSON.stringify(moved));
    assert.deepStrictEqual(moved.lost, [], 'on the mother');
    await drag(moved, 0, 90);
    const again = await block('father');
    assert.ok(again.labels !== moved.labels && !again.position && !(await block('mother')).position, JSON.stringify([moved, again]));
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
