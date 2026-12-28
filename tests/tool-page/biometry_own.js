// The growth assessment page (biometrie.html) with the curves of the user, read from a CSV file (js/biometry-own.js).
// The curves of this test are made up (a straight line): no published reference is in it.
//
// Without a browser: the file read back (every curve, every age), its other writings, the files refused, the letter.
// With a url: the file chosen in the page, the scores, the curve, the note out of its ages, nothing sent.
//   node tests/tool-page/biometry_own.js [http://localhost:8000/GeneTree/biometrie.html]
const assert = require('assert');

const url = process.argv.slice(2).find(a => /^https?:/.test(a));
const B = require('../../js/biometry-core.js');
const O = require('../../js/biometry-own.js');
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 4).join('\n     ')); }
}

// made-up curves: SD curves for the height and the head, percentiles for the weight
const SD = [3, 2, 1, 0, -1, -2, -3], P = { P3: 0.8, P25: 0.92, P50: 1, P75: 1.1, P97: 1.3 };
const SEXES = [['Garçons', 'M', 0], ['Filles', 'F', -1]];
const median = { taille: (m, d) => 60 + d + m * (m < 24 ? 1.2 : 0) + (m >= 24 ? 28.8 + (m - 24) * 0.45 : 0), pc: (m, d) => 40 + d + Math.min(m, 24) * 0.35 + m * 0.02, poids: (m, d) => 5 + d / 5 + m * 0.23 };
function lines({ heightTo = 216, hcTo = 60, weightTo = 96, bmi = true } = {}) {
  const out = [];
  for (const [sex, , d] of SEXES) {
    const months = to => Array.from({ length: to / 3 }, (_, i) => (i + 1) * 3);
    for (const m of months(heightTo)) for (const z of SD) out.push([sex, 'taille_cm', m, z ? (z > 0 ? '+' : '') + z + 'σ' : 'M', (median.taille(m, d) + z * 3).toFixed(2)]);
    for (const m of months(hcTo)) for (const z of SD) out.push([sex, 'perimetre_cranien_cm', m, z ? (z > 0 ? '+' : '') + z + 'σ' : 'M', (median.pc(m, d) + z * 1.5).toFixed(2)]);
    for (const m of months(weightTo)) for (const p in P) out.push([sex, 'poids_kg', m, p, (median.poids(m, d) * P[p]).toFixed(3)]);
    if (bmi) out.push([sex, 'imc', 24, 'IOTF25', '18']);
  }
  return out;
}
const HEAD = 'sexe,indicateur,age_mois,courbe,valeur';
const csv = (rows = lines(), first = '# nom : courbes inventées\n# name: made-up curves\n') => '\ufeff' + first + HEAD + '\n' + rows.map(r => r.join(',')).join('\n') + '\n';
const form = (more) => ({ sex: 'M', dob: '2024-01-15', dateConsult: '2026-01-15', height: '82.8', weight: '10.52', hc: '45.88', hcRef: 'nl', ...more });

(async () => {
  const own = O.parse(csv(), 'x.csv');

  await test('1. every value of the file is found again: the curve at its age, and the score of the value', async () => {
    const Z = { P3: -1.8808, P25: -0.6745, P50: 0, P75: 0.6745, P97: 1.8808 }, K = { taille_cm: 'height', poids_kg: 'weight', perimetre_cranien_cm: 'hc' };
    let n = 0;
    for (const [sex, kind, m, curve, value] of lines()) {
      if (!K[kind]) continue;
      const t = own[K[kind]][sex === 'Filles' ? 'F' : 'M'], z = curve in Z ? Z[curve] : curve === 'M' ? 0 : parseFloat(curve);
      assert.ok(Math.abs(B.computeSD(t, m / 12, +value) - z) < 1e-3, [sex, kind, m, curve].join(' '));
      assert.ok(Math.abs(B.valueAt(B.interpolate(t, m / 12), z) - value) < 1e-3);
      n++;
    }
    assert.ok(n > 1500);
    assert.deepStrictEqual(own.ignored, ['imc']);
    assert.deepStrictEqual(own.name, { fr: 'courbes inventées', en: 'made-up curves' });
  });

  await test('2. between two curves, between two ages, beyond the last curve', async () => {
    const t = own.height.M;
    assert.ok(Math.abs(B.computeSD(t, 2, median.taille(24, 0) - 1.5 * 3) + 1.5) < 1e-2);
    assert.ok(Math.abs(B.computeSD(t, 2, median.taille(24, 0) - 4 * 3) + 4) < 1e-2);
    assert.ok(Math.abs(B.interpolate(t, 40.5 / 12).mean - median.taille(40.5, 0)) < 0.01);
  });

  await test('3. ages: none before the first; one month after the last; an adult compared with 18 years for the height', async () => {
    assert.strictEqual(B.computeSD(own.height.M, 2 / 12, 60), null);
    assert.ok(B.computeSD(own.hc.M, 5.05, 50) !== null);
    assert.strictEqual(B.computeSD(own.hc.M, 5.2, 50), null);
    assert.strictEqual(B.computeSD(own.weight.M, 9, 30), null);
    assert.strictEqual(B.computeSD(own.height.M, 30, 176), B.computeSD(own.height.M, 18, 176));
  });

  await test('4. other writings: semicolons and decimal commas, English, Windows-1252, quotes, two tables that agree', async () => {
    const same = (o) => assert.deepStrictEqual([o.height, o.weight, o.hc].map(k => k.F.map(r => r.q)), [own.height, own.weight, own.hc].map(k => k.F.map(r => r.q)));
    same(O.parse('sexe;indicateur;tableau;age_mois;courbe;valeur\r\n' + lines().map(r => [r[0], r[1], 'x', r[2], r[3], r[4].replace('.', ',')].join(';')).join('\r\n'), 'x.csv'));
    const en = { 'Garçons': 'boys', 'Filles': 'girls', taille_cm: 'height', poids_kg: 'weight', perimetre_cranien_cm: 'hc', M: 'median' };
    same(O.parse('sex,measure,age_months,curve,value\n' + lines().map(r => [en[r[0]], en[r[1]] || 'bmi', r[2], en[r[3]] || r[3].replace('σ', ' SD').replace('-', '\u2212'), `"${r[4]}"`].join(',')).join('\n'), 'x.csv'));
    const ansi = Buffer.from(csv(lines().map(r => [r[0], r[1], r[2], r[3].replace('σ', ' DS'), r[4]]), '').replace('\ufeff', ''), 'latin1');
    same(O.parse(O.decode(new Uint8Array(ansi)), 'x.csv'));
    same(O.parse(csv(lines().concat(lines())), 'x.csv'));
    assert.strictEqual(O.parse(csv(undefined, ''), 'mes_courbes 2018.csv').name.fr, 'mes courbes 2018');
  });

  await test('5. files refused, with the reason', async () => {
    const code = (text) => { try { O.parse(text, 'x.csv'); return 'accepted'; } catch (e) { return e.code || e.message; } };
    const L = lines(), edit = (i, j, v) => L.map((r, k) => k === i ? r.map((c, m) => m === j ? v : c) : r);
    assert.strictEqual(code(''), 'empty');
    assert.strictEqual(code('a,b\n1,2'), 'columns');
    assert.strictEqual(code(csv(L.filter(r => r[1] === 'imc'))), 'nothing');
    assert.strictEqual(code(csv(L.filter(r => r[0] === 'Filles'))), 'sexes');
    assert.strictEqual(code(csv(edit(3, 4, 'abc'))), 'line');
    assert.strictEqual(code(csv(edit(3, 3, 'Q3'))), 'line');
    assert.strictEqual(code(csv(edit(3, 4, '95'))), 'order');
    assert.strictEqual(code(csv(L.concat([[...L[3].slice(0, 4), '66']]))), 'twice');
    assert.strictEqual(code(csv(L.filter(r => r[3] !== 'M'))), 'curves');
    assert.strictEqual(code(csv(L.filter(r => !(r[2] > 30 && r[2] < 60)))), 'gap');
    assert.strictEqual(code(csv(L.map(r => r[1] === 'taille_cm' ? [...r.slice(0, 4), r[4] / 100] : r))), 'far');
  });

  await test('6. the letter names the file once, for the measurements it was used for; the rest is unchanged', async () => {
    const text = (f, l) => B.clinicalText(f, B.compute(f), l), f = form({ own });
    // 2 years: the date falls a day after the 24 months of the curves, hence the scores near -2, 0 and -2
    assert.match(text(f, 'fr'), /\nRéférence pour la taille, le poids et le périmètre crânien : courbes inventées\.$/);
    assert.match(text(f, 'en'), /\nReference for height, weight and head circumference: made-up curves\.$/);
    assert.match(text(f, 'fr'), /mesuré à 45\.88 cm \(-2 ds\)\./);
    assert.match(text(f, 'fr'), /la taille est de 82\.8 cm \(-2 ds\)/);
    const a = B.compute(f), b = B.compute(form());
    for (const k in a) if (!/^(height|weight|hc)SD$/.test(k)) assert.deepStrictEqual(a[k], b[k], k);
    // out of the ages of the file: no score, never the one of the page in its place
    const late = form({ own, dob: '2016-01-15', height: '128', weight: '25', hc: '52' });
    assert.strictEqual(B.compute(late).weightSD, null); assert.strictEqual(B.compute(late).hcSD, null);
    assert.match(text(late, 'fr'), /\nRéférence pour la taille : courbes inventées\.$/);
    // a file with the head only: the height keeps the reference of the page
    const head = O.parse(csv(lines().filter(r => /^perimetre/.test(r[1]))), 'x.csv');
    assert.strictEqual(B.compute(form({ own: head })).heightSD, b.heightSD);
    assert.match(text(form({ own: head }), 'fr'), /\nRéférence pour le périmètre crânien : courbes inventées\.$/);
  });

  if (url) {
    const { chromium } = require('playwright');
    const browser = await chromium.launch();
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
    const p = await ctx.newPage();
    await p.addInitScript(() => { if (!localStorage.getItem('language')) localStorage.setItem('language', 'fr'); });
    const errors = [], after = []; let loaded = false;
    p.on('pageerror', e => errors.push(e.message));
    p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    p.on('request', r => { if (loaded) after.push(r.url()); });
    await p.goto(url, { waitUntil: 'networkidle' });
    loaded = true;
    const choose = (text, name = 'courbes.csv') => p.setInputFiles('#bio_own_file', { name, mimeType: 'text/csv', buffer: Buffer.from(text) });
    const T = s => p.textContent(s);

    await test('7. in the page: the file chosen, the scores, the curves and the letter; back to the page and to the file', async () => {
      await p.click('#bio_sex_M');
      const f = form(); for (const k of ['dob', 'dateConsult', 'height', 'weight', 'hc']) await p.fill('#bio_' + k, f[k]);
      const before = await T('#bio_text');
      const chooser = p.waitForEvent('filechooser'); await p.click('#bio_own_load'); await chooser;
      await choose(csv()); await p.waitForSelector('#bio_own_held');
      assert.match(await T('#bio_own_held'), /taille de 3 mois à 18 ans, poids de 3 mois à 8 ans, PC de 3 mois à 5 ans/);
      assert.match(await T('#bio_height_sd'), /-2 ds/); assert.match(await T('#bio_hc_sd'), /-2 ds/);
      assert.match(await T('#bio_text'), /courbes inventées\.$/);
      assert.match(await T('#bio_refs'), /Votre fichier/);
      assert.strictEqual(await p.locator('[data-hcref]').count(), 0);
      assert.strictEqual(await p.locator('.bio-curve').count(), 5);
      await p.click('[data-chart="weight"]');
      assert.strictEqual(await p.locator('.bio-curve').count(), 1, 'P3 to P97: neither -2 nor -3 SD');
      await p.fill('#bio_own_name', 'mes courbes'); assert.match(await T('#bio_text'), /: mes courbes\.$/);
      await p.click('[data-own="page"]'); assert.strictEqual(await T('#bio_text'), before);
      await p.click('[data-own="file"]'); assert.match(await T('#bio_text'), /: mes courbes\.$/);
    });

    await test('8. in the page: out of the ages of the file, Clear, English, a wrong file, the file removed; nothing sent, nor kept without the box', async () => {
      await p.fill('#bio_dob', '2014-01-15');
      assert.match(await T('#bio_nohc'), /ne couvre pas cet âge/); assert.match(await T('#bio_noweight'), /ne couvre pas cet âge/);
      assert.strictEqual(await T('#bio_noheight'), '');
      await p.click('#bio_reset');
      assert.strictEqual(await p.getAttribute('[data-own].bio-on', 'data-own'), 'file');
      await choose('a,b\n1,2'); await p.waitForFunction(() => document.getElementById('bio_own_error').textContent);
      assert.match(await T('#bio_own_error'), /manque une colonne/);
      assert.strictEqual(await p.getAttribute('[data-own].bio-on', 'data-own'), 'file', 'the file before stays');
      await choose(csv()); await p.waitForFunction(() => !document.getElementById('bio_own_error').textContent);
      await p.setViewportSize({ width: 390, height: 900 });
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'on a phone');
      await p.setViewportSize({ width: 1100, height: 800 });
      await p.evaluate(() => window.scrollTo(0, document.getElementById('bio_hc').getBoundingClientRect().y + window.scrollY - 200));
      assert.strictEqual(await p.evaluate(() => { const r = document.getElementById('bio_hc').getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).id; }), 'bio_hc', 'the curve does not cover the fields');
      await p.click('#bio_own_remove');
      assert.strictEqual(await p.locator('[data-hcref]').count(), 2);
      assert.deepStrictEqual(after.filter(u => !u.startsWith('data:')), []);
      const kept = await p.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage));
      assert.ok(!/invent|courbe/i.test(kept));
      await p.evaluate(() => localStorage.setItem('language', 'en')); await p.reload({ waitUntil: 'networkidle' });
      await choose(csv()); await p.waitForSelector('#bio_own_held');
      assert.match(await T('#bio_own_held'), /height from 3 mo to 18 yr/);
      assert.deepStrictEqual(errors, []);
    });
    await test('9. the box: the file is back after the browser is closed, with its name and the choice; the child is not', async () => {
      const fs = require('fs'), dir = fs.mkdtempSync(require('path').join(require('os').tmpdir(), 'gt-own-'));
      const start = async () => { const c = await chromium.launchPersistentContext(dir); const q = c.pages()[0] || await c.newPage(); await q.goto(url, { waitUntil: 'networkidle' }); return { c, q }; };
      const file = { name: 'courbes.csv', mimeType: 'text/csv', buffer: Buffer.from(csv()) }, KEY = 'gtGrowthCurves';
      let { c, q } = await start();
      await q.evaluate(() => localStorage.setItem('language', 'fr')); await q.reload({ waitUntil: 'networkidle' });
      await q.setInputFiles('#bio_own_file', file); await q.waitForSelector('#bio_own_keep');
      assert.strictEqual(await q.isChecked('#bio_own_keep'), false);
      assert.strictEqual(await q.evaluate(k => localStorage.getItem(k), KEY), null);
      await q.check('#bio_own_keep'); await q.fill('#bio_own_name', 'mes courbes');
      await q.fill('#bio_dob', '2024-01-15'); await q.fill('#bio_height', '82.8');
      const kept = await q.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
      assert.deepStrictEqual(Object.keys(kept).sort(), ['name', 'text', 'use', 'version'], 'the curves only');
      assert.ok(!(await q.evaluate(() => JSON.stringify({ ...localStorage }))).includes('2024-01-15'));
      await c.close();
      ({ c, q } = await start());
      assert.strictEqual(await q.getAttribute('[data-own].bio-on', 'data-own'), 'file');
      assert.strictEqual(await q.inputValue('#bio_own_name'), 'mes courbes');
      assert.strictEqual(await q.inputValue('#bio_height'), '');
      await q.click('#bio_sex_M');
      await q.fill('#bio_dob', '2024-01-15'); await q.fill('#bio_dateConsult', '2026-01-15'); await q.fill('#bio_height', '82.8');
      assert.match(await q.textContent('#bio_height_sd'), /-2 ds/);
      await q.click('[data-own="page"]'); await q.reload({ waitUntil: 'networkidle' });
      assert.strictEqual(await q.getAttribute('[data-own].bio-on', 'data-own'), 'page');
      // taken away: the box unticked, the file removed, or what is kept cannot be read
      await q.uncheck('#bio_own_keep'); assert.strictEqual(await q.evaluate(k => localStorage.getItem(k), KEY), null);
      await q.check('#bio_own_keep'); await q.click('#bio_own_remove'); assert.strictEqual(await q.evaluate(k => localStorage.getItem(k), KEY), null);
      await q.evaluate(k => localStorage.setItem(k, '{"version":1,"text":"a,b"}'), KEY); await q.reload({ waitUntil: 'networkidle' });
      assert.strictEqual(await q.locator('#bio_own_load').count(), 1);
      // storage full: the page says so, and the box is not left ticked
      await q.setInputFiles('#bio_own_file', file); await q.waitForSelector('#bio_own_keep');
      await q.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; });
      await q.click('#bio_own_keep');
      assert.match(await q.textContent('#bio_own_error'), /pas pu garder/); assert.strictEqual(await q.isChecked('#bio_own_keep'), false);
      await c.close(); fs.rmSync(dir, { recursive: true, force: true });
    });
    await browser.close();
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
