// Height, weight and head circumference (js/measures.js): the day of a new measurement, the visits of the past, the corrected
// age, what the clinical history says of them (day, age, SD), in the editor of a person and in the detailed form; the window
// "Mesures et courbe" (js/growth.js) and what it hands over to the growth assessment.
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

  await test('4a. a day before the birth: said, and not taken for a missing date of birth', () => {
    const r = M.sd({ sex: 'F', dbirth: '11/05/2021', hgt: '105', measured_on: '2020-01-01' });
    assert.deepStrictEqual([r.reason, r.sd.hgt], ['before', null]);
    assert.strictEqual(M.sd({ sex: 'F', dbirth: '11/05/2021', hgt: '50', measured_on: '2021-05-11' }).reason, null);
  });

  await test('4b. the visits: the latest in its own fields, in the order of the days; the same one once; the BMI follows', () => {
    const p = { sex: 'F', dbirth: '11/05/2021' };
    M.put(p, [{ on: '2026-01-01', hgt: '106', wgt: '17' }, { on: '2024-01-01', hgt: '94' }, { on: '', hc: '' }, { on: '2024-01-01', hgt: '94' }, { on: '2025-01-01', hc: '49' }]);
    assert.deepStrictEqual(p, { sex: 'F', dbirth: '11/05/2021', hgt: '106', wgt: '17', bmi: '15.13', measured_on: '2026-01-01',
      earlier_measures: [{ on: '2024-01-01', hgt: '94' }, { on: '2025-01-01', hc: '49' }] });
    assert.strictEqual(M.visits(p).length, 3);
    M.put(p, M.visits(p).slice(0, 2));
    assert.deepStrictEqual([p.hgt, p.wgt, p.hc, p.bmi, p.measured_on, p.earlier_measures], [undefined, undefined, '49', undefined, '2025-01-01', [{ on: '2024-01-01', hgt: '94' }]]);
    M.put(p, []); assert.deepStrictEqual(p, { sex: 'F', dbirth: '11/05/2021' });
    // a BMI of a CanRisk file, without a weight, is kept
    assert.strictEqual(M.put({ bmi: '24', hgt: '165' }, [{ on: '', hgt: '166' }]).bmi, '24');
  });
  await test('4c. a new visit: a child keeps only what was measured again; an adult the height and the head too', () => {
    const was = { hgt: '105', wgt: '16', hc: '50', measured_on: '2025-01-01' }, kid = { sex: 'F', dbirth: '11/05/2021' };
    const a = M.renew(Object.assign({}, kid, was, { hgt: '111' }), was);
    assert.deepStrictEqual([a.hgt, a.wgt, a.hc, a.measured_on, a.earlier_measures], ['111', undefined, undefined, M.today(), [{ on: '2025-01-01', hgt: '105', wgt: '16', hc: '50' }]]);
    const b = M.renew(Object.assign({ yob: '1980' }, was, { wgt: '62', hgt: '165' }), Object.assign({}, was, { hgt: '165', wgt: '60' }));
    assert.deepStrictEqual([b.hgt, b.wgt, b.hc, b.bmi], ['165', '62', '50', '22.77']);
    // the height of an adult, never that of the child, stays with a later visit
    const c = M.put({ sex: 'F', yob: '1980' }, [{ on: '1990-01-01', hgt: '130' }, { on: '2020-01-01', wgt: '60' }]);
    assert.strictEqual(c.hgt, undefined);
    assert.strictEqual(M.put({ sex: 'F', yob: '1980' }, [{ on: '2010-01-01', hgt: '165' }, { on: '2020-01-01', wgt: '60' }]).hgt, '165');
  });
  await test('4d. the corrected age of a child born before 37 weeks, until 2 years; before the term, no SD; the target height', () => {
    const p = more => Object.assign({ sex: 'M', dbirth: '10/01/2026', hgt: '63', measured_on: '2026-07-10', birth: { term_weeks: 32 } }, more), r = M.sd(p());
    assert.ok(Math.abs(r.years - r.corrected - 56 / 365.25) < 1e-9); assert.strictEqual(r.correctedMonths, 4);
    assert.strictEqual(r.sd.hgt, B.computeSD(B.REFS.height.M, r.corrected, 63));
    assert.match(M.sentences(p(), 'fr')[0], /à l'âge de 6 mois \(âge corrigé 4 mois\) : taille 63 cm \(-0,5 DS\)\./);
    assert.match(M.sentences(p(), 'en')[0], /at the age of 6 months \(corrected age 4 months\): /);
    for (const birth of [undefined, { term_weeks: 37 }, { term_weeks: 9 }]) assert.strictEqual(M.sd(p({ birth })).corrected, null);
    assert.strictEqual(M.sd(p({ dbirth: '10/01/2024' })).corrected, null);
    const early = p({ measured_on: '2026-02-01', hgt: '44' });
    assert.deepStrictEqual([M.sd(early).reason, M.sd(early).sd.hgt], ['early', null]);
    assert.match(M.sentences(early, 'fr')[0], /à l'âge de moins d'un mois : taille 44 cm\.$/);
    const dad = { yob: '1980', hgt: '178' }, mum = { yob: '1982', hgt: '163' };
    assert.deepStrictEqual(M.target(p(), dad, mum), { tmp: 177, range: [167, 187] });
    for (const q of [undefined, {}, { hgt: '163', noparents: true }, { yob: '2015', age: '11', hgt: '140' }]) assert.strictEqual(M.target(p(), dad, q), null);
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
      await page.mouse.click(at[0], at[1]); await page.waitForSelector('#id_hgt', { state: 'attached' });
      await page.evaluate(() => gtNodes.unfold('measures')); await page.waitForSelector('#id_hgt', { state: 'visible' });
    };
    const type = async (page, k, v) => { await page.fill('#id_' + k, v); await page.press('#id_' + k, 'Tab'); await page.waitForTimeout(400); };
    const day = page => page.inputValue('#id_measured_on');

    await test('5. the editor: a height typed over the one of last year is a new visit, the earlier one kept; or a correction', async () => {
      const { ctx, page, errors } = await start('fr');
      await edit(page);
      assert.deepStrictEqual([await day(page), await page.textContent('#id_measured_note')], [OLD, '']);
      await type(page, 'hgt', '111');
      assert.strictEqual(await page.textContent('.nm-ds[data-for=hgt]'), score('height', 'F', '2021-05-11', DAY, 111));
      assert.match(await page.textContent('#id_measured_note'), /Nouvelle mesure du jour\. Celle du 11\/11\/2025 est gardée\. C'était une correction/);
      let r = await row(page); assert.deepStrictEqual([r.hgt, r.hc, r.measured_on, r.earlier_measures], ['111', undefined, DAY, [{ on: OLD, hgt: '105', hc: '50' }]]);
      assert.deepStrictEqual([await page.inputValue('#id_hc'), await page.evaluate(() => document.activeElement.id)], ['', 'id_wgt'], 'the head not measured again; the next field has the focus');
      assert.match(await page.textContent('#id_growth'), /Mesures et courbe \(2\)/);
      assert.match(await page.textContent('#story'), /Mensurations le 11\/11\/2026, à l'âge de 5 ans 6 mois : taille 111 cm \([^)]*\)\./);
      // more of the same visit
      await type(page, 'hc', '51'); r = await row(page);
      assert.deepStrictEqual([r.hgt, r.hc, r.measured_on, r.earlier_measures.length], ['111', '51', DAY, 1]);
      await type(page, 'hc', '');
      await page.click('#id_measured_note button'); await page.waitForTimeout(400);
      r = await row(page); assert.deepStrictEqual([r.hgt, r.measured_on, await day(page), await page.textContent('#id_measured_note')], ['111', OLD, OLD, '']);
      assert.deepStrictEqual([r.hc, r.earlier_measures], ['50', undefined]);
      await type(page, 'hgt', '106');           // the day was chosen: it stays
      assert.strictEqual((await row(page)).measured_on, OLD);
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    });
    await test('6. the editor: a weight added keeps the day, and says it; the first value typed again gives the day back', async () => {
      const { ctx, page } = await start('fr');
      await edit(page);
      await type(page, 'hgt', '111'); await type(page, 'hgt', '105');
      const same = await row(page); assert.deepStrictEqual([same.hgt, same.hc, same.measured_on, same.earlier_measures], ['105', '50', OLD, undefined]);
      await type(page, 'wgt', '17');
      assert.match(await page.textContent('#id_measured_note'), /Date gardée : 11\/11\/2025\. Mesuré aujourd'hui/);
      assert.strictEqual((await row(page)).measured_on, OLD);
      await page.click('#id_measured_note button'); await page.waitForTimeout(400);
      const r = await row(page);
      assert.deepStrictEqual([r.wgt, r.hgt, r.measured_on, r.earlier_measures], ['17', undefined, DAY, [{ on: OLD, hgt: '105', hc: '50' }]]);
      // the last visit emptied: the one before it is back
      await type(page, 'wgt', '');
      const q = await row(page); assert.deepStrictEqual([q.hgt, q.hc, q.measured_on, q.earlier_measures], ['105', '50', OLD, undefined]);
      assert.strictEqual(await page.inputValue('#id_hgt'), '105');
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
    const visits = page => page.evaluate(() => { tableTreeSync.toTable(); return gtMeasures.visits(hot.getSourceData()[0]); });
    const cell = (n, k) => '#growthDialog .gr-visit:nth-child(' + n + ') [data-k="' + k + '"]';
    const setCell = async (page, n, k, v) => { await page.fill(cell(n, k), v); };
    await test('9. the window: visits added in any order, one Undo step; the curve, its points and the target height', async () => {
      const { ctx, page, errors } = await start('fr');
      await page.evaluate(() => { const r = hot.getSourceData(); Object.assign(r[1], { Yob: '1985', hgt: '178' }); Object.assign(r[2], { Yob: '1987', hgt: '163' }); hot.loadData(r); tableTreeSync.toTree(); });
      await edit(page); await page.click('#id_growth');
      assert.strictEqual(await page.inputValue(cell(1, 'hgt')), '105');
      for (const [n, on, hgt, hc] of [[2, '2024-05-11', '95', '48.5'], [3, '2022-05-11', '74', '45']]) {
        await page.click('#growthAdd'); await setCell(page, n, 'on', on); await setCell(page, n, 'hgt', hgt); await setCell(page, n, 'hc', hc);
      }
      assert.strictEqual(await page.textContent('.gr-visit:nth-child(3) .gr-age'), '1 an');
      assert.strictEqual(await page.textContent('.gr-visit:nth-child(3) [data-sd=hgt]'), score('height', 'F', '2021-05-11', '2022-05-11', 74));
      const circles = c => page.locator('#growthDialog svg .' + c).count();
      assert.deepStrictEqual([await circles('bio-prev'), await circles('bio-point'), await circles('bio-track'), await circles('bio-tmp-line')], [2, 1, 1, 1]);
      assert.match(await page.textContent('#growthDialog'), /Taille cible \(parents\) : 164 ± 10 cm/);
      await page.click('#growthDialog [data-kind=weight]'); assert.strictEqual(await circles('bio-point'), 0);
      await page.click('#growthDialog [data-kind=hc]'); assert.deepStrictEqual([await circles('bio-prev'), await circles('bio-point')], [2, 1]);
      await page.click('#growthSave'); await page.waitForTimeout(600);
      assert.deepStrictEqual(await visits(page), [{ on: '2022-05-11', hgt: '74', hc: '45' }, { on: '2024-05-11', hgt: '95', hc: '48.5' }, { on: OLD, hgt: '105', hc: '50' }]);
      assert.strictEqual((await row(page)).hgt, '105');
      assert.match(await page.textContent('#id_growth'), /\(3\)/);
      await page.evaluate(() => $('.fa-undo').first().click()); await page.waitForTimeout(600);
      assert.strictEqual((await visits(page)).length, 1);
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    });
    await test('10. the window: what cannot be is said and not saved; leaving asks; nothing changed, nothing written', async () => {
      const { ctx, page, alerts } = await start('fr');
      await edit(page); await page.click('#id_growth');
      const refused = async (k, v, why) => { const was = await page.inputValue(cell(2, k)); await setCell(page, 2, k, v); await page.click('#growthSave'); assert.match(await page.textContent('#growthDialog .gr-error'), why); await setCell(page, 2, k, was); };
      await page.click('#growthAdd'); await setCell(page, 2, 'hgt', '100');
      await page.click('#growthSave'); assert.match(await page.textContent('#growthDialog .gr-error'), /besoin d'une date/);
      await setCell(page, 2, 'on', '2025-01-01');
      await refused('on', '2027-01-01', /futur/); await refused('on', '2020-01-01', /avant la naissance/); await refused('on', OLD, /même date/); await refused('hgt', '1.05', /impossible/);
      await page.click('.ui-dialog:visible:has(#growthDialog) .ui-dialog-buttonset button:nth-child(2)'); await page.waitForTimeout(400);
      assert.deepStrictEqual([alerts.length, await page.locator('#growthDialog').count(), (await visits(page)).length], [1, 0, 1]);
      await page.click('#id_growth'); await page.click('#growthSave'); await page.waitForTimeout(400);
      assert.deepStrictEqual([alerts.length, await page.locator('#growthDialog').count(), await visits(page)], [1, 0, [{ on: OLD, hgt: '105', hc: '50' }]]);
      await ctx.close();
    });
    await test('11. born at 32 weeks: the corrected age in the record, the window and the text; the birth is shown, not on the curve', async () => {
      const { ctx, page } = await start('fr', { dbirth: '11/05/2026', Yob: '2026', Age: '0', hgt: '63', hc: '42', measured_on: DAY, birth: { term_weeks: 32, weight_g: 1700, length_cm: 42 } });
      await edit(page);
      assert.match(await page.textContent('#id_ds_note'), /DS à l'âge corrigé \(naissance à 32 SA\)/);
      assert.match(await page.textContent('#story'), /à l'âge de 6 mois \(âge corrigé 4 mois\) : taille 63 cm/);
      await page.click('#id_growth');
      assert.strictEqual(await page.textContent('.gr-visit .gr-age'), '6 mois (corrigé : 4 mois)');
      assert.match(await page.textContent('.gr-birth'), /Naissance \(32 SA\)/);
      assert.strictEqual(await page.locator('#growthDialog svg circle').count(), 1);
      assert.match(await page.textContent('#growthDialog'), /Naissance à 32 SA : DS et courbe à l'âge corrigé.*DS de naissance : INTERGROWTH-21st/);
      await ctx.close();
    });
    await test('12. the growth assessment opened with the last two visits: nothing in its address, nothing left behind', async () => {
      const { ctx, page } = await start('fr', { earlier_measures: [{ on: '2024-11-11', hgt: '98' }], birth: { term_weeks: 38, term_days: 2 } });
      await edit(page); await page.click('#id_growth');
      const [other] = await Promise.all([ctx.waitForEvent('page'), page.click('#growthPage')]);
      await other.waitForSelector('#bio_height'); await other.waitForTimeout(500);
      const v = id => other.inputValue('#bio_' + id);
      assert.deepStrictEqual([await v('dob'), await v('dateConsult'), await v('height'), await v('hc'), await v('prevDate'), await v('prevHeight'), await v('termWeeks'), await v('termDays')],
        ['2021-05-11', OLD, '105', '50', '2024-11-11', '98', '38', '2']);
      assert.match(await other.textContent('#bio_text'), /la taille est de 105 cm \(/);
      assert.match(other.url(), /biometrie\.html$/);
      for (const w of [page, other]) assert.deepStrictEqual(await w.evaluate(() => [typeof window.gtGrowthGiven, Object.keys(sessionStorage).filter(k => /biometry/.test(k)).length]), ['undefined', 0]);
      await ctx.close();
    });
    // the tab "Neurodéveloppement" beside the record: [SD of the height, of the weight, of the head], the line under the fields, in red or not
    const tab = async page => { await edit(page); await page.click('[data-info-tab=neurodev]'); await page.waitForSelector('#measuresData [data-measure=hgt]', { state: 'visible' }); };
    const put = async (page, v) => { for (const k of Object.keys(v)) await page.fill('#measuresData [data-measure=' + k + ']', v[k]); };
    const seen = page => page.evaluate(() => [...document.querySelectorAll('#measuresData .nd-sd')].slice(0, 3).map(e => e.textContent).concat(document.querySelector('#measuresData .nd-ds-note').textContent, document.querySelector('#measuresData .nd-ds-note').classList.contains('nd-ds-none')));
    const until = (page, text) => page.waitForFunction(t => document.querySelector('#measuresData .nd-ds-note').textContent.includes(t), text, { timeout: 5000 });
    const EMPTY = { hgt: undefined, hc: undefined, measured_on: undefined };
    await test('13. the tab Neurodéveloppement: the sex and the date of birth entered in the record while it is open; the reason without them', async () => {
      const { ctx, page, errors } = await start('fr', Object.assign({}, EMPTY, { Sex: 'U', dbirth: undefined, Yob: undefined, Age: undefined }));
      await tab(page);
      assert.deepStrictEqual(await seen(page), ['', '', '', '', false], 'nothing measured, nothing said');
      await put(page, { hgt: '105', wgt: '16', hc: '45' });
      assert.deepStrictEqual(await seen(page), ['', '', '', 'IMC 14,5 · DS : sexe à préciser', true]);
      await page.locator('#id_sex label', { hasText: 'Femme' }).click(); await until(page, 'date de naissance');
      assert.deepStrictEqual(await seen(page), ['', '', '', 'IMC 14,5 · DS : date de naissance à saisir', true]);
      await page.fill('#id_yob', '2021'); await page.press('#id_yob', 'Tab'); await until(page, 'approchées');
      assert.match((await seen(page))[0], /^≈ -\d/);
      await page.fill('#id_dbirth', '11/05/2021'); await page.press('#id_dbirth', 'Tab');
      await page.waitForFunction(() => /^[-+]/.test(document.querySelector('#measuresData .nd-sd').textContent), null, { timeout: 5000 });
      const s = k => score({ hgt: 'height', wgt: 'weight', hc: 'hc' }[k], 'F', '2021-05-11', DAY, { hgt: 105, wgt: 16, hc: 45 }[k]);
      const now = await seen(page);
      assert.deepStrictEqual([now.slice(0, 3), now[4]], [[s('hgt'), s('wgt'), s('hc')], false]);
      assert.match(now[3], /^IMC 14,5 \([-+]\d,\d DS\)$/);
      // the button again: the same tab, what is typed kept
      await page.click('[data-info-tab=neurodev]');
      assert.strictEqual(await page.inputValue('#measuresData [data-measure=hgt]'), '105');
      // a day before the birth
      await page.fill('#measuresData [data-measure=on]', '2020-01-01'); await until(page, 'avant la naissance');
      await page.fill('#measuresData [data-measure=on]', DAY);
      await page.click('.gt-info-dialog .ui-dialog-buttonset button:first-child'); await page.waitForTimeout(500);
      const r = await row(page);
      assert.deepStrictEqual([r.Sex, r.dbirth, r.hgt, r.wgt, r.hc, r.bmi, r.measured_on], ['F', '11/05/2021', '105', '16', '45', '14.51', DAY]);
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    });
    await test('14. the detailed form opened from the table: its own sex and date of birth; the SD at birth follow the sex too; in English', async () => {
      const { ctx, page, errors } = await start('eng', Object.assign({}, EMPTY, { Sex: 'U', dbirth: undefined, Yob: undefined, Age: undefined, birth: { term_weeks: 40, weight_g: 2500 } }));
      await page.click('#supp_edit_info'); await page.click('#tablist a[href="#neurodev"]');
      const birth = () => page.evaluate(() => document.querySelector('#birthData [data-sd=weight_g]').textContent);
      await put(page, { hgt: '105' });
      assert.deepStrictEqual([await seen(page), await birth()], [['', '', '', 'SD: the sex is needed', true], '']);
      await page.evaluate(() => { const i = document.querySelector('#supp_info input[name=sex][value=F]'); i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); });
      assert.strictEqual((await seen(page))[3], 'SD: the date of birth is needed');
      assert.match(await birth(), /^-\d(\.\d)? SD$/);
      await page.click('#dbirth'); await page.keyboard.type('11052021');
      assert.deepStrictEqual(await seen(page), [score('height', 'F', '2021-05-11', DAY, 105).replace(',', '.').replace('DS', 'SD'), '', '', '', false]);
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    });
    await test('15. a child whose date of birth is entered beside the tab: a new visit keeps only what was measured again', async () => {
      const { ctx, page } = await start('fr', { dbirth: undefined, Yob: undefined, Age: undefined });
      await tab(page);
      await page.fill('#id_dbirth', '11/05/2021'); await page.press('#id_dbirth', 'Tab');
      await page.waitForFunction(() => /^[-+]/.test(document.querySelector('#measuresData .nd-sd').textContent), null, { timeout: 5000 });
      await put(page, { hgt: '111', hc: '' });
      await page.click('.gt-info-dialog .ui-dialog-buttonset button:first-child'); await page.waitForTimeout(500);
      const r = await row(page);
      assert.deepStrictEqual([r.hgt, r.hc, r.measured_on, r.earlier_measures], ['111', undefined, DAY, [{ on: OLD, hgt: '105', hc: '50' }]]);
      await ctx.close();
    });
    await test('16. the record: the Id. has its own name, not the one of the field beside it', async () => {
      const { ctx, page } = await start('fr');
      await edit(page);
      assert.deepStrictEqual(await page.evaluate(() => [...document.querySelectorAll('.nm-name-id label > span')].map(e => e.textContent)), ["Nom affiché sur l'arbre", 'Id.']);
      await ctx.close();
    });
    await browser.close();
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
