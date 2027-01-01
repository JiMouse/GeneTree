// The pregnancy and the birth (js/birth.js), at the top of the tab "Neurodéveloppement": the clinical history, the values
// that cannot be, the fields, the file.
//   node tests/tool-page/birth.js [http://localhost:8000/GeneTree/tool.html]
// Without the url, only the tests without a browser.
const assert = require('assert'), fs = require('fs');
const B = require('../../js/birth.js'), family = require('../../js/family.js');
const url = process.argv.slice(2).find(a => /^https?:/.test(a));
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 10).join('\n     ')); }
}
const FULL = { nt_mm: 3.8, t21_risk: 'high', nipt: 'negative', ultrasound: 'abnormal', ultrasound_note: 'pieds bots', sampling: 'amnio', sampling_result: 'ACPA normale.',
  iugr: true, low_movements: true, exp_alcohol: true, exp_valproate: true, exposure_note: '1er trimestre', mother_diabetes: true,
  term_weeks: 32, term_days: 2, delivery: 'emergency', weight_g: 1700, length_cm: 42, hc_cm: 29.5, apgar1: 0, apgar5: 9, apgar10: 10, nicu: true, nicu_days: 21, hypotonia: true, notes: 'à revoir' };

(async () => {
  await test('1. the clinical history, in French and in English; the notes are not in it', () => {
    assert.strictEqual(B.narrative(FULL, 'fr'), 'Grossesse : clarté nucale à 3,8 mm ; dépistage de la trisomie 21 à risque augmenté ; DPNI négatif ; anomalie échographique : pieds bots ; '
      + "amniocentèse : ACPA normale ; retard de croissance intra-utérin, mouvements actifs fœtaux diminués ; exposition à l'alcool et au valproate (1er trimestre) ; chez la mère, diabète. "
      + 'Naissance prématurée à 32 SA + 2 jours, par césarienne en urgence ; poids 1700 g, taille 42 cm, périmètre crânien 29,5 cm ; Apgar 0 à 1 min, 9 à 5 min, 10 à 10 min ; '
      + 'hospitalisation en néonatologie (21 jours), hypotonie.');
    assert.strictEqual(B.narrative(FULL, 'en'), 'Pregnancy: nuchal translucency 3.8 mm; increased risk at trisomy 21 screening; NIPT negative; ultrasound anomaly: pieds bots; '
      + 'amniocentesis: ACPA normale; intrauterine growth restriction, decreased fetal movements; exposure to alcohol and valproate (1er trimestre); in the mother, diabetes. '
      + 'Birth at 32 weeks + 2 days (preterm), by emergency caesarean; weight 1700 g, length 42 cm, head circumference 29.5 cm; Apgar 0 at 1 min, 9 at 5 min, 10 at 10 min; '
      + 'admission to the neonatal unit (21 days), hypotonia.');
  });
  await test('2. a part of it: no empty sentence; 37 weeks is not preterm', () => {
    const f = b => B.narrative(b, 'fr');
    assert.strictEqual(f({ term_weeks: 37, term_days: 0 }), 'Naissance à 37 SA.');
    assert.strictEqual(f({ term_weeks: 36, term_days: 6 }), 'Naissance prématurée à 36 SA + 6 jours.');
    assert.strictEqual(f({ weight_g: 3200 }), 'Naissance : poids 3200 g.');
    assert.strictEqual(f({ delivery: 'vaginal', apgar5: 10 }), 'Naissance par voie basse ; Apgar 10 à 5 min.');
    assert.strictEqual(f({ exp_medicine: true, exposure_note: 'lithium' }), 'Grossesse : exposition à un médicament (lithium).');
    assert.strictEqual(f({ ultrasound: 'normal', sampling: 'none' }), 'Grossesse : échographies sans anomalie ; pas de prélèvement.');
    for (const b of [undefined, {}, { notes: 'x' }, { term_days: 3 }]) assert.strictEqual(f(b), '');
    assert.strictEqual(f({ ultrasound: 'abnormal', ultrasound_note: '<b>x' }), 'Grossesse : anomalie échographique : &lt;b&gt;x.');
  });
  await test('3. a value that cannot be is found, and not told', () => {
    assert.deepStrictEqual(B.wrong({ weight_g: 3.2, apgar1: 11, term_weeks: 9, term_days: 7, hc_cm: 34.5, length_cm: 50 }), ['term_weeks', 'term_days', 'weight_g', 'apgar1']);
    assert.strictEqual(B.narrative({ weight_g: 3.2, apgar1: 11, hc_cm: 34 }, 'fr'), 'Naissance : périmètre crânien 34 cm.');
    assert.deepStrictEqual(B.wrong({ apgar1: 0, term_days: 0 }), []);
  });
  await test('4. two entries merged: what the kept one does not say is taken from the other', () => {
    const P = (name, birth) => ({ name, sex: 'M', father: 'f', mother: 'm', birth });
    const out = family.merge([{ name: 'f', sex: 'M', top_level: true }, { name: 'm', sex: 'F', top_level: true }, P('a', { term_weeks: 38 }), P('b', { term_weeks: 39, weight_g: 3000 })], 'a', 'b', {});
    assert.deepStrictEqual((out.dataset || out).find(p => p.name === 'a').birth, { term_weeks: 38, weight_g: 3000 });
  });

  if (url) {
    const { chromium, openTool } = require('./harness');
    const browser = await chromium.launch();
    const at = k => '#birthData [data-birth="' + k + '"]';
    const open = async page => { await page.click('#supp_edit_info'); await page.click('#tablist a[href="#neurodev"]'); };
    const save = async page => { await page.click('.gt-info-dialog .ui-dialog-buttonset button:first-child'); await page.waitForTimeout(600); };
    const row = page => page.evaluate(() => hot.getSourceData()[0]);
    const unfold = async (page, part) => { if (!(await page.evaluate(p => document.querySelector('[data-fold=' + p + ']').open, part))) await page.click('[data-fold=' + part + '] summary'); };
    const fill = async page => {
      await open(page);
      await unfold(page, 'prenatal');
      await page.fill(at('nt_mm'), '3.8');
      await page.check(at('exp_valproate')); await page.fill(at('exposure_note'), '1er trimestre');
      await unfold(page, 'birth');
      for (const [k, v] of [['term_weeks', '38'], ['term_days', '0'], ['weight_g', '3200'], ['length_cm', '49'], ['hc_cm', '34.5'], ['apgar1', '9'], ['apgar5', '10']]) await page.fill(at(k), v);
      await page.selectOption(at('delivery'), 'vaginal');
    };

    await test('5. the fields: folded when empty, saved in the row and told; opened again with their values; emptied, nothing is left', async () => {
      const { ctx, page, errors } = await openTool(browser, url);
      await open(page);
      assert.ok(!(await page.isVisible(at('nt_mm'))) && !(await page.isVisible(at('weight_g'))));
      assert.ok(await page.isVisible('#neurodev input[data-nd="walking_age_months"]'));
      await save(page);
      assert.strictEqual((await row(page)).birth, undefined, 'nothing filled in: nothing written');
      await fill(page); await save(page);
      const want = { nt_mm: 3.8, exp_valproate: true, exposure_note: '1er trimestre', term_weeks: 38, term_days: 0, weight_g: 3200, length_cm: 49, hc_cm: 34.5, apgar1: 9, apgar5: 10, delivery: 'vaginal' };
      assert.deepStrictEqual((await row(page)).birth, want);
      assert.strictEqual((await row(page)).neurodev, undefined);
      assert.match(await page.textContent('#story'), /Grossesse : clarté nucale à 3,8 mm ; exposition au valproate \(1er trimestre\)\. Naissance à 38 SA, par voie basse ; poids 3200 g \(\+0,6 DS\), taille 49 cm \(\+0,6 DS\), périmètre crânien 34,5 cm \(\+1,3 DS\) ; Apgar 9 à 1 min, 10 à 5 min\. Référence de naissance : INTERGROWTH-21st\./);
      await open(page);
      assert.strictEqual(await page.inputValue(at('weight_g')), '3200');
      assert.ok(await page.isVisible(at('nt_mm')) && await page.isVisible(at('exposure_note')), 'a part filled in is open');
      // the exposure unticked: its details go with it
      await page.uncheck(at('exp_valproate')); assert.ok(!(await page.isVisible(at('exposure_note'))));
      await save(page);
      assert.ok(!('exposure_note' in (await row(page)).birth));
      await open(page);
      for (const k of ['nt_mm', 'term_weeks', 'term_days', 'weight_g', 'length_cm', 'hc_cm', 'apgar1', 'apgar5']) await page.fill(at(k), '');
      await page.selectOption(at('delivery'), '');
      await save(page);
      assert.ok(!('birth' in (await row(page))));
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    });
    await test('6. a weight in kilograms: said at once, kept, not told', async () => {
      const { ctx, page } = await openTool(browser, url);
      await open(page); await unfold(page, 'birth');
      await page.fill(at('weight_g'), '3.2'); await page.press(at('weight_g'), 'Tab');
      assert.ok(await page.isVisible('#birthData .nd-wrong:has-text("attendu entre 200 et 7000")'));
      await save(page);
      assert.strictEqual((await row(page)).birth.weight_g, 3.2);
      assert.doesNotMatch(await page.textContent('#story'), /Naissance/);
      await ctx.close();
    });
    await test('7. from the drawing; kept in the GeneTree file and after Undo and Redo; in English', async () => {
      const { ctx, page, errors } = await openTool(browser, url, 'eng');
      await page.evaluate(() => { const r = hot.getSourceData(); openPersonInfoById(r[0].IndivID, 'neurodev'); });
      await unfold(page, 'birth');
      assert.match(await page.textContent('#birthData'), /Pregnancy.*Birth.*Term \(weeks\)/);
      await page.fill(at('term_weeks'), '32'); await page.fill(at('weight_g'), '1700'); await save(page);
      const B1 = { term_weeks: 32, weight_g: 1700 };
      assert.deepStrictEqual((await row(page)).birth, B1);
      assert.match(await page.textContent('#story'), /Birth at 32 weeks \(preterm\); weight 1700 g \(\+0\.2 SD\)\. Reference at birth: INTERGROWTH-21st\./);
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportJson0')]);
      const file = await dl.path(), text = fs.readFileSync(file, 'utf8');
      assert.match(text, /"birth":\s*\{\s*"term_weeks":\s*32,\s*"weight_g":\s*1700/);
      await page.evaluate(() => $('.fa-undo').first().click()); await page.waitForTimeout(600);
      assert.strictEqual((await row(page)).birth, undefined);
      await page.evaluate(() => $('.fa-repeat').first().click()); await page.waitForTimeout(600);
      assert.deepStrictEqual((await row(page)).birth, B1);
      // the file opened again, after a reload
      await page.evaluate(() => sessionStorage.clear()); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
      assert.strictEqual((await row(page)).birth, undefined);
      await page.setInputFiles('#submitLoad', { name: 'famille.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await page.waitForTimeout(1200);
      assert.deepStrictEqual((await page.evaluate(() => hot.getSourceData().find(r => r.birth))).birth, B1);
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    });
    await browser.close();
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
