// The growth assessment page (biometrie.html).
//
// Without a browser: height, weight and BMI before 2 years agree with the values of WHO (fixtures/who-growth.json, taken
// from its files), the BMI from 2 years with the cut-offs that IOTF publishes, the head circumference with the Dutch table;
// the results and the text for some forms are those of fixtures/biometry-genotree.json.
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

  await test('1. height, weight, BMI before 2 years, head circumference (WHO chosen): the values of WHO, every age to 0.02 SD, from -3 to +3 SD', async () => {
    const who = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/who-growth.json'), 'utf8'));
    let n = 0;
    for (const key of ['height_days', 'height_months', 'weight_days', 'weight_months', 'bmi_days', 'hc_days'])
      for (const sex of ['M', 'F']) for (const [age, l, m, s] of who[key][sex]) for (const z of [-3, -2, 0, 2, 3]) {
        const table = key.split('_')[0], v = m * Math.pow(1 + l * s * z, 1 / l);
        const got = B.computeSD((table === 'hc' ? B.HC_REFS.who : B.REFS[table])[sex], age / (/days/.test(key) ? 365.25 : 12), v); n++;
        assert.ok(Math.abs(got - z) < 0.02, `${key} ${sex} ${age}: ${got} instead of ${z}`);
      }
    assert.ok(n > 1000, n);
  });

  await test('1b. BMI from 2 years: the cut-offs of IOTF 2012 for 18.5, 25, 30 and 35 kg/m2 at 18 years, for boys and girls', async () => {
    // Cole and Lobstein 2012, web table W2 (https://www.uzleuven.be, IOTF BMI.pdf)
    const cut = { M: { 2: [15.24, 18.36, 19.99, 21.20], 5: [14.26, 17.39, 19.27, 20.79], 6.5: [14.00, 17.67, 20.15, 22.35], 8.5: [14.24, 18.73, 22.11, 25.45] },
                  F: { 2: [14.96, 18.09, 19.81, 21.13], 5: [14.04, 17.23, 19.20, 20.85], 6.5: [13.81, 17.48, 19.96, 22.19], 8.5: [14.13, 18.63, 22.04, 25.42] } };
    for (const sex of ['M', 'F']) for (const [age, values] of Object.entries(cut[sex])) [18.5, 25, 30, 35].forEach((adult, i) => {
      const z = B.computeSD(B.REFS.bmi[sex], 18, adult), got = B.valueAt(B.interpolate(B.REFS.bmi[sex], +age), z);
      assert.ok(Math.abs(got - values[i]) < 0.03, `${sex} ${age} years, ${adult}: ${got} instead of ${values[i]}`);
    });
  });

  await test('1b2. overweight and obesity: from the cut-offs of IOTF, from 2 years, not for an adult', async () => {
    assert.deepStrictEqual([17.66, 17.68, 20.14, 20.16].map(v => B.bmiGrade('M', 6.5, v)), [null, 'over', 'over', 'obese']);
    assert.deepStrictEqual([18.62, 18.64, 22.03, 22.05].map(v => B.bmiGrade('F', 8.5, v)), [null, 'over', 'over', 'obese']);
    assert.deepStrictEqual([B.bmiGrade('F', 1.9, 25), B.bmiGrade('F', 30, 35), B.bmiGrade('F', 5, null)], [null, null, null]);
    assert.strictEqual(B.compute(FORMS[1]).bmiGrade, 'over');
  });

  await test('1c. head circumference: the Dutch table; an adult compared with 18 years; no jump with age', async () => {
    for (const [sex, age, m, s] of [['M', 0, 35.67, 0.0375], ['M', 5, 51.495, 0.0332], ['M', 11, 53.673, 0.0322], ['M', 17, 56.821, 0.0308],
      ['F', 6, 50.891, 0.0324], ['F', 12, 53.806, 0.0312], ['F', 18, 55.25, 0.0304], ['F', 40, 55.25, 0.0304], ['M', 40, 57.12, 0.0306]])
      for (const z of [-3, 0, 3]) assert.ok(Math.abs(B.computeSD(B.REFS.hc[sex], age, m * (1 + z * s)) - z) < 0.01, sex + age);
    for (const sex of ['M', 'F']) for (let a = 1; a < 18; a += 0.25)
      assert.ok(Math.abs(B.computeSD(B.REFS.hc[sex], a, 50) - B.computeSD(B.REFS.hc[sex], a + 0.25, 50)) < 1, sex + a);
  });

  await test('1c2. the reference of the head circumference: Dutch by default, WHO to 5 years, named in the text', async () => {
    const f = (hcRef, dateConsult) => ({ sex: 'M', dob: '2026-01-15', dateConsult: dateConsult || '2026-10-15', hc: '42', hcRef });
    const text = (x, lang) => B.clinicalText(x, B.compute(x), lang);
    assert.strictEqual(text(f(), 'fr'), 'Le périmètre crânien est mesuré à 42 cm (-2,8 DS, référence néerlandaise 1997).');
    assert.strictEqual(text(f('who'), 'fr'), 'Le périmètre crânien est mesuré à 42 cm (-2,4 DS, référence OMS).');
    assert.strictEqual(text(f('who'), 'en'), 'Head circumference is 42 cm (-2.4 SD, WHO reference).');
    assert.strictEqual(B.compute(f('unknown')).hcSD, B.compute(f('nl')).hcSD);
    // WHO stops at 5 years: no score, and none of the other reference in its place
    assert.strictEqual(B.compute(f('who', '2031-06-15')).hcSD, null);
    assert.strictEqual(text(f('who', '2031-06-15'), 'fr'), 'Le périmètre crânien est mesuré à 42 cm.');
    assert.ok(B.compute(f('who', '2031-01-15')).hcSD < -5);
    // tool.html reads REFS.hc: always the default
    assert.ok(B.REFS.hc.M === B.HC_REFS.nl.M && B.REFS.hc.F === B.HC_REFS.nl.F);
    for (const ref of Object.values(B.HC_REFS)) assert.ok(ref.M.length && ref.F.length && ref.name.fr && ref.name.en && ref.years);
    // nothing else depends on it
    const a = { ...FORMS[1], hcRef: 'nl' }, b = { ...FORMS[1], hcRef: 'who' }, ra = B.compute(a), rb = B.compute(b);
    for (const k in ra) if (k !== 'hcSD') assert.deepStrictEqual(rb[k], ra[k], k);
  });

  await test('1d. a microcephaly at 9 months is seen; the BMI of a boy does not jump at 12 years', async () => {
    const f = hc => B.compute({ sex: 'M', dob: '2026-01-15', dateConsult: '2026-10-15', hc });
    assert.strictEqual(B.formatSD(f('42').hcSD, 'ds'), '-2.8 ds');
    const at = a => B.computeSD(B.REFS.bmi.M, a, 18.2);
    assert.ok(at(11.5) > at(12) && at(12) > at(12.5) && at(11.5) - at(12.5) < 0.3);
  });

  await test('1e. ages in order; no weight score after 10 years, no BMI score for an adult, none for a value of 0', async () => {
    for (const k of ['height', 'weight', 'hc', 'bmi']) for (const sex of ['M', 'F'])
      B.REFS[k][sex].reduce((a, b) => { assert.ok(b.age > a.age && b.sd > 0, k + sex + b.age); return b; });
    assert.ok(B.computeSD(B.REFS.weight.M, 10.01, 31) !== null);
    assert.strictEqual(B.computeSD(B.REFS.weight.M, 10.1, 31), null);
    assert.ok(B.computeSD(B.REFS.bmi.F, 18.9, 21) !== null);
    assert.strictEqual(B.computeSD(B.REFS.bmi.F, 19, 21), null);
    assert.strictEqual(B.computeSD(B.REFS.height.F, 3, 0), null);
    const f = { sex: 'M', dob: '2012-01-01', dateConsult: '2026-01-01', height: '160', weight: '50' };
    assert.match(B.clinicalText(f, B.compute(f), 'fr'), /le poids est de 50 kg, soit un IMC de 19,5 kg\/m² \(\+0,\d DS\)\./);
  });

  await test('1f. beyond 3 SD of a skewed distribution: the rule of WHO, there and back', async () => {
    const ref = B.interpolate(B.REFS.weight.F, 8), v = z => B.valueAt(ref, z);
    assert.ok(Math.abs((v(4) - v(3)) - (v(3) - v(2))) < 1e-9 && Math.abs((v(-3) - v(-4)) - (v(-2) - v(-3))) < 1e-9);
    for (const z of [-5, -3.5, -1, 0, 2.5, 3.5, 6]) assert.ok(Math.abs(B.computeSD(B.REFS.weight.F, 8, v(z)) - z) < 1e-6, z);
  });

  await test('2. every result and the text of the letter as saved (French and English)', async () => {
    assert.deepStrictEqual(saved.forms.map(s => s.form), FORMS);
    for (const s of saved.forms) {
      const form = Object.assign({}, s.form), mine = B.compute(form);
      // (saved before the corrected age: without a term, the age of the curves is the age)
      const { curveAge, beforeTerm, correctedMonths, ...results } = plain(mine);
      assert.deepStrictEqual([curveAge, beforeTerm, correctedMonths], [mine.ageDecimal, false, null]);
      assert.deepStrictEqual(results, s.results, JSON.stringify(s.form));
      for (const lang of ['fr', 'en']) assert.strictEqual(B.clinicalText(form, mine, lang), s[lang], lang + ' text for ' + JSON.stringify(s.form));
    }
  });

  await test('2b. the corrected age: born before 37 weeks, until 2 years, to 40 weeks; none before the term', () => {
    assert.deepStrictEqual([B.correction(32), B.correction('32', '3'), B.correction(37), B.correction(''), B.correction(12), B.correction(36, 6)].map(y => Math.round(y * 365.25)), [56, 53, 0, 0, 0, 22]);
    const f = { sex: 'M', dob: '2026-01-10', dateConsult: '2026-07-10', height: '63', termWeeks: '32' }, r = B.compute(f);
    assert.strictEqual(r.heightSD, B.computeSD(B.REFS.height.M, r.ageDecimal - 56 / 365.25, 63));
    assert.strictEqual(r.correctedMonths, 4);
    assert.match(B.clinicalText(f, r, 'fr'), /^Ce jour, à l'âge de 6 mois \(âge corrigé 4 mois\), la taille est de 63 cm \(/);
    const at = date => B.compute(Object.assign({}, f, { dateConsult: date, height: '85' }));
    assert.strictEqual(at('2028-01-11').heightSD, B.computeSD(B.REFS.height.M, at('2028-01-11').ageDecimal, 85), 'from 2 years, the age itself');
    assert.deepStrictEqual([at('2026-02-01').heightSD, at('2026-02-01').beforeTerm], [null, true]);
  });

  await test('3. known values: a boy of 10 years 9 months, 128 cm, is at -2.1 SD; target height 177 cm', async () => {
    const r = B.compute(FORMS[0]);
    assert.strictEqual(B.formatSD(r.heightSD, 'ds'), '-2.1 ds');
    assert.strictEqual([r.ageYears, r.ageMonths].join(' '), '10 9');
    assert.strictEqual(Math.round(r.tmp), 177);
    assert.strictEqual(r.velocity.toFixed(1), '5.7');
    assert.strictEqual(r.shoeSize, 32);
  });

  await test('3a. the letter in French: "7 mois", "5,6 kg", "-2,8 DS"; the height alone; the puberty and the two bone ages told', async () => {
    const t = (f, l) => B.clinicalText(f, B.compute(f), l || 'fr');
    const baby = { sex: 'F', dob: '2026-05-12', dateConsult: '2026-12-28', height: '62', weight: '5.6' };
    assert.strictEqual(t(baby), "Ce jour, à l'âge de 7 mois, la taille est de 62 cm (-2,6 DS), le poids est de 5,6 kg (-2,8 DS), soit un IMC de 14,6 kg/m² (-1,7 DS).");
    assert.strictEqual(t({ ...baby, weight: '' }), "Ce jour, à l'âge de 7 mois, la taille est de 62 cm (-2,6 DS).");
    assert.strictEqual(t({ ...baby, height: '' }, 'en'), 'Today, at age 7 months, weight is 5.6 kg (-2.8 SD).');
    assert.strictEqual(t({ ...baby, dateConsult: '2026-05-20', height: '' }), "Ce jour, à l'âge de moins d'un mois, le poids est de 5,6 kg (" + String(B.formatSD(B.compute({ ...baby, dateConsult: '2026-05-20' }).weightSD, 'DS')).replace('.', ',') + ').');
    const girl = { sex: 'F', dob: '2013-01-10', dateConsult: '2026-01-10', height: '150', pStage: '3', sStage: '2', menarche: true, menarcheDate: '2025-06-03', boneAgeGP: '12.5', boneAgeRUS: '12' };
    assert.match(t(girl), /^Ce jour, à l'âge de 13 ans, la taille est de 150 cm/);
    assert.match(t(girl), /\(Greulich-Pyle\) est de 12,5 ans \(décalage : -0,5 ans\)\.\nLe stade pubertaire \(Tanner\) est S2 P3\.\nLes premières règles sont survenues le 03\/06\/2025\.\nL'âge osseux \(RUS\) est de 12 ans\.$/);
    assert.ok(!/Tanner|règles/.test(t({ ...girl, sex: 'M', pStage: '' })), 'a boy: neither the S stage nor the menarche');
  });

  await test('3b. without the sex: no SD score, no grade, no target height, no letter; what does not depend on it is kept', async () => {
    for (const sex of ['', undefined]) {
      const f = Object.assign({}, FORMS[0], { sex }), r = B.compute(f), boy = B.compute(FORMS[0]);
      assert.deepStrictEqual([r.heightSD, r.weightSD, r.hcSD, r.bmiSD, r.bmiGrade, r.tmp, r.tmpRange], [null, null, null, null, null, null, null]);
      for (const k of ['ageYears', 'bmi', 'bsa', 'velocity', 'segments', 'boneAgeDelta', 'shoeSize']) assert.deepStrictEqual(r[k], boy[k], k);
      assert.strictEqual(B.clinicalText(f, r, 'fr') + B.clinicalText(f, r, 'en'), '');
    }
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
    const fill = async (p, f) => { if (f.sex) await p.click('#bio_sex_' + f.sex); for (const [k, v] of Object.entries(f)) if (k !== 'sex' && v !== '') await p.fill('#bio_' + k, v); };

    await test('4. the page: policy, no inline script, the SD scores, the curve and the text as typed', async () => {
      const { ctx, p, errors, refused, outside } = await open('fr');
      assert.ok(/default-src 'self'/.test(await p.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content')));
      assert.strictEqual(await p.evaluate(() => document.querySelectorAll('script:not([src])').length), 0);
      assert.ok(await p.isVisible('#bio_noage'), 'the hint while no date of birth');
      await fill(p, FORMS[0]);
      assert.strictEqual(await p.textContent('#bio_height_sd'), '-2,1 DS');
      assert.match(await p.getAttribute('#bio_height_sd', 'class'), /bio-bad/);
      assert.strictEqual(await p.textContent('#bio_weight_sd'), '', 'no weight reference at 10 years 9 months');
      assert.match(await p.textContent('#bio_noweight'), /10 ans/);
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
        assert.strictEqual(await p.locator('#bio_svg path.bio-curve').count(), 5, c);
        assert.strictEqual(await p.locator('#bio_svg circle.bio-point').count(), c === 'weight' ? 0 : 1, c);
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
      await fill(p, Object.assign({}, FORMS[1], { sex: 'M' }));
      assert.ok(!(await p.isVisible('#bio_sStage')), 'S stage hidden for a boy');
      await p.click('#bio_sex_F');
      assert.ok(await p.isVisible('#bio_sStage') && await p.isVisible('#bio_menarche'));
      assert.strictEqual(await p.inputValue('#bio_height'), '171.5', 'the values kept');
      await p.click('#bio_menarche');
      assert.ok(await p.isVisible('#bio_menarcheDate'));
      const girl = Object.assign({}, FORMS[1], { sex: 'F' });
      const expected = B.clinicalText(girl, B.compute(girl), 'fr');
      assert.strictEqual(await p.textContent('#bio_text'), expected);
      assert.match(await p.textContent('#bio_results'), /surpoids \(IOTF\)/);
      await p.click('#bio_reset');
      assert.strictEqual(await p.inputValue('#bio_height'), '');
      assert.ok(await p.isVisible('#bio_noage'));
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    });

    await test('5b. the sex is not chosen in advance: asked for, no score, curve nor letter until then; Clear asks again', async () => {
      const { ctx, p, errors } = await open('fr');
      const chosen = () => p.locator('[id^="bio_sex_"][aria-pressed="true"]').count();
      assert.strictEqual(await chosen(), 0);
      assert.match(await p.textContent('#bio_noage'), /^Choisir le sexe et saisir la date de naissance/);
      await fill(p, Object.assign({}, FORMS[1], { sex: '' }));
      assert.strictEqual(await p.textContent('#bio_noage'), 'Choisir le sexe pour calculer les DS');
      assert.ok(await p.isVisible('#bio_nosex') && !(await p.isVisible('#bio_svg')) && !(await p.isVisible('#bio_report')));
      assert.deepStrictEqual([await p.textContent('#bio_height_sd'), await p.textContent('#bio_tmp'), await p.textContent('#bio_noweight')], ['', '', '']);
      assert.ok(!/ DS/.test(await p.textContent('#bio_results')), await p.textContent('#bio_results'));
      await p.click('#bio_sex_F');
      assert.ok(await p.isVisible('#bio_svg') && await p.isVisible('#bio_report') && !(await p.locator('#bio_nosex').count()));
      assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'bio_sex_F');
      await p.click('#bio_reset');
      assert.strictEqual(await chosen(), 0);
      assert.ok(await p.isVisible('#bio_nosex'));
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

    await test('7. the reference of the head circumference: score, curve and text follow; WHO after 5 years said; Clear goes back', async () => {
      const { ctx, p, errors } = await open('fr');
      const on = () => p.getAttribute('[data-hcref].bio-on', 'data-hcref');
      const top = () => p.evaluate(() => [...document.querySelectorAll('#bio_svg .tick text')].map(t => t.textContent).includes('18'));
      await p.click('#bio_sex_M'); await p.fill('#bio_dob', '2026-01-15'); await p.fill('#bio_dateConsult', '2026-10-15'); await p.fill('#bio_hc', '42');
      await p.click('.bio-tabs [data-chart="hc"]');
      assert.strictEqual(await on(), 'nl');
      assert.ok(await p.evaluate(() => [...document.querySelectorAll('#bio_svg .tick text')].some(t => t.textContent === '36')), 'a baby: the first three years');
      await p.click('#bio_range [data-range="full"]');
      assert.ok(await top());
      assert.match(await p.textContent('#bio_hc_sd'), /-2,8/);
      await p.click('[data-hcref="who"]');
      assert.strictEqual(await on(), 'who');
      assert.match(await p.textContent('#bio_hc_sd'), /-2,4/);
      assert.match(await p.textContent('#bio_text'), /référence OMS/);
      assert.ok(!(await top()), 'the curve of WHO stops at 5 years');
      assert.strictEqual(await p.locator('#bio_svg circle.bio-point').count(), 1);
      assert.strictEqual(await p.textContent('#bio_nohc'), '');
      await p.fill('#bio_dob', '2016-01-15');
      assert.match(await p.textContent('#bio_nohc'), /5 ans/);
      assert.strictEqual(await p.textContent('#bio_hc_sd'), '');
      assert.strictEqual(await p.locator('#bio_svg circle.bio-point').count(), 0);
      await p.click('#bio_reset');
      assert.strictEqual(await on(), 'nl');
      assert.deepStrictEqual(errors, []);
      await p.setViewportSize({ width: 390, height: 900 });
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'on a phone');
      await ctx.close();
    });
    await test('8. a child under three: the curve of the first three years, in months; the whole one at a click; not after three years', async () => {
      const { ctx, p, errors } = await open('fr');
      const ticks = () => p.evaluate(() => [...document.querySelectorAll('#bio_svg .tick text')].map(t => t.textContent)), x = () => p.evaluate(() => +document.querySelector('#bio_svg circle.bio-point').getAttribute('cx'));
      await p.click('#bio_sex_F'); await p.fill('#bio_dob', '2026-05-12'); await p.fill('#bio_dateConsult', '2026-12-28'); await p.fill('#bio_height', '62');
      assert.ok(await p.isVisible('#bio_range') && (await ticks()).includes('36') && await x() > 80, String(await x()));
      assert.match(await p.textContent('#bio_svg'), /Âge \(mois\)/);
      await p.click('#bio_range [data-range="full"]');
      assert.ok((await ticks()).includes('18') && await x() < 30, String(await x()));
      await p.fill('#bio_dob', '2023-12-30'); assert.ok(await p.isVisible('#bio_range') && await p.locator('#bio_svg circle.bio-point').count() === 1);
      await p.click('#bio_range [data-range="baby"]'); assert.strictEqual(await p.locator('#bio_svg circle.bio-point').count(), 1, 'almost three: still on the curve');
      await p.fill('#bio_dob', '2020-05-12'); assert.ok(!(await p.isVisible('#bio_range')) && (await ticks()).includes('18'));
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    });
    await browser.close();
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
