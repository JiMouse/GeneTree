// What the exports and the clinical history say of the family: the type of a genetic test, the risk factors of CanRisk,
// the index case and the unions in the letter, the ids of a file, GEDCOM and PED, the merge, the checks, the drawing.
//   node exports_and_letter.js <tool url>
const assert = require('assert');
const { chromium, openTool } = require('./harness');
const [url] = process.argv.slice(2);
if (!url) { console.log('usage: node exports_and_letter.js <tool url>'); process.exit(1); }

const person = (IndivID, Name, FathID, MothID, Sex, Age, Yob, more) => Object.assign({ FamID: '1', Name, IndivID, FathID, MothID, Sex, Affected: '1', Deceased: '0', Age, Yob, Option: '',
  Disease1: '', Age1: '', Disease2: '', Age2: '', Disease3: '', Age3: '' }, more);
const family = () => [person('1', 'Anna', '2', '3', 'F', '40', '1986', { proband: true }), person('2', 'Bob', '0', '0', 'M', '70', '1956'),
  person('3', 'Cath', '0', '0', 'F', '68', '1958'), person('4', 'Dan', '2', '3', 'M', '45', '1981')];
const load = (page, rows) => page.evaluate((r) => { hot.loadData(r); return tableTreeSync.toTree(); }, rows);
const story = (page) => page.evaluate(() => { loadStory(); return document.getElementById('story').innerText; });
const button = (page, box, n) => page.evaluate(([box, n]) => $(box).closest('.ui-dialog').find('.ui-dialog-buttonset button').eq(n).click(), [box, n]);

(async () => {
  const browser = await chromium.launch();
  let pass = 0, fail = 0;
  const test = async (name, lang, fn) => {
    const t = await openTool(browser, url, lang);
    try { await fn(t.page, t); assert.deepStrictEqual(t.errors, []); pass++; console.log('ok   ' + name + ' (' + lang + ')'); }
    catch (e) { fail++; console.log('FAIL ' + name + ' (' + lang + ')\n     ' + (e.message || e).split('\n').slice(0, 8).join('\n     ')); }
    await t.ctx.close();
  };

  for (const lang of ['fr', 'eng']) {
    // S: mutation search, T: direct gene test (bws/cancer.py)
    await test('1. S is the whole gene and T the known variant, in the box and in the editor of the drawing', lang, async (page) => {
      const said = await page.evaluate(() => { const box = v => $('#brca1_gene_test option[value=' + v + ']').text().trim(); return { S: [box('S'), lang.ed_gene_type_S], T: [box('T'), lang.ed_gene_type_T] }; });
      assert.match(said.S.join('|'), lang === 'fr' ? /^Complet\|Complet \(S\)$/ : /^\S.*\|Whole gene \(S\)$/);
      assert.match(said.T.join('|'), lang === 'fr' ? /^Ciblé\|Ciblé \(T\)$/ : /^Targeted\|Targeted \(T\)$/);
    });

    await test('2. parity: born alive and of the person, not adopted nor a loss, whatever its sex', lang, async (page) => {
      const w = lang === 'fr' ? ['Adopté', 'MFIU', 'IMG', 'FCS'] : ['adopted', 'stillbirth', 'termination', 'miscarriage'];
      await load(page, [...family(), person('5', 'Ed', '0', '0', 'M', '42', '1984'), person('6', 'K', '5', '1', 'M', '10', '2016'),
        ...w.map((Option, i) => person(String(7 + i), 'x' + i, '5', '1', i % 2 ? 'M' : 'F', '', String(2010 + i), { Option }))]);
      assert.deepStrictEqual(await page.evaluate(() => { openPersonInfoById('1'); return [$('#parity').val(), $('#first_birth').val()]; }), ['1', '30']);
    });

    await test('3. the index case changed to someone else: the letter is about him', lang, async (page) => {
      const rows = family();
      delete rows[0].proband; rows[3].proband = true;
      await load(page, rows);
      const text = (await story(page)).split('\n')[0];
      assert.match(text, /1981/); assert.doesNotMatch(text, /1986/);
    });

    await test('4. the losses of the father with someone else are not those of both parents', lang, async (page) => {
      await load(page, [...family(), person('5', 'Eve', '0', '0', 'F', '60', '1966'),
        person('6', '', '2', '5', 'U', '', '', { Option: lang === 'fr' ? 'FCS' : 'miscarriage' })]);
      const text = await story(page);
      assert.match(text, lang === 'fr' ? /Autre union de son père : 1 fausse-couche\./ : /Other union of her father: one miscarriage\./);
      assert.doesNotMatch(text, /Ses parents ont eu|Her parents had/);
    });
  }

  await test('5. risk factors not known are not written: no "TL=Y" for "-", "" or "NA"', 'fr', async (page) => {
    const headers = await page.evaluate(() => ['-', '', 'NA', null, 'n', 'Y'].map(v => get_pedigree([{ name: '1', sex: 'F', proband: true, display_name: 'x', age: '40', yob: '1986', tl: v, endo: v, bmi: /[ny]/i.test(v || '') && v !== 'NA' ? '22' : v, oc_use: 'F:undefined' }])
      .split('\n').filter(l => /^##\w+=/.test(l)).join(' ')));
    assert.deepStrictEqual(headers, ['', '', '', '', '##BMI=22 ##TL=N ##endo=N', '##BMI=22 ##TL=Y ##endo=Y']);
  });

  await test('6. alcohol: "Annuler" keeps what was recorded; the pill: both answers asked for', 'fr', async (page) => {
    const rows = family(); rows[0].alcohol = 20;
    await load(page, rows);
    await page.evaluate(() => { openPersonInfoById('1'); $('#alcohol').val('Y').change(); });
    await button(page, '#alcohol_div', 1);
    assert.strictEqual(await page.inputValue('#alcohol'), 'Y');
    await page.evaluate(() => { $('#oc_use').val('Y').change(); });
    await button(page, '#oc_use_div', 0);
    assert.ok(await page.isVisible('#oc_use_msg'));
    await button(page, '#oc_use_div', 1);
    assert.strictEqual(await page.evaluate(() => $('#oc_use').val()), '-', 'closed without saving: nothing chosen');
    await page.evaluate(() => { $('#oc_use').val('Y').change(); $('input[name=OC_yrs_radio][value=7]').prop('checked', true); $('input[name=oc_use_2_radio][value=No]').prop('checked', true); });
    await button(page, '#oc_use_div', 0);
    await button(page, '#supp_info', 0);
    assert.deepStrictEqual(await page.evaluate(() => { const r = hot.getSourceData()[0]; return [r.alcohol, r.oc_use]; }), [20, 'F:7']);
  });

  await test('7. the boxes of the risk factors and of the diseases in English', 'eng', async (page) => {
    const said = await page.evaluate(() => {
      openPersonInfoById('1');
      const box = id => { const w = $(id).closest('.ui-dialog'); return w.find('.ui-dialog-title').text() + '|' + w.find('.ui-dialog-buttonset button').map((i, b) => $(b).text()).get().join('|'); };
      const out = [['#alcohol', '#alcohol_div'], ['#oc_use', '#oc_use_div'], ['#mht_use', '#mht_use_div']].map(([list, id]) => { $(list).val('Y').change(); const t = box(id); $(id).dialog('close'); return t; });
      hot.selectCell(0, 'Disease1');
      return out.concat($('#cancerList').closest('.ui-dialog').find('.ui-dialog-title').text() + '|' + $('#other_cancer').attr('placeholder'));
    });
    assert.deepStrictEqual(said, ['Alcohol intake|Save|Cancel', 'Oral contraception (the pill)|Save|Cancel', 'Hormone replacement therapy (HRT)|Save|Cancel', 'Site of the cancer|Other']);
  });

  await test('8. after a CanRisk file: a result left in a comment and the third of identical triplets are said', 'fr', async (page, t) => {
    const twin = (id, more) => person(id, 'T' + id, '2', '3', 'F', '45', '1981', { Option: 'JumMZ', ...more });
    const rows = [...family().slice(0, 3), twin('5'), twin('6'), twin('7')];
    rows[1].comment = 'BRCA2+, PALB2-, MLH1+, BRCA1+ (tumeur)'; rows[2].comment = 'BRCA1+'; rows[2].brca1_gene_test = { type: 'T', result: 'P' };
    await load(page, rows);
    await page.evaluate(() => { gtExport.saveFile = () => {}; downloadCanRisk(gtHistory.current(opts)); });
    const said = t.alerts.join('\n');
    assert.match(said, /Bob : BRCA2\+, PALB2−\n|Bob : BRCA2\+, PALB2−$/m); assert.doesNotMatch(said, /Cath|MLH1|BRCA1/);
    assert.strictEqual((said.match(/- T[567]/g) || []).length, 1, said);
  });

  await test('9. nobody numbered 1 (ids of another program): drawn, told, named; ids that are numbers or parts of others', 'fr', async (page, t) => {
    const up = v => (v === '0' ? '0' : '10' + v);
    const rows = family().map(r => ({ ...r, IndivID: up(r.IndivID), FathID: up(r.FathID), MothID: up(r.MothID) }));
    assert.strictEqual(await load(page, rows), true);
    assert.strictEqual(await page.evaluate(() => gtHistory.current(opts).length), 4);
    assert.match(await story(page), /1986/);
    assert.strictEqual(await page.evaluate(() => { const r = JSON.parse(JSON.stringify(hot.getSourceData())); r.forEach(x => { x.Name = ''; }); return getName(1, r) === lang.father; }), true);
    const ids = await page.evaluate(() => FormatToTable([{ name: 'I1', sex: 'M' }, { name: 'I10', sex: 'F' }, { name: 7, sex: 'F', father: 'I1', mother: 'I10' }]).map(r => [r.IndivID, r.FathID, r.MothID].map(String).join()));
    assert.deepStrictEqual(ids, ['8,0,0', '9,0,0', '7,8,9']);
    assert.deepStrictEqual(t.alerts, []);
  });

  await test('10. GEDCOM: a date without a year, an Id. without a number, a surname between slashes, a death', 'fr', async (page) => {
    const people = await page.evaluate(() => gedCom_to_GeneTree(['0 HEAD', '0 @I1@ INDI', '1 NAME Jean /DUPONT/', '1 SEX M', '1 BIRT', '2 DATE ABT 1900', '1 DEAT', '2 DATE 3 MAR 1960', '1 FAMS @F1@',
      '0 @MERE@ INDI', '1 NAME Zoé', '1 SEX F', '1 BIRT', '2 DATE UNKNOWN', '1 DEAT Y', '0 @P1A@ INDI', '1 NAME Paul', '1 FAMC @F1@', '0 @F1@ FAM', '1 HUSB @I1@', '1 WIFE @MERE@', '1 CHIL @P1A@', '0 TRLR'].join('\n'))
      .map(r => [r.Name, r.IndivID, r.FathID, r.MothID, r.Sex, r.Yob || '', r.Deceased, r.Age || ''].join()));
    assert.deepStrictEqual(people, ['Jean DUPONT,1,0,0,M,1900,1,60', 'Zoé,2,0,0,F,,1,', 'Paul,3,1,2,U,,0,']);
  });

  await test('11. PED: an unknown sex is 0, the accents in UTF-8', 'fr', async (page) => {
    const ped = await page.evaluate(() => { let u; const c = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { u = this.href; };
      JSONToPEDConvertor([{ FamID: 'Lefèvre', IndivID: '1', FathID: '0', MothID: '0', Sex: 'U' }], ['FamID', 'IndivID', 'FathID', 'MothID', 'Sex', 'Affected']); HTMLAnchorElement.prototype.click = c; return decodeURIComponent(u.split(',')[1]); });
    assert.strictEqual(ped, 'Lefèvre\t1\t0\t0\t0\t0\r\n');
  });

  await test('12. a Phenopacket family declares ICD-10 when only a relative has a cancer', 'fr', async (page) => {
    const f = await page.evaluate(() => { const f = [{ IndivID: '1', proband: true, Sex: 'F' }, { IndivID: '2', Sex: 'F', conditions: [{ name: 'cancer_sein', age: '40' }] }]; const p = GeneTreePhenotype.buildPhenopacket(f[0], f);
      return { cancer: p.relatives[0].diseases[0].term.id, top: p.metaData.resources.map(r => r.id), proband: p.proband.metaData.resources.map(r => r.id) }; });
    assert.match(f.cancer, /^ICD10:/);
    assert.deepStrictEqual([f.top, f.proband], [['hp', 'ordo', 'icd10'], ['hp', 'ordo']]);
  });

  await test('13. a disease typed "cancer" is not every cancer; an Id. with brackets keeps its symbol cut', 'fr', async (page) => {
    const rows = family();
    rows[1].Disease1 = 'cancer'; rows[1].Age1 = '50'; rows[2].Disease1 = 'cancer_sein'; rows[2].Age1 = '45';
    rows[1].IndivID = rows[0].FathID = rows[3].FathID = 'I (2)';
    await load(page, rows);
    const seen = await page.evaluate(() => [...document.querySelectorAll('#pedigree .diagram > g')].filter(g => g.querySelector('.pienode')).map(g => [g.__data__.data.name, g.querySelectorAll('.pienode').length,
      [...g.querySelectorAll('.pienode')].every(p => !!document.getElementById(p.getAttribute('clip-path').slice(5, -1)))].join()).sort());
    assert.deepStrictEqual(seen, ['1,1,true', '3,1,true', '4,1,true', 'I (2),1,true']);
  });

  await test('14. the list of diseases: an apostrophe kept, nothing read as HTML', 'fr', async (page) => {
    const v = await page.evaluate(() => { diseases.push("maladie d'Alzheimer", '<img src=x>'); hot.selectCell(0, 'Disease1'); return [$('#cancerList input[type=radio]').slice(-2).map((i, e) => e.value).get(), $('#cancerList img').length]; });
    assert.deepStrictEqual(v, [["maladie d'Alzheimer", '<img src=x>'], 0]);
  });

  await test('15. merge: two different results of a gene are asked for', 'fr', async (page) => {
    const v = await page.evaluate(() => { const ds = [{ name: 'a', sex: 'F', brca1_gene_test: { type: 'S', result: 'N' }, brca2_gene_test: { type: '-', result: '-' } }, { name: 'b', sex: 'F', brca1_gene_test: { type: 'T', result: 'P' }, brca2_gene_test: { type: 'T', result: 'P' } }];
      return [family.mergePlan(ds, 'a', 'b').conflicts.map(c => c.key), family.merge(ds, 'a', 'b')[0], family.merge(ds, 'a', 'b', { brca1_gene_test: 'remove' })[0].brca1_gene_test]; });
    assert.deepStrictEqual(v[0], ['brca1_gene_test']);
    assert.deepStrictEqual([v[1].brca1_gene_test.result, v[1].brca2_gene_test.result, v[2].result], ['N', 'P', 'P']);
  });

  await test('16. checks: an age that no longer agrees with the year of birth, a death in the future', 'fr', async (page) => {
    const kinds = await page.evaluate(() => gtChecks.run([{ name: '1', display_name: 'A', sex: 'F', age: '40', yob: '1986' }, { name: '2', display_name: 'B', sex: 'F', age: '39', yob: '1986' },
      { name: '3', display_name: 'C', sex: 'F', age: '35', yob: '1986' }, { name: '4', display_name: 'D', sex: 'M', age: '80', yob: '1960', status: '1' }, { name: '5', display_name: 'E', sex: 'M', age: '50', yob: '1960', status: '1' }], { year: 2026 }).map(c => c.kind + ':' + c.people));
    assert.deepStrictEqual(kinds, ['age_yob:3', 'death_future:4']);
    // the full date of birth: the age is right or not, whatever the year (today, 11/11/2026)
    const dated = await page.evaluate(() => gtChecks.run([['1', '42', '10/11/1984'], ['2', '41', '12/11/1984'], ['3', '41', '11/11/1984'], ['4', '42', '12/11/1984']].map(x => ({ name: x[0], display_name: 'P' + x[0], sex: 'F', age: x[1], yob: '1984', dbirth: x[2] })), { L: lang }).map(c => c.text));
    assert.strictEqual(dated.length, 2, dated.join('\n'));
    assert.ok(/^P3 : 41 ans, mais 42 ans aujourd'hui/.test(dated[0]) && /^P4 : 42 ans, mais 41 ans/.test(dated[1]), dated.join('\n'));
  });

  await test('17. a growth measured the day before the monthly birthday: the month is not complete; a date that does not exist', 'fr', async (page) => {
    const { calcAge } = require('../../js/biometry-core.js');
    const ages = [['2026-01-31', '2026-02-01'], ['2020-12-15', '2026-12-14'], ['2020-12-15', '2026-12-15'], ['2026-01-31', '2026-02-28']].map(d => { const a = calcAge(...d); return a.years + ' ' + a.months; });
    assert.deepStrictEqual(ages, ['0 0', '5 11', '6 0', '0 1']);
    const born = await page.evaluate(() => ['Son père est né le 31/02/1950.', 'Son père est né le 28/02/1950.'].map(text => {
      const r = planFamilyText(JSON.parse(JSON.stringify(hot.getSourceData())), parseFamilyText(text), { L: lang }).rows.find(x => x.IndivID == 2); return [r.Yob, r.dbirth || ''].join(' '); }));
    assert.deepStrictEqual(born, ['1950 ', '1950 28/02/1950']);
  });

  await test('18. alcohol: standard drinks of 10 g, a pint is two; grams per day in the CanRisk file', 'fr', async (page) => {
    const drink = async (typed) => {
      await page.evaluate(() => { openPersonInfoById('1'); $('#alcohol').val('Y').change(); });
      for (const id of Object.keys(typed)) await page.fill('#' + id, typed[id]);
      const said = await page.textContent('#alcohol_total');
      await button(page, '#alcohol_div', 0);
      const open = await page.isVisible('#alcohol_div'), missing = await page.textContent('#alcohol_total');
      if (open) await button(page, '#alcohol_div', 1);
      await button(page, '#supp_info', 0);
      const file = await page.evaluate(() => (get_pedigree(gtHistory.current(opts)).match(/##alcohol=(.*)/) || [])[1]);
      return [open ? missing : said, file];
    };
    await load(page, family());
    assert.deepStrictEqual(await drink({}), ['Indiquez un nombre de verres, ou 0.', undefined], 'nothing typed is not "no alcohol"');
    assert.deepStrictEqual(await drink({ wine: '1' }), ["10 g d'alcool par jour (transmis à CanRisk)", '10']);
    assert.deepStrictEqual(await drink({}), ["10 g d'alcool par jour (transmis à CanRisk)", '10'], 'nothing typed: kept');
    assert.deepStrictEqual(await drink({ wine: '0.14', beer: '0.14', shots: '0.14' }), ["4,2 g d'alcool par jour (transmis à CanRisk)", '4.2']);
    assert.deepStrictEqual(await drink({ pint: '1', beer: '1' }), ["30 g d'alcool par jour (transmis à CanRisk)", '30']);
    assert.deepStrictEqual(await drink({ wine: '0' }), ["0 g d'alcool par jour (transmis à CanRisk)", '0']);
    const written = await page.evaluate(() => ['12,5', '6.54869916408378', 'beaucoup', -1].map(v => (get_pedigree([{ name: '1', sex: 'F', proband: true, display_name: 'x', age: '40', yob: '1986', alcohol: v }]).match(/##alcohol=(.*)/) || [])[1]));
    assert.deepStrictEqual(written, ['12.5', '6.54869916408378', undefined, undefined]);
  });

  await test('19. CanRisk and BOADICEA: no typed name in the file, each person called by his/her place; the names when the box is ticked', 'fr', async (page) => {
    const P = (Name, IndivID, FathID, MothID, Sex, e) => Object.assign({ FamID: '1', Name, IndivID, FathID, MothID, Sex, Affected: '1', Deceased: '0', Age: '', Yob: '', Option: '' }, e);
    await load(page, [P('MARVELIN Lucie', '1', '2', '3', 'F', { proband: true, civil_name: 'MARVELIN Lucie', last_name: 'MARVELIN', first_name: 'Lucie', Age: '46', Yob: '1980' }), P('Père', '2', '0', '0', 'M'), P('Odette', '3', '0', '0', 'F'),
      P('Claire', '4', '2', '3', 'F'), P('Jean', '5', '0', '0', 'M'), P('Fils-Claire', '6', '5', '4', 'M')]);
    const written = async () => {
      const files = await page.evaluate(() => { const out = [], save = gtExport.saveFile; gtExport.saveFile = (o, text) => out.push(text); try { saveCanRisk(); } finally { gtExport.saveFile = save; } return out; });
      return files[0].split('\n').filter(l => !l.startsWith('##')).map(l => l.split('\t').slice(0, 2).join(' '));
    };
    assert.deepStrictEqual(await written(), ['XXXX Consultant', 'XXXX Père', 'XXXX Mère', 'XXXX Sœur', 'XXXX Conjoint_de_Sœur', 'XXXX Fils-Sœur']);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => $('#exportBOADICEA').click())]);
    assert.ok(!/MARV|Lucie|Odette|Claire|Jean/.test(require('fs').readFileSync(await dl.path(), 'utf8')), 'a name in the BOADICEA file');
    await page.click('#viewMenu'); await page.check('#viewRiskNamesBox');
    assert.deepStrictEqual((await written()).slice(0, 4), ['MARVELIN_Luci MARVELIN_Lucie', 'MARVELIN_Luci Père', 'MARVELIN_Luci Odette', 'MARVELIN_Luci Claire']);
    assert.strictEqual(await page.evaluate(() => hot.getSourceData()[2].Name), 'Odette', 'the table is not changed');
  });

  await browser.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
