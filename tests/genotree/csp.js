// GenoTree's built pages (genotree-src/dist, published as genotree/) and their Content-Security-Policy:
// each page has it, and nothing it does is refused by it (no securitypolicyviolation event, no console error).
//   cd genotree-src && npm run build   (dist/ served as genotree/ next to tool.html, see tests/tool-page/genotree_link.js)
//   node tests/genotree/csp.js http://localhost:8010/GeneTree/genotree/
const assert = require('assert');
const { chromium } = require('playwright');

const base = (process.argv[2] || 'http://localhost:8010/GeneTree/genotree/').replace(/\/?$/, '/');
const CSP = "default-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data: blob:; "
  + "style-src 'self' 'unsafe-inline'; font-src 'self'; object-src 'none'; form-action 'none'; base-uri 'self'";
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 4).join('\n     ')); }
}

async function open(browser, page) {
  const ctx = await browser.newContext({ acceptDownloads: true });
  await ctx.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
  });
  const p = await ctx.newPage();
  const errors = [];
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(base + page);
  await p.waitForLoadState('networkidle');
  await p.waitForTimeout(800);
  return { ctx, p, errors };
}
async function clean(p, errors) {
  assert.deepStrictEqual(await p.evaluate(() => window.__csp), [], 'refused by the policy');
  assert.deepStrictEqual(errors, [], 'console errors');
}

(async () => {
  const browser = await chromium.launch();

  for (const page of ['index.html', 'tool.html']) {
    await test(`1. ${page}: the policy, as GeneTree's pages; nothing refused`, async () => {
      const { ctx, p, errors } = await open(browser, page);
      assert.strictEqual(await p.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content'), CSP);
      assert.strictEqual(await p.evaluate(() => document.querySelectorAll('script:not([src])').length), 0, 'inline script');
      // the home page has one tool left (the clinician interface), with the language button
      assert.ok(await p.locator('button').count() >= 2, 'the page is drawn');
      await clean(p, errors);
      await ctx.close();
    });
  }

  await test('2. medecin.html: the policy; forwards to tool.html with the query and the hash', async () => {
    const { ctx, p, errors } = await open(browser, 'medecin.html?lang=en#x');
    assert.match(p.url(), /\/tool\.html\?lang=en#x$/);
    await clean(p, errors);
    await ctx.close();
  });

  await test('3. tool.html: every export downloads its file, nothing refused', async () => {
    const { ctx, p, errors } = await open(browser, 'tool.html');
    const got = [];
    for (const name of ['JSON', 'BOADICEA', 'CANRISK', 'GENETREE', 'GEDCOM', 'FHIR', 'JPG', 'PNG']) {
      const [dl] = await Promise.all([
        p.waitForEvent('download', { timeout: 10000 }),
        p.getByRole('button', { name: new RegExp('^' + name + '$', 'i') }).first().click(),
      ]);
      const size = require('fs').statSync(await dl.path()).size;
      assert.ok(size > 100, name + ': ' + size + ' bytes');
      got.push(dl.suggestedFilename());
    }
    assert.strictEqual(got.length, 8, got.join(', '));
    await clean(p, errors);
    await ctx.close();
  });

  await test('5. biometrie.html (moved to GeneTree): forwards to GeneTree\'s growth assessment page', async () => {
    const { ctx, p } = await open(browser, 'biometrie.html');
    await p.waitForURL(/\/GeneTree\/biometrie\.html$/);
    await ctx.close();
  });

  await test('4. questionnaire.html (removed): forwards to GeneTree\'s patient interface', async () => {
    const { ctx, p } = await open(browser, 'questionnaire.html');
    await p.waitForURL(/\/docs\/patient\.html$/);
    await ctx.close();
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
