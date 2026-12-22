// GenoTree was merged into GeneTree (December 2026): its former addresses (genotree/*.html) go to GeneTree's pages,
// no page links to them any more, and a family left in the browser by its former button is removed.
//   node tests/former_addresses.js http://localhost:8000/GeneTree/
const assert = require('assert');
const { chromium } = require('playwright');

const base = (process.argv[2] || 'http://localhost:8000/GeneTree/').replace(/\/?$/, '/');
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 5).join('\n     ')); }
}

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext()).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  for (const [from, to] of [['', 'tool.html'], ['index.html', 'tool.html'], ['tool.html', 'tool.html'], ['tool.html?from=genetree', 'tool.html'], ['medecin.html', 'tool.html'],
    ['questionnaire.html', 'docs/patient.html'], ['biometrie.html', 'biometrie.html']])
    await test('genotree/' + from + ' -> ' + to, async () => {
      await page.goto(base + 'biometrie.html');
      await page.evaluate(() => localStorage.setItem('genetree_to_genotree', '{"at":1,"rows":[{"Name":"X"}]}'));
      errors.length = 0;
      await page.goto(base + 'genotree/' + from);
      await page.waitForURL(u => !u.pathname.includes('/genotree/'), { waitUntil: 'load', timeout: 15000 });
      assert.strictEqual(page.url(), base + to);
      if (to === 'tool.html') {
        await page.waitForFunction(() => window.gtView);
        assert.ok(await page.evaluate(() => gtView.drawMode()), 'the drawing mode, the closest to GenoTree');
        await page.evaluate(() => gtView.set({ draw: false }));
        await page.reload({ waitUntil: 'load' });
        assert.ok(!(await page.evaluate(() => gtView.drawMode())), 'turned off, it stays off after a reload');
      }
      assert.strictEqual(await page.evaluate(() => localStorage.getItem('genetree_to_genotree')), null, 'nothing left in the browser');
      assert.deepStrictEqual(errors, []);
    });
  for (const p of ['', 'tool.html', 'phenotype.html', 'biometrie.html', 'docs/patient.html', 'docs/guide.html', 'docs/about.html'])
    await test('no link to GenoTree: ' + (p || 'the home page'), async () => {
      await page.goto(base + p, { waitUntil: 'networkidle' });
      assert.strictEqual(await page.locator('a[href*="genotree/"], #openGenoTree').count(), 0);
    });
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
