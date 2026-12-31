// Height, weight and head circumference (js/measures.js): the day of a new measurement, what the clinical history says
// of them (day, age, SD), in the editor of a person and in the detailed form.
//   node tests/tool-page/measures.js [http://localhost:8000/GeneTree/tool.html]
// Without the url, only the tests without a browser.
const assert = require('assert');
const M = require('../../js/measures.js'), B = require('../../js/biometry-core.js');
const url = process.argv.slice(2).find(a => /^https?:/.test(a));
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 10).join('\n     ')); }
}
const score = (kind, sex, dob, day, v) => B.formatSD(B.computeSD(B.REFS[kind][sex], B.calcAge(dob, day).decimal, v), 'DS').replace('.', ',');
const child = { sex: 'F', dbirth: '11/11/2020', yob: '2020', age: '6', hgt: '105', wgt: '16', hc: '48.5', bmi: '14.51', measured_on: '2025-11-11' };

(async () => {
  await test('1. the day: today for a first measurement or one typed over another, kept for an empty field or the same value', () => {
    const was = { hgt: '105', hc: '48', measured_on: '2025-11-11' }, day = now => M.dayAfter(was, now);
    assert.strictEqual(M.dayAfter({}, { hgt: '105' }), M.today());
    assert.strictEqual(day({ hgt: '111', hc: '48' }), M.today());
    assert.strictEqual(day({ hgt: '105.0', hc: '48' }), '2025-11-11');
    assert.strictEqual(day({ hgt: '105', hc: '48', wgt: '16' }), '2025-11-11');
    assert.strictEqual(day({ hgt: '', hc: '48' }), '2025-11-11');
    assert.deepStrictEqual(M.changes(was, { hgt: '111', hc: '48', wgt: '16' }), { changed: ['hgt'], added: ['wgt'], same: ['hc'] });
  });
  await test('2. the clinical history of a child: the day, the age that day, the SD of each', () => {
    const s = (k, v) => score(k, 'F', '2020-11-11', '2025-11-11', v), bmi = 16 / (1.05 * 1.05);
    assert.deepStrictEqual(M.sentences(child, 'fr'), ["Mensurations le 11/11/2025, à l'âge de 5 ans : taille 105 cm (" + s('height', 105) + '), poids 16 kg (' + s('weight', 16)
      + '), IMC 14,5 kg/m² (' + s('bmi', bmi) + '), périmètre crânien 48,5 cm (' + s('hc', 48.5) + ').']);
    assert.match(M.sentences(child, 'en')[0], /^Measurements on 2025-11-11, at the age of 5 years: height 105 cm \([+-]\d.*SD\), .*head circumference 48\.5 cm \(/);
    const only = more => M.sentences(Object.assign({}, child, { hgt: '', wgt: '', bmi: '' }, more), 'fr')[0];
    assert.match(only({ hc: '34', measured_on: '2020-11-11' }), /^Mensurations le 11\/11\/2020, à la naissance : périmètre crânien 34 cm \(/);
    assert.match(only({ hc: '35', measured_on: '2020-11-21' }), /à l'âge de moins d'un mois :/);
    assert.match(only({ hc: '43', measured_on: '2021-06-20' }), /à l'âge de 7 mois :/);
    // the year of birth alone: about; no date of birth in the sentence of the others
    assert.match(only({ dbirth: '' }), /, vers 5 ans : périmètre crânien 48,5 cm \(≈ [+-]/);
  });
  await test('3. an adult: the sentences as before; the SD of the head, of the height from 2 SD; the day when it is not today', () => {
    const a = { sex: 'F', yob: '1984', hgt: '165', wgt: '60', bmi: '22.04' }, old = ['Son IMC est calculé à 22,04 kg/m².', 'Sa taille est de 165 cm.', 'Son poids est de 60 kg.'];
    assert.deepStrictEqual(M.sentences(a, 'fr'), old);
    assert.deepStrictEqual(M.sentences(Object.assign({ measured_on: M.today() }, a), 'fr'), old);
    assert.deepStrictEqual(M.sentences(Object.assign({ measured_on: '2025-03-04' }, a), 'fr'), old.concat('Ces mesures datent du 04/03/2025.'));
    const b = M.sentences({ sex: 'F', yob: '1984', hgt: '145', hc: '60', measured_on: '2025-03-04' }, 'fr');
    assert.match(b[0], /^Sa taille est de 145 cm \(-2,\d DS\)\.$/);
    assert.match(b[1], /^Son périmètre crânien est de 60 cm \(\+\d(,\d)? DS\)\.$/);
    assert.deepStrictEqual(M.sentences({ sex: 'M', yob: '1984', hc: '58', measured_on: '2025-03-04' }, 'en').slice(-1), ['This measurement was made on 2025-03-04.']);
    // the gender told, the sex assigned at birth for the references
    assert.strictEqual(M.sentences({ sex: 'M', gender_identity: 'TM', yob: '1984', hc: '60', measured_on: '2025-03-04' }, 'fr')[0], b[1]);
  });
  await test('4. no SD that would be a guess: without the day, the sex or the age, or a day to come', () => {
    const t = more => M.sentences(Object.assign({}, child, more), 'fr').join(' ');
    for (const more of [{ measured_on: undefined }, { sex: 'U' }, { dbirth: '', yob: '', age: '' }, { measured_on: '2999-01-01' }]) assert.doesNotMatch(t(more), /DS|2999/);
    assert.match(t({ measured_on: undefined }), /^Son IMC est calculé à 14,51 kg\/m²\. Sa taille est de 105 cm\. /);
    assert.deepStrictEqual(M.sentences({ sex: 'F' }, 'fr'), []);
  });

  if (url) {
    const { chromium, openTool } = require('./harness');
    const browser = await chromium.launch();
    const row = page => page.evaluate(() => { tableTreeSync.toTable(); return hot.getSourceData()[0]; });
    const DAY = '2026-11-11', OLD = '2025-11-11';       // today, for the harness
    const start = async (lang, more) => {
      const t = await openTool(browser, url, lang);
      await t.page.evaluate(m => { const r = hot.getSourceData(); Object.assign(r[0], m); hot.loadData(r); tableTreeSync.toTree(); },
        Object.assign({ Sex: 'F', dbirth: '11/05/2021', Yob: '2021', Age: '5', hgt: '105', hc: '50', measured_on: OLD }, more));
      await t.page.waitForTimeout(500);
      return t;
    };
    const edit = async page => {
      const at = await page.evaluate(() => { const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(e => e.__data__ && e.__data__.data.proband); g.scrollIntoView({ block: 'center' }); const r = g.querySelector('path').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
      await page.mouse.click(at[0], at[1]); await page.waitForSelector('#id_hgt', { state: 'visible' });
    };
    const type = async (page, k, v) => { await page.fill('#id_' + k, v); await page.press('#id_' + k, 'Tab'); await page.waitForTimeout(400); };
    const day = page => page.inputValue('#id_measured_on');

    await test('5. the editor: a height typed over the one of last year is of today, said, and can be put back', async () => {
      const { ctx, page, errors } = await start('fr');
      await edit(page);
      assert.deepStrictEqual([await day(page), await page.textContent('#id_measured_note')], [OLD, '']);
      await type(page, 'hgt', '111');
      assert.strictEqual(await page.textContent('.nm-ds[data-for=hgt]'), score('height', 'F', '2021-05-11', DAY, 111));
      assert.match(await page.textContent('#id_measured_note'), /Date mise à aujourd'hui \(avant : 11\/11\/2025\)\. Vérifiez aussi les autres mesures\. Remettre le 11\/11\/2025/);
      let r = await row(page); assert.deepStrictEqual([r.hgt, r.measured_on], ['111', DAY]);
      assert.match(await page.textContent('#story'), /Mensurations le 11\/11\/2026, à l'âge de 5 ans 6 mois : taille 111 cm \(/);
      await page.click('#id_measured_note button'); await page.waitForTimeout(400);
      r = await row(page); assert.deepStrictEqual([r.hgt, r.measured_on, await day(page), await page.textContent('#id_measured_note')], ['111', OLD, OLD, '']);
      await type(page, 'hgt', '106');           // the day was chosen: it stays
      assert.strictEqual((await row(page)).measured_on, OLD);
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    });
    await test('6. the editor: a weight added keeps the day, and says it; the first value typed again gives the day back', async () => {
      const { ctx, page } = await start('fr');
      await edit(page);
      await type(page, 'hgt', '111'); await type(page, 'hgt', '105');
      assert.strictEqual((await row(page)).measured_on, OLD);
      await type(page, 'wgt', '17');
      assert.match(await page.textContent('#id_measured_note'), /Date gardée : 11\/11\/2025\. Mettre à aujourd'hui/);
      assert.strictEqual((await row(page)).measured_on, OLD);
      await page.click('#id_measured_note button'); await page.waitForTimeout(400);
      assert.strictEqual((await row(page)).measured_on, DAY);
      await ctx.close();
    });
    await test('7. a visit of the past typed in one go: the day chosen first, then the measurements', async () => {
      const { ctx, page } = await start('eng', { hgt: undefined, hc: undefined, measured_on: undefined });
      await edit(page);
      await type(page, 'hgt', '100');
      assert.strictEqual(await day(page), DAY);
      await page.fill('#id_measured_on', '2025-02-01'); await page.waitForTimeout(400);
      await type(page, 'hc', '49'); await type(page, 'hgt', '101');
      const r = await row(page); assert.deepStrictEqual([r.hgt, r.hc, r.measured_on], ['101', '49', '2025-02-01']);
      await ctx.close();
    });
    await test('8. the detailed form: a height changed there is of today too; nothing changed, the day is kept', async () => {
      const { ctx, page } = await start('fr');
      const save = async h => {
        await page.click('#supp_edit_info');
        if (h) await page.fill('#hgt', h);
        await page.click('.gt-info-dialog .ui-dialog-buttonset button:first-child'); await page.waitForTimeout(500);
        return (await page.evaluate(() => hot.getSourceData()[0])).measured_on;
      };
      assert.strictEqual(await save(), OLD);
      assert.strictEqual(await save('111'), DAY);
      await ctx.close();
    });
    await browser.close();
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
