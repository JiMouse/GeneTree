// "Ouvrir dans GenoTree": the tree on screen in GeneTree's tool opened in GenoTree (v2), in a new tab.
//
// Needs the site as GitHub Pages serves it: tool.html and genotree/ (genotree-src built) side by side.
//   cd genotree-src && npm run build && cd ..
//   mkdir -p /tmp/site/GeneTree && for f in *; do ln -sfn "$PWD/$f" /tmp/site/GeneTree/; done
//   ln -sfn "$PWD/genotree-src/dist" /tmp/site/GeneTree/genotree
//   (cd /tmp/site && python3 -m http.server 8010 &)
//   node tests/tool-page/genotree_link.js http://localhost:8010/GeneTree/tool.html
const assert = require('assert');
const path = require('path');
const { chromium, openTool } = require('./harness');

const url = process.argv[2] || 'http://localhost:8010/GeneTree/tool.html';
const KEY = 'genetree_to_genotree';
let pass = 0, fail = 0;
// harness.js fixes the date of the tool's page, not of the tab GenoTree opens in: the real clock for both
const realClock = (page) => page.evaluate(() => { Date.now = () => Math.round(performance.timeOrigin + performance.now()); });
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 4).join('\n     ')); }
}

// what GenoTree drew: the texts of its SVG (names, diseases and ages)
const genoTreeNames = (page) => page.evaluate(() => [...document.querySelectorAll('svg text')].map(t => t.textContent).join('|'));

(async () => {
  const browser = await chromium.launch();

  await test('1. the family loaded in GeneTree opens in GenoTree, with its diseases and HPO signs; nothing left in the browser', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    const fixture = require('./fixtures/courrier-oncogenetique.json');
    await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, fixture);
    await page.waitForTimeout(800);
    const rows = await page.evaluate(() => JSON.parse(JSON.stringify(hot.getSourceData())));
    assert.ok(rows.length > 5, 'family loaded: ' + rows.length);
    // an HPO sign on the index case, as the window Phénotype HPO saves it
    await page.evaluate(() => {
      const d = hot.getSourceData(); const i = d.findIndex(r => String(r.IndivID) === '1');
      d[i].phenotype = { hpo: [{ id: 'HP:0001250', label: 'Seizure', observed: true }] };
      hot.loadData(d); tableTreeSync.toTree();
    });
    await realClock(page);
    const label = (await page.textContent('#openGenoTree')).trim();
    assert.match(label, /Ouvrir dans GenoTree/);
    const [tab] = await Promise.all([ctx.waitForEvent('page'), page.click('#openGenoTree')]);
    await tab.waitForLoadState('networkidle');
    await tab.waitForTimeout(2500);
    assert.ok(!/from=genetree/.test(tab.url()), 'the address no longer asks for the tree: ' + tab.url());
    assert.strictEqual(await tab.evaluate(k => localStorage.getItem(k), KEY), null, 'the rows removed from the browser');
    const text = await genoTreeNames(tab);
    // every person with a name typed in GeneTree is drawn by GenoTree
    const named = rows.filter(r => r.Name && !/sans enfant/i.test(r.Name)).map(r => String(r.Name).replace(/\s+/g, ''));
    const missing = named.filter(n => !text.replace(/\s+/g, '').includes(n));
    assert.deepStrictEqual(missing, [], 'names missing in GenoTree');
    for (const t of ['Mélanome: 56', 'Mélanome: 62', 'Cancer du côlon: 45', 'lymphome'])
      assert.ok(text.includes(t), 'drawn in GenoTree: ' + t);
    // saved again from GenoTree as a GeneTree file: the same people, diseases and ages, the HPO sign kept
    const [dl] = await Promise.all([tab.waitForEvent('download'), tab.getByRole('button', { name: /^GeneTree$/i }).click()]);
    const back = JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8'));
    const key = r => [r.Name, r.Sex, r.Deceased, r.Disease1, r.Age1, r.Disease2, r.Age2, r.Disease3, r.Age3].map(v => String(v ?? '')).join('|');
    assert.deepStrictEqual(back.map(key).sort(), rows.map(key).sort());
    const index = back.find(r => r.proband || String(r.IndivID) === '1');
    assert.deepStrictEqual((index.phenotype && index.phenotype.hpo || []).map(h => h.id), ['HP:0001250'], 'HPO sign kept');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('2. a reload of GenoTree, or a second tab, opens the default family, not the tree again', async () => {
    const { ctx, page } = await openTool(browser, url);
    await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, require('./fixtures/courrier-oncogenetique.json'));
    await realClock(page);
    const [tab] = await Promise.all([ctx.waitForEvent('page'), page.click('#openGenoTree')]);
    await tab.waitForLoadState('networkidle'); await tab.waitForTimeout(1500);
    assert.ok((await genoTreeNames(tab)).includes('Oncle pat'), 'the tree opened');
    await tab.goto(url.replace(/tool\.html.*$/, 'genotree/tool.html?from=genetree'), { waitUntil: 'networkidle' });
    await tab.waitForTimeout(1500);
    assert.ok(!(await genoTreeNames(tab)).includes('Oncle pat'), 'the default family after a reload');
    await ctx.close();
  });

  await test('3. rows left more than two minutes ago are not read, and are removed', async () => {
    const ctx = await browser.newContext();
    const tab = await ctx.newPage();
    const base = url.replace(/tool\.html.*$/, '');
    await tab.goto(base + 'genotree/tool.html', { waitUntil: 'networkidle' });
    await tab.evaluate(([k]) => localStorage.setItem(k, JSON.stringify({ at: Date.now() - 10 * 60 * 1000,
      rows: [{ FamID: 'X', Name: 'Zorglub', IndivID: '1', FathID: '0', MothID: '0', Sex: 'M', proband: true }] })), [KEY]);
    await tab.goto(base + 'genotree/tool.html?from=genetree', { waitUntil: 'networkidle' });
    await tab.waitForTimeout(1500);
    const text = await genoTreeNames(tab);
    assert.ok(text.length > 0, 'GenoTree drew its default family');
    assert.ok(!text.includes('Zorglub'), 'old rows not opened');
    assert.strictEqual(await tab.evaluate(k => localStorage.getItem(k), KEY), null);
    await ctx.close();
  });

  await test('5. a person moved in GeneTree is moved in GenoTree; saved again from GenoTree, the same Position', async () => {
    const { ctx, page } = await openTool(browser, url);
    const fixture = JSON.parse(JSON.stringify(require('./fixtures/courrier-oncogenetique.json')));
    const idx = fixture.find(r => r.proband === true || String(r.IndivID) === '1');
    idx.Position = '1.5,0.5';
    await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, fixture);
    await page.waitForTimeout(800);
    await realClock(page);
    const [tab] = await Promise.all([ctx.waitForEvent('page'), page.click('#openGenoTree')]);
    await tab.waitForLoadState('networkidle'); await tab.waitForTimeout(2500);
    const [dl] = await Promise.all([tab.waitForEvent('download'), tab.getByRole('button', { name: /^GeneTree$/i }).click()]);
    const back = JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8'));
    const i2 = back.find(r => String(r.IndivID) === String(idx.IndivID));
    assert.strictEqual(i2.Position, '1.5,0.5');
    assert.ok(!back.some(r => r !== i2 && r.Position), 'nobody else moved');
    await ctx.close();
  });

  await test('4. the English page: "Open in GenoTree"', async () => {
    const { ctx, page } = await openTool(browser, url, 'eng');
    assert.match((await page.textContent('#openGenoTree')).trim(), /Open in GenoTree/);
    await ctx.close();
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
