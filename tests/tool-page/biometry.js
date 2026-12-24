// The growth assessment page (biometrie.html), moved from GenoTree.
//
// Without a browser: height and head circumference (to 5 years) agree with the values of WHO (fixtures/who-growth.json,
// taken from its files); weight and BMI are the tables of GenoTree; the other results and the text are those saved in
// fixtures/biometry-genotree.json (GenoTree's, with the SD of height and head of December 2026).
// With a url: the page under its Content-Security-Policy, the SD scores, the curve, the text, English.
//   node tests/tool-page/biometry.js [http://localhost:8000/GeneTree/biometrie.html]
const assert = require('assert');
const path = require('path');
const { pathToFileURL } = require('url');

const url = process.argv.slice(2).find(a => /^https?:/.test(a));
const B = require('../../js/biometry-core.js');
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 4).join('\n     ')); }
}

// forms of the page, as typed (strings)
const FORMS = [
  { sex: 'M', dob: '2016-03-15', dateConsult: '2026-12-21', height: '128', weight: '24', hc: '52', fatherHeight: '178', motherHeight: '163',
    prevDate: '2025-12-01', prevHeight: '122', sittingHeight: '68', wingspan: '126', footLength: '20', boneAgeGP: '9', systolic: '105', diastolic: '65' },
  { sex: 'F', dob: '2012-07-01', dateConsult: '2026-01-10', height: '171.5', weight: '70', hc: '57', fatherHeight: '190', motherHeight: '175' },
  { sex: 'F', dob: '2025-10-03', dateConsult: '2026-04-03', height: '64', weight: '6.4', hc: '41' },     // a baby
  { sex: 'M', dob: '2003-01-01', dateConsult: '2026-01-01', height: '182', weight: '80' },               // beyond the tables
  { sex: 'M', dob: '', dateConsult: '2026-01-01', height: '120', weight: '22' },                         // no age
  { sex: 'M', dob: '2020-01-01', dateConsult: '2026-01-01', height: '', weight: '', prevDate: '2025-12-20', prevHeight: '100' },
];

(async () => {
  // the results and the French and English texts for FORMS
  const fs = require('fs');
  const FIXTURE = path.join(__dirname, 'fixtures/biometry-genotree.json');
  const plain = (o) => JSON.parse(JSON.stringify(o, (k, v) => v === undefined ? null : v));
  const saved = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));

  await test('1. height and head circumference: the values of WHO, every age to 0.02 SD, from -3 to +3 SD', async () => {
    const who = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/who-growth.json'), 'utf8'));
    let n = 0;
    for (const [key, table, unit] of [['height_days', 'height', 365.25], ['hc_days', 'hc', 365.25], ['height_months', 'height', 12]])
      for (const sex of ['M', 'F']) for (const [age, m, s] of who[key][sex]) for (const z of [-3, -2, 0, 2, 3]) {
        const got = B.computeSD(B.REFS[table][sex], age / unit, m * (1 + z * s)); n++;
        assert.ok(Math.abs(got - z) < 0.02, `${table} ${sex} ${age} (${key}): ${got} instead of ${z}`);
      }
    assert.ok(n > 700, n);
  });

  await test('1b. weight and BMI: the tables of GenoTree; head circumference after 5 years too; ages in order', async () => {
    for (const k of ['weight', 'bmi']) assert.deepStrictEqual(plain(B.REFS[k]), saved.refs[k]);
    for (const sex of ['M', 'F']) {
      const after = l => plain(l).filter(r => r.age > 5);
      assert.deepStrictEqual(after(B.REFS.hc[sex]), after(saved.refs.hc[sex]));
      for (const k of ['height', 'weight', 'hc', 'bmi']) B.REFS[k][sex].reduce((a, b) => { assert.ok(b.age > a.age && b.sd > 0, k + sex + b.age); return b; });
    }
  });

  await test('1c. a microcephaly at 9 months is seen: 42 cm is -2.4 SD for a boy, 45 cm the median', async () => {
    const f = hc => B.compute({ sex: 'M', dob: '2026-01-15', dateConsult: '2026-10-15', hc });
    assert.strictEqual(B.formatSD(f('42').hcSD, 'ds'), '-2.4 ds');
    assert.ok(Math.abs(f('45').hcSD) < 0.05);
  });

  await test('2. every result and the text of the letter as saved (French and English)', async () => {
    assert.deepStrictEqual(saved.forms.map(s => s.form), FORMS);
    for (const s of saved.forms) {
      const form = Object.assign({}, s.form), mine = B.compute(form);
      assert.deepStrictEqual(plain(mine), s.results, JSON.stringify(s.form));
      for (const lang of ['fr', 'en']) assert.strictEqual(B.clinicalText(form, mine, lang), s[lang], lang + ' text for ' + JSON.stringify(s.form));
    }
  });

  await test('3. known values: a boy of 10 years 9 months, 128 cm, is at -2.1 SD; target height 177 cm', async () => {
    const r = B.compute(FORMS[0]);
    assert.strictEqual(B.formatSD(r.heightSD, 'ds'), '-2.1 ds');
    assert.strictEqual([r.ageYears, r.ageMonths].join(' '), '10 9');
    assert.strictEqual(Math.round(r.tmp), 177);
    assert.strictEqual(r.velocity.toFixed(1), '5.7');
    assert.strictEqual(r.shoeSize, 32);
  });

  if (url) {
    const { chromium } = require('playwright');
    const browser = await chromium.launch();
    const open = async (lang) => {
      const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] });
      const p = await ctx.newPage();
      await p.addInitScript(l => localStorage.setItem('language', l), lang);
      const errors = [], refused = [], outside = [];
      p.on('pageerror', e => errors.push(e.message));
      p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); if (/Content Security Policy/.test(m.text())) refused.push(m.text()); });
      p.on('request', r => { if (!r.url().startsWith(new URL(url).origin) && !r.url().startsWith('data:')) outside.push(r.url()); });
      await p.goto(url, { waitUntil: 'networkidle' });
      return { ctx, p, errors, refused, outside };
    };
    const fill = async (p, f) => { for (const [k, v] of Object.entries(f)) if (k !== 'sex' && v !== '') await p.fill('#bio_' + k, v); };

    await test('4. the page: policy, no inline script, the SD scores, the curve and the text as typed', async () => {
      const { ctx, p, errors, refused, outside } = await open('fr');
      assert.ok(/default-src 'self'/.test(await p.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content')));
      assert.strictEqual(await p.evaluate(() => document.querySelectorAll('script:not([src])').length), 0);
      assert.ok(await p.isVisible('#bio_noage'), 'the hint while no date of birth');
      await fill(p, FORMS[0]);
      assert.strictEqual(await p.textContent('#bio_height_sd'), '-2.1 ds');
      assert.match(await p.getAttribute('#bio_height_sd', 'class'), /bio-bad/);
      assert.match(await p.getAttribute('#bio_weight_sd', 'class'), /bio-mid/);
      assert.ok(!(await p.isVisible('#bio_noage')));
      assert.match(await p.textContent('#bio_tmp'), /177 cm \(167–187 cm\)/);
      const expected = saved.forms[0].fr;
      assert.strictEqual(await p.textContent('#bio_text'), expected);
      // the curve: five reference lines, the child, the previous visit, the target height
      assert.strictEqual(await p.locator('#bio_svg path.bio-curve').count(), 5);
      assert.strictEqual(await p.locator('#bio_svg circle.bio-point').count(), 1);
      assert.strictEqual(await p.locator('#bio_svg circle.bio-prev').count(), 1);
      assert.strictEqual(await p.locator('#bio_svg line.bio-tmp-line').count(), 1);
      // the point where the child is: between -3 and -2 SD at his age
      const ok = await p.evaluate(() => {
        const pt = document.querySelector('#bio_svg circle.bio-point'), cy = +pt.getAttribute('cy'), cx = +pt.getAttribute('cx');
        const at = (sd) => { const path = document.querySelector('#bio_svg path.bio-curve[data-sd="' + sd + '"]');
          let lo = 0, hi = path.getTotalLength();
          for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (path.getPointAtLength(m).x < cx) lo = m; else hi = m; }
          return path.getPointAtLength(lo).y; };
        return cy > at(-2) && cy < at(-3);      // y grows downwards
      });
      assert.ok(ok, 'the point between the -2 and -3 SD lines');
      // the other curves
      for (const c of ['weight', 'bmi', 'hc']) {
        await p.click(`.bio-tabs [data-chart="${c}"]`);
        assert.strictEqual(await p.locator('#bio_svg circle.bio-point').count(), 1, c);
        assert.strictEqual(await p.locator('#bio_svg circle.bio-prev').count(), 0, c);
      }
      // copied to the clipboard
      await p.click('#bio_copy');
      assert.strictEqual(await p.evaluate(() => navigator.clipboard.readText()), expected);
      assert.deepStrictEqual([errors, refused, outside], [[], [], []]);
      await ctx.close();
    });

    await test('5. a girl: Tanner S stage and menarche shown; the values kept when the sex changes; Clear', async () => {
      const { ctx, p, errors } = await open('fr');
      await fill(p, FORMS[1]);
      assert.ok(!(await p.isVisible('#bio_sStage')), 'S stage hidden for a boy');
      await p.click('#bio_sex_F');
      assert.ok(await p.isVisible('#bio_sStage') && await p.isVisible('#bio_menarche'));
      assert.strictEqual(await p.inputValue('#bio_height'), '171.5', 'the values kept');
      await p.click('#bio_menarche');
      assert.ok(await p.isVisible('#bio_menarcheDate'));
      const girl = Object.assign({}, FORMS[1], { sex: 'F' });
      const expected = B.clinicalText(girl, B.compute(girl), 'fr');
      assert.strictEqual(await p.textContent('#bio_text'), expected);
      await p.click('#bio_reset');
      assert.strictEqual(await p.inputValue('#bio_height'), '');
      assert.ok(await p.isVisible('#bio_noage'));
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    });

    await test('6. in English, and the language switched with the values kept', async () => {
      const { ctx, p, errors } = await open('eng');
      assert.match(await p.textContent('#bio_title'), /Growth assessment/);
      assert.match(await p.textContent('label[for="bio_height"]'), /Height \(cm\)/);
      await fill(p, FORMS[0]);
      assert.strictEqual(await p.textContent('#bio_height_sd'), '-2.1 SD');
      assert.match(await p.textContent('#bio_text'), /^Today, at age 10 years 9 months/);
      await p.click('#LangSetter'); await p.click('#LangSetterFr');
      assert.match(await p.textContent('label[for="bio_height"]'), /Taille \(cm\)/);
      assert.strictEqual(await p.inputValue('#bio_height'), '128');
      assert.match(await p.textContent('#bio_text'), /^Ce jour, à l'âge de 10 ans 9 mois/);
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    });

    await browser.close();
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
