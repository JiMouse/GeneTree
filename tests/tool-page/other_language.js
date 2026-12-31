// A family written on the page in one language and opened on the page in the other: its cancers, its adoptions and its
// pregnancy losses are still those of the family, on the drawing, in the text and in the CanRisk file. Before, a file
// saved in French and opened in English was given to CanRisk without any cancer, and an adopted sister as a sister.
//   node other_language.js <tool url>
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium, openTool } = require('./harness');
const [url] = process.argv.slice(2);
if (!url) { console.log('usage: node other_language.js <tool url>'); process.exit(1); }

const person = (IndivID, Name, FathID, MothID, Sex, Age, Yob, more) => Object.assign({ FamID: '1', Name, IndivID, FathID, MothID, Sex, Affected: '1', Deceased: '0', Age, Yob, Option: '',
  Disease1: '', Age1: '', Disease2: '', Age2: '', Disease3: '', Age3: '' }, more);
const WORDS = {
  fr: { adopted: 'Adopté', lost: 'FCS', dead: 'MFIU', breast: 'cancer_sein', ovary: 'cancer_ovaire', colon: 'cancer_colon', kidney: 'cancer_rein' },
  eng: { adopted: 'adopted', lost: 'miscarriage', dead: 'stillbirth', breast: 'breast_cancer', ovary: 'ovarian_cancer', colon: 'colon_cancer', kidney: 'kidney_cancer' }
};
// the mother and an adopted sister have a breast cancer; the ovarian cancer is beyond the columns of the table
const family = (w) => [
  person('1', 'Anna', '2', '3', 'F', '40', '1986', { proband: true }), person('2', 'Bob', '0', '0', 'M', '70', '1956'),
  person('3', 'Cath', '0', '0', 'F', '68', '1958', { Disease1: w.breast, Age1: '50', Disease2: w.colon, Age2: '52', Disease3: w.kidney, Age3: '55', [w.ovary + '_diagnosis_age']: '60' }),
  person('4', 'Dora', '2', '3', 'F', '45', '1981', { Option: w.adopted, Disease1: w.breast, Age1: '35' }),
  person('5', '', '2', '3', 'U', '', '', { Option: w.lost }), person('6', '', '2', '3', 'M', '', '', { Option: w.dead })];
// [IndivID, age at the breast cancer, at the ovarian cancer] of each row of the CanRisk file
const canrisk = (page) => page.evaluate(() => get_pedigree(gtHistory.current(opts)).split('\n').filter(l => !/^##/.test(l)).map(l => { const c = l.split('\t'); return [c[3], c[11], c[13]].join(':'); }).sort());
const EXPECTED = ['1:0:0', '2:0:0', '3:50:60'];

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const test = async (name, fn) => {
    try { await fn(); pass++; console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 8).join('\n     ')); }
  };
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lang-')), 'family.json');

  for (const [saved, shown] of [['fr', 'eng'], ['eng', 'fr'], ['fr', 'fr'], ['eng', 'eng']]) {
    await test('a file saved in ' + saved + ', opened in ' + shown, async () => {
      const { ctx, page, errors, alerts } = await openTool(browser, url, shown), w = WORDS[shown];
      const rows = family(WORDS[saved]);
      rows[0].DiseaseColours = { [WORDS[saved].breast]: '#123456' };
      fs.writeFileSync(file, JSON.stringify(rows));
      await page.setInputFiles('#submitLoad', file);
      await page.waitForTimeout(900);
      assert.deepStrictEqual(await canrisk(page), EXPECTED);
      const seen = await page.evaluate(() => ({
        options: hot.getSourceData().map(r => r.Option), disease: hot.getSourceData()[2].Disease1,
        kinds: gtHistory.current(opts).map(p => ['adopted_in', 'miscarriage', 'stillbirth'].filter(k => p[k]).join()),
        colours: Object.keys(Object.fromEntries(opts.diseases.filter(d => d.colour === '#123456').map(d => [d.type, 1])))
      }));
      assert.deepStrictEqual(seen, { options: ['', '', '', w.adopted, w.lost, w.dead], disease: w.breast, kinds: ['', '', '', 'adopted_in', 'miscarriage', 'stillbirth'], colours: [w.breast] });
      assert.deepStrictEqual([errors, alerts], [[], []]);
      await ctx.close();
    });
  }

  await test('the family of the tab, the language changed on another page, then the tool opened again', async () => {
    const { ctx, page } = await openTool(browser, url, 'fr');
    fs.writeFileSync(file, JSON.stringify(family(WORDS.fr)));
    await page.setInputFiles('#submitLoad', file);
    await page.waitForTimeout(900);
    await page.evaluate(() => { sessionStorage.setItem('__keep', '1'); sessionStorage.setItem('hotData', JSON.stringify(hot.getSourceData())); });
    await page.addInitScript(() => localStorage.setItem('language', 'eng'));
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    assert.deepStrictEqual(await page.evaluate(() => [GT_LANG, hot.getSourceData()[2].Disease1, hot.getSourceData()[3].Option]), ['eng', 'breast_cancer', 'adopted']);
    assert.deepStrictEqual(await canrisk(page), EXPECTED);
    await ctx.close();
  });

  for (const lang of ['fr', 'eng']) {
    await test('each word of the Option list is understood, in ' + lang, async () => {
      const { ctx, page } = await openTool(browser, url, lang);
      assert.deepStrictEqual(await page.evaluate(() => optionList().map(optionKind)),
        ['miscarriage', 'termination', 'stillbirth', 'ectopic', 'pregnancy', 'mztwin', 'dztwin', 'utwin', 'adopted_in', 'no_children', 'infertility']);
      assert.deepStrictEqual(await page.evaluate(() => [optionKind('Adopted'), optionKind(''), optionKind(null), optionKind('autre')]), ['adopted_in', '', '', '']);
      await ctx.close();
    });
  }

  await browser.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
