// ICD-10 codes of the tree (js/icd10.js): the list without a browser, then the window when a url is given.
// usage: node icd10.js [http://localhost:8000/GeneTree/tool.html]
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '../..');
const { icd10List, icd10Text, icd10NoDots, rareDiseases, codeOf } = require(path.join(ROOT, 'js/icd10.js'));
const url = process.argv[2];
let failed = 0;
const test = async (name, fn) => { try { await fn(); console.log('PASS ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message.split('\n')[0]); } };
const expect = (ok, msg) => { if (!ok) throw new Error(msg); };
const row = (IndivID, Name, FathID, MothID, more) => Object.assign({ FamID: '1', IndivID, Name, FathID, MothID, Deceased: '0' }, more);
const family = () => [
  row('1', 'Index', '2', '3', { proband: true, Disease1: 'cancer_sein', Age1: 41, Disease2: 'cancer_sein2', Age2: '' }),
  row('2', 'Père', '0', '0', { Disease1: 'cancer_prostate', Age1: '70' }),
  row('3', 'Mère', '6', '7', { Disease1: 'cancer_ovaire', Age1: '52', Deceased: '1', Disease2: 'leucémie' }),
  row('4', 'Conjoint', '0', '0', { Disease1: 'cancer_rein', Age1: '50' }),
  row('5', 'Fille', '4', '1', { Disease1: 'mélanome' }),
  row('6', 'Grand-Père mat', '0', '0'), row('7', 'Grand-Mère mat', '0', '0', { Disease1: 'cancer_pancréas' }),
  row('8', 'Tante mat', '6', '7', { Disease1: 'cancer_sein', Age1: '48', Disease2: 'polypes' }),
  row('9', 'Oncle mat', '6', '7', { Option: 'Adopté', Disease1: 'cancer_poumon' }),
];
const z = (l) => l.family.map(f => f.code + ' ' + f.names.join('+')).join(' / ');

(async () => {
  await test('every disease of the Onco list has a code, in French and in English', () => {
    for (const code of ['fr', 'eng']) {
      const c = {}; vm.createContext(c);
      vm.runInContext(fs.readFileSync(path.join(ROOT, `lang/lang.${code}.js`), 'utf8') + ';this.K = onco_full();', c);
      const missing = c.K.filter(k => !codeOf(k));
      expect(c.K.length === 14 && !missing.length, code + ': ' + missing);
    }
    expect(codeOf('cancer_utérus').code === 'C55' && codeOf('cancer rein').code === 'C64' && !codeOf('leucémie') && !codeOf('constructor'), 'codes');
  });
  await test('C codes for everyone, the index case first; a disease out of the list is named without a code', () => {
    const l = icd10List(family(), 'fr');
    expect(l.people.map(p => p.name + ':' + p.diseases.map(d => d.code).join('+')).join(' ') ===
      'Index:C50.9+C50.9 Père:C61 Mère:C56 Conjoint:C64 Fille:C43.9 Grand-Mère mat:C25.9 Tante mat:C50.9+K63.5 Oncle mat:C34.9', JSON.stringify(l.people));
    expect(l.uncoded.length === 1 && l.uncoded[0].disease === 'leucémie', JSON.stringify(l.uncoded));
  });
  await test('Z80 from the blood relatives: not the index case, the partner, nor an adopted uncle', () => {
    expect(z(icd10List(family(), 'fr')) === 'Z80.01 Grand-Mère mat / Z80.3 Tante mat / Z80.4 Père+Mère / Z80.804 Fille / Z83.70 Tante mat', z(icd10List(family(), 'fr')));
    expect(z(icd10List(family(), 'eng')) === 'Z80.0 Grand-Mère mat / Z80.3 Tante mat / Z80.4 Père+Mère / Z80.8 Fille / Z83.7 Tante mat', z(icd10List(family(), 'eng')));
  });
  await test('diseases beyond the three columns; an empty table; the copied text', () => {
    const l = icd10List([row('1', '', '0', '0', { Disease1: 'cancer_foie', cancer_rein_diagnosis_age: '56, ?' })], 'fr');
    expect(icd10Text(l, { icd_age: '{n} ans' }) === "C22.9\tTumeur maligne du foie, sans précision\tId. 1\r\nC64\tTumeur maligne du rein, à l'exception du bassinet\tId. 1 (56 ans)\r\nC64\tTumeur maligne du rein, à l'exception du bassinet\tId. 1", icd10Text(l, { icd_age: '{n} ans' }));
    expect(!icd10List([], 'fr').people.length && !icd10List(null).family.length, 'empty');
  });
  const json = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
  const mapping = json('orpha-icd10.json'), catalog = json('phenotype-catalog.json'), rare = rareDiseases(catalog, mapping);
  const codes = (disease, more) => { const l = icd10List([row('1', 'Index', '0', '0', Object.assign({ Disease1: disease }, more))], 'fr', rare);
    return l.people.length ? l.people[0].diseases.map(d => d.code).join('+') : 'none' + (l.uncoded[0] ? ' ' + l.uncoded[0].disease : ''); };
  await test('without the dot: every code, the hints, not the other words', () => {
    expect(icd10NoDots('C18.9') === 'C189' && icd10NoDots('C56') === 'C56' && icd10NoDots('Z80.804') === 'Z80804', 'codes');
    expect(icd10NoDots('C00 à C14, larynx C32.-') === 'C00 à C14, larynx C32' && icd10NoDots('ORPHA:558, 3.5 cm') === 'ORPHA:558, 3.5 cm', 'text');
    const t = icd10Text(icd10List(family(), 'fr'), { icd_age: '{n} ans' }, true);
    expect(/^C509\t/.test(t) && /\nZ80804\t/.test(t) && !/^[A-Z]\d\d\./m.test(t), t);
  });
  await test('Orphanet: the file of the codes is whole, its diseases are in the catalogue', () => {
    const all = Object.entries(mapping.codes);
    expect(all.length > 7000 && all.every(([, l]) => l.length && l.every(x => /^[A-Z]\d\d(\.\d+)?[+*]? [ENBU]\??$/.test(x))), 'format');
    const lost = all.filter(([k]) => !catalog.orpha[k]).length;
    expect(lost < 100, lost + ' diseases not in the catalogue');
  });
  await test('Orphanet: by name, synonym, English name, code, or the disease chosen in the HPO window', () => {
    const got = ['Syndrome de Marfan', 'syndrome_de_marfan', 'Marfan syndrome', 'ORPHA:558', 'Syndrome de Marfan (?)', 'Maladie de Huntington', 'Neurofibromatose type 1', 'Mucoviscidose'].map(d => codes(d)).join(' ');
    expect(got === 'Q87.4 Q87.4 Q87.4 Q87.4 Q87.4 G10 Q85.0 E84.0+E84.1+E84.8', got);
    expect(codes('Nom changé', { phenotype: { diseases: [{ id: 'ORPHA:558', label: 'Nom changé' }], hpo: [] } }) === 'Q87.4', 'kept code');
    expect(codes('maladie inventée') === 'none maladie inventée' && codes('constructor') === 'none constructor' && codes('Maladie de Crohn') === 'none Maladie de Crohn [ORPHA:206]', codes('Maladie de Crohn'));
  });
  await test('Orphanet: the hints, no Z code from a predisposition, the Onco list first', () => {
    const l = icd10List([row('1', 'Index', '2', '0', { Disease1: 'Syndrome de Marfan (?)' }), row('2', 'Père', '0', '0', { Disease1: 'Syndrome de Lynch', Disease2: 'cancer_colon' })], 'fr', rare);
    expect(l.people[0].diseases[0].hint === 'diagnostic suspecté ; correspondance exacte' && l.people[0].diseases[0].label === 'Syndrome de Marfan [ORPHA:558]', JSON.stringify(l.people[0]));
    expect(/seulement si elle est présente/.test(l.people[1].diseases[0].hint) && l.people[1].diseases.pop().code === 'C18.9', JSON.stringify(l.people[1]));
    expect(z(l) === 'Z80.00 Père', z(l));
  });
  if (url) {
    const { chromium, openTool } = require('./harness');
    const b = await chromium.launch();
    for (const code of ['fr', 'eng']) await test('window (' + code + '): opened from the clinical history, a code and the list copied, the table and the text unchanged', async () => {
      const { ctx, page, errors } = await openTool(b, url, code);
      await page.evaluate(rows => { hot.loadData(rows); }, family().concat(row('10', 'Frère', '2', '3', { Disease1: 'Syndrome de Marfan', Age1: '20' })).map(r => Object.assign({ Sex: /^(Père|Frère|Conj|Grand-Père|Oncle)/.test(r.Name) ? 'M' : 'F', Affected: '1', Age: '', Yob: '', Option: '' }, r)));
      await page.waitForTimeout(700);
      const state = () => page.evaluate(() => JSON.stringify(hot.getSourceData()) + $('#story').text());
      const before = await state();
      await page.click('#icdCodes');
      await page.waitForFunction(() => !document.getElementById('icdLoading'));
      expect(await page.locator('#icdDialog .gt-icd-code').count() === 16, 'codes: ' + await page.locator('#icdDialog .gt-icd-code').allTextContents());
      const clip = () => page.evaluate(() => navigator.clipboard.readText());
      await page.locator('#icdDialog .gt-icd-code').nth(2).click(); await page.waitForTimeout(150);
      expect(await clip() === 'C61', 'one code: ' + await clip());
      await page.click('#icdCopyAll'); await page.waitForTimeout(150);
      const text = await clip();
      expect(text.split(/\r?\n/).length === 16 && text.includes(code === 'fr' ? 'Z80804\t' : 'Z808\t') && text.includes('Q874\t') && text.includes('(41 ' + (code === 'fr' ? 'ans' : 'y') + ')'), 'list: ' + text);
      if (process.env.SHOT && code === 'fr') await page.screenshot({ path: process.env.SHOT });
      await page.uncheck('#icdNoDots');
      await page.locator('#icdDialog .gt-icd-code').first().click(); await page.waitForTimeout(150);
      expect(await clip() === 'C50.9', 'with the dot: ' + await clip());
      await page.keyboard.press('Escape'); await page.click('#icdCodes');
      expect(!(await page.isChecked('#icdNoDots')) && await page.locator('#icdDialog .gt-icd-code').first().textContent() === 'C50.9', 'choice not kept');
      await page.keyboard.press('Escape');
      expect(await page.locator('#icdDialog').count() === 0 && await state() === before && !errors.length, 'after: ' + errors.join());
      await ctx.close();
    });
    await b.close();
  }
  console.log(failed ? failed + ' failed' : 'all passed'); process.exit(failed ? 1 : 0);
})();
