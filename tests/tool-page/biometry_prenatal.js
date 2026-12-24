// Fetal biometry (biometrie.html#prenatal): js/biometry-prenatal.js, js/biometry-prenatal-ui.js.
//
// Without a browser: the WHO charts, the percentiles, the estimated weight, the text.
// With a url: the tab under the Content-Security-Policy of the page, the curve, the language, the two parts of the page.
//   node tests/tool-page/biometry_prenatal.js [http://localhost:8000/GeneTree/biometrie.html]
const assert = require('assert');
const url = process.argv.slice(2).find(a => /^https?:/.test(a));
const P = require('../../js/biometry-prenatal.js');
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 4).join('\n     ')); }
}
const near = (a, b, d, m) => assert.ok(Math.abs(a - b) <= d, `${m || ''} ${a} instead of ${b}`);
const FORM = { sex: '', weeks: '22', days: '3', bpd: '54', hc: '180', ac: '178', fl: '39', hl: '36', efw: '' };

(async () => {
  await test('1. the charts: 27 weeks, the percentiles in order, the medians never smaller', async () => {
    for (const [k, c] of Object.entries(P.CHARTS)) {
      assert.strictEqual(c.rows.length, 27, k);
      c.rows.forEach((r, i) => {
        assert.strictEqual(r.length, c.p.length, k + ' ' + (14 + i));
        r.reduce((a, b) => { assert.ok(b >= a, k + ' ' + (14 + i)); return b; });
        if (i) { const m = c.p.indexOf(50); assert.ok(r[m] >= c.rows[i - 1][m], k + ' median ' + (14 + i)); }
      });
    }
  });

  await test('2. some rows as printed in Kiserud 2017 (tables 6 to 11, 14, 15)', async () => {
    const row = (k, w) => P.CHARTS[k].rows[w - 14];
    assert.deepStrictEqual(row('bpd', 14), [23, 24, 24, 26, 27, 28, 29, 30, 31]);
    assert.deepStrictEqual(row('hc', 20), [157, 159, 163, 168, 173, 179, 183, 186, 188]);
    assert.deepStrictEqual(row('ac', 20), [132, 136, 139, 144, 150, 155, 161, 164, 167]);
    assert.deepStrictEqual(row('fl', 22), [34, 35, 35, 37, 38, 39, 40, 41, 42]);
    assert.deepStrictEqual(row('hl', 40), [57, 58, 60, 62, 64, 66, 68, 69, 69]);
    assert.deepStrictEqual(row('efw', 30), [1185, 1247, 1313, 1410, 1523, 1640, 1753, 1828, 1897]);
    assert.deepStrictEqual(row('efwF', 14), [73, 77, 82, 89, 96, 102, 107]);
    assert.deepStrictEqual(row('efwM', 40), [2981, 3142, 3382, 3639, 3923, 4149, 4383]);
  });

  await test('3. the formula of the weight: from the medians of HC, AC and femur, the median weight to 5 %, each week', async () => {
    for (let w = 14; w <= 40; w++) {
      const m = k => P.CHARTS[k].rows[w - 14][4];
      near(P.efw(m('hc'), m('ac'), m('fl')) / m('efw'), 1, 0.05, 'week ' + w);
    }
    assert.strictEqual(P.efw(180, null, 39), null);
  });

  await test('4. percentiles: the values of the table, between two of them, between two weeks', async () => {
    P.CHARTS.hc.rows[8].forEach((v, i) => near(P.percentile('hc', 22, v).p, P.CHARTS.hc.p[i], 0.01));
    const q = P.quantiles('hc', 22.5);
    q.forEach((v, i) => near(v, (P.CHARTS.hc.rows[8][i] + P.CHARTS.hc.rows[9][i]) / 2, 1e-9));
    let last = 0;
    for (let v = q[0]; v <= q[8]; v += 0.5) { const p = P.percentile('hc', 22.5, v).p; assert.ok(p > last && p <= 97.51, v); last = p; }
    // the same value for two percentiles of the table (rounded to the mm): the middle of them
    near(P.percentile('fl', 14, 10).p, 3.6, 0.1);
  });

  await test('5. beyond the table, no number; before 14 and after 40 weeks, nothing', async () => {
    assert.deepStrictEqual(P.percentile('hc', 22, 100), { below: 2.5 });
    assert.deepStrictEqual(P.percentile('efwF', 30, 5000), { above: 95 });
    for (const [w, d, reason] of [['13', '6', 'range'], ['14', '0', null], ['40', '0', null], ['40', '1', 'range'], ['', '', 'term'], ['22', '7', 'term'], ['22.5', '', 'term'], ['22', '', null]])
      assert.strictEqual(P.compute({ ...FORM, weeks: w, days: d }).reason, reason, w + '+' + d);
    const out = { ...FORM, weeks: '41', days: '0' }, r = P.compute(out);
    assert.ok(Object.values(r.measures).every(m => m.rank === null) && r.efw.rank === null);
    assert.strictEqual(P.clinicalText(out, r, 'fr'), '');
  });

  await test('6. cm typed instead of mm: said, no percentile, no weight calculated', async () => {
    const r = P.compute({ ...FORM, hc: '18.0' });
    assert.ok(r.measures.hc.unit && r.measures.hc.rank === null && r.efw === null);
    assert.doesNotMatch(P.clinicalText({ ...FORM, hc: '18.0' }, r, 'fr'), /crânien/);
  });

  await test('7. the weight: the chart of the sex; the one of the report rather than the calculated one', async () => {
    assert.deepStrictEqual(['', 'M', 'F'].map(sex => P.compute({ ...FORM, sex }).efw.chart), ['efw', 'efwM', 'efwF']);
    const r = P.compute({ ...FORM, efw: '520' });
    assert.deepStrictEqual([r.efw.value, r.efw.given], [520, true]);
    assert.doesNotMatch(P.clinicalText({ ...FORM, efw: '520' }, r, 'fr'), /Hadlock/);
  });

  await test('8. the text, French and English; no SD anywhere', async () => {
    const r = P.compute(FORM), fr = P.clinicalText(FORM, r, 'fr'), en = P.clinicalText(FORM, r, 'en');
    assert.match(fr, /^À 22 SA \+ 3 jours, les biométries fœtales sont : diamètre bipariétal 54 mm \(40e percentile\), périmètre crânien 180 mm \(< 2,5e percentile\)/);
    assert.match(fr, /\nL'estimation du poids fœtal \(formule de Hadlock\) est de \d+ g \(\d+e percentile\)\.\nPercentiles : .*OMS \(2017\)\.$/);
    assert.match(en, /^At 22 weeks \+ 3 days, fetal biometry is: biparietal diameter 54 mm \(40th percentile\), head circumference 180 mm \(< 2\.5th percentile\)/);
    assert.doesNotMatch(fr + en, /\bds\b|\bSD\b/i);
    assert.deepStrictEqual([3, 11, 21, 22, 93].map(p => P.formatRank({ p }, 'en')), ['3rd', '11th', '21st', '22nd', '93rd'].map(t => t + ' percentile'));
  });

  if (url) {
    const { chromium } = require('playwright');
    const browser = await chromium.launch();
    const open = async (lang, hash, width) => {
      const ctx = await browser.newContext({ viewport: { width: width || 1500, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] });
      const p = await ctx.newPage();
      await p.addInitScript(l => localStorage.setItem('language', l), lang);
      const errors = [], outside = [];
      p.on('pageerror', e => errors.push(e.message));
      p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      p.on('request', r => { if (!r.url().startsWith(new URL(url).origin) && !r.url().startsWith('data:')) outside.push(r.url()); });
      await p.goto(url + (hash || ''), { waitUntil: 'networkidle' });
      return { ctx, p, errors, outside };
    };
    const fill = async (p, f) => { for (const [k, v] of Object.entries(f)) if (k !== 'sex' && v !== '') await p.fill('#pre_' + k, v); };

    await test('9. the tab: percentiles, the curve with the fetus on it, the text copied', async () => {
      const { ctx, p, errors, outside } = await open('fr');
      assert.ok(await p.isVisible('#bio_height'), 'the child first');
      await p.click('[data-mode="prenatal"]');
      assert.match(p.url(), /#prenatal$/);
      assert.match(await p.textContent('#pre_warn'), /terme/);
      await fill(p, FORM);
      assert.strictEqual(await p.textContent('#pre_warn'), '');
      assert.strictEqual(await p.textContent('#pre_hc_rank'), '< 2,5e');
      assert.match(await p.getAttribute('#pre_hc_rank', 'class'), /bio-bad/);
      for (const c of ['hc', 'bpd', 'ac', 'fl', 'hl', 'efw']) {
        await p.click(`[data-chart="${c}"]`);
        assert.deepStrictEqual([await p.locator('#pre_svg path.bio-curve').count(), await p.locator('#pre_svg circle.bio-point').count()], [5, 1], c);
      }
      // HC under the lowest curve (y grows downwards)
      await p.click('[data-chart="hc"]');
      assert.ok(await p.evaluate(() => {
        const pt = document.querySelector('#pre_svg circle.bio-point'), path = document.querySelector('#pre_svg path[data-p="2.5"]');
        let lo = 0, hi = path.getTotalLength();
        for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (path.getPointAtLength(m).x < +pt.getAttribute('cx')) lo = m; else hi = m; }
        return +pt.getAttribute('cy') > path.getPointAtLength(lo).y;
      }));
      await p.click('#pre_copy');
      assert.strictEqual(await p.evaluate(() => navigator.clipboard.readText()), P.clinicalText(FORM, P.compute(FORM), 'fr'));
      await p.click('[data-sex="F"]');
      assert.match(await p.textContent('#pre_text'), /courbe des filles/);
      assert.deepStrictEqual([errors, outside], [[], []]);
      await ctx.close();
    });

    await test('10. the values kept from one part to the other and in the other language; Clear; the address opens the tab', async () => {
      const { ctx, p, errors } = await open('eng', '#prenatal');
      await fill(p, FORM);
      assert.match(await p.textContent('#pre_text'), /^At 22 weeks/);
      await p.click('[data-mode="postnatal"]');
      assert.doesNotMatch(p.url(), /#/);
      await p.fill('#bio_height', '80');
      await p.click('[data-mode="prenatal"]');
      assert.strictEqual(await p.inputValue('#pre_hc'), '180');
      await p.click('#LangSetter'); await p.click('#LangSetterFr');
      assert.match(await p.textContent('#pre_text'), /^À 22 SA/);
      await p.click('[data-mode="postnatal"]');
      assert.strictEqual(await p.inputValue('#bio_height'), '80');
      await p.click('[data-mode="prenatal"]'); await p.click('#pre_reset');
      assert.strictEqual(await p.inputValue('#pre_hc'), '');
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    });

    await test('11. on a phone, nothing wider than the screen, the values typed readable', async () => {
      const { ctx, p } = await open('fr', '#prenatal', 390);
      await fill(p, FORM);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
      assert.ok(await p.evaluate(() => document.getElementById('pre_hc').clientWidth >= 70));
      await ctx.close();
    });
    await browser.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
