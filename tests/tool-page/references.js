// The reference curves of the user (js/references.js, js/biometry-own.js): size at birth by term, growth. The curves of this test
// are made up (straight lines): no published reference is in it.
//   node tests/tool-page/references.js [http://localhost:8000/GeneTree/tool.html]
// Without the url, only the tests without a browser.
const assert = require('assert'), fs = require('fs');
const O = require('../../js/biometry-own.js'), B = require('../../js/biometry-core.js');
const url = process.argv.slice(2).find(a => /^https?:/.test(a));
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 10).join('\n     ')); }
}
// at w weeks: weight 3300 - 200 (40 - w) g, length 50 - (40 - w) cm, head 34.5 - 0.7 (40 - w) cm; girls a little less
const MID = { poids_g: (w, g) => 3300 - 200 * (40 - w) - g * 100, taille_cm: (w, g) => 50 - (40 - w) - g * 0.5, perimetre_cranien_cm: (w, g) => 34.5 - 0.7 * (40 - w) - g * 0.4 };
const STEP = { poids_g: 100, taille_cm: 2, perimetre_cranien_cm: 1.2 }, CURVES = [['-2 DS', -2], ['M', 0], ['+2 DS', 2]];
function birth({ age = 'sa_revolues', from = 28, to = 41, kg = false, edit = l => l, first = '# nom : Naissance inventée\n' } = {}) {
  const rows = [];
  ['Garçons', 'Filles'].forEach((s, g) => Object.keys(MID).forEach(k => { for (let w = from; w <= to; w++) {
    const unit = kg && k === 'poids_g';
    rows.push([s, unit ? 'poids_kg' : k, w, ...CURVES.map(c => String((MID[k](w, g) + c[1] * STEP[k]) / (unit ? 1000 : 1)).replace('.', ','))]);
  } }));
  return first + ['sexe', 'indicateur', age, ...CURVES.map(c => c[0])].join(';') + '\n' + edit(rows).map(r => r.join(';')).join('\n');
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, a + ' instead of ' + b);

// printed by INTERGROWTH-21st (tables of z-scores, kg or cm), from -3 to +3 SD
const PRINTED = [['M', 'weight_g', 24, 0, '0.36 0.43 0.53 0.64 0.77 0.94 1.14'], ['F', 'weight_g', 32, 6, '1.02 1.23 1.50 1.82 2.20 2.67 3.24'], ['M', 'weight_g', 33, 0, '0.63 1.13 1.55 1.95 2.39 2.88 3.47'],
  ['M', 'weight_g', 38, 3, '1.86 2.34 2.76 3.15 3.57 4.05 4.63'], ['F', 'weight_g', 42, 6, '2.30 2.75 3.14 3.53 3.96 4.43 5.00'], ['M', 'length_cm', 28, 3, '30.0 32.6 35.2 37.8 40.4 43.0 45.6'],
  ['F', 'length_cm', 40, 3, '44.1 46.2 47.9 49.5 51.0 52.6 54.5'], ['M', 'hc_cm', 30, 0, '23.0 24.5 26.1 27.7 29.2 30.8 32.3'], ['M', 'hc_cm', 38, 4, '29.97 31.34 32.56 33.72 34.92 36.20 37.65'], ['F', 'hc_cm', 35, 3, '27.9 29.4 30.7 31.9 33.1 34.5 36.1']];

(async () => {
  await test('0. INTERGROWTH-21st: the tables printed are found again; no SD out of its terms', () => {
    const ref = require('../../js/birth-reference.js'), sd = (sex, k, w, d, v) => O.birthScores(ref, { term_weeks: w, term_days: d, [k]: v }, sex)[k];
    for (const [sex, k, w, d, l] of PRINTED) l.split(' ').forEach((v, i) => {
      const z = sd(sex, k, w, d, k === 'weight_g' ? v * 1000 : +v);
      assert.ok(Math.abs(z - (i - 3)) < 0.06, [sex, k, w, d, v, z].join(' '));
    });
    for (const [w, d] of [[23, 6], [43, 0]]) assert.strictEqual(sd('M', 'weight_g', w, d, 3000), null);
  });
  await test('1. birth: completed weeks, or the exact term with its days; grams or kilograms; no SD out of the terms', () => {
    const done = O.parseBirth(birth(), 'x.csv'), exact = O.parseBirth(birth({ age: 'terme_sa', kg: true }), 'x.csv');
    assert.deepStrictEqual(done.name, { fr: 'Naissance inventée', en: 'Naissance inventée' });
    const b = { term_weeks: 32, term_days: 3, weight_g: 1800, length_cm: 40, hc_cm: 28.9 };
    const d = O.birthScores(done, b, 'M'); near(d.weight_g, 1); near(d.length_cm, -1); near(d.hc_cm, 0);
    near(O.birthScores(exact, b, 'M').weight_g, (1800 - (1700 + 200 * 3 / 7)) / 100);
    near(O.birthScores(done, b, 'F').weight_g, 2);
    const none = { weight_g: null, length_cm: null, hc_cm: null };
    assert.ok(O.birthScores(done, { ...b, term_weeks: 41, term_days: 6 }, 'M').weight_g !== null);
    for (const [r, x, s] of [[done, { ...b, term_weeks: 42 }, 'M'], [done, { ...b, term_weeks: 27 }, 'M'], [exact, { ...b, term_weeks: 41, term_days: 1 }, 'M'], [done, { weight_g: 1800 }, 'M'], [done, b, 'U'], [null, b, 'M'], [done, { ...b, term_days: 9 }, 'M']])
      assert.deepStrictEqual(O.birthScores(r, x, s), none);
  });
  await test('2. birth: one value per line too; empty cells left out; the files refused, with the reason', () => {
    const long = ['sexe,indicateur,sa_revolues,courbe,valeur'];
    ['M', 'F'].forEach((s, g) => { for (let w = 36; w <= 41; w++) for (const [c, z] of CURVES) long.push([s, 'taille_cm', w, c, MID.taille_cm(w, g) + z * 2].join(',')); });
    near(O.birthScores(O.parseBirth(long.join('\n')), { term_weeks: 40, length_cm: 52 }, 'M').length_cm, 1);
    // the weight not filled in: the two others are used
    const part = O.parseBirth(birth({ edit: l => l.map(r => r[1] === 'poids_g' ? [...r.slice(0, 3), '', '', ''] : r) }));
    assert.ok(!part.weight && part.height && part.hc);
    const code = (o, c) => { try { O.parseBirth(typeof o === 'string' ? o : birth(o)); } catch (e) { return assert.strictEqual(e.code, c); } assert.fail('accepted instead of ' + c); };
    code('', 'empty'); code({ age: 'age_mois' }, 'columns');
    code({ edit: l => l.filter(r => r[2] !== 35) }, 'gap');
    code({ edit: l => l.filter(r => r[0] === 'Filles') }, 'sexes');
    code({ edit: l => l.map(r => r[1] === 'taille_cm' ? [r[0], 'perimetre_cranien_cm', ...r.slice(2)] : r).filter((r, i) => r[1] !== 'perimetre_cranien_cm' || i % 42 < 28) }, 'far');
    code({ edit: l => l.map(r => [...r.slice(0, 3), r[5], r[4], r[3]]) }, 'order');
    code({ edit: l => [['Garçons', 'taille_cm', 12, '1', '2', '3'], ...l] }, 'line');
  });

  if (url) {
    const { chromium, openTool } = require('./harness');
    const browser = await chromium.launch();
    const csv = (name, text) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });
    const set = k => '#referencesDialog [data-set=' + k + '] ';
    const open = async page => { await page.click('#viewMenu'); await page.click('#viewCurves'); await page.waitForSelector('#referencesDialog'); };
    const close = async page => { await page.click('.ui-dialog:has(#referencesDialog) .ui-dialog-buttonset button'); await page.waitForTimeout(500); };
    // growth curves from 0 to 60 months, 5 % wider steps than the page
    const growth = () => { const out = ['# nom : Croissance inventée', 'sexe;indicateur;age_mois;-2 DS;M;+2 DS'];
      for (const s of ['M', 'F']) for (let m = 0; m <= 60; m += 6) { const v = B.interpolate(B.REFS.height[s], m / 12).mean; out.push([s, 'taille_cm', m, (v * 0.9).toFixed(2), v.toFixed(2), (v * 1.1).toFixed(2)].join(';')); }
      return out.join('\n'); };
    const start = async (lang, more) => {
      const t = await openTool(browser, url, lang);
      await t.page.evaluate(m => { const r = hot.getSourceData(); Object.assign(r[0], m); hot.loadData(r); tableTreeSync.toTree(); autoStory(); },
        Object.assign({ Sex: 'M', dbirth: '11/05/2022', Yob: '2022', Age: '4', hgt: '100', hc: '50', measured_on: '2026-11-11', birth: { term_weeks: 32, term_days: 3, weight_g: 1800, length_cm: 40 } }, more));
      await t.page.waitForTimeout(700);
      return t;
    };
    const sent = page => { const l = []; page.on('request', r => { if (!/^(blob|data):/.test(r.url())) l.push(r.url()); }); return l; };

    await test('3. birth: a file loaded once for all; the SD in the form, the window and the text; kept after a reload, set aside, removed', async () => {
      const { ctx, page, errors } = await start('fr');
      // without a file: INTERGROWTH-21st
      assert.match(await page.textContent('#story'), /poids 1800 g \(-0,1 DS\), taille 40 cm \(-1,1 DS\)\. Référence de naissance : INTERGROWTH-21st\./);
      await open(page);
      assert.match(await page.textContent(set('birth')), /INTERGROWTH-21st \(internationales\), de 24 SA à 42 SA \+ 6 jours/);
      const out = sent(page);
      await page.setInputFiles(set('birth') + 'input[type=file]', csv('n.csv', birth())); await page.waitForSelector(set('birth') + '[data-do=use]');
      assert.match(await page.textContent(set('birth')), /Contient : taille de 28 SA à 41 SA, poids de 28 SA à 41 SA, PC de 28 SA à 41 SA\./);
      await close(page);
      assert.match(await page.textContent('#story'), /poids 1800 g \(\+1 DS\), taille 40 cm \(-1 DS\)\. Référence de naissance : Naissance inventée\./);
      assert.deepStrictEqual(out, [], 'nothing sent');
      await page.evaluate(() => sessionStorage.setItem('__keep', '1')); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
      assert.match(await page.textContent('#story'), /poids 1800 g \(\+1 DS\)/);
      await page.click('#supp_edit_info'); await page.click('#tablist a[href="#neurodev"]');
      assert.strictEqual(await page.textContent('#birthData [data-sd=weight_g]'), '+1 DS');
      await page.fill('#birthData [data-birth=weight_g]', '1400'); await page.press('#birthData [data-birth=weight_g]', 'Tab');
      assert.strictEqual(await page.textContent('#birthData [data-sd=weight_g]'), '-3 DS');
      await page.click('.ui-dialog:has(#supp_info) .ui-dialog-titlebar-close');
      await page.evaluate(() => gtGrowth.open(hot.getSourceData()[0].IndivID, opts));
      assert.strictEqual(await page.textContent('#growthDialog [data-birth-sd=weight_g]'), '+1 DS');
      assert.match(await page.textContent('#growthDialog'), /DS de naissance : Naissance inventée/);
      // from the window: set aside, those of GeneTree are back at once
      await page.click('#growthCurves'); await page.uncheck(set('birth') + '[data-do=use]');
      assert.strictEqual(await page.textContent('#growthDialog [data-birth-sd=weight_g]'), '-0,1 DS');
      assert.match(await page.textContent('#growthDialog'), /DS de naissance : INTERGROWTH-21st/);
      await page.click(set('birth') + '[data-do=remove]');
      assert.strictEqual(await page.evaluate(() => localStorage.getItem('gtBirthCurves')), null);
      await close(page);
      assert.match(await page.textContent('#story'), /Référence de naissance : INTERGROWTH-21st\./);
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    });
    await test('4. growth: the curves of the file at the ages they cover, those of GeneTree beyond; named; shared with the growth assessment', async () => {
      const { ctx, page, errors } = await start('fr');
      await open(page);
      await page.setInputFiles(set('growth') + 'input[type=file]', csv('c.csv', growth())); await page.waitForSelector(set('growth') + '[data-do=use]');
      await close(page);
      const r = await page.evaluate(() => { const p = hot.getSourceData()[0]; const q = Object.assign({}, p, { sex: 'M', yob: p.Yob }); return [gtMeasures.sd(q), gtMeasures.sd(Object.assign({}, q, { dbirth: '11/05/2016' }))]; });
      assert.deepStrictEqual([r[0].own, r[1].own], [{ hgt: true }, {}]);
      assert.ok(r[1].sd.hgt < -2, 'ten years old: the curves of GeneTree');
      assert.match(await page.textContent('#story'), /taille 100 cm \([+-]\d.*périmètre crânien 50 cm \([^)]*\)\. Référence pour la taille : Croissance inventée\./);
      await page.evaluate(() => gtGrowth.open(hot.getSourceData()[0].IndivID, opts));
      assert.match(await page.textContent('#growthDialog'), /DS de taille : Croissance inventée\./);
      const other = await ctx.newPage(); await other.goto(url.replace('tool.html', 'biometrie.html'), { waitUntil: 'networkidle' });
      assert.strictEqual(await other.inputValue('#bio_own_name'), 'Croissance inventée');
      // set aside there: here too
      await other.click('[data-own=page]'); await page.waitForTimeout(600);
      assert.doesNotMatch(await page.textContent('#growthDialog'), /DS de taille/);
      assert.doesNotMatch(await page.textContent('#story'), /Référence pour/);
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    });
    await test('5. a file refused is said, the one before stays; the blank file is read back once filled in; a name is text, not HTML', async () => {
      const { ctx, page } = await start('eng');
      await open(page);
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click(set('birth') + '[data-do=model]')]);
      const blank = fs.readFileSync(await dl.path(), 'utf8'), lines = blank.trim().split('\r\n');
      assert.strictEqual(lines.length, 2 + 2 * 3 * 19);
      assert.ok(lines.slice(2).every(l => /^[MF];(weight_g|height_cm|hc_cm);\d\d;;;;;$/.test(l)), 'no value in it');
      const K = { weight_g: 'poids_g', height_cm: 'taille_cm', hc_cm: 'perimetre_cranien_cm' };
      const filled = lines.map(l => { const r = l.split(';'), k = K[r[1]]; return k && +r[2] < 28 ? l /* not filled in */ : k ? [...r.slice(0, 3), ...[-1.9, -1.3, 0, 1.3, 1.9].map(z => MID[k](+r[2], 0) + z * STEP[k])].join(';') : l.replace('# name: ', '# name: A <b>bold</b> name'); }).join('\n');
      await page.setInputFiles(set('birth') + 'input[type=file]', csv('n.csv', filled)); await page.waitForSelector(set('birth') + '[data-do=use]');
      await page.setInputFiles(set('birth') + 'input[type=file]', csv('bad.csv', 'sex,measure\nM,height')); await page.waitForTimeout(400);
      assert.match(await page.textContent(set('birth') + '.gr-error[role=alert]'), /A column is missing/);
      assert.ok(await page.isChecked(set('birth') + '[data-do=use]'));
      await close(page);
      assert.match(await page.textContent('#story'), /weight 1800 g \(\+1 SD\).*Reference at birth: A <b>bold<\/b> name\./);
      await ctx.close();
    });
    await browser.close();
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
