// Consultand and carriers (as in GenoTree): the boxes of the person editor, the drawing (Bennett: an arrow on the
// right of the consultand, a dot for a carrier, a ring for an obligate carrier), the table and the files.
//   node tests/tool-page/consultand_carrier.js http://localhost:8000/GeneTree/tool.html
const assert = require('assert');
const { chromium, openTool } = require('./harness');

const url = process.argv[2] || 'http://localhost:8000/GeneTree/tool.html';
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 4).join('\n     ')); }
}

// a click on a person of the drawing, found by the name the table gives him/her: the editor opens docked
async function openPerson(page, name) {
  const b = await page.evaluate(n => {
    const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data && g.__data__.data.display_name === n);
    g.scrollIntoView({ block: 'center' });
    const r = g.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 12 };
  }, name);
  await page.mouse.click(b.x, b.y);
  await page.waitForSelector('#person_details');
}
const drawn = (page) => page.evaluate(() => {
  const who = (el) => { let g = el.closest('g'); while (g && !(g.__data__ && g.__data__.data)) g = g.parentNode.closest('g'); return g ? g.__data__.data.display_name : null; };
  const near = (line) => {      // the person whose symbol the arrow points to
    const x = +line.getAttribute('x2'), y = +line.getAttribute('y2');
    let best = null, d = Infinity;
    document.querySelectorAll('#pedigree .diagram > g').forEach(g => { const n = g.__data__; if (!n || !n.data || n.data.hidden) return;
      const e = Math.hypot(n.x - x, n.y - y); if (e < d) { d = e; best = n.data.display_name; } });
    return best;
  };
  return {
    carrier: [...document.querySelectorAll('#pedigree circle.carrier')].map(who),
    obligate: [...document.querySelectorAll('#pedigree circle.obligate')].map(who),
    consultand: [...document.querySelectorAll('#pedigree line.consultand-arrow')].map(near),
    proband: [...document.querySelectorAll('#pedigree line.proband-arrow')].map(near),
  };
});
const tick = (page, id) => page.click('label.nm-chip:has(#' + id + ')');
const row = (page, name) => page.evaluate(n => { tableTreeSync.toTable(); return hot.getSourceData().find(r => r.Name === n); }, name);

(async () => {
  const browser = await chromium.launch();

  await test('1. the editor: consultand, carrier, obligate carrier; drawn, in the table, one Undo step each', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await openPerson(page, 'Père');
    assert.match(await page.textContent('#person_details'), /Cas index, consultant et porteur/);
    assert.deepStrictEqual(await page.$$eval('#person_details .nm-chip input[name="consultand"], #person_details .nm-chip input[name="carrier"], #person_details .nm-chip input[name="obligate"]',
      bs => bs.map(b => b.closest('label').textContent.trim())), ['Consultant(e)', 'Porteur(se)', 'Porteur(se) obligatoire']);
    await tick(page, 'id_consultand');
    await page.waitForTimeout(300);
    let d = await drawn(page);
    assert.deepStrictEqual(d.consultand, ['Père'], 'the arrow of the consultand');
    assert.deepStrictEqual(d.proband, ['Index'], 'the arrow of the index case kept');
    assert.strictEqual((await row(page, 'Père')).consultand, true);
    await openPerson(page, 'Mère');
    await tick(page, 'id_carrier');
    await page.waitForTimeout(300);
    d = await drawn(page);
    assert.deepStrictEqual([d.carrier, d.obligate], [['Mère'], []]);
    // obligate carrier: the carrier box unticked, the ring instead of the dot
    await tick(page, 'id_obligate');
    await page.waitForTimeout(300);
    assert.ok(!(await page.isChecked('#id_carrier')), 'one kind of carrier at a time');
    d = await drawn(page);
    assert.deepStrictEqual([d.carrier, d.obligate], [[], ['Mère']]);
    const r = await row(page, 'Mère');
    assert.ok(r.obligate === true && !r.carrier, JSON.stringify(r));
    // not listed again with the other details of the editor
    assert.strictEqual(await page.locator('#person_details input[name="obligate"]').count(), 1);
    // Undo: back to the carrier, then to nothing
    await page.click('#pedigree_history .fa-undo');
    await page.waitForTimeout(300);
    d = await drawn(page);
    assert.deepStrictEqual([d.carrier, d.obligate], [['Mère'], []], 'one Undo step');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('2. kept in the GeneTree file, read back from it; the table\'s other columns unchanged', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    const rows = await page.evaluate(() => hot.getSourceData());
    const father = rows.find(r => r.Name === 'Père'), mother = rows.find(r => r.Name === 'Mère');
    father.carrier = true; mother.obligate = true; rows.find(r => r.Name === 'Index').consultand = true;
    await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, rows);
    await page.waitForTimeout(300);
    const d = await drawn(page);
    assert.deepStrictEqual([d.carrier, d.obligate, d.consultand], [['Père'], ['Mère'], ['Index']]);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportJson0')]);
    const saved = JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8'));
    const by = n => saved.find(r => r.Name === n);
    assert.ok(by('Père').carrier === true && by('Mère').obligate === true && by('Index').consultand === true, JSON.stringify(saved));
    // opened again: the same drawing
    await page.evaluate(() => sessionStorage.clear());
    await page.setInputFiles('#submitLoad', await dl.path());
    await page.waitForTimeout(800);
    const again = await drawn(page);
    assert.deepStrictEqual([again.carrier, again.obligate, again.consultand], [['Père'], ['Mère'], ['Index']]);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('3. in English', async () => {
    const { ctx, page, errors } = await openTool(browser, url, 'eng');
    await openPerson(page, 'Father');
    assert.match(await page.textContent('#person_details'), /Index case, consultand and carrier/);
    assert.deepStrictEqual(await page.$$eval('#person_details input[name="consultand"], #person_details input[name="carrier"], #person_details input[name="obligate"]',
      bs => bs.map(b => b.closest('label').textContent.trim())), ['Consultand', 'Carrier', 'Obligate carrier']);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
