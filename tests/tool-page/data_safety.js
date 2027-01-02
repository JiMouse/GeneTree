// Nothing typed is lost, mixed with another person or left out without a word: the editor beside the drawing when the
// family changes under it, an age in words, a cancer typed or pasted in words (table, CanRisk file), a button clicked
// just after a change.
// usage: node data_safety.js http://localhost:8000/GeneTree/tool.html
const assert = require('assert');
const fs = require('fs');
const { chromium, openTool } = require('./harness');
const { cancerIdOf, canriskCancerIn } = require('../../js/text-family.js');
const url = process.argv[2] || 'http://localhost:8000/GeneTree/tool.html';

(async () => {
  let pass = 0, fail = 0;
  const report = (name, e) => { if (e) { fail++; console.log('  FAIL ' + name + '\n       ' + String(e.message).split('\n').slice(0, 14).join('\n       ')); } else { pass++; console.log('  ok   ' + name); } };

  try {
    for (const [text, id] of [['Cancer du sein', 'breast'], ['cancer sein', 'breast'], ['K sein', 'breast'], ['néo du sein', 'breast'], ["Cancer de l'ovaire", 'ovary'],
      ['cancer de l’ovaire', 'ovary'], ['Ca prostate', 'prostate'], ['cancer pancréas', 'pancreas'], ['Cancer du côlon', 'colon'], ['Breast cancer', 'breast'], ['pancreatic cancer', 'pancreas'],
      ['cancer du sein droit', null], ['cancer du col', null], ['cancer', null], ['sein', null], ['kyste ovaire', null], ['', null]])
      assert.strictEqual(cancerIdOf(text), id, text);
    for (const [text, id] of [['cancer sein droit', 'breast'], ['carcinome mammaire', 'breast'], ['adénocarcinome de la prostate', 'prostate'], ['sein', 'breast'], ['cancer du col', null],
      ['cancer du côlon', null], ['métastase ovaire', null], ['kyste du sein', null], ['mastectomie', null], ['épilepsie', null]])
      assert.strictEqual(canriskCancerIn(text), id, text);
    report('1. the name of a cancer in words: the cancer of the list, or only looks like one');
  } catch (e) { report('1. the name of a cancer in words: the cancer of the list, or only looks like one', e); }

  const browser = await chromium.launch();
  async function test(name, lang, fn) {
    const t = await openTool(browser, url, lang);
    try { await fn(t.page, t.alerts); assert.deepStrictEqual(t.errors, []); report(name); } catch (e) { report(name, e); }
    await t.ctx.close();
  }
  const row = (page, id) => page.evaluate(i => JSON.parse(JSON.stringify(hot.getSourceData())).find(r => String(r.IndivID) === i), id);
  const click = async (page, id) => {
    const at = await page.evaluate(i => {
      const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data && String(g.__data__.data.name) === i);
      g.scrollIntoView({ block: 'center' }); const r = g.querySelector('.indi_rect').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2];
    }, id);
    await page.mouse.click(...at); await page.waitForTimeout(500);
    assert.strictEqual(await page.inputValue('#id_name'), id);
    await page.evaluate(() => NodeMenu.close());
  };
  const cell = async (page, r, prop) => {
    const at = await page.evaluate(([r, p]) => { const td = hot.getCell(r, hot._colIndex(p)); td.scrollIntoView({ block: 'center' }); const b = td.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, [r, prop]);
    await page.mouse.click(...at); await page.waitForTimeout(250);
  };
  const type = async (page, selector, text) => { await page.click(selector); await page.keyboard.type(text); await page.keyboard.press('Tab'); await page.waitForTimeout(500); };
  const FAMILY_B = JSON.stringify([
    { FamID: '2', Name: 'Index', IndivID: '1', FathID: '2', MothID: '3', Sex: 'F', Affected: '1', Deceased: '0', Age: '40', Yob: '1986', proband: true },
    { FamID: '2', Name: 'Père', IndivID: '2', FathID: '0', MothID: '0', Sex: 'M', Affected: '1', Deceased: '0' },
    { FamID: '2', Name: 'Mère', IndivID: '3', FathID: '0', MothID: '0', Sex: 'F', Affected: '1', Deceased: '0', Age: '66', Yob: '1960', Disease1: 'cancer_colon', Age1: 'vers 50' }]);
  const load = async (page, text) => { await page.setInputFiles('#submitLoad', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await page.waitForTimeout(1200); };
  const download = async (page, selector) => {
    const d = page.waitForEvent('download', { timeout: 8000 }); d.catch(() => 0); await page.click(selector, { timeout: 8000 }); const f = await (await d).path(); return fs.readFileSync(f, 'utf8');
  };
  const canrisk = async page => (await download(page, '#save_canrisk_fromHot')).split('\n').slice(2).map(l => l.split('\t')).filter(l => l.length > 10).map(l => ({ name: l[1], bc: l[11], oc: l[13], pro: l[14] }));

  await test('2. another family opened with the editor of a person open: nothing of the former person written in it', 'fr', async page => {
    await click(page, '3');
    await type(page, '#id_civil_last', 'Premiere'); await type(page, '#id_comment', 'famille A');
    await load(page, FAMILY_B);
    assert.deepStrictEqual([await page.inputValue('#id_age'), await page.inputValue('#id_comment'), await page.inputValue('#id_civil_last')], ['66', '', '']);
    await type(page, '#id_civil_first', 'Zoé');
    const r = await row(page, '3');
    assert.deepStrictEqual([r.civil_name, r.Age, String(r.Yob), r.Disease1, r.Age1, r.comment || ''], ['Zoé', '66', '1960', 'cancer_colon', 'vers 50', '']);
  });
  await test('3. the table filled in with the editor open: the editor follows, its next change keeps the age and the cancer', 'fr', async page => {
    await click(page, '3');
    await cell(page, 2, 'Age'); await page.keyboard.type('61'); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    await cell(page, 2, 'Disease1'); await page.locator('#cancerList label', { hasText: "Cancer de l'ovaire" }).click(); await page.waitForTimeout(700);
    assert.strictEqual(await page.inputValue('#id_age'), '61');
    await type(page, '#id_civil_first', 'Anne');
    const r = await row(page, '3');
    assert.deepStrictEqual([r.civil_name, String(r.Age), r.Disease1], ['Anne', '61', 'cancer_ovaire']);
  });
  await test('4. a cell typed, then the editor clicked at once: what is typed there is not lost when the editor follows', 'fr', async page => {
    await click(page, '3');
    await cell(page, 2, 'Age'); await page.keyboard.type('61');
    await page.click('#id_civil_first'); await page.keyboard.type('Anne-Lise', { delay: 80 }); await page.keyboard.press('Tab'); await page.waitForTimeout(500);
    const r = await row(page, '3');
    assert.deepStrictEqual([r.civil_name, String(r.Age)], ['Anne-Lise', '61']);
  });
  await test('5. a free text added with the editor open: kept by the next change of the editor', 'fr', async page => {
    await click(page, '3');
    await page.fill('#freeText', "Sa mère est décédée à 60 ans d'un cancer de l'ovaire à 57 ans.");
    await page.click('#freeTextAnalyse'); await page.waitForTimeout(1500); await page.click('#freeTextApply'); await page.waitForTimeout(1000);
    await type(page, '#id_civil_first', 'Anne');
    const r = await row(page, '3');
    assert.deepStrictEqual([r.civil_name, String(r.Deceased), String(r.Age), r.Disease1, String(r.Age1)], ['Anne', '1', '60', 'cancer_ovaire', '57']);
  });
  await test('6. an age at diagnosis in words ("vers 50") shown in the editor and kept with its disease', 'fr', async page => {
    await load(page, FAMILY_B); await click(page, '3');
    assert.strictEqual(await page.inputValue('[name="cancer_colon_diagnosis_age_0"]'), 'vers 50');
    await type(page, '#id_comment', 'x');
    const r = await row(page, '3');
    assert.deepStrictEqual([r.Disease1, r.Age1, r.comment], ['cancer_colon', 'vers 50', 'x']);
  });
  await test('7. a disease typed in a cell: whole, the cancer of the list, then the age; in the CanRisk file', 'fr', async (page, alerts) => {
    await page.evaluate(() => hot.setDataAtRowProp(0, 'Yob', 1980, 'edit')); await page.waitForTimeout(500);
    await cell(page, 0, 'Disease1');
    await page.keyboard.type('cancer du sein', { delay: 15 }); await page.keyboard.press('Tab'); await page.keyboard.type('41'); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
    let r = await row(page, '1');
    assert.deepStrictEqual([r.Disease1, String(r.Age1)], ['cancer_sein', '41']);
    await cell(page, 1, 'Disease1'); await page.keyboard.type('mélanome', { delay: 15 }); await page.keyboard.press('Enter'); await page.keyboard.type('60'); await page.keyboard.press('Enter');
    await cell(page, 2, 'Disease1'); await page.keyboard.type("maladie d'Alzheimer", { delay: 15 }); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
    r = await row(page, '2'); assert.deepStrictEqual([r.Disease1, String(r.Age1)], ['mélanome', '60']);
    assert.strictEqual((await row(page, '3')).Disease1, "maladie d'Alzheimer");
    assert.strictEqual((await canrisk(page))[0].bc, '41');
    assert.deepStrictEqual(alerts, []);
  });
  await test('8. the keyboard over an empty disease cell: Tab and the arrows cross it, Enter leaves it empty, Down then Space chooses', 'fr', async page => {
    const at = () => page.evaluate(() => [hot.sel.r1, hot._prop(hot.sel.c1), $('#cancerList').dialog('isOpen')]);
    await cell(page, 0, 'Disease1');
    await page.keyboard.press('Tab'); assert.deepStrictEqual(await at(), [0, 'Age1', false]);
    await page.keyboard.press('ArrowLeft'); assert.deepStrictEqual(await at(), [0, 'Disease1', true]);
    await page.keyboard.press('Enter'); assert.deepStrictEqual(await at(), [1, 'Disease1', true]);
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
    assert.strictEqual((await row(page, '2')).Disease1, '');
    await page.keyboard.press('Space'); await page.waitForTimeout(300);
    assert.strictEqual((await row(page, '2')).Disease1, 'cancer_ovaire');
    await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
    assert.strictEqual((await row(page, '2')).Disease1, '');
  });
  await test('9. cells pasted from Excel on a disease cell: in the table, the cancers of the list recognised', 'fr', async page => {
    await page.evaluate(() => { hot.setDataAtRowProp([[0, 'Yob', 1980], [0, 'Age', 46], [2, 'Yob', 1955], [2, 'Age', 71]], 'x'); });
    await page.evaluate(() => navigator.clipboard.writeText('Cancer du sein\t41\nMélanome\t60\nK ovaire\t58'));
    await cell(page, 0, 'Disease1'); await page.keyboard.press('Control+v'); await page.waitForTimeout(700);
    const got = []; for (const id of ['1', '2', '3']) { const r = await row(page, id); got.push(r.Disease1 + ' ' + r.Age1); }
    assert.deepStrictEqual(got, ['cancer_sein 41', 'mélanome 60', 'cancer_ovaire 58']);
    const file = await canrisk(page);
    assert.deepStrictEqual([file[0].bc, file[2].oc], ['41', '58']);
  });
  await test('10. "sein" in the box of the cancers: the cancer of the list; a file saved with "Cancer du sein": read as it', 'fr', async page => {
    await cell(page, 0, 'Disease1'); await page.fill('#other_cancer', 'sein'); await page.locator('#cancerList label', { hasText: 'OK' }).click(); await page.waitForTimeout(400);
    assert.strictEqual((await row(page, '1')).Disease1, 'cancer_sein');
    await load(page, FAMILY_B.replace('cancer_colon', 'Cancer du sein').replace('vers 50', '50'));
    assert.strictEqual((await row(page, '3')).Disease1, 'cancer_sein');
    assert.strictEqual((await canrisk(page))[2].bc, '50');
  });
  await test('11. a cancer that CanRisk would use, not one of the list: said when the file is saved', 'fr', async (page, alerts) => {
    await page.evaluate(() => { hot.setDataAtRowProp([[0, 'Yob', 1980], [0, 'Age', 46], [0, 'Disease1', 'cancer sein droit'], [0, 'Age1', 41], [1, 'Disease1', 'kyste rénal']], 'x'); }); await page.waitForTimeout(500);
    assert.strictEqual((await canrisk(page))[0].bc, '0');
    assert.strictEqual(alerts.length, 1);
    assert.ok(/ne sont pas dans le fichier/.test(alerts[0]) && /- Consultant\(e\) : cancer sein droit$/.test(alerts[0]), alerts[0]);
  });
  await test('12. in English: "breast cancer" typed is the cancer of the list', 'eng', async (page, alerts) => {
    await page.evaluate(() => { hot.setDataAtRowProp([[0, 'Yob', 1980], [0, 'Age', 46]], 'x'); });
    await cell(page, 0, 'Disease1'); await page.keyboard.type('Breast cancer', { delay: 15 }); await page.keyboard.press('Tab'); await page.keyboard.type('41'); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
    assert.strictEqual((await row(page, '1')).Disease1, 'breast_cancer');
    assert.strictEqual((await canrisk(page))[0].bc, '41');
  });
  await test('13. the last field of the editor, then Save at once: in the file', 'fr', async page => {
    await click(page, '3');
    await page.click('#id_age'); await page.keyboard.type('68');
    const saved = JSON.parse(await download(page, '#exportJson0'));
    assert.strictEqual(String(saved.find(r => r.IndivID === '3').Age), '68');
  });
  await browser.close();
  console.log(`${pass}/${pass + fail} passed`);
  process.exit(fail ? 1 : 0);
})();
