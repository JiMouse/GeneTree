// GenoTree was removed (December 2026): its former addresses (genotree/…) forward to the GeneTree page that replaces
// each one, the clinician interface in the drawing mode; nothing on GeneTree's pages leads to GenoTree any more.
//   node tests/tool-page/genotree_redirect.js http://localhost:8000/GeneTree/
const assert = require('assert');
const { chromium } = require('playwright');
const site = process.argv[2] || 'http://localhost:8000/GeneTree/';
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 4).join('\n     ')); }
}

(async () => {
  const browser = await chromium.launch();
  const open = async (path) => {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(site + path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    return { ctx, page, errors };
  };

  await test('1. the clinician interface of GenoTree (tool.html, medecin.html, the home page): GeneTree\'s tool, in the drawing mode', async () => {
    for (const path of ['genotree/tool.html', 'genotree/medecin.html', 'genotree/', 'genotree/tool.html?lang=en#x']) {
      const { ctx, page, errors } = await open(path);
      const u = new URL(page.url());
      assert.strictEqual(u.pathname, '/GeneTree/tool.html', path + ' → ' + page.url());
      assert.strictEqual(u.searchParams.get('vue'), 'dessin', path);
      if (/lang=en#x/.test(path)) assert.ok(u.searchParams.get('lang') === 'en' && u.hash === '#x', 'the query and the anchor kept: ' + page.url());
      assert.ok(await page.evaluate(() => gtView.drawMode()) && await page.isVisible('#pedigrees') && !(await page.isVisible('#dataTable')), 'drawing mode: ' + path);
      assert.deepStrictEqual(errors, [], path);
      await ctx.close();
    }
  });

  await test('2. the questionnaire and the growth assessment: GeneTree\'s pages', async () => {
    for (const [path, to] of [['genotree/questionnaire.html', '/GeneTree/docs/patient.html'], ['genotree/biometrie.html', '/GeneTree/biometrie.html']]) {
      const { ctx, page, errors } = await open(path);
      assert.strictEqual(new URL(page.url()).pathname, to, path + ' → ' + page.url());
      assert.deepStrictEqual(errors, [], path);
      await ctx.close();
    }
  });

  await test('3. without scripts too (the refresh of the page); the same Content-Security-Policy as GeneTree\'s pages', async () => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto(site + 'genotree/tool.html');
    await page.waitForURL(/\/GeneTree\/tool\.html\?vue=dessin$/, { timeout: 5000 });
    await ctx.close();
    const html = require('fs').readFileSync(require('path').join(__dirname, '../../genotree/tool.html'), 'utf8');
    assert.match(html, /http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self';/);
    assert.ok(!/<script>/.test(html), 'no inline script');
  });

  await test('4. no link to GenoTree left: menu bar, the button of the tool, the home page', async () => {
    for (const path of ['tool.html', 'index.html', 'phenotype.html', 'biometrie.html', 'docs/patient.html', 'docs/guide.html', 'docs/about.html']) {
      const { ctx, page, errors } = await open(path);
      const links = await page.evaluate(() => [...document.querySelectorAll('a[href*="genotree"], #openGenoTree, #genotreeLink')].map(a => a.outerHTML.slice(0, 80)));
      assert.deepStrictEqual(links, [], path);
      assert.ok(!/GenoTree|médecin \(v2\)|interface \(v2\)/i.test(await page.evaluate(() => document.body.innerText)), path + ': GenoTree named');
      assert.deepStrictEqual(errors, [], path);
      await ctx.close();
    }
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
