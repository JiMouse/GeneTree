// The growth assessment page (biometrie.html), moved from GenoTree.
//
// Without a browser: js/biometry-core.js gives the same results and the same text as GenoTree's
// genotree-src/src/config/biometricReferences.js, which it replaces (same tables, same formulas).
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
  // GenoTree's module, the results computed as its BiometricTool.jsx computed them
  // (absent once genotree-src/ is removed: the comparison then uses fixtures/biometry-genotree.json alone)
  const fs = require('fs');
  const original = path.join(__dirname, '../../genotree-src/src/config/biometricReferences.js');
  const G = fs.existsSync(original) ? await import(pathToFileURL(original).href) : null;
  const genoTree = (form) => {
    const age = G.calcAge(form.dob, form.dateConsult);
    const ageDecimal = age?.decimal ?? null;
    const n = (v) => parseFloat(v) || null;
    const h = n(form.height), w = n(form.weight), hcVal = n(form.hc);
    const sd = (k, v) => ageDecimal != null && v ? G.computeSD(G.BIOMETRIC_REFS[k][form.sex], ageDecimal, v) : null;
    const bmi = G.calcBMI(w, h);
    const tmpResult = G.calcTMP(n(form.fatherHeight), n(form.motherHeight), form.sex);
    const prevH = n(form.prevHeight);
    return {
      ageDecimal, ageYears: age?.years ?? null, ageMonths: age?.months ?? null,
      heightSD: sd('height', h), weightSD: sd('weight', w), hcSD: sd('hc', hcVal), bmiSD: sd('bmi', bmi),
      bmi, bsa: G.calcBSA(h, w), tmp: tmpResult?.tmp ?? null, tmpRange: tmpResult?.range ?? null,
      segments: G.calcSegments(h, n(form.sittingHeight)),
      wingspanRatio: n(form.wingspan) && h ? (n(form.wingspan) / h).toFixed(2) : null,
      shoeSize: G.footLengthToShoeSize(n(form.footLength)),
      velocity: G.calcVelocity(prevH, h, form.prevDate, form.dateConsult), velocitySD: null,
      boneAgeDelta: form.boneAgeGP && ageDecimal ? (parseFloat(form.boneAgeGP) - ageDecimal).toFixed(1) : null,
      prevAge: form.prevDate && form.dob ? G.calcAge(form.dob, form.prevDate)?.decimal : null, prevH,
    };
  };

  // what GenoTree gives for FORMS (results, French and English texts), kept in fixtures/biometry-genotree.json:
  // written with --write while GenoTree's code is there, checked against it as long as it is
  const FIXTURE = path.join(__dirname, 'fixtures/biometry-genotree.json');
  const plain = (o) => JSON.parse(JSON.stringify(o, (k, v) => v === undefined ? null : v));
  const fromGenoTree = () => ({
    refs: plain(G.BIOMETRIC_REFS),
    forms: FORMS.map(f => {
      const form = Object.assign({}, f), theirs = genoTree(form);
      return { form: f, results: plain(theirs),
        fr: theirs.ageDecimal == null ? '' : G.generateClinicalText(form, theirs, 'fr'),
        en: theirs.ageDecimal == null ? '' : G.generateClinicalText(form, theirs, 'en') };
    })
  });
  if (G && process.argv.includes('--write')) fs.writeFileSync(FIXTURE, JSON.stringify(fromGenoTree(), null, 1) + '\n');
  const saved = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));

  await test('1. the reference tables are GenoTree\'s, value for value', async () => {
    assert.deepStrictEqual(plain(B.REFS), saved.refs);
    if (G) assert.deepStrictEqual(saved, fromGenoTree(), 'the fixture is what GenoTree gives');
  });

  await test('2. every result and the text of the letter as GenoTree gave them (French and English)', async () => {
    assert.deepStrictEqual(saved.forms.map(s => s.form), FORMS);
    for (const s of saved.forms) {
      const form = Object.assign({}, s.form), mine = B.compute(form);
      assert.deepStrictEqual(plain(mine), s.results, JSON.stringify(s.form));
      for (const lang of ['fr', 'en']) assert.strictEqual(B.clinicalText(form, mine, lang), s[lang], lang + ' text for ' + JSON.stringify(s.form));
    }
  });

  await test('3. known values: a boy of 10 years 9 months, 128 cm, is at -2.7 SD; target height 177 cm', async () => {
    const r = B.compute(FORMS[0]);
    assert.strictEqual(B.formatSD(r.heightSD, 'ds'), '-2.7 ds');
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
      assert.strictEqual(await p.textContent('#bio_height_sd'), '-2.7 ds');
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
      assert.strictEqual(await p.textContent('#bio_height_sd'), '-2.7 SD');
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
