// Light, dark and automatic colours of the tool (js/theme.js, css/colours.css, css/dark.css; menu "Affichage").
//   node tests/tool-page/theme.js http://localhost:8000/GeneTree/tool.html
// SHOTS=folder keeps a picture of each window read in the dark theme.
const assert = require('assert');
const path = require('path');
const { chromium, openTool } = require('./harness');

const url = process.argv[2] || 'http://localhost:8000/GeneTree/tool.html';
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 14).join('\n     ')); }
}
const LIGHT = 'rgb(255, 255, 255)', NIGHT = 'rgb(14, 32, 49)';
const seen = page => page.evaluate(() => [document.documentElement.getAttribute('data-theme'), getComputedStyle(document.body).backgroundColor,
  document.querySelector('#viewPanel input[name=gtTheme]:checked').value, localStorage.getItem('genetree_theme')]);
const choose = async (page, value) => {
  if (!(await page.isVisible('#viewPanel'))) await page.click('#viewMenu');
  await page.click(`#viewPanel label:has(input[name=gtTheme][value=${value}])`);
};
const example = async page => { await page.click('#demoMenu'); await page.click('#demoOnco'); await page.waitForTimeout(1200); };
const person = async (page, name) => {
  const at = await page.evaluate(n => {
    const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data && g.__data__.data.display_name === n);
    g.scrollIntoView({ block: 'center' }); const r = g.querySelector('.indi_rect').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];
  }, name);
  await page.mouse.click(...at); await page.waitForTimeout(500);
};
const closeAll = page => page.evaluate(() => {
  const close = document.querySelector('#gtPhenotypeModal [data-gtp-action="close"]'); if (close) close.click();
  if (NodeMenu.close) NodeMenu.close();
  $('.gt-colour-box').remove();
  $('.ui-dialog-content:visible').each(function () { try { $(this).dialog('close'); } catch (e) {} });
  $('.dropdown.open').removeClass('open');
});

// What can be read badly, outside the drawing: a text with a contrast under 4.5 (3 for a large one, WCAG AA), a part left pale
const readBadly = () => {
  const rgba = c => { const m = c.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m.length > 3 ? m[3] : 1]; };
  const over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const lum = c => { const f = c.slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  const behind = e => {
    const all = [];
    for (let n = e; n; n = n.parentElement) { all.push(rgba(getComputedStyle(n).backgroundColor)); if (all[all.length - 1][3] === 1) break; }
    return all.reverse().reduce((under, c) => over(c, under), [255, 255, 255, 1]);
  };
  const name = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : '');
  const found = new Set();
  for (const e of document.querySelectorAll('body *')) {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    if (e.closest('svg, .se-pre-con, :disabled, .disabled') || r.width < 2 || r.height < 2 || r.right < 0 || s.visibility === 'hidden' || +s.opacity < .1) continue;
    const field = /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) && !/^(checkbox|radio|range|color|file)$/.test(e.type);
    const back = behind(e);
    if (field || [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) {
      const [a, b] = [lum(over(rgba(s.color), back)), lum(back)].sort((x, y) => y - x), c = (a + .05) / (b + .05);
      const large = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && +s.fontWeight >= 700);
      if (c < (large ? 3 : 4.5)) found.add(`${c.toFixed(1)} ${name(e)} "${(e.textContent || e.value || '').trim().slice(0, 30)}"`);
    }
    // (the samples of the colours of the diseases are as on the drawing)
    if (rgba(s.backgroundColor)[3] > .5 && lum(back) > .4 && !e.matches('.nm-dot, .nd-dot, .gt-colour-swatch')) found.add('pale: ' + name(e));
  }
  return [...found];
};

(async () => {
  const browser = await chromium.launch();

  await test('1. light until something is chosen, whatever the device; the choice kept, automatic follows the device', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await page.emulateMedia({ colorScheme: 'dark' }); await page.reload({ waitUntil: 'networkidle' });
    assert.deepStrictEqual(await seen(page), ['light', LIGHT, 'light', null]);
    await choose(page, 'dark');
    assert.ok(await page.isVisible('#viewPanel'), 'the menu stays open');
    assert.deepStrictEqual(await seen(page), ['dark', NIGHT, 'dark', 'dark']);
    await page.reload({ waitUntil: 'networkidle' });
    assert.deepStrictEqual(await seen(page), ['dark', NIGHT, 'dark', 'dark']);
    await choose(page, 'auto');
    assert.deepStrictEqual(await seen(page), ['dark', NIGHT, 'auto', 'auto']);
    await page.emulateMedia({ colorScheme: 'light' }); await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') === 'light');
    assert.deepStrictEqual(await seen(page), ['light', LIGHT, 'auto', 'auto']);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('2. dark before the first drawing of the page: no white flash', async () => {
    const { ctx, page } = await openTool(browser, url);
    await choose(page, 'dark');
    await page.addInitScript(() => {
      new MutationObserver((l, o) => { if (document.body) { window.__atBody = document.documentElement.getAttribute('data-theme'); o.disconnect(); } }).observe(document, { childList: true, subtree: true });
    });
    await page.reload({ waitUntil: 'networkidle' });
    assert.strictEqual(await page.evaluate(() => window.__atBody), 'dark');
    await ctx.close();
  });

  await test('3. the drawing is the same in both themes, on white; the paper is always light', async () => {
    const { ctx, page } = await openTool(browser, url);
    await example(page);
    const drawing = () => page.evaluate(() => [...document.querySelectorAll('#pedigree svg, #pedigree svg *')].map(e => {
      const s = getComputedStyle(e); return [e.tagName, s.fill, s.stroke, s.stopColor].join(' ');
    }));
    const light = await drawing();
    assert.ok(light.length > 100 && light.some(l => l.startsWith('rect ' + LIGHT)));
    await choose(page, 'dark');
    assert.deepStrictEqual(await drawing(), light);
    await page.emulateMedia({ media: 'print' });
    const paper = await page.evaluate(() => [getComputedStyle(document.documentElement).getPropertyValue('--bg-page').trim(), getComputedStyle(document.documentElement).colorScheme]);
    assert.deepStrictEqual(paper, ['#fff', 'light']);
    await ctx.close();
  });

  await test('4. in the dark theme, every text of the page, of the menus and of the windows can be read, nothing is left pale', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    page.setDefaultTimeout(8000);
    await choose(page, 'dark'); await closeAll(page);
    const windows = {
      'page': () => example(page),
      'menu Affichage': () => page.click('#viewMenu'),
      'menu Exemples': () => page.click('#demoMenu'),
      'menu Nouvelle famille': () => page.click('#dropdownFam button'),
      'menu Exporter': () => page.click('#export'),
      'free text': async () => {
        await page.fill('#freeText', "Mme B., 45 ans, cancer du sein à 44 ans. Sa mère a eu un cancer de l'ovaire à 60 ans. Un oncle maternel, 62 ans. La voisine a 12 chats.");
        await page.click('#freeTextAnalyse'); await page.waitForTimeout(600);
      },
      'table, a list open': async () => { await page.locator('.dg-table td.dg-list').first().dblclick(); await page.waitForTimeout(300); },
      'table, things to check': async () => {
        await page.keyboard.press('Escape');
        await page.evaluate(() => { const rows = JSON.parse(JSON.stringify(hot.getSourceData())); rows[1].Age = '50'; rows[1].Yob = '1976'; rows[7].Yob = '1950'; rows[7].Age = '76'; hot.loadData(rows); tableTreeSync.toTree(); });
        await page.waitForTimeout(600);
        assert.ok(await page.locator('.gt-dx-over-age').count(), 'an age at diagnosis above the age');
        await page.locator('.gt-checks-btn').click();
      },
      'ICD-10 codes': () => page.click('#icdCodes'),
      'report': () => page.click('#reportTagsBox summary'),
      'detailed form': async () => {
        await page.locator('.dg-table td').nth(1).click(); await page.evaluate(() => $('button:contains("Fiche détaillée")').first().trigger('click')); await page.waitForTimeout(500);
        assert.ok(await page.isVisible('.gt-info-dialog'));
      },
      ...Object.fromEntries(['#gene_test', '#bc_pathology', '#neurodev'].map(t => ['detailed form ' + t, async () => {
        await page.evaluate(() => $('button:contains("Fiche détaillée")').first().trigger('click')); await page.waitForTimeout(400);
        const tab = page.locator(`#tablist a[href="${t}"]`); if (await tab.count()) await tab.click();
      }])),
      'HPO, catalogue': async () => {
        await page.click('#pheno_edit_btn'); await page.waitForSelector('#gtpSearchInput'); await page.fill('#gtpSearchInput', 'épilepsie'); await page.waitForTimeout(900);
        await page.locator('#gtPhenotypeModal .gtp-btn-pres').first().click(); await page.waitForTimeout(200);
      },
      'HPO, free text': async () => {
        await page.click('#pheno_edit_btn'); await page.waitForSelector('#gtpSearchInput'); await page.locator('#gtPhenotypeModal .gtp-tab').nth(2).click();
        await page.fill('#gtpFreeTextarea', 'Il a une épilepsie. Pas de surdité. Marche instable.'); await page.waitForTimeout(900);
      },
      'drawing mode, a person': async () => { await page.evaluate(() => gtView.set({ draw: true })); await page.waitForTimeout(700); await person(page, 'Index');
        await page.evaluate(() => document.querySelectorAll('.nm-toggle').forEach(e => e.classList.add('nm-open'))); },
      'colour of a disease': async () => { await person(page, 'Index'); await page.locator('.nm-dot-btn:visible').first().click(); await page.waitForTimeout(200); },
      'diseases and colours': async () => { await page.click('#viewMenu'); await page.click('#fh_edit_settings'); await page.waitForTimeout(400); },
      'windows of the drawing mode': async () => { await page.evaluate(() => { gtView.pop('freetext'); gtView.pop('story'); }); await page.waitForTimeout(400); },
      'merging two people': async () => {
        await page.evaluate(() => {
          gtView.set({ draw: false });
          const rows = JSON.parse(myDataExtended1Safe), one = (id, name, father, mother, sex, more) => rows.push(Object.assign({ FamID: '1', Name: name, IndivID: id,
            FathID: father, MothID: mother, Sex: sex, Affected: '1', Deceased: '0', Age: '', Yob: '', Option: '' }, more));
          one('8', 'Oncle pat', '4', '5', 'M', { Age: '60' });
          one('9', 'Oncle Paul', '0', '0', 'M', { Age: '61', Disease1: 'cancer_colon', Age1: '50' });
          one('10', 'Tante', '0', '0', 'F'); one('11', 'Cousin', '9', '10', 'M');
          hot.loadData(rows); tableTreeSync.toTree(); gtZoom.fit(opts, 0, 1);
        });
        await page.waitForTimeout(500); await person(page, 'Oncle pat'); await page.click('#node_menu .nm-merge');
        await page.evaluate(() => gtZoom.fit(opts, 0, 1)); await person(page, 'Oncle Paul');
        assert.ok(await page.isVisible('#merge_dialog'));
      },
      'reset': async () => { await page.click('#reset'); await page.waitForTimeout(300); }
    };
    const bad = [];
    for (const [name, open] of Object.entries(windows)) {
      await closeAll(page);
      try { await open(); } catch (e) { throw new Error(name + ': ' + e.message.split('\n').slice(0, 2).join(' ')); }
      await page.waitForTimeout(250);
      if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, name.replace(/\W+/g, '-') + '.png') });
      (await page.evaluate(readBadly)).forEach(b => { if (!bad.some(x => x.endsWith(b))) bad.push(name + ': ' + b); });
    }
    assert.deepStrictEqual(bad, []);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('5. one choice for every page, followed at once by a page already open; the former choice of "Comprendre mon test" kept', async () => {
    const { ctx, page } = await openTool(browser, url);
    await page.evaluate(() => { localStorage.setItem('genetic_test_theme', 'dark'); });
    await page.reload({ waitUntil: 'networkidle' });
    assert.deepStrictEqual((await seen(page)).slice(0, 3), ['dark', NIGHT, 'dark']);
    const other = await ctx.newPage(), theme = () => document.documentElement.getAttribute('data-theme');
    await other.goto(new URL('docs/genetic-test.html', url).href, { waitUntil: 'networkidle' });
    assert.strictEqual(await other.evaluate(theme), 'dark');
    await choose(page, 'light');
    await other.waitForFunction(() => document.documentElement.getAttribute('data-theme') === 'light');
    assert.match(await other.getAttribute('#ctTheme', 'aria-label'), /clair/i);
    await other.click('#ctTheme');       // light, then dark
    await page.waitForFunction(() => document.querySelector('#viewPanel input[name=gtTheme]:checked').value === 'dark');
    assert.deepStrictEqual(await seen(page), ['dark', NIGHT, 'dark', 'dark']);
    assert.strictEqual(await page.evaluate(() => localStorage.getItem('genetic_test_theme')), null);
    await ctx.close();
  });

  await test('6. in English', async () => {
    const { ctx, page } = await openTool(browser, url, 'eng');
    await page.click('#viewMenu');
    assert.deepStrictEqual(await page.$$eval('.gt-view-theme label', l => l.map(e => e.textContent.trim())), ['Light', 'Dark', 'Automatic']);
    await ctx.close();
  });

  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
