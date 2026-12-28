// The light, dark and automatic colours of the other pages: home, guide, about, formats, growth assessment, HPO signs
// (the tool: tool-page/theme.js; the questionnaire: patient-page/theme.js).
//   node tests/theme_pages.js http://localhost:8000/GeneTree/          SHOTS=folder keeps the pictures
const assert = require('assert');
const path = require('path');
const { chromium } = require('playwright');
const readBadly = require('./readable');

const base = process.argv[2] || 'http://localhost:8000/GeneTree/';
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 14).join('\n     ')); }
}
const PAGES = ['index.html', 'docs/guide.html', 'docs/about.html', 'docs/formats.html', 'biometrie.html', 'phenotype.html'];
const SCREENS = { computer: { width: 1300, height: 900 }, phone: { width: 390, height: 844 } };
const WHITE = 'rgb(255, 255, 255)', NIGHT = 'rgb(14, 32, 49)';
const seen = page => page.evaluate(() => [document.documentElement.getAttribute('data-theme'), getComputedStyle(document.body).backgroundColor,
  document.querySelector('.gt-theme-button').getAttribute('aria-label').replace(/\u00a0/g, ' ')]);

// more of a page to read than when it opens
const MORE = {
  'biometrie.html': {
    'a child': async page => {
      await page.click('#bio_sex_F'); await page.fill('#bio_dob', '2016-01-15'); await page.fill('#bio_dateConsult', '2026-01-15');
      await page.fill('#bio_height', '118'); await page.fill('#bio_weight', '55'); await page.fill('#bio_hc', '49');
      for (const id of ['#bio_father', '#bio_mother', '#bio_fatherHeight', '#bio_motherHeight']) if (await page.locator(id).count()) await page.fill(id, '170');
      assert.ok(await page.locator('.bio-bad, .bio-mid').count(), 'values outside the reference');
      await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
    },
    'before birth': async page => { await page.locator('.bio-modes .bio-seg-btn').nth(1).click(); await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; })); }
  },
  'phenotype.html': {
    'a text read': async page => {
      await page.waitForSelector('#gtpFreeTextarea', { timeout: 15000 });
      await page.fill('#gtpFreeTextarea', 'Il a une épilepsie. Pas de surdité. Marche instable. Une hypotoni.'); await page.waitForTimeout(1200);
    },
    ...Object.fromEntries([0, 1, 3].map(i => ['tab ' + (i + 1), page => page.locator('.gtp-tab').nth(i).click({ timeout: 4000 }).catch(() => {})]))
  }
};

(async () => {
  const browser = await chromium.launch();
  const open = async (screen, lang) => {
    const ctx = await browser.newContext({ viewport: SCREENS[screen], locale: lang === 'eng' ? 'en-US' : 'fr-FR' });
    await ctx.addInitScript(l => { try { if (!localStorage.getItem('language')) localStorage.setItem('language', l); } catch (e) {} }, lang || 'fr');
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    return { ctx, page, errors };
  };

  await test('1. each page light until something is chosen, even on a dark device; then one choice for all of them', async () => {
    const { ctx, page, errors } = await open('computer');
    await page.emulateMedia({ colorScheme: 'dark' });
    for (const p of PAGES) { await page.goto(base + p, { waitUntil: 'networkidle' }); assert.deepStrictEqual(await seen(page), ['light', WHITE, 'Couleurs : Mode clair'], p); }
    await page.click('.gt-theme-button');
    for (const p of PAGES) { await page.goto(base + p, { waitUntil: 'networkidle' }); assert.deepStrictEqual(await seen(page), ['dark', NIGHT, 'Couleurs : Mode sombre'], p); }
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('2. in English, and after a change of language', async () => {
    const { ctx, page } = await open('computer', 'eng');
    for (const p of PAGES) { await page.goto(base + p, { waitUntil: 'networkidle' }); assert.strictEqual((await seen(page))[2], 'Colours: Light mode', p); }
    await page.click('#LangSetter'); await page.click('#LangSetterFr'); await page.waitForTimeout(300);
    assert.strictEqual((await seen(page))[2], 'Couleurs : Mode clair');
    await ctx.close();
  });

  for (const screen of Object.keys(SCREENS))
    for (const p of PAGES)
      await test(`3. ${p}, dark, on a ${screen}: every text can be read, nothing is left pale, nothing wider than the screen`, async () => {
        const { ctx, page, errors } = await open(screen);
        page.setDefaultTimeout(8000);
        await page.addInitScript(() => localStorage.setItem('genetree_theme', 'dark'));
        await page.goto(base + p, { waitUntil: 'networkidle' }); await page.waitForTimeout(400);
        const bad = [];
        const look = async part => {
          await page.waitForTimeout(300);
          if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, `${p}-${part}-${screen}`.replace(/\W+/g, '-') + '.png'), fullPage: true });
          (await page.evaluate(readBadly)).forEach(b => { if (!bad.some(x => x.endsWith(b))) bad.push(part + ': ' + b); });
        };
        await look('opened');
        const b = await page.locator('.gt-theme-button').boundingBox();
        assert.ok(b && b.x >= 0 && b.x + b.width <= SCREENS[screen].width && b.y < 60, 'the button in the bar: ' + JSON.stringify(b));
        for (const [part, act] of Object.entries(MORE[p] || {})) { await act(page); await look(part); }
        assert.deepStrictEqual(bad, []);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= SCREENS[screen].width, 'wider than the screen');
        await page.emulateMedia({ media: 'print' });
        assert.strictEqual(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg-page').trim()), '#fff', 'the paper is light');
        assert.deepStrictEqual(errors, []);
        await ctx.close();
      });

  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
