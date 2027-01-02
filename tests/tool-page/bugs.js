// One test per fixed bug of the tool.
// usage: node bugs.js <tool url>
const path = require('path');
const fs = require('fs');
const { chromium, openTool } = require('./harness');
const g = require('./grid_driver');
const [url] = process.argv.slice(2);
const drv = require('./drive_new');
const tests = [];
const test = (name, lang, fn) => tests.push({ name, lang, fn });
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const data = (page) => page.evaluate(() => hot.getSourceData());
const ids = async (page) => (await data(page)).map(r => r.IndivID).join(',');
const template = async (page, id) => { await page.evaluate(i => $('#' + i).click(), id); await page.waitForTimeout(400); };
const branch = async (page, row, fam) => {
  await g.click(page, row, 0); await g.closeCancerList(page);
  await page.evaluate(f => { for (const [k, v] of Object.entries(f)) $('#' + k).val(v); $('#submitAddBranch').click(); }, fam); await page.waitForTimeout(500);
};
const dialogText = (page) => page.evaluate(() => $('.ui-dialog:visible .ui-dialog-content').text());

test('1. summary text: no "undefined" for a person of unknown sex ("Grossesse")', 'fr', async (page) => {
  await template(page, 'nuclear');
  await page.evaluate(() => { hot.setDataAtRowProp(0, 'Sex', 'U'); hot.setDataAtRowProp(0, 'Option', 'Grossesse'); hot.setDataAtRowProp(0, 'Yob', 1981); });
  await page.waitForTimeout(300);
  await page.evaluate(() => $('#loadStory').click());
  const story = await page.evaluate(() => document.getElementById('story').innerHTML);
  expect(!/undefined/.test(story) && /^La personne/.test(story), 'story: ' + story.slice(0, 120));
});

test('1b. same in English', 'eng', async (page) => {
  await template(page, 'nuclear');
  await page.evaluate(() => { hot.setDataAtRowProp(0, 'Option', 'pregnancy'); hot.setDataAtRowProp(0, 'Yob', 1981); });
  await page.waitForTimeout(300);
  await page.evaluate(() => $('#loadStory').click());
  const story = await page.evaluate(() => document.getElementById('story').innerHTML);
  expect(!/undefined/.test(story), 'story: ' + story.slice(0, 120));
});

test('2. sex change: partner and children updated, listed; Continue', 'fr', async (page) => {
  await template(page, 'extended1');
  await g.type(page, 1, 4, 'F');                                   // father -> F
  const msg = await dialogText(page);
  expect(/Mère/.test(msg) && /Consultant\(e\)/.test(msg), 'dialog: ' + msg);
  await g.dialogButton(page, 0);
  const d = await data(page);
  expect(d[1].Sex === 'F' && d[2].Sex === 'M' && d[0].FathID === '3' && d[0].MothID === '2', JSON.stringify(d.slice(0, 3).map(r => [r.Sex, r.FathID, r.MothID])));
});

test('2b. sex change cancelled: previous sex restored, nothing else changed', 'fr', async (page) => {
  await template(page, 'extended1');
  const before = JSON.stringify(await data(page));
  await g.type(page, 1, 4, 'F'); await g.dialogButton(page, 1);
  expect(JSON.stringify(await data(page)) === before, 'table changed: ' + JSON.stringify((await data(page)).slice(0, 3).map(r => [r.Sex, r.FathID, r.MothID])));
});

test('2c. sex change when the partner already has the other sex: children still fixed', 'fr', async (page) => {
  await template(page, 'extended1');
  await page.evaluate(() => hot.setDataAtRowProp(2, 'Sex', 'M', 'test'));      // mother wrongly M (no hook)
  await g.type(page, 1, 4, 'F');                                                // father -> F
  await g.dialogButton(page, 0);
  const d = await data(page);
  expect(d[0].FathID === '3' && d[0].MothID === '2', 'index parents: ' + JSON.stringify([d[0].FathID, d[0].MothID]));
});

test('3. deleting a row updates the copy saved in the session', 'fr', async (page) => {
  await template(page, 'extended1');
  await branch(page, 0, { brother: 1 });
  const n = (await data(page)).length;
  await drv.removeRow(page, 1);
  const saved = await page.evaluate(() => JSON.parse(sessionStorage.getItem('hotData')).length);
  expect((await data(page)).length === n - 1 && saved === n - 1, `table ${(await data(page)).length}, session ${saved}, expected ${n - 1}`);
});

test('4. the index case and his/her ancestors cannot be deleted', 'fr', async (page, alerts) => {
  await template(page, 'extended1');
  const before = await ids(page);
  await drv.removeRow(page, 1);                                    // father
  await drv.removeRow(page, 5);                                    // maternal grandfather
  await drv.removeRow(page, 0);                                    // index
  expect(await ids(page) === before && alerts.length === 3 && /ne peut pas être supprimé/.test(alerts[0]), 'ids ' + (await ids(page)) + ' alerts ' + JSON.stringify(alerts));
});

test('4b. deleting a partner with children: the list is shown; Cancel deletes nobody', 'fr', async (page) => {
  await template(page, 'extended1');
  await branch(page, 0, { son: 1 });                               // index gets a partner and a son
  const before = await ids(page), d = await data(page);
  const partner = d.findIndex(r => String(r.FathID) === '0' && String(r.MothID) === '0' && r.Sex === 'M' && d.some(c => c.FathID === r.IndivID));
  await drv.removeRow(page, partner);
  const msg = await dialogText(page);
  await g.dialogButton(page, 1);
  expect(/Seront aussi supprimés/.test(msg) && await ids(page) === before, 'dialog "' + msg + '", ids ' + (await ids(page)));
});

test('4c. same, Continue: partner and son deleted, index and parents kept', 'fr', async (page) => {
  await template(page, 'extended1');
  await branch(page, 0, { son: 1 });
  const d = await data(page);
  const partner = d.findIndex(r => String(r.FathID) === '0' && String(r.MothID) === '0' && r.Sex === 'M' && d.some(c => c.FathID === r.IndivID));
  const son = d.findIndex(r => r.FathID === d[partner].IndivID);
  await drv.removeRow(page, partner); await g.dialogButton(page, 0);
  const after = (await data(page)).map(r => r.IndivID);
  expect(!after.includes(d[partner].IndivID) && !after.includes(d[son].IndivID) && ['1', '2', '3', '4', '5', '6', '7'].every(i => after.includes(i)), 'ids ' + after.join(','));
});

test('5. rows pasted from Excel get the family number, affected, alive', 'fr', async (page) => {
  await template(page, 'extended1');
  await g.paste(page, 6, 0, 'Grand-Mère mat\t7\t0\t0\tF\t0\nOncle\t8\t6\t7\tM');
  const d = await data(page);
  expect(d[7].FamID === '1' && d[7].Affected === '1' && d[7].Deceased === '0', JSON.stringify(d[7]));
  await page.evaluate(() => tableTreeSync.toTree()); await page.waitForTimeout(400);
});

test('6. TSV export header: "Décès"', 'fr', async (page) => {
  const dl = page.waitForEvent('download');
  await page.evaluate(() => $('#export_file').click());
  const text = require('fs').readFileSync(await (await dl).path(), 'utf8');
  expect(text.startsWith('"Nom"\t"Id."\t"Père"\t"Mère"\t"Sexe"\t"Décès"'), text.slice(0, 80));
});

// BOADICEA / CanRisk downloads: blocked while a member with a cancer used by CanRisk
// (breast, ovary, prostate, pancreas) has no valid age; other cancers are not checked.
const setRows = (page, rows) => page.evaluate(r => {
  for (const [row, values] of Object.entries(r)) for (const [k, v] of Object.entries(values)) hot.setDataAtRowProp(Number(row), k, v, 'test');
}, rows);
const index = { Age: '46', Yob: '1980' };
const downloads = (page) => { const d = []; page.on('download', x => d.push(x)); return d; };

test('7. BOADICEA: blocked when a member with prostate cancer has no age', 'fr', async (page, alerts) => {
  await template(page, 'nuclear');
  await setRows(page, { 0: index, 1: { Disease1: 'cancer_prostate', Age1: '60' } });
  const dl = downloads(page);
  await page.evaluate(() => $('#exportBOADICEA').click()); await page.waitForTimeout(500);
  expect(dl.length === 0 && alerts.length === 1 && /BOADICEA non conforme/.test(alerts[0]) && /âge valide/.test(alerts[0])
    && /Père : âge ou année de naissance manquant/.test(alerts[0]), 'downloads ' + dl.length + ', alerts ' + JSON.stringify(alerts));
});

test('7b. BOADICEA: a cancer not used by CanRisk (colon) without age does not block', 'fr', async (page, alerts) => {
  await template(page, 'nuclear');
  await setRows(page, { 0: index, 1: { Disease1: 'cancer_colon', Age1: '60' } });
  const dl = page.waitForEvent('download', { timeout: 3000 });
  await page.evaluate(() => $('#exportBOADICEA').click());
  await dl;
  expect(alerts.length === 0, 'alerts ' + JSON.stringify(alerts));
});

test('7c. BOADICEA: blocked when the age at diagnosis is above the age', 'fr', async (page, alerts) => {
  await template(page, 'nuclear');
  await setRows(page, { 0: index, 2: { Age: '50', Yob: '1976', Disease1: 'cancer_ovaire', Age1: '62' } });
  await page.evaluate(() => $('#exportBOADICEA').click()); await page.waitForTimeout(500);
  expect(alerts.length === 1 && /Mère : âge au diagnostic du cancer de l'ovaire \(62\)/.test(alerts[0]), 'alerts ' + JSON.stringify(alerts));
});

test('7d. BOADICEA: blocked when age and year of birth do not agree', 'fr', async (page, alerts) => {
  await template(page, 'nuclear');
  await setRows(page, { 0: index, 2: { Age: '50', Yob: '1960', Disease1: 'cancer_sein', Age1: '45' } });
  await page.evaluate(() => $('#exportBOADICEA').click()); await page.waitForTimeout(500);
  expect(alerts.length === 1 && /Mère : l'âge \(50 ans\) et l'année de naissance \(1960\) ne concordent pas/.test(alerts[0]), 'alerts ' + JSON.stringify(alerts));
});

test('7e. CanRisk: blocked (no file) when a member with breast cancer has no age', 'fr', async (page, alerts) => {
  await template(page, 'nuclear');
  await setRows(page, { 0: index, 2: { Disease1: 'cancer_sein', Age1: '45' } });
  const dl = downloads(page);
  await page.evaluate(() => $('#save_canrisk_fromHot').click()); await page.waitForTimeout(500);
  expect(dl.length === 0 && alerts.length === 1 && /CanRisk non conforme/.test(alerts[0]) && /Mère/.test(alerts[0]), 'alerts ' + JSON.stringify(alerts));
});

test('7f. CanRisk: valid ages, unknown age at diagnosis: downloaded, written "AU"', 'fr', async (page, alerts) => {
  await template(page, 'nuclear');
  await setRows(page, { 0: index, 1: { Age: '76', Yob: '1950', Disease1: 'cancer_prostate', Age1: '' }, 2: { Disease1: 'cancer_colon' } });
  const dl = page.waitForEvent('download');
  await page.evaluate(() => $('#save_canrisk_fromHot').click());
  expect(alerts.length === 0, 'alerts ' + JSON.stringify(alerts));
  const lines = require('fs').readFileSync(await (await dl).path(), 'utf8').split('\n');
  const head = lines.find(l => l.startsWith('##FamID')).split('\t'), father = lines.find(l => l.split('\t')[3] === '2').split('\t');
  expect(father[head.indexOf('PRO')] === 'AU', 'father row: ' + father.join(' | '));
});

test('7g. same check in English', 'eng', async (page, alerts) => {
  await template(page, 'nuclear');
  await setRows(page, { 0: index, 1: { Disease1: 'pancreatic_cancer', Age1: '70' } });
  await page.evaluate(() => $('#save_canrisk_fromHot').click()); await page.waitForTimeout(500);
  expect(alerts.length === 1 && /CanRisk file not compliant/.test(alerts[0]) && /age or year of birth missing/.test(alerts[0]), 'alerts ' + JSON.stringify(alerts));
});

test('8. resetting the drawing does not grey out the personal information fields', 'fr', async (page) => {
  await template(page, 'extended1');
  await page.evaluate(() => $('#pedigrees .fa-refresh').first().click()); await page.waitForTimeout(300);
  await g.dialogButton(page, 0); await page.waitForTimeout(500);
  const disabled = await page.evaluate(() => $('#supp_info fieldset').map(function () { return this.disabled; }).get());
  expect(disabled.length && disabled.every(d => !d), 'disabled fieldsets: ' + JSON.stringify(disabled));
});

test('8b. "Informations" after a table reset while a removed row was selected: no crash, index shown', 'fr', async (page) => {
  await template(page, 'extended1');
  await g.click(page, 6, 0); await g.closeCancerList(page);
  await page.evaluate(() => $('#reset').click()); await g.dialogButton(page, 0); await page.waitForTimeout(500);
  await page.evaluate(() => $('#supp_edit_info').click()); await page.waitForTimeout(400);
  const name = await page.evaluate(() => $('#form_id_name').val());
  expect(name === 'Consultant(e)', 'name field: ' + name);
});

test('9. CanRisk: no dialog, file named after the index case ("Nom Prénom") and dated; the name is not in the file', 'fr', async (page, alerts) => {
  await template(page, 'nuclear');
  await setRows(page, { 0: { ...index, civil_name: 'Martin Paul' } });
  const dl = page.waitForEvent('download');
  await page.evaluate(() => $('#save_canrisk_fromHot').click());
  const d = await dl, text = require('fs').readFileSync(await d.path(), 'utf8');
  const visible = await page.evaluate(() => $('.ui-dialog:visible').length);
  expect(d.suggestedFilename() === 'canrisk_Martin_Paul_2026-11-11.txt' && /\nXXXX\tConsultant\t/.test(text) && !/Martin|Paul/.test(text) && visible === 0,
    d.suggestedFilename() + ', dialogs ' + visible + ', FamID lines: ' + text.split('\n').filter(l => !l.startsWith('#')).map(l => l.split('\t')[0]).join(','));
});

test('9b. CanRisk without a name: canrisk_<date>.txt', 'fr', async (page) => {
  await template(page, 'nuclear');
  await setRows(page, { 0: index });
  const dl = page.waitForEvent('download');
  await page.evaluate(() => $('#save_canrisk_fromHot').click());
  expect((await dl).suggestedFilename() === 'canrisk_2026-11-11.txt', (await dl).suggestedFilename());
});

// a disease could not be removed: clicking a disease cell always opens the list of cancers
const colOf = (page, prop) => page.evaluate(p => hot._colIndex(p), prop);

test('10. disease list: "Supprimer la maladie" empties the disease and its age, one Ctrl+Z restores both', 'fr', async (page) => {
  await template(page, 'nuclear');
  await setRows(page, { 0: { Disease1: 'cancer_sein', Age1: '40', Disease2: 'cancer_colon', Age2: '50' } });
  await g.click(page, 0, await colOf(page, 'Disease2'));
  await page.locator('#cancerList #removeDisease').waitFor({ state: 'visible' });
  expect(/Supprimer la maladie/.test(await page.locator('#removeDisease').innerText()), 'button text');
  await page.locator('#removeDisease').click(); await page.waitForTimeout(300);
  let d = (await data(page))[0];
  const open = await page.evaluate(() => $('#cancerList').dialog('isOpen'));
  expect(!d.Disease2 && !d.Age2 && d.Disease1 === 'cancer_sein' && String(d.Age1) === '40' && !open, JSON.stringify([d.Disease1, d.Age1, d.Disease2, d.Age2, open]));
  await page.keyboard.press('Control+Z'); await page.waitForTimeout(300);
  d = (await data(page))[0];
  expect(d.Disease2 === 'cancer_colon' && String(d.Age2) === '50', 'after undo: ' + JSON.stringify([d.Disease2, d.Age2]));
});

test('10b. disease list: no "Supprimer la maladie" on an empty disease cell; a sign removed in HPO mode', 'eng', async (page) => {
  await template(page, 'nuclear');
  await g.click(page, 0, await colOf(page, 'Disease3'));
  await page.locator('#cancerList').waitFor({ state: 'visible' });
  expect(await page.locator('#removeDisease').count() === 0, 'button shown on an empty cell');
  await g.closeCancerList(page);
  await setRows(page, { 1: { Disease1: 'Abnormality of the eye', Age1: '' } });
  await page.evaluate(() => { const c = document.getElementById('myCheckHPO'); if (!c.checked) c.click(); });
  await page.waitForTimeout(300);
  await g.click(page, 1, await colOf(page, 'Disease1'));
  // HPO mode: the phenotype window (js/phenotype-ui.js), where the sign is listed with its code
  await page.waitForSelector('#gtpSearchInput');
  await page.click('[data-gtp-action="tab"][data-val="exports"]');
  await page.click('[data-gtp-action="remove-hpo"][data-id="HP:0000478"]');
  await page.click('[data-gtp-action="save"]'); await page.waitForTimeout(300);
  expect(!(await data(page))[1].Disease1, 'HPO disease not removed');
});

// "Nom Prénom" of "Fiche détaillée" also fills the Name column,
// but only while the name is still the default one ("Consultant(e)", "Père", "Oncle pat2"...)
const infoSave = async (page, row, civil, name) => {
  await g.click(page, row, 0); await g.closeCancerList(page);
  await page.evaluate(() => $('#supp_edit_info').click()); await page.waitForTimeout(400);
  await page.evaluate(([c, n]) => { const w = c.split(' '); if (c) { $('#civil_last').val(w[0]).trigger('change'); $('#civil_first').val(w[1]).trigger('change'); } if (n != null) $('#form_id_name').val(n); }, [civil, name]);
  await page.locator('.ui-dialog:visible .ui-dialog-buttonpane button', { hasText: 'Sauvegarder' }).click(); await page.waitForTimeout(500);
};

test('11. Informations: "Nom Prénom" filled, default name "Consultant(e)": the name becomes "DUPONT Marie"', 'fr', async (page) => {
  await template(page, 'nuclear');
  await infoSave(page, 0, 'DUPONT Marie');
  const d = (await data(page))[0];
  await page.evaluate(() => tableTreeSync.toTree()); await page.waitForTimeout(500);
  const drawn = await page.evaluate(() => $('#pedigree').text());
  expect(d.Name === 'DUPONT Marie' && d.civil_name === 'DUPONT Marie' && d.proband, JSON.stringify([d.Name, d.civil_name, d.proband]));
  expect((drawn.match(/DUPONT Marie/g) || []).length === 1, 'on the drawing: ' + (drawn.match(/DUPONT Marie/g) || []).length + ' times');
});

test('11b. same with a numbered default name ("Oncle pat2") and the Id. of a person drawn without a name', 'fr', async (page) => {
  await template(page, 'nuclear');
  await setRows(page, { 1: { Name: 'Oncle pat2' }, 2: { Name: String((await data(page))[2].IndivID) } });
  await infoSave(page, 1, 'Martin Paul');
  await infoSave(page, 2, 'Durand Anne');
  const d = await data(page);
  expect(d[1].Name === 'MARTIN Paul' && d[2].Name === 'DURAND Anne', JSON.stringify([d[1].Name, d[2].Name]));
});

test('11c. a name typed by the user is kept; an empty "Nom Prénom" changes nothing', 'fr', async (page) => {
  await template(page, 'nuclear');
  await infoSave(page, 0, 'DUPONT Marie', 'Véro');
  await infoSave(page, 1, '');
  const d = await data(page);
  expect(d[0].Name === 'Véro' && d[0].civil_name === 'DUPONT Marie' && d[1].Name === 'Père', JSON.stringify([d[0].Name, d[0].civil_name, d[1].Name]));
});

// summary text of a deceased relative: "Sa grand-mère paternelle est décédée à 49 ans",
// not "était (décédée à 49 ans)"; a death without an age is written too. A deceased relative
// with a disease: "décédé d'un lymphome", not "(décédé) suivi pour un lymphome"
// The same family with the cause of each death written (death_cause, as the free text keeps "décédé d'un lymphome"); without it,
// as in the letter ("a eu un lymphome. Il est décédé."), no cause is told (12f)
const letterRows = require('./fixtures/courrier-oncogenetique.json');
const courrier = letterRows.map(r => r.Deceased === '1' && r.Disease1 ? Object.assign({}, r, { death_cause: r.Disease1 }) : r);
const story = async (page, rows) => {
  await page.evaluate(r => hot.loadData(JSON.parse(JSON.stringify(r))), rows); await page.waitForTimeout(300);
  await page.evaluate(() => $('#loadStory').click()); await page.waitForTimeout(300);
  return page.evaluate(() => document.getElementById('story').innerHTML.replace(/<br>/g, '\n'));
};

test('12. text: deceased relatives ("est décédée à 49 ans d\'un cancer de l\'estomac", "Son père est décédé d\'un lymphome.", "un frère décédé d\'un…"), "d\'une tumeur"', 'fr', async (page) => {
  const s = await story(page, courrier);
  for (const want of ['Sa grand-mère paternelle est décédée à 49 ans d\'un cancer de l\'estomac.',
                      'Son père est décédé d\'un lymphome.',
                      'un frère décédé d\'un cancer de l\'estomac, un frère décédé d\'un cancer du pancréas',
                      'Sa mère a présenté un cancer du côlon et une tumeur cérébrale.'])
    expect(s.includes(want), 'missing: ' + want + '\n' + s);
  expect(!/était \(|\(\s*\)|undefined|\(décédée?\) suivie?|était suivie? pour/.test(s), s);
});

test('12b. text: deceased relative with a year of birth or a "Nom Prénom"; living relatives unchanged', 'fr', async (page) => {
  const rows = JSON.parse(JSON.stringify(courrier));
  Object.assign(rows[4], { Deceased: '1', Yob: '1930', Age: '80' });
  Object.assign(rows[1], { civil_name: 'DUPONT Jean' });
  Object.assign(rows[2], { Yob: '1935', Age: '91' });
  Object.assign(rows[6], { Yob: '1950', Age: '50', Age1: '48' });
  rows[3].Deceased = '1'; rows[3].death_cause = rows[3].Disease1;
  const s = await story(page, rows);
  for (const want of ['Son grand-père paternel, né en 1930, est décédé à 80 ans.',
                      'Son père, Monsieur DUPONT Jean, est décédé d\'un lymphome.',
                      'un frère né en 1950, décédé à 50 ans d\'un cancer de l\'estomac diagnostiqué à 48 ans',
                      'un frère décédé d\'un cancer du côlon diagnostiqué à 45 ans',
                      'Sa mère est née en 1935 (91 ans). Elle a présenté un cancer du côlon'])
    expect(s.includes(want), 'missing: ' + want + '\n' + s);
  expect(!/grand-(père|mère)[^\n]*pas de pathologie/.test(s), s);
});

test('12d. text: a great-grandfather with a cancer is told; the grandparents without a cancer are not', 'fr', async (page) => {
  const P = (id, name, sex, f, m, more) => Object.assign({ FamID: '1', Name: name, IndivID: String(id), FathID: String(f), MothID: String(m), Sex: sex, Affected: '1', Deceased: '0', Age: '', Yob: '', Option: '' }, more);
  const s = await story(page, [P(1, 'Index', 'F', 2, 3, { proband: true }), P(2, 'Père', 'M', 4, 5), P(3, 'Mère', 'F', 6, 7), P(4, 'Grand-Père pat', 'M', 8, 9), P(5, 'Grand-Mère pat', 'F', 10, 11),
    P(6, 'Grand-Père mat', 'M', 12, 13), P(7, 'Grand-Mère mat', 'F', 14, 15), ...[8, 9, 10, 11, 12, 13].map(n => P(n, '', n % 2 ? 'F' : 'M', 0, 0)),
    P(14, '14', 'M', 0, 0, { Disease1: 'cancer_sein', Age1: '52', Disease2: 'cancer_sein2', Age2: '60' }), P(15, '', 'F', 0, 0)]);
  const told = s.split('\n').filter(l => /grand-/.test(l));
  expect(told.length === 1 && /^Son arrière-grand-père maternel \(père de sa grand-mère maternelle\) a présenté un cancer du sein à 52 ans et un cancer du sein controlatéral à 60 ans\.\s*$/.test(told[0]), s);
});

test('12e. text: "pathologie cancéreuse" in the mode Onco, "pathologie notable" in the mode HPO, changed with the boxes; a corrected text kept', 'fr', async (page) => {
  const text = () => page.evaluate(() => document.getElementById('story').textContent);
  const click = async (id) => { await page.evaluate(i => document.getElementById(i).click(), id); await page.waitForTimeout(1200); };
  await template(page, 'nuclear'); await page.waitForTimeout(400);
  const seen = [await text()];
  await click('myCheckHPO'); seen.push(await text());
  await click('myCheckOnco'); seen.push(await text());
  expect(/de pathologie cancéreuse/.test(seen[0]) && !/notable/.test(seen[0]) && seen[2] === seen[0], JSON.stringify(seen));
  expect((seen[1].match(/de pathologie notable/g) || []).length === 1 && !/cancéreuse/.test(seen[1]), seen[1]);
  await page.evaluate(() => { const e = document.getElementById('story'); e.innerHTML += ' NOTE PERSO'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await click('myCheckHPO');
  expect(/cancéreuse[^]*NOTE PERSO/.test(await text()), await text());
});

test('12c. same in English: "Her paternal grandmother died at the age of 49 of…", "Her father died of…"', 'eng', async (page) => {
  const s = await story(page, courrier);
  for (const want of ['Her paternal grandmother died at the age of 49 of ', 'Her father died of ', 'a brother who died of '])
    expect(s.includes(want), 'missing: ' + want + '\n' + s);
  expect(!/\(deceased\) (follow-up|with a history)| of an? [a-zé]+ diagnosed/.test(s), s);
});

test('12f. text: a disease of someone deceased is not said to be the cause of the death when nobody wrote it', 'fr', async (page) => {
  const s = await story(page, letterRows);
  for (const want of ['Son père est décédé. Il avait présenté un lymphome.', "Sa grand-mère paternelle est décédée à 49 ans. Elle avait présenté un cancer de l'estomac."])
    expect(s.includes(want), 'missing: ' + want + '\n' + s);
  expect(!/décédée?s?( à \d+ ans)? d['e]/.test(s), s);
});

// the same disease twice with two ages (two melanomas at 56 and 62): both kept on the
// drawing ("mélanome: 56, 62"), in the text and back in the table
const labels = (page) => page.evaluate(() => $('#pedigree .indi_details').map((i, e) => e.textContent).get().filter(x => x));
const draw = async (page, rows) => {
  if (rows) await page.evaluate(r => hot.loadData(JSON.parse(JSON.stringify(r))), rows);
  await page.evaluate(() => tableTreeSync.toTree()); await page.waitForTimeout(600);
};

test('13. same disease twice: "mélanome: 56, 62" on the drawing, "deux mélanomes diagnostiqués en 2016 et 2022, à 56 et 62 ans"', 'fr', async (page) => {
  await draw(page, courrier);
  const l = await labels(page);
  expect(l.includes('mélanome: 56, 62'), 'labels: ' + l.join(' | '));
  const s = await story(page, courrier);
  expect(s.includes("dans le cadre de deux mélanomes diagnostiqués en 2016 et 2022, à 56 et 62 ans et d'un carcinome basocellulaire de l'épaule."), s.split('\n')[0]);
});

test('13b. same disease twice: edited on the drawing then loaded back, two lines in the table; removed from the table, gone from the drawing', 'fr', async (page) => {
  await draw(page, courrier);
  // person editor of the index case: the ages are a text field, saved as they are
  const sym = await symbol(page, 'proband'); await page.mouse.dblclick(sym.x, sym.y);
  await page.locator('#node_properties').waitFor({ state: 'visible' });
  const field = await page.evaluate(() => { const f = document.getElementById('id_mélanome_diagnosis_age_0'); return [f.type, f.value]; });
  expect(field[0] === 'text' && field[1] === '56, 62', 'editor field: ' + field);
  await page.evaluate(() => { $('#id_age').val('65').change(); $('#node_properties').dialog('close'); }); await page.waitForTimeout(400);
  await page.evaluate(() => tableTreeSync.toTable()); await page.waitForTimeout(400);
  let d = (await data(page))[0];
  expect(d.Disease1 === 'mélanome' && String(d.Age1) === '56' && d.Disease2 === 'mélanome' && String(d.Age2) === '62' && /basocellulaire/.test(d.Disease3),
    JSON.stringify([d.Disease1, d.Age1, d.Disease2, d.Age2, d.Disease3]));
  expect(!Object.keys(d).some(k => /_diagnosis_age$/.test(k)), 'diagnosis keys kept in the table: ' + Object.keys(d).join(','));
  await page.evaluate(() => { hot.setDataAtRowProp(0, 'Disease2', '', 'test'); hot.setDataAtRowProp(0, 'Age2', '', 'test'); });
  await draw(page);
  const l = await labels(page);
  expect(l.includes('mélanome: 56') && !l.some(x => /62/.test(x)), 'labels: ' + l.join(' | '));
});

test('13e. a file saved by an earlier version (hidden copies of the diseases): each disease drawn once, a removed one not drawn; a fourth disease kept', 'fr', async (page) => {
  await template(page, 'nuclear');
  await setRows(page, { 0: { ...index, Disease1: 'cancer_colon', Age1: '50', cancer_colon_diagnosis_age: '50', cancer_sein_diagnosis_age: '40' },
                        1: { Disease1: 'cancer_colon', Disease2: 'mélanome', Disease3: 'cancer_rein', Age3: '70', cancer_prostate_diagnosis_age: '65' } });
  await draw(page);
  const l = await labels(page);
  expect(l.filter(x => /colon/.test(x)).sort().join('|') === 'ca. colon|ca. colon: 50' && !l.some(x => /sein/.test(x)) && l.includes('ca. prostate: 65'), 'labels: ' + l.join(' | '));
  await page.evaluate(() => tableTreeSync.toTable()); await page.waitForTimeout(400);
  const p = (await data(page))[1];
  expect(p.cancer_prostate_diagnosis_age === '65' && p.Disease3 === 'cancer_rein', 'father: ' + JSON.stringify(p));
});

test('13c. same cancer twice, one age unknown: "56, ?"; CanRisk gets the first age', 'fr', async (page) => {
  await template(page, 'nuclear');
  await setRows(page, { 0: { ...index, Disease1: 'cancer_ovaire', Age1: '44', Disease2: 'cancer_ovaire', Age2: '' } });
  await draw(page);
  const l = await labels(page);
  expect(l.some(x => /ovaire: 44, \?/.test(x)), 'labels: ' + l.join(' | '));
  const s = await story(page, await data(page));
  expect(s.includes("dans le cadre de deux cancers de l'ovaire diagnostiqués à 44 ans et à un âge inconnu."), s.split('\n')[0]);
  const dl = page.waitForEvent('download');
  await page.evaluate(() => $('#save_canrisk_fromHot').click());
  const text = require('fs').readFileSync(await (await dl).path(), 'utf8');
  const line = text.split('\n').find(x => x.split('\t')[2] === '1') || '';
  expect(line.includes('\t44\t') && !/44, /.test(text), 'CanRisk index line: ' + line);
});

test('13d. same in English: "two mélanomes diagnosed in 2016 and 2022, at the ages of 56 and 62"', 'eng', async (page) => {
  const s = await story(page, courrier);
  expect(s.includes('two mélanomes diagnosed in 2016 and 2022, at the ages of 56 and 62'), s.split('\n')[0]);
});

// the GeneTree file (Enregistrer) is named after the index case, like the CanRisk file
test('14. Enregistrer: GeneTree_data_<index case>_<date>.json; without a name GeneTree_data_<date>.json', 'fr', async (page) => {
  await template(page, 'nuclear');
  let dl = page.waitForEvent('download');
  await page.evaluate(() => $('#exportJson3').click());
  const plain = (await dl).suggestedFilename();
  await setRows(page, { 0: { civil_name: 'Lefèvre Hélène' } });
  dl = page.waitForEvent('download');
  await page.evaluate(() => $('#exportJson0').click());
  const named = (await dl).suggestedFilename();
  dl = page.waitForEvent('download');
  await page.evaluate(() => $('#exportDrawing').click());
  const ped = (await dl).suggestedFilename();
  expect(plain === 'GeneTree_data_2026-11-11.json' && named === 'GeneTree_data_Lefevre_Helene_2026-11-11.json' && ped === named, [plain, named, ped].join(', '));
});

// the clinical history follows the table without the "Régénérer le texte" button,
// but a text typed by the user is kept until the button is clicked
const storyText = (page) => page.evaluate(() => document.getElementById('story').innerText);
test('15. text: built at load and after each change of the table; a typed text kept until "Régénérer le texte"', 'fr', async (page) => {
  const atLoad = await storyText(page);
  await template(page, 'nuclear'); await page.waitForTimeout(400);
  await setRows(page, { 1: { Disease1: 'lymphome' } }); await page.waitForTimeout(400);
  const afterEdit = await storyText(page);
  await page.evaluate(() => { const e = document.getElementById('story'); e.innerHTML += ' NOTE PERSO'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await setRows(page, { 2: { Disease1: 'cancer_sein', Age1: '50' } }); await page.waitForTimeout(400);
  const kept = await storyText(page);
  await page.evaluate(() => $('#loadStory').click()); await page.waitForTimeout(100);
  const rebuilt = await storyText(page);
  expect(/consultation de génétique/.test(atLoad) && /Son père a présenté un lymphome/.test(afterEdit)
    && /NOTE PERSO/.test(kept) && !/cancer du sein/.test(kept)
    && !/NOTE PERSO/.test(rebuilt) && /Sa mère a présenté un cancer du sein/.test(rebuilt),
    JSON.stringify({ atLoad: atLoad.slice(0, 60), afterEdit, kept, rebuilt }));
});

// the Name cells of the index case's father (blue) and mother (pink)
const nameClasses = (page) => page.evaluate(() => {
  const col = hot.getSettings().columns.findIndex(c => c.data === 'Name');
  return hot.getSourceData().map((r, i) => r.Name + ':' + ((hot.getCell(i, col).className.match(/gt-index-\w+/) || [''])[0])).filter(x => !/:$/.test(x));
});
test('16. table: Name of the index case\'s father in blue, mother in pink; they follow a change of parents', 'fr', async (page) => {
  await template(page, 'nuclear');
  const before = await nameClasses(page);
  const colours = await page.evaluate(() => {
    const col = hot.getSettings().columns.findIndex(c => c.data === 'Name');
    return [getComputedStyle(hot.getCell(1, col)).backgroundColor, getComputedStyle(hot.getCell(2, col)).backgroundColor];
  });
  await setRows(page, { 0: { FathID: '0', MothID: '0' } });
  const none = await nameClasses(page);
  await page.evaluate(() => { hot.undo(); hot.undo(); });   // one undo step per cell
  const back = await nameClasses(page);
  expect(JSON.stringify(before) === '["Père:gt-index-father","Mère:gt-index-mother"]' && colours[0] === 'rgb(214, 232, 250)' && colours[1] === 'rgb(251, 219, 231)'
    && none.length === 0 && JSON.stringify(back) === JSON.stringify(before), JSON.stringify({ before, colours, none, back }));
});

// zoom out with the mouse wheel on a large family: down to the whole family, not stopped at 0.8
const bigFamily = require('./fixtures/grande-famille.json');
test('17. zoom: Ctrl + the mouse wheel zooms out a large family until it is seen whole', 'fr', async (page) => {
  await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, bigFamily); await page.waitForTimeout(500);
  const svg = page.locator('#pedigree svg'); await svg.scrollIntoViewIfNeeded();
  const box = await svg.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.down('Control');
  for (let i = 0; i < 40; i++) { await page.mouse.wheel(0, 400); await page.waitForTimeout(10); }
  await page.keyboard.up('Control');
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const s = document.querySelector('#pedigree svg').getBoundingClientRect(), d = document.querySelector('#pedigree .diagram').getBoundingClientRect();
    return { k: +(($('#pedigree .diagram').attr('transform') || '').match(/scale\(([\d.]+)\)/) || [0, 1])[1], dw: d.width, sw: s.width };
  });
  expect(r.k < 0.8 && r.dw < r.sw, JSON.stringify(r));
});

// the wheel alone over the drawing scrolls the page (no zoom) and tells how to zoom
test('17b. wheel: over the drawing, the wheel alone scrolls the page without zooming, with the hint Ctrl + molette', 'fr', async (page) => {
  await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, bigFamily); await page.waitForTimeout(500);
  const svg = page.locator('#pedigree svg'); await svg.scrollIntoViewIfNeeded();
  const box = await svg.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const before = await page.evaluate(() => ({ t: $('#pedigree .diagram').attr('transform'), y: window.scrollY }));
  await page.mouse.wheel(0, 200); await page.waitForTimeout(300);
  const after = await page.evaluate(() => ({ t: $('#pedigree .diagram').attr('transform'), y: window.scrollY,
    hint: $('#pedigrees .gt-wheel-hint.gt-show').text() }));
  expect(after.t === before.t, 'the wheel zoomed: ' + before.t + ' -> ' + after.t);
  expect(after.y > before.y, 'the page did not scroll: ' + JSON.stringify([before, after]));
  expect(after.hint === 'Ctrl + molette pour zoomer', 'hint: ' + after.hint);
});

// print: one A4 page in landscape, the family filling it, without the editing buttons
test('18. print: A4 landscape, the family cropped and enlarged to the page, name and date above, no editing buttons', 'fr', async (page) => {
  await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, courrier); await page.waitForTimeout(500);
  await page.evaluate(() => { const real = window.open; window.open = function () { const w = real.apply(this, arguments); w.print = function () {}; w.close = function () {}; return w; }; });
  const [pop] = await Promise.all([page.waitForEvent('popup'), page.evaluate(() => $('#print').click())]);
  await pop.waitForTimeout(500);
  const r = await pop.evaluate(() => {
    const svg = document.querySelector('svg.print-pedigree'), box = svg.getBoundingClientRect(), d = svg.querySelector('.diagram').getBoundingClientRect();
    return { css: [...document.querySelectorAll('style')].map(s => s.textContent).join(' '), header: (document.querySelector('.print-header') || {}).textContent,
      viewBox: svg.getAttribute('viewBox'), widgets: svg.querySelectorAll('.addchild, .popup_selection, .delete, .settings').length,
      fillW: d.width / box.width, fillH: d.height / box.height };
  });
  expect(/size:\s*A4 landscape/.test(r.css) && r.header === 'DUPONT Marie — 11/11/2026' && r.viewBox && r.widgets === 0 && Math.max(r.fillW, r.fillH) > 0.85,
    JSON.stringify(Object.assign(r, { css: r.css.slice(0, 80) })));
});

// Format A4: compact drawing spaced to fill an A4 page in landscape, labels, text size on paper
const defaultNames = require('./fixtures/famille-noms-par-defaut.json');   // 57 people, names given by GeneTree ("Fils2-Tante pat9"...)
// the A4 spacing is measured behind a loading box: wait until it is done
const a4Idle = (page) => page.waitForFunction(() => !window.a4Busy, null, { timeout: 30000 }).then(() => page.waitForTimeout(100));
const a4Info = async (page) => (await a4Idle(page), page).evaluate(() => ({ text: $('#a4_info').text(), pt: +$('#a4_info').attr('data-pt'), small: $('#a4_info').hasClass('a4-small'),
  active: $('#a4_toggle').prop('checked'), steps: gtHistory.size(opts) }));
const printed = async (page) => {
  await a4Idle(page);
  await page.evaluate(() => { const real = window.open; window.open = function () { const w = real.apply(this, arguments); w.print = function () {}; w.close = function () {}; return w; }; });
  const [pop] = await Promise.all([page.waitForEvent('popup'), page.evaluate(() => $('#print').click())]);
  await pop.setViewportSize({ width: 1123, height: 794 }); await pop.waitForTimeout(500);
  const seen = await pop.evaluate(() => {
    const svg = document.querySelector('svg.print-pedigree'), t = [...svg.querySelectorAll('text.ped_label')].filter(e => e.textContent.trim());
    const r = t.map(e => e.getBoundingClientRect()); let overlaps = 0;
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++)
      if (r[i].left < r[j].right - 1 && r[j].left < r[i].right - 1 && r[i].top < r[j].bottom - 1 && r[j].top < r[i].bottom - 1) overlaps++;
    return { names: [...svg.querySelectorAll('text.ped_name')].map(e => e.textContent).filter(Boolean), overlaps };
  });
  await pop.close();                        // a second print opens a new window
  return seen;
};
const loadDefaultNames = async (page) => { await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, defaultNames); await page.waitForTimeout(500); };

test('19. Format A4, in the menu Affichage: the text on paper 7 pt or more, no label overlapping, off again (no size announced: the usual drawing is not the one printed), kept after reloading; printed the same without it', 'fr', async (page) => {
  await loadDefaultNames(page);
  await page.evaluate(() => $('#a4_name_mode').val('name').trigger('change')); await page.waitForTimeout(400);   // names (the default)
  const before = await a4Info(page), usual = await printed(page);
  expect(await page.evaluate(() => !$('#pedigreeButtons #a4_toggle').length && $('#viewPanel #a4_toggle').length === 1 && $('#viewA4').text() === "Format A4 (aperçu de l'impression)"), 'in the menu Affichage, not among the buttons');
  await page.evaluate(() => $('#a4_toggle').click()); await page.waitForTimeout(500);
  const on = await a4Info(page), print = await printed(page);
  await page.evaluate(() => $('#a4_toggle').click()); await page.waitForTimeout(500);
  const off = await a4Info(page);
  expect(!before.active && before.text === '' && !before.small, 'before: ' + JSON.stringify(before));
  expect(usual.overlaps === 0 && JSON.stringify(usual.names) === JSON.stringify(print.names), 'printed the same with and without the preview: ' + JSON.stringify([usual, print]).slice(0, 300));
  expect(on.active && on.pt >= 7 && !on.small && on.text === 'Texte sur A4 : ' + on.pt.toFixed(1).replace('.', ',') + ' pt', 'A4: ' + JSON.stringify(on));
  expect(on.steps === before.steps && off.steps === before.steps, 'no Undo step: ' + JSON.stringify([before.steps, on.steps, off.steps]));
  expect(print.overlaps === 0 && print.names.some(n => n.startsWith('Grand-')), 'print: ' + JSON.stringify(print).slice(0, 300));
  expect(!off.active && off.text === '', 'off: ' + JSON.stringify(off));
  await page.evaluate(() => $('#a4_toggle').click()); await page.waitForTimeout(300);
  await page.evaluate(() => sessionStorage.setItem('__keep', '1')); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
  await loadDefaultNames(page);
  const again = await a4Info(page);
  expect(again.active && again.pt >= 7, 'after reloading: ' + JSON.stringify(again));
});

test('20. labels: numbers II-3 on the drawing and the print (generations in roman numerals), or none', 'fr', async (page) => {
  await loadDefaultNames(page);
  await page.evaluate(() => { $('#a4_toggle').click(); }); await page.waitForTimeout(300);
  await page.evaluate(() => { $('#a4_name_mode').val('number').trigger('change'); }); await page.waitForTimeout(500);
  const info = await a4Info(page), print = await printed(page);
  const numbers = print.names.join(' ');
  expect(print.names.length === defaultNames.length && print.names.every(n => /^(I|II|III|IV|V)-\d+$/.test(n)) && /\bI-1\b/.test(numbers) && /\bV-6\b/.test(numbers)
    && print.overlaps === 0, 'numbers: ' + print.names.length + ' ' + numbers.slice(0, 160) + ' ' + print.overlaps);
  expect(info.pt >= 8.5, 'text on paper with numbers: ' + JSON.stringify(info));
  const proband = await page.evaluate(() => $('#pedigree text.ped_name').filter(function () { return /^IV-/.test($(this).text()); }).length);
  expect(proband === 24, 'generation IV: ' + proband);
  await page.evaluate(() => { $('#a4_name_mode').val('none').trigger('change'); }); await page.waitForTimeout(400); await a4Idle(page);
  const none = await page.evaluate(() => $('#pedigree text.ped_name').filter(function () { return $(this).text().trim() !== ''; }).length);
  expect(none === 0, 'no label: ' + none);
});

test('21. hide default names: "Fils2-Tante pat9", "Fille-Frère3", "Oncle pat2" hidden, a typed name kept', 'fr', async (page) => {
  const fam = JSON.parse(JSON.stringify(defaultNames)); fam.find(r => r.IndivID === '45').Name = 'Jeanne Martin';
  await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, fam); await page.waitForTimeout(500);
  const unit = await page.evaluate(() => ['Fils2-Tante pat9', 'Fille-Frère3', 'Fils-Oncle mat10', 'Fils3-Marie', 'Oncle pat2', 'Jean-Pierre', 'Fillette-Paul', 'Jeanne Martin']
    .map(n => n + ':' + isDefaultName(n)).join('|'));
  expect(unit === 'Fils2-Tante pat9:true|Fille-Frère3:true|Fils-Oncle mat10:true|Fils3-Marie:true|Oncle pat2:true|Jean-Pierre:false|Fillette-Paul:false|Jeanne Martin:false', unit);
  await page.evaluate(() => { $('#a4_hide_default_box').prop('checked', true).trigger('change'); }); await page.waitForTimeout(500); await a4Idle(page);
  const shown = await page.evaluate(() => [...document.querySelectorAll('#pedigree text.ped_label')].map(e => e.textContent.trim()).filter(Boolean));
  expect(JSON.stringify(shown) === '["Jeanne Martin"]', 'shown: ' + JSON.stringify(shown));
});

test('21b. default names hidden by default, also for choices saved before version 3; shown once unticked, the choice kept after reloading', 'fr', async (page) => {
  const fam = JSON.parse(JSON.stringify(defaultNames)); fam.find(r => r.IndivID === '45').Name = 'Jeanne Martin';
  const open = async (saved) => {
    await page.evaluate(s => { sessionStorage.setItem('__keep', '1'); sessionStorage.setItem('__a4_default', '1');
      if (s === null) localStorage.removeItem('genetree_a4'); else if (s) localStorage.setItem('genetree_a4', JSON.stringify(s)); }, saved);
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
    await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, fam); await page.waitForTimeout(500);
    return state();
  };
  const state = () => page.evaluate(() => ({ ticked: $('#a4_hide_default_box').prop('checked'),
    names: [...document.querySelectorAll('#pedigree text.ped_name')].map(e => e.textContent.trim()).filter(Boolean) }));
  const hidden = s => s.ticked && JSON.stringify(s.names) === '["Jeanne Martin"]';
  let s = await open(null);
  expect(hidden(s), 'first visit: ' + JSON.stringify(s));
  s = await open({ version: 2, a4: false, name_mode: 'name', hide_default_names: false, print_legend: false, show_comments: true });
  expect(hidden(s), 'the former default, saved with another choice: ' + JSON.stringify(s));
  await page.evaluate(() => $('#a4_hide_default_box').prop('checked', false).trigger('change')); await page.waitForTimeout(500);
  s = await state();
  expect(!s.ticked && s.names.includes('Père') && s.names.includes('Tante pat2'), 'unticked: ' + JSON.stringify(s).slice(0, 200));
  s = await open();
  expect(!s.ticked && s.names.includes('Père') && s.names.includes('Tante pat2'), 'unticked, after reloading: ' + JSON.stringify(s).slice(0, 200));
});

test('22. Format A4: a family too wide for the page is flagged under 7 pt; a small family stays readable', 'fr', async (page) => {
  await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, bigFamily); await page.waitForTimeout(500);
  await page.evaluate(() => $('#a4_toggle').click()); await page.waitForTimeout(500);
  const big = await a4Info(page);
  expect(big.small && /moins de 7 pt/.test(big.text), 'large family: ' + JSON.stringify(big));
  await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, courrier); await page.waitForTimeout(800);
  const small = await a4Info(page), print = await printed(page);
  expect(!small.small && small.pt >= 8.5 && print.overlaps === 0, 'letter: ' + JSON.stringify(small) + ' ' + print.overlaps);
});

test('23. print legend: with numbers, the names of the people with a disease or a comment only at the foot of the page; the comments stay on the drawing, in the legend once hidden', 'fr', async (page) => {
  const fam = JSON.parse(JSON.stringify(defaultNames));
  fam.find(r => r.IndivID === '1').comment = 'BRCA2 c.68_69del';
  Object.assign(fam.find(r => r.IndivID === '45'), { Name: 'Jeanne Martin', comment: 'cancer du sein bilatéral' });
  await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, fam); await page.waitForTimeout(500);
  const comments = () => page.evaluate(() => [...document.querySelectorAll('#pedigree text.indi_details')].map(e => e.textContent).filter(t => /BRCA2|bilatéral/.test(t)).length);
  expect(await comments() === 2, 'comments on the drawing without legend');
  await page.evaluate(() => $('#a4_toggle').click()); await page.waitForTimeout(300);
  await page.evaluate(() => $('#a4_name_mode').val('number').trigger('change')); await page.waitForTimeout(500); await a4Idle(page);
  const box = await page.evaluate(() => $('#a4_legend_box').prop('checked'));
  const named = await page.evaluate(() => ptree.legends.pedigree.filter(e => e.comment).length);
  const listed = await page.evaluate(() => ptree.legends.pedigree.map(e => e.name).sort());
  expect(JSON.stringify(listed) === '["Index","Jeanne Martin"]', 'comments shown: only the two people with one in the legend: ' + JSON.stringify(listed));
  expect(box && await comments() === 2 && named === 0, 'numbers: legend ticked, the comments still on the drawing, not in the legend: ' + JSON.stringify([box, named]));
  // comments hidden with the button: off the drawing, at the foot of the printed page
  await page.evaluate(() => $('#comments_toggle').click()); await page.waitForTimeout(300); await a4Idle(page);
  expect(await comments() === 0, 'hidden: comments off the drawing');
  await page.evaluate(() => { const real = window.open; window.open = function () { const w = real.apply(this, arguments); w.print = function () {}; w.close = function () {}; return w; }; });
  const [pop] = await Promise.all([page.waitForEvent('popup'), page.evaluate(() => $('#print').click())]);
  await pop.setViewportSize({ width: 1123, height: 794 }); await pop.waitForTimeout(500);
  const r = await pop.evaluate(() => ({ items: [...document.querySelectorAll('.print-legend-item')].map(e => e.textContent),
    svgH: document.querySelector('svg.print-pedigree').getBoundingClientRect().height, legendBottom: document.querySelector('.print-legend').getBoundingClientRect().bottom }));
  const index = r.items.find(i => /BRCA2/.test(i)), aunt = r.items.find(i => /Jeanne/.test(i));
  expect(r.items.length === 2 && /^IV-10 Index — BRCA2 c\.68_69del$/.test(index) && /^III-\d+ Jeanne Martin — cancer du sein bilatéral$/.test(aunt)
    && r.legendBottom < 794, 'legend: ' + JSON.stringify({ n: r.items.length, index, aunt, first: r.items[0], bottom: r.legendBottom }));
  await pop.close();
  // default names hidden: only the names typed and the comments
  await page.evaluate(() => $('#a4_hide_default_box').prop('checked', true).trigger('change')); await page.waitForTimeout(500); await a4Idle(page);
  const short = await page.evaluate(() => ptree.legends.pedigree.map(e => e.key + ' ' + e.name + (e.comment ? ' — ' + e.comment : '')));
  expect(short.length === 2 && /^III-\d+ Jeanne Martin — cancer du sein bilatéral$/.test(short[0]) && short[1] === 'IV-10  — BRCA2 c.68_69del', 'hidden default names: ' + JSON.stringify(short));
  await page.evaluate(() => $('#comments_toggle').click()); await page.waitForTimeout(500); await a4Idle(page);
  expect(await comments() === 2, 'shown again: the comments back on the drawing');
});

test('23b. Commentaires button: comments shown by default, hidden then shown again on the screen drawing, the choice kept after reloading; numbers chosen once no longer hide them', 'fr', async (page) => {
  const fam = JSON.parse(JSON.stringify(defaultNames));
  fam.find(r => r.IndivID === '1').comment = 'BRCA2 c.68_69del';
  const load = async () => { await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, fam); await page.waitForTimeout(500); };
  const shown = () => page.evaluate(() => [...document.querySelectorAll('#pedigree text.indi_details')].filter(e => /BRCA2/.test(e.textContent)).length);
  const state = () => page.evaluate(() => ({ text: $('#comments_toggle').text().trim(), pressed: $('#comments_toggle').attr('aria-pressed'), active: $('#comments_toggle').hasClass('active') }));
  await load();
  let s = await state();
  expect(await shown() === 1 && s.text === 'Commentaires' && s.pressed === 'true' && s.active, 'shown by default: ' + JSON.stringify(s));
  // a choice of numbers and legend saved by an earlier version: the comments stay on the screen drawing
  await page.evaluate(() => localStorage.setItem('genetree_a4', JSON.stringify({ a4: false, name_mode: 'number', hide_default_names: false, print_legend: true })));   // no version: the default of that time
  await page.evaluate(() => sessionStorage.setItem('__keep', '1'));
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200); await load();
  expect(await shown() === 1, 'numbers and legend saved before: comments still drawn');
  await page.evaluate(() => $('#comments_toggle').click()); await page.waitForTimeout(500);
  s = await state();
  expect(await shown() === 0 && s.pressed === 'false' && !s.active, 'hidden: ' + JSON.stringify(s));
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200); await load();
  expect(await shown() === 0 && (await state()).pressed === 'false', 'hidden after reloading');
  await page.evaluate(() => $('#comments_toggle').click()); await page.waitForTimeout(500);
  expect(await shown() === 1 && (await state()).pressed === 'true', 'shown again');
});

test('24. Format A4: a loading box while measuring; the family edited with A4 on drawn at once, then measured again; the legend ticked with the numbers', 'fr', async (page) => {
  await loadDefaultNames(page);
  await page.evaluate(() => $('#a4_name_mode').val('name').trigger('change')); await page.waitForTimeout(400);   // names, to see the new person by name
  const shown = await page.evaluate(() => new Promise(done => {
    $('#a4_toggle').click();
    requestAnimationFrame(() => done({ box: $('#a4_loading').is(':visible'), text: $('#a4_loading').text().trim(), busy: window.a4Busy }));
  }));
  expect(shown.box && shown.text === 'Mise en page A4…' && shown.busy === 1, 'loading box: ' + JSON.stringify(shown));
  const on = await a4Info(page);
  expect(on.active && on.pt >= 7 && !(await page.evaluate(() => $('#a4_loading').is(':visible'))), 'measured, box hidden: ' + JSON.stringify(on));
  // an edit with A4 on: the new person is drawn at once, then the spacing measured again
  const edit = await page.evaluate(() => {
    const t0 = performance.now(), d = gtHistory.current(opts);
    d.push({ famid: d[0].famid, name: 'nouveau', display_name: 'Cousin ajouté', sex: 'M', mother: '12', father: '37' });
    opts.dataset = d; ptree.rebuild(opts);
    return { ms: performance.now() - t0, drawn: $('#pedigree text.ped_name').filter(function () { return $(this).text().indexOf('ajouté') >= 0; }).length > 0,
      box: $('#a4_loading').is(':visible') || window.a4Busy > 0, compact: !!opts.compact };
  });
  await a4Idle(page);
  const after = await page.evaluate(() => ({ drawn: $('#pedigree text.ped_name').filter(function () { return $(this).text().indexOf('ajouté') >= 0; }).length > 0,
    box: $('#a4_loading').is(':visible'), sig: opts._a4_sig.indexOf('Cousin ajouté') >= 0 }));
  expect(edit.drawn && edit.box && edit.compact && edit.ms < 1000 && after.drawn && !after.box && after.sig, 'edit: ' + JSON.stringify([edit, after]));
  // numbers: legend ticked; a choice of numbers made since names are the default is kept, numbers saved before are not
  await page.evaluate(() => $('#a4_name_mode').val('number').trigger('change')); await a4Idle(page);
  expect(await page.evaluate(() => $('#a4_legend_box').prop('checked')), 'legend ticked with the numbers');
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
  expect(await page.evaluate(() => opts.name_mode === 'number' && $('#a4_legend_box').prop('checked') && opts.print_legend === true), 'numbers chosen: kept after reloading');
  await page.evaluate(() => localStorage.setItem('genetree_a4', JSON.stringify({ a4: false, name_mode: 'number', hide_default_names: true, print_legend: true })));
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
  expect(await page.evaluate(() => opts.name_mode === 'name' && $('#a4_name_mode').val() === 'name' && !opts.print_legend && opts.hide_default_names), 'numbers saved by the earlier version: names again, the rest kept');
});

test('25. a file dropped anywhere on the page is loaded (GeneTree JSON, CanRisk); a drag of no file shows nothing', 'fr', async (page) => {
  const drop = (text, name, where) => page.evaluate(([text, name, where]) => {
    const dt = new DataTransfer(); dt.items.add(new File([text], name, { type: 'text/plain' }));
    document.querySelector(where).dispatchEvent(new DragEvent('dragenter', { dataTransfer: dt, bubbles: true, cancelable: true }));
    const ov = document.getElementById('page-drop-overlay'), shown = getComputedStyle(ov).display, label = ov.innerText.trim();
    ov.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    return { shown, label, hidden: getComputedStyle(ov).display };
  }, [text, name, where]);
  // GeneTree JSON dropped on the drawing
  const json = fs.readFileSync(path.join(__dirname, 'fixtures', 'grande-famille.json'), 'utf8');
  const r1 = await drop(json, 'famille.json', '#pedigree');
  await page.waitForTimeout(800);
  expect(r1.shown === 'flex' && r1.label === 'Déposer le fichier !' && r1.hidden === 'none', 'overlay: ' + JSON.stringify(r1));
  expect(await page.evaluate(() => hot.countRows()) === 77, 'JSON dropped on the drawing: 77 rows');
  // a CanRisk file saved by the tool, dropped back on the page
  await template(page, 'nuclear');
  await setRows(page, { 0: { ...index, civil_name: 'Martin Paul' } });
  const n = await page.evaluate(() => hot.countRows());
  const dl = page.waitForEvent('download');
  await page.evaluate(() => $('#save_canrisk_fromHot').click());
  const canrisk = fs.readFileSync(await (await dl).path(), 'utf8');
  await page.evaluate(() => hot.loadData(JSON.parse(myDataExtended1Safe)));
  expect(await page.evaluate(() => hot.countRows()) !== n, 'another family loaded before the drop');
  await drop(canrisk, 'canrisk.txt', 'body');
  await page.waitForTimeout(800);
  const back = await page.evaluate(() => ({ rows: hot.countRows(), name: hot.getSourceData()[0].civil_name }));
  expect(back.rows === n, 'CanRisk dropped on the page: ' + JSON.stringify(back) + ' expected ' + n + ' rows');
  // a drag that carries no file (text, a table row) shows no overlay
  const none = await page.evaluate(() => {
    const dt = new DataTransfer(); dt.setData('text/plain', 'x');
    window.dispatchEvent(new DragEvent('dragenter', { dataTransfer: dt, bubbles: true, cancelable: true }));
    return getComputedStyle(document.getElementById('page-drop-overlay')).display;
  });
  expect(none === 'none', 'no overlay for a drag of text: ' + none);
});

for (const [lg, none] of [['fr', 'Son père'], ['eng', 'father']]) {
  test('26' + (lg === 'eng' ? 'b' : '') + '. GEDCOM (' + lg + '): person 1 is the index case, the clinical history written without the parents it has not', lg, async (page) => {
    await page.setInputFiles('#submitLoad', path.join(__dirname, '..', '..', 'data', 'LincolnFamily.ged'));
    await page.waitForTimeout(1200);
    const r = await page.evaluate(() => ({ rows: hot.countRows(), first: hot.getSourceData()[0], story: document.getElementById('story').innerText }));
    expect(r.rows === 20 && r.first.IndivID === '1' && r.first.proband === true, 'index case: ' + JSON.stringify(r.first));
    expect(/1723/.test(r.story) && /1745/.test(r.story) && r.story.indexOf(none) < 0, 'story: ' + r.story);
  });
}

// "SansEnfant" (Option): a couple with no children, Bennett's barred line; not a person
const noChildren = require('./fixtures/layout/21-sans-enfant.json');   // 29 rows, 5 couples with no children
const bars = (page) => page.evaluate(() => ({
  bars: $('#pedigree .diagram > path').filter(function () { const d = this.__data__; return d && d.target && d.target.data.no_children; })
    .map(function () { return this.getAttribute('d'); }).get(),
  empty: $('#pedigree .diagram > g').filter(function () { const d = this.__data__; return d && d.data && d.data.no_children; })
    .map(function () { return this.childNodes.length; }).get(),
  people: $('#pedigree .diagram > g').filter(function () { const d = this.__data__; return d && d.data && !d.data.hidden && !d.data.no_children; }).length
}));
test('27. SansEnfant: a bar under each couple and no symbol; left out of the story and of CanRisk; kept in the table', 'fr', async (page, alerts) => {
  await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, noChildren); await page.waitForTimeout(800);
  const d = await bars(page);
  expect(d.bars.length === 5 && d.bars.every(x => (x.match(/M/g) || []).length === 2) && d.empty.length === 5 && d.empty.every(n => n === 0) && d.people === 24,
    'drawing: ' + JSON.stringify(d));
  expect(!alerts.length, 'alerts: ' + alerts.join(' | '));
  // the story is the one of the family without these rows and without the partners tied only by them
  await page.evaluate(() => $('#loadStory').click());
  const story = await page.evaluate(() => document.getElementById('story').innerText);
  const plain = await page.evaluate(() => { const o = withoutNoChildrenRows(hot.getSourceData()); return [o.length, buildStoryText(FormatToDrawing(JSON.parse(JSON.stringify(o))))]; });
  const plainText = await page.evaluate(h => { const e = document.createElement('div'); e.innerHTML = h; document.body.appendChild(e); const t = e.innerText; e.remove(); return t; }, plain[1]);
  expect(plain[0] === 19 && story === plainText && !/sans enfant/i.test(story), 'story: ' + story.slice(0, 200));
  // CanRisk: 19 people, none named "Sans enfant", no lone partner
  const dl = page.waitForEvent('download');
  await page.evaluate(() => $('#save_canrisk_fromHot').click());
  const canrisk = fs.readFileSync(await (await dl).path(), 'utf8');
  const lines = canrisk.split(/\r?\n/).filter(l => l.trim() && !l.startsWith('##'));
  expect(lines.length === 19 && !/Sans enfant|2e épouse|1re compagne/.test(canrisk), 'CanRisk: ' + lines.length + ' people');
  // back from the drawing to the table: the 5 rows are still "SansEnfant"
  const back = await page.evaluate(() => FormatToTable(JSON.parse(JSON.stringify(gtHistory.current(opts)))).filter(r => r.Option === 'SansEnfant').map(r => r.Name));
  expect(back.length === 5 && back.every(n => n === 'Sans enfant'), 'table: ' + JSON.stringify(back));
});

test('27b. SansEnfant: the button adds a partner and the bar; a couple given a child drops the bar; SansEnfant with children is refused', 'fr', async (page, alerts) => {
  await template(page, 'nuclear');
  await page.evaluate(() => { hot.selectCell(0, 0); $('#add-partner-nochild').click(); }); await page.waitForTimeout(300);
  const rows = await data(page);
  const ph = rows.find(r => r.Option === 'SansEnfant'), idx = rows.find(r => r.proband);
  const partner = ph && rows.find(r => r.IndivID === (idx.Sex === 'F' ? ph.FathID : ph.MothID));
  expect(ph && ph.Name === 'Sans enfant' && ph.Sex === 'U' && partner && partner.Sex !== idx.Sex && String(partner.FathID) === '0'
    && (idx.Sex === 'F' ? ph.MothID : ph.FathID) === idx.IndivID, 'rows: ' + JSON.stringify(rows.slice(0, 4)));
  await page.evaluate(() => tableTreeSync.toTree()); await page.waitForTimeout(500);
  expect((await bars(page)).bars.length === 1, 'one bar drawn');
  // the couple has a child after all: the bar is no longer drawn
  await page.evaluate(([f, m]) => { hot.loadData(hot.getSourceData().concat([{ FamID: '1', Name: 'Fils', IndivID: '99', FathID: f, MothID: m, Sex: 'M', Affected: '1', Deceased: '0', Option: '' }])); tableTreeSync.toTree(); },
    [ph.FathID, ph.MothID]); await page.waitForTimeout(500);
  const after = await bars(page);
  expect(after.bars.length === 0 && after.empty.length === 0, 'no bar beside a child: ' + JSON.stringify(after));
  // "SansEnfant" on someone who has children: refused, the drawing kept
  await page.evaluate(() => { const r = hot.getSourceData(); const f = r.find(x => x.IndivID === r[0].FathID); f.Option = 'SansEnfant'; hot.loadData(r); tableTreeSync.toTree(); });
  await page.waitForTimeout(500);
  const msg = await page.evaluate(() => $('#syncProblem').is(':visible') ? $('#syncProblem').text() : '');
  expect(/« SansEnfant »/.test(msg) && /a des enfants/.test(msg) && !alerts.length, 'message: ' + JSON.stringify([msg, alerts]));
});

test('27c. SansEnfant in English: "no children" in the list, a French file still drawn with its bars', 'eng', async (page, alerts) => {
  expect(await page.evaluate(() => optionList().indexOf('no children') >= 0), 'option list');
  await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, noChildren); await page.waitForTimeout(800);
  expect((await bars(page)).bars.length === 5 && !alerts.length, 'bars in English');
});

// "Centrer l'arbre": every symbol inside the drawing area, also the person furthest left (x = 0 counted)
const visibleAfterCenter = (page) => page.evaluate(() => {
  const s = document.querySelector('#pedigree svg').getBoundingClientRect(), out = [];
  document.querySelectorAll('#pedigree .diagram > g').forEach(g => {
    const d = g.__data__;
    if (!d || !d.data || (d.data.hidden && !d.data.ghost_of)) return;
    const shape = g.querySelector(':scope > path');
    if (!shape) return;
    const b = shape.getBoundingClientRect();
    if (b.left < s.left - 0.5 || b.right > s.right + 0.5 || b.top < s.top - 0.5 || b.bottom > s.bottom + 0.5) out.push(d.data.display_name || d.data.name);
  });
  return out;
});
test('28. Centrer l\'arbre: the whole family visible, on the screen and in Format A4 (crossed families, the leftmost person at x = 0)', 'fr', async (page) => {
  const fam = require('./fixtures/layout/10-familles-croisees.json');
  await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, fam); await page.waitForTimeout(800);
  await page.evaluate(() => $('#center').click()); await page.waitForTimeout(1600);
  const screen = await visibleAfterCenter(page);
  await page.evaluate(() => $('#a4_toggle').click()); await page.waitForFunction(() => !window.a4Busy && opts.a4, null, { timeout: 30000 });
  await page.evaluate(() => $('#center').click()); await page.waitForTimeout(1600);
  const a4 = await visibleAfterCenter(page);
  await page.evaluate(() => $('#a4_toggle').click()); await page.waitForTimeout(500);
  expect(!screen.length && !a4.length, 'outside the drawing area: ' + JSON.stringify({ screen, a4 }));
});

// Format A4 with the layered layout: the father between his wife and his sisters (not his wife between
// them), the spacing chosen on the overlaps of one generation (a tall label over the next generation is
// for the vertical spacing), one line from the couple down to the bar of its children
test('29. Format A4: a family with a remarried grandfather stays compact (10 pt or more), no doubled line under a couple', 'fr', async (page) => {
  const fam = require('./fixtures/a4-demi-oncle.json');
  await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, fam); await page.waitForTimeout(600);
  const verticals = () => page.evaluate(() => {   // the verticals leaving each couple: one x per couple
    const by = {};
    d3.selectAll('#pedigree .diagram > path').each(function (d) {
      if (!d || !d.source || !d.target) return;
      const m = (this.getAttribute('d') || '').match(/^M([\d.-]+),([\d.-]+)/);
      if (m) (by[d.source.data.name] = by[d.source.data.name] || new Set()).add(Math.round(+m[1]));
    });
    return Object.values(by).filter(s => s.size > 1).length;
  });
  const doubled = await verticals();
  await page.evaluate(() => $('#a4_toggle').click()); await page.waitForFunction(() => !window.a4Busy && opts.a4, null, { timeout: 30000 });
  await page.waitForTimeout(300);
  const info = await page.evaluate(() => $('#a4_info').text());
  const pt = parseFloat((info.match(/([\d,]+) pt/) || [])[1].replace(',', '.'));
  const doubledA4 = await verticals();
  await page.evaluate(() => $('#a4_toggle').click()); await page.waitForTimeout(400);
  expect(pt >= 10 && !doubled && !doubledA4, JSON.stringify({ info, doubled, doubledA4 }));
});

// Print: names by default; with numbers and legend, the screen drawing keeps its names, the diseases in the legend
// (not under the symbols) with the key of their colours; a person drawn twice on one generation
test('30. print: numbers and legend once chosen, whatever the screen shows, the diseases in the legend with their colours, the frame on the family', 'fr', async (page) => {
  const fam = require('./fixtures/layout/20-monstre.json');
  await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, fam); await page.waitForTimeout(800);
  await page.evaluate(() => $('#a4_name_mode').val('number').trigger('change')); await page.waitForTimeout(500);
  const screen = await page.evaluate(() => ({ mode: opts.name_mode, legend: opts.print_legend, a4: !!opts.a4,
    names: [...document.querySelectorAll('#pedigree text.ped_name')].map(t => t.textContent).filter(t => /^Index$|^AGP$/.test(t)).length,
    diseases: [...document.querySelectorAll('#pedigree text.indi_details')].filter(t => /^ca\. /.test(t.textContent)).length }));
  await page.evaluate(() => { const real = window.open; window.open = function () { const w = real.apply(this, arguments); w.print = function () {}; w.close = function () {}; return w; }; });
  const [pop] = await Promise.all([page.waitForEvent('popup'), page.evaluate(() => $('#print').click())]);
  await pop.setViewportSize({ width: 1123, height: 794 }); await pop.waitForTimeout(500);
  const r = await pop.evaluate(() => {
    const svg = document.querySelector('svg.print-pedigree'), box = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
    const k = Math.min(box.width / vb.width, box.height / vb.height);
    return { numbers: [...svg.querySelectorAll('text.ped_name')].map(e => e.textContent).filter(Boolean),
      diseasesOnDrawing: [...svg.querySelectorAll('text')].filter(e => /^ca\. /.test(e.textContent)).length,
      items: [...document.querySelectorAll('.print-legend-item')].map(e => e.textContent.replace(/\u00a0/g, ' ')),
      keys: [...svg.querySelectorAll('.gt-legend-print text')].map(e => e.textContent),
      swatches: [...svg.querySelectorAll('.gt-legend-print .gt-legend-colour')].map(e => getComputedStyle(e).fill),
      fill: Math.max(vb.width * k / box.width, vb.height * k / box.height) };
  });
  await pop.close();
  const index = r.items.find(i => / Index /.test(i)), beau = r.items.find(i => /Beau-père/.test(i));
  expect(screen.mode === 'number' && screen.legend && !screen.a4 && screen.names === 2 && screen.diseases > 0, 'screen: names and diseases, print settings numbers + legend: ' + JSON.stringify(screen));
  expect(r.numbers.length >= 49 && r.numbers.every(n => /^[IVX]+-\d+$/.test(n)) && r.diseasesOnDrawing === 0, 'print drawing: numbers only, no disease label: ' + JSON.stringify([r.numbers.slice(0, 5), r.diseasesOnDrawing]));
  expect(/^IV-\d+ Index — ca\. sein à 40 ans, ca\. ovaire à 49 ans$/.test(index) && /^III-\d+ Beau-père — ca\. colon à 66 ans$/.test(beau), 'legend: ' + JSON.stringify([index, beau]));
  // no comment in this family: only the people with a disease are in the legend
  expect(r.items.length === fam.filter(p => p.Disease1).length && r.items.every(i => /ca\. /.test(i)), 'legend: only the people with a disease: ' + JSON.stringify(r.items));
  expect(JSON.stringify(r.keys) === '["Légende","Cancer du sein","Cancer de l\'ovaire","Cancer du côlon"]' && r.swatches.length === 3 && r.swatches.every(c => c && c !== 'none' && c !== 'rgb(0, 0, 0)'), 'key: ' + JSON.stringify([r.keys, r.swatches]));
  expect(r.fill > 0.98, 'the family fills the drawing box: ' + r.fill);
});

// The legend of the people and the legend of the diseases, printed with the names too
test('30b. print with the names: the legend ticked lists the people with a disease (a number for those without a name); the legend of the diseases in a free corner, near its place on the screen', 'fr', async (page) => {
  const fam = JSON.parse(JSON.stringify(require('./fixtures/layout/02-oncles-tantes-maries.json')));
  await page.evaluate(() => { const real = window.open; window.open = function () { const w = real.apply(this, arguments); w.print = function () {}; w.close = function () {}; return w; }; });
  const print = async () => {
    const [pop] = await Promise.all([page.waitForEvent('popup'), page.evaluate(() => $('#print').click())]);
    await pop.setViewportSize({ width: 1123, height: 794 }); await pop.waitForTimeout(400);
    const r = await pop.evaluate(() => {
      const svg = document.querySelector('svg.print-pedigree'), key = svg.querySelector('.gt-legend-print'), page = svg.getBoundingClientRect();
      const box = key && key.getBoundingClientRect();
      const over = !key ? 0 : [...svg.querySelectorAll('.diagram text, .diagram .pienode, .diagram path')].filter(e => {
        if (!e.getBBox().width || e.closest('defs')) return false;
        const m = e.getScreenCTM(), hit = (x, y) => x > box.left && x < box.right && y > box.top && y < box.bottom;
        if (e.tagName === 'text') { const b = e.getBoundingClientRect(); return e.textContent.trim() && b.left < box.right && b.right > box.left && b.top < box.bottom && b.bottom > box.top; }
        const d = e.closest('g.gt-node') && e.closest('g.gt-node').__data__; if (d) return false;
        const n = e.getTotalLength(); for (let i = 0; i <= 200; i++) { const p = e.getPointAtLength(n * i / 200).matrixTransform(m); if (hit(p.x, p.y)) return true; }
        return false; }).length;
      return { items: [...document.querySelectorAll('.print-legend-item')].map(e => e.textContent.replace(/\u00a0/g, ' ')),
        keys: key ? [...key.querySelectorAll('text')].map(e => e.textContent) : [],
        corner: key && (box.top - page.top < 2 ? 'top' : page.bottom - box.bottom < 2 ? 'bottom' : '?') + (box.left - page.left < 2 ? ' left' : page.right - box.right < 2 ? ' right' : ' ?'),
        over, diseases: [...svg.querySelectorAll('.diagram text')].filter(e => /^ca\. /.test(e.textContent)).length,
        numbers: [...svg.querySelectorAll('text.ped_name')].map(e => e.textContent).filter(t => /^[IVX]+-\d+$/.test(t)) };
    });
    await pop.close(); return r;
  };
  await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); $('#a4_hide_default_box').prop('checked', true).trigger('change'); }, fam); await page.waitForTimeout(600);
  let r = await print();
  const KEYS = '["Légende","Cancer du sein","Cancer de l\'ovaire","Cancer du poumon"]';
  expect(!r.items.length && !r.numbers.length && JSON.stringify(r.keys) === KEYS && r.corner === 'top left' && !r.over, 'not ticked: only the legend of the diseases: ' + JSON.stringify(r));
  await page.evaluate(() => $('#a4_legend_box').prop('checked', true).trigger('change')); await page.waitForTimeout(400);
  r = await print();
  expect(JSON.stringify(r.items) === JSON.stringify(['GP mat — ca. poumon à 64 ans', 'GM mat — ca. ovaire à 56 ans', 'Odile — ca. sein à 50 ans', 'Hélène — ca. ovaire à 60 ans', 'III-7 : ca. sein à 41 ans', 'III-10 : ca. sein à 44 ans']), 'ticked: ' + JSON.stringify(r.items));
  expect(JSON.stringify(r.numbers.sort()) === '["III-10","III-7"]' && r.diseases === 6 && JSON.stringify(r.keys) === KEYS && !r.over, 'the numbers of the legend on the drawing, the diseases still there: ' + JSON.stringify(r));
  const screen = await page.evaluate(() => [...document.querySelectorAll('#pedigree text.ped_name')].filter(e => /^[IVX]+-\d+$/.test(e.textContent)).length);
  expect(screen === 0, 'no number on the usual screen drawing: ' + screen);
  // the names all hidden: none in the legend
  await page.evaluate(() => { opts.hide_names = true; }); r = await print(); await page.evaluate(() => { opts.hide_names = false; });
  expect(r.items.length === 6 && r.items.every(i => /^[IVX]+-\d+ : /.test(i)), 'names hidden: ' + JSON.stringify(r.items));
  // moved to the right on the screen: printed on the right
  await page.evaluate(() => localStorage.setItem('genetree_legend_pos', JSON.stringify({ x: opts.width - 200, y: 12 })));
  r = await print();
  expect(r.corner === 'top right' && !r.over, 'on the right: ' + JSON.stringify([r.corner, r.over]));
  // both unticked: no legend
  await page.evaluate(() => { gtView.setDrawing({ show_legend: false }); $('#a4_legend_box').prop('checked', false).trigger('change'); }); await page.waitForTimeout(400);
  r = await print();
  expect(!r.keys.length && !r.items.length, 'unticked: ' + JSON.stringify(r));
});

// Framing after a load: a new family fitted and centred; the same family edited keeps the zoom of the user
test('31. a family loaded from a file is fitted and centred; an edit keeps the zoom chosen by the user', 'fr', async (page) => {
  const view = () => page.evaluate(() => {
    const s = document.querySelector('#pedigree svg').getBoundingClientRect(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, out = 0;
    document.querySelectorAll('#pedigree .diagram > g').forEach(g => { const d = g.__data__; if (!d || !d.data || (d.data.hidden && !d.data.ghost_of)) return;
      const p = g.querySelector(':scope > path'); if (!p) return; const r = p.getBoundingClientRect();
      x0 = Math.min(x0, r.left); x1 = Math.max(x1, r.right); y0 = Math.min(y0, r.top); y1 = Math.max(y1, r.bottom);
      if (r.left < s.left - 0.5 || r.right > s.right + 0.5 || r.top < s.top - 0.5 || r.bottom > s.bottom + 0.5) out++; });
    return { out, dx: Math.round((x0 + x1) / 2 - (s.left + s.right) / 2), dy: Math.round((y0 + y1) / 2 - (s.top + s.bottom) / 2),
      k: d3.zoomTransform(document.querySelector('#pedigree svg')).k };
  });
  const big = path.join(__dirname, 'fixtures', 'grande-famille.json');
  await page.setInputFiles('#submitLoad', big); await page.waitForTimeout(1200);
  const loaded = await view();
  expect(loaded.out === 0 && Math.abs(loaded.dx) <= 2 && Math.abs(loaded.dy) <= 2 && loaded.k < 1, 'loaded: ' + JSON.stringify(loaded));
  await page.evaluate(() => gtZoom.zoomBy(opts, 1.6)); await page.waitForTimeout(300);
  const zoomed = await view();
  await page.evaluate(() => { const d = hot.getSourceData(); d[0].Age = '33'; hot.loadData(d); tableTreeSync.toTree(); }); await page.waitForTimeout(400);
  const edited = await view();
  expect(Math.abs(edited.k - zoomed.k) < 0.01 && Math.abs(edited.dx - zoomed.dx) <= 2, 'zoom kept: ' + JSON.stringify([zoomed, edited]));
  await page.setInputFiles('#submitLoad', path.join(__dirname, 'fixtures', 'layout', '01-base-nucleaire.json')); await page.waitForTimeout(800);
  const small = await view();
  expect(small.out === 0 && Math.abs(small.dx) <= 2 && small.k <= 1, 'a small family: centred, not enlarged: ' + JSON.stringify(small));
});

// MFIU (stillbirth): an option of the table, drawn as Bennett does: the symbol of the sex (a diamond if unknown),
// struck through, "SB 26 wk" under it, in French "MFIU 26 SA" (not the small triangle of a miscarriage); told apart in the letter
const mfiuRow = (o) => Object.assign({ FamID: '1', Name: '', IndivID: '', FathID: '0', MothID: '0', Sex: 'F', Affected: '1', Deceased: '0', Age: '', Yob: '', Option: '',
  Disease1: '', Age1: '', Disease2: '', Age2: '', Disease3: '', Age3: '', comment: '' }, o);
const mfiuFamily = (opt) => [
  mfiuRow({ Name: 'Index', IndivID: '1', Sex: 'F', Age: '37', Yob: '1989', proband: true }), mfiuRow({ Name: 'Conjoint', IndivID: '2', Sex: 'M' }),
  mfiuRow({ Name: 'Fils', IndivID: '3', FathID: '2', MothID: '1', Sex: 'M', Age: '8', Yob: '2018' }),
  mfiuRow({ Name: 'MFIU', IndivID: '4', FathID: '2', MothID: '1', Sex: 'F', Option: opt, comment: '26 SA' }),
  mfiuRow({ Name: 'MFIU2', IndivID: '5', FathID: '2', MothID: '1', Sex: 'U', Option: opt }),
];
const mfiuCheck = async (page, opt, words, labels) => {
  await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, mfiuFamily(opt)); await page.waitForTimeout(800);
  const d = await page.evaluate(() => {
    const g = $('#pedigree .diagram > g').filter(function () { const x = this.__data__; return x && x.data && x.data.stillbirth; });
    return { n: g.length, deceased: g.map(function () { return String(this.__data__.data.status); }).get(),
      triangles: g.filter(function () { return this.__data__.data.miscarriage || this.__data__.data.termination; }).length,
      texts: $('#pedigree text').map(function () { return this.textContent.trim(); }).get() };
  });
  // the term is under the symbol, and the comment that holds only the term is not written a second time
  expect(d.n === 2 && d.deceased.every(x => x === '1') && d.triangles === 0 && labels.every(l => d.texts.includes(l)) && !d.texts.includes('26 SA'),
    'drawing: ' + JSON.stringify(d));
  await page.evaluate(() => $('#loadStory').click());
  const story = await page.evaluate(() => document.getElementById('story').innerText);
  expect(words.test(story) && !/trois enfants|three children|3 children/.test(story), 'story: ' + story.slice(0, 300));
  const back = await page.evaluate(() => FormatToTable(JSON.parse(JSON.stringify(gtHistory.current(opts)))).filter(r => r.Name.indexOf('MFIU') === 0).map(r => r.Option + '/' + r.Sex + '/' + r.Deceased));
  expect(back.length === 2 && back.every(x => x.indexOf(opt + '/') === 0), 'table: ' + JSON.stringify(back));
};
test('32. MFIU: drawn as Bennett (symbol of the sex, struck through, SB), told apart in the story, kept in the table', 'fr', async (page, alerts) => {
  await mfiuCheck(page, 'MFIU', /un fils né en 2018 \(8 ans\), 2 MFIU/, ['MFIU 26 SA', 'MFIU']);   // the year of birth told since 16/12
  expect(!alerts.length, 'alerts: ' + alerts.join(' | '));
});
test('32b. same in English ("stillbirth", "SB 26 wk")', 'eng', async (page) => { await mfiuCheck(page, 'stillbirth', /two stillbirths/, ['SB 26 wk', 'SB']); });

// the floating menu of a person (js/node-menu.js)
const drawExtended = async (page) => {
  await template(page, 'extended1');
  await page.evaluate(() => tableTreeSync.toTree()); await page.waitForTimeout(600);
};
const symbol = (page, name) => page.evaluate(n => {
  const g = $('#pedigree .diagram > g').filter(function () { const x = this.__data__; return x && x.data && (n === 'proband' ? x.data.proband : x.data.name === n); }).get(0);
  g.scrollIntoView({ block: 'center' });
  const p = g.querySelector('path').getBoundingClientRect();
  return { x: p.left + p.width / 2, y: p.top + p.height / 2 };
}, name);
const clickPerson = async (page, name, mod) => {
  const s = await symbol(page, name);
  if (mod) await page.keyboard.down(mod);
  await page.mouse.click(s.x, s.y);
  if (mod) await page.keyboard.up(mod);
  await page.waitForTimeout(250);
};
const menuTitle = (page) => page.evaluate(() => $('#node_menu:visible .nm-title').text() || null);
const editorTitle = (page) => page.evaluate(() => $('#node_properties').hasClass('ui-dialog-content') && $('#node_properties').dialog('isOpen') ? $('#node_properties').dialog('option', 'title') : null);
const menuButton = async (page, label) => { await page.locator('#node_menu .nm-btn', { hasText: label }).first().click(); await page.waitForTimeout(400); };
// every button of the floating menu inside its card, its whole label inside the button
const menuOverflow = (page) => page.evaluate(() => {
  const card = document.getElementById('node_menu').getBoundingClientRect();
  return $('#node_menu .nm-btn:visible').filter((i, b) => { const r = b.getBoundingClientRect(); return r.right > card.right - 8 || r.left < card.left + 8 || b.scrollWidth > b.clientWidth; })
    .map((i, b) => b.textContent).get().join(', ');
});
const family = (page) => page.evaluate(() => JSON.parse(JSON.stringify(gtHistory.current(opts))));
const childrenOf = (ds, name) => ds.filter(p => p.mother === name || p.father === name);

test('33. a click on a person opens his/her floating menu and his/her editor docked on the right of the drawing; Ctrl+click only selects; a double-click opens the editor; no icons on hover', 'fr', async (page) => {
  await drawExtended(page);
  const icons = await page.evaluate(() => $('#pedigree .settings, #pedigree .addchild, #pedigree .addsibling, #pedigree .delete').length);
  expect(icons === 0, 'hover icons drawn: ' + icons);
  const ds = await family(page);
  const proband = ds.find(p => p.proband).display_name, father = ds.find(p => p.name === ds.find(q => q.proband).father);

  await clickPerson(page, 'proband');
  expect(await menuTitle(page) === proband, 'menu after a click on the index case: ' + (await menuTitle(page)));
  expect(await editorTitle(page) === proband, 'editor not opened by a single click: ' + (await editorTitle(page)));
  expect(await menuOverflow(page) === '', 'out of the menu: ' + (await menuOverflow(page)));
  // the editor is docked in the panel beside the drawing, the menu has no "Modifier la fiche…"
  expect(await page.evaluate(() => $('#pedigree_side .nm-editor:visible').length === 1 && $('#pedigree_area').hasClass('gt-side-open')), 'editor not docked');
  expect(await page.evaluate(() => $('#node_menu .nm-edit').length) === 0, '"Modifier la fiche…" in the menu while the editor is docked');
  // the index case cannot be deleted
  expect(await page.evaluate(() => $('#node_menu .nm-delete').prop('disabled')), 'delete enabled for the index case');

  // another person: the menu and the editor move to him; a click elsewhere and Esc close the menu
  await clickPerson(page, father.name);
  expect(await menuTitle(page) === father.display_name, 'menu after a click on the father: ' + (await menuTitle(page)));
  expect(await editorTitle(page) === father.display_name, 'editor after a click on the father: ' + (await editorTitle(page)));
  await page.mouse.click(5, 5); await page.waitForTimeout(200);
  expect(await menuTitle(page) === null, 'menu kept after a click elsewhere');
  await clickPerson(page, father.name); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  expect(await menuTitle(page) === null, 'menu kept after Esc');
  await page.evaluate(() => $('#node_properties').dialog('close'));
  expect(await page.evaluate(() => !$('#pedigree_area').hasClass('gt-side-open') && !$('#pedigree_side').is(':visible')), 'panel kept after the editor closed');

  // Ctrl+click: selection only
  await clickPerson(page, father.name, 'Control');
  expect(await menuTitle(page) === null && await editorTitle(page) === null, 'Ctrl+click opened something');

  // double-click: the editor at once, the zoom unchanged
  const zoom = await page.evaluate(() => $('#pedigree .diagram').attr('transform'));
  const s = await symbol(page, father.name);
  await page.mouse.dblclick(s.x, s.y); await page.waitForTimeout(400);
  expect(await editorTitle(page) === father.display_name, 'editor after a double-click: ' + (await editorTitle(page)));
  expect(await page.evaluate(() => $('#pedigree .diagram').attr('transform')) === zoom, 'the double-click zoomed the drawing');
});

test('33b. wide screen: the page and the drawing use the width of the window; the docked editor narrows the drawing, which keeps its person in view; a deleted person closes it', 'fr', async (page) => {
  await page.setViewportSize({ width: 1920, height: 1000 }); await page.waitForTimeout(400);
  await drawExtended(page);
  const full = await page.evaluate(() => ({ svg: +$('#pedigree svg').attr('width'), col: $('#pedigrees').width(), main: $('.container.gt-wide').last().outerWidth(), h: +$('#pedigree svg').attr('height') }));
  expect(full.main > 1700 && full.svg === Math.floor(full.col) && full.svg > 1600 && full.h > 500, 'not wide: ' + JSON.stringify(full));
  // the panel opens beside the drawing, as tall as it, and the drawing gets narrower
  const ds = await family(page);
  const idx = ds.find(p => p.proband);
  await clickPerson(page, 'proband');
  const docked = await page.evaluate(() => {
    const side = $('#pedigree_side')[0].getBoundingClientRect(), svg = $('#pedigree svg')[0].getBoundingClientRect();
    return { svg: +$('#pedigree svg').attr('width'), sideLeft: side.left, svgRight: svg.right, sideH: side.height, pedH: $('#pedigrees')[0].getBoundingClientRect().height };
  });
  expect(docked.svg <= full.svg - 300 && docked.sideLeft >= docked.svgRight && Math.abs(docked.sideH - docked.pedH) < 2, 'panel: ' + JSON.stringify(docked));
  // the menu stays left of the panel
  const menuRight = await page.evaluate(() => $('#node_menu')[0].getBoundingClientRect().right);
  expect(menuRight <= docked.sideLeft, 'menu over the panel: ' + menuRight + ' > ' + docked.sideLeft);
  // the index case is still inside the drawing
  expect(await page.evaluate(() => gtZoom.fitsInView(opts)) || await page.evaluate((n) => {
    const g = $('#pedigree .diagram > g').filter(function () { return this.__data__ && this.__data__.data.name === n; })[0];
    const r = g.getBoundingClientRect(), svg = $('#pedigree svg')[0].getBoundingClientRect();
    return r.left >= svg.left && r.right <= svg.right;
  }, idx.name), 'index case out of view');
  // a brother added and deleted from his own panel: the panel closes
  await menuButton(page, 'Frère');
  const bro = (await family(page)).find(p => p.mother === idx.mother && p.name !== idx.name);
  await page.keyboard.press('Escape');
  await clickPerson(page, bro.name);
  expect(await editorTitle(page) === (bro.display_name || bro.name), 'editor of the brother: ' + (await editorTitle(page)));
  await menuButton(page, 'Supprimer');
  expect(await editorTitle(page) === null && !(await page.evaluate(() => $('#pedigree_area').hasClass('gt-side-open'))), 'panel kept for a deleted person');
  const after = await page.evaluate(() => +$('#pedigree svg').attr('width'));
  expect(after === full.svg, 'drawing not wide again: ' + after);
});

test('34. floating menu: son, daughter, brother, sister, partner, twin added; the menu stays on the person; one Ctrl+Z step each', 'fr', async (page) => {
  await drawExtended(page);
  const ds0 = await family(page);
  const idx = ds0.find(p => p.proband);
  await clickPerson(page, 'proband');

  await menuButton(page, 'Fils');
  let ds = await family(page);
  let kids = childrenOf(ds, idx.name);
  expect(kids.length === 1 && kids[0].sex === 'M', 'children after Fils: ' + JSON.stringify(kids.map(k => k.sex)));
  expect(await menuTitle(page) === idx.display_name, 'menu closed after Fils');

  await menuButton(page, 'Fille');
  kids = childrenOf(await family(page), idx.name);
  expect(kids.length === 2 && kids.filter(k => k.sex === 'F').length === 1, 'children after Fille: ' + JSON.stringify(kids.map(k => k.sex)));

  const sibs = (d) => d.filter(p => p.mother === idx.mother && p.father === idx.father && p.name !== idx.name && !p.noparents && !ds0.some(q => q.name === p.name));
  await menuButton(page, 'Frère'); await menuButton(page, 'Sœur');
  ds = await family(page);
  expect(sibs(ds).map(p => p.sex).sort().join('') === 'FM', 'siblings: ' + JSON.stringify(sibs(ds).map(p => p.sex)));

  await menuButton(page, 'Ajouter un jumeau'); await menuButton(page, 'Fausse jumelle');
  ds = await family(page);
  const me = ds.find(p => p.proband), twin = sibs(ds).find(p => p.dztwin);
  expect(twin && me.dztwin && twin.dztwin === me.dztwin && twin.sex === 'F', 'twin: ' + JSON.stringify([me.dztwin, twin]));

  const n = ds.length;
  await menuButton(page, 'Conjoint et un enfant');
  ds = await family(page);
  expect(ds.length === n + 2 && ds.some(p => p.noparents && p.sex === 'M' && !ds0.some(q => q.name === p.name)), 'partner: ' + (ds.length - n) + ' added');

  // one undo step: back to the family before the partner
  await page.evaluate(() => $('#pedigree_history .fa-undo').click()); await page.waitForTimeout(400);
  expect((await family(page)).length === n, 'undo after the partner: ' + (await family(page)).length + ' (expected ' + n + ')');
});

test('34b. floating menu: pregnancies (ongoing, FCS with its term, MFIU, IMG) as the table writes them', 'fr', async (page) => {
  await drawExtended(page);
  const idx = (await family(page)).find(p => p.proband);
  const add = async (label, weeks) => {
    await clickPerson(page, 'proband');
    await menuButton(page, 'Ajouter une grossesse');
    await page.locator('#node_menu .nm-choice', { hasText: label }).click();
    if (weeks) await page.fill('#node_menu .nm-weeks', String(weeks));
    await page.click('#node_menu .nm-confirm'); await page.waitForTimeout(400);
    await page.keyboard.press('Escape');
  };
  await add('En cours'); await add('FCS', 12); await add('MFIU', 26); await add('IMG');
  const kids = childrenOf(await family(page), idx.name);
  const got = kids.map(k => [k.sex, !!k.miscarriage, !!k.stillbirth, !!k.termination, String(k.status || 0), k.comment || ''].join('/')).sort();
  const want = ['U/false/false/false/0/', 'U/true/false/false/0/12 SA', 'U/false/true/false/1/26 SA', 'U/false/false/true/1/'].sort();
  expect(JSON.stringify(got) === JSON.stringify(want), 'pregnancies: ' + JSON.stringify(got));
  // in the table: Grossesse, FCS, MFIU, IMG
  const options = await page.evaluate(n => FormatToTable(JSON.parse(JSON.stringify(gtHistory.current(opts)))).filter(r => r.MothID === n || r.FathID === n).map(r => r.Option).sort(), idx.name);
  expect(JSON.stringify(options) === JSON.stringify(['FCS', 'Grossesse', 'IMG', 'MFIU']), 'table options: ' + JSON.stringify(options));
});

test('34c. floating menu: link to an existing partner (a couple and a child of unknown sex), Esc cancels, a descendant refused', 'fr', async (page) => {
  await drawExtended(page);
  let ds = await family(page);
  const idx = ds.find(p => p.proband);
  // the paternal grandfather and the maternal grandmother (two families of the drawing)
  const father = ds.find(p => p.name === ds.find(q => q.name === idx.father).father);
  const other = ds.find(p => p.name === ds.find(q => q.name === idx.mother).mother);
  const n = ds.length;

  await clickPerson(page, father.name); await menuButton(page, 'Lier à un conjoint existant');
  expect(await page.evaluate(() => $('#node_menu_banner').is(':visible')), 'no banner while linking');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  expect(!(await page.evaluate(() => $('#node_menu_banner').length)), 'banner kept after Esc');

  await clickPerson(page, father.name); await menuButton(page, 'Lier à un conjoint existant');
  await clickPerson(page, idx.name);
  expect((await family(page)).length === n && /ni ascendant ni descendant/.test(await page.evaluate(() => $('#node_menu_banner').text())), 'a granddaughter accepted as partner');
  await clickPerson(page, other.name);
  ds = await family(page);
  const c = ds.find(p => p.sex === 'U' && ((p.father === father.name && p.mother === other.name) || (p.mother === father.name && p.father === other.name)));
  expect(ds.length === n + 1 && c, 'link: ' + (ds.length - n) + ' added');
});

test('34c2. floating menu: link two men (Bennett 2022): a couple, their child adopted, the drawing valid', 'fr', async (page) => {
  await drawExtended(page);
  let ds = await family(page);
  const idx = ds.find(p => p.proband), before = ds.map(p => p.name), n = ds.length;
  const father = ds.find(p => p.name === ds.find(q => q.name === idx.father).father);
  const same = ds.find(p => p.name === ds.find(q => q.name === idx.mother).father);
  await clickPerson(page, father.name); await menuButton(page, 'Lier à un conjoint existant');
  await clickPerson(page, same.name);
  ds = await family(page);
  const added = ds.filter(p => before.indexOf(p.name) < 0), pair = [father.name, same.name].sort().join();
  expect(ds.length === n + 1 && added.length === 1 && [added[0].father, added[0].mother].sort().join() === pair, 'link: ' + JSON.stringify(added));
  expect(added[0].adopted_in || added[0].no_children || added[0].noparents, 'a genetic child of two men: ' + JSON.stringify(added[0]));
  expect(!(await page.evaluate(() => $('#node_menu_banner').length)), 'still linking');
  const bad = await page.evaluate(() => { try { ptree.validate_pedigree($.extend({}, opts, {validate: true, dataset: gtHistory.current(opts)})); return ''; } catch (e) { return String(e.message || e); } });
  expect(bad === '', 'the drawing is not valid: ' + bad);
});

test('34d. floating menu: delete a person (index case and ancestors refused); the eng page', 'eng', async (page) => {
  await drawExtended(page);
  await clickPerson(page, 'proband');
  await menuButton(page, 'Brother');
  let ds = await family(page);
  const idx = ds.find(p => p.proband);
  const bro = ds.find(p => p.mother === idx.mother && p.name !== idx.name);
  expect(await menuOverflow(page) === '', 'out of the menu: ' + (await menuOverflow(page)));
  await page.keyboard.press('Escape');
  await clickPerson(page, bro.name);
  expect(await page.evaluate(() => $('#node_menu .nm-section').first().text()) === 'Add a relative' && await editorTitle(page) === (bro.display_name || bro.name), 'menu in English: ' + (await page.evaluate(() => $('#node_menu').text())));
  await page.keyboard.press('Escape');                       // the card of the brother may cover his mother
  await clickPerson(page, idx.mother);
  expect(await menuTitle(page) !== null && await page.evaluate(() => $('#node_menu .nm-delete').prop('disabled')), 'delete enabled for the mother of the index case');
  await page.keyboard.press('Escape');                       // … and hers may cover him
  await clickPerson(page, bro.name);
  await menuButton(page, 'Delete');
  ds = await family(page);
  expect(!ds.some(p => p.name === bro.name) && await menuTitle(page) === null, 'brother not deleted');
});

test('35. the person editor (look of the floating menu): sex, status, chips and ages saved at once; a name with spaces kept whole', 'fr', async (page) => {
  await drawExtended(page);
  const ds = await family(page);
  const gm = ds.find(p => / /.test(p.display_name || ''));          // "Grand-Mère pat"
  const s = await symbol(page, gm.name); await page.mouse.dblclick(s.x, s.y); await page.waitForTimeout(400);
  expect(await editorTitle(page) === gm.display_name, 'editor: ' + (await editorTitle(page)));
  const shown = await page.evaluate(() => [$('#id_display_name').val(), $('.nm-editor:visible').length, $('#id_status input:checked').val()]);
  expect(shown[0] === gm.display_name && shown[1] === 1 && shown[2] === '0', 'fields: ' + JSON.stringify(shown));
  // status: a click on "décédé"; a chip; an age at diagnosis
  await page.locator('#id_status .nm-seg-item', { hasText: 'décédé' }).click(); await page.waitForTimeout(300);
  await page.click('#node_properties .nm-section[data-part="pregnancy"] .nm-fold'); await page.click('#node_properties .nm-dx-more > summary');
  await page.locator('#node_properties .nm-chip', { hasText: 'Adopté (dans)' }).click(); await page.waitForTimeout(300);
  await page.fill('#id_cancer_sein_diagnosis_age_0', '61'); await page.press('#id_cancer_sein_diagnosis_age_0', 'Tab'); await page.waitForTimeout(400);
  const p = (await family(page)).find(x => x.name === gm.name);
  expect(String(p.status) === '1' && p.adopted_in === true && String(p.cancer_sein_diagnosis_age) === '61' && p.display_name === gm.display_name,
    'saved: ' + JSON.stringify([p.status, p.adopted_in, p.cancer_sein_diagnosis_age, p.display_name]));
  // opened again: the disease of the person first, filled
  await page.evaluate(() => $('#node_properties').dialog('close'));
  await page.mouse.dblclick(s.x, s.y); await page.waitForTimeout(400);
  const first = await page.evaluate(() => [$('#node_properties .nm-disease').first().find('input').attr('id'), $('#node_properties .nm-disease').first().hasClass('nm-filled'), $('#id_status input:checked').val()]);
  expect(first[0] === 'id_cancer_sein_diagnosis_age_0' && first[1] && first[2] === '1', 'reopened: ' + JSON.stringify(first));
});

test('35b. the person editor: the age of a living person fills in the year of birth and the reverse (as the table); a deceased person\'s age at death fills in nothing', 'fr', async (page) => {
  await drawExtended(page);
  const gm = (await family(page)).find(p => / /.test(p.display_name || ''));
  const s = await symbol(page, gm.name); await page.mouse.dblclick(s.x, s.y); await page.waitForTimeout(400);
  const fields = () => page.evaluate(() => [$('#id_age').val(), $('#id_yob').val()]);
  const saved = async () => { const p = (await family(page)).find(x => x.name === gm.name); return [String(p.age || ''), String(p.yob || '')]; };
  // age typed: year of birth filled in at once, both saved
  await page.fill('#id_age', ''); await page.fill('#id_yob', '');
  await page.type('#id_age', '40');
  expect(JSON.stringify(await fields()) === '["40","1986"]', 'age 40 typed: ' + JSON.stringify(await fields()));
  await page.press('#id_age', 'Tab'); await page.waitForTimeout(400);
  expect(JSON.stringify(await saved()) === '["40","1986"]', 'saved: ' + JSON.stringify(await saved()));
  // year typed digit by digit: the age follows once the year is whole
  await page.fill('#id_yob', ''); await page.type('#id_yob', '1950');
  expect(JSON.stringify(await fields()) === '["76","1950"]', 'year 1950 typed: ' + JSON.stringify(await fields()));
  await page.press('#id_yob', 'Tab'); await page.waitForTimeout(400);
  expect(JSON.stringify(await saved()) === '["76","1950"]', 'saved: ' + JSON.stringify(await saved()));
  const row = (await data(page)).find(r => r.Name === gm.display_name);
  expect(String(row.Age) === '76' && String(row.Yob) === '1950', 'table: ' + JSON.stringify([row.Age, row.Yob]));
  // deceased: the age is the age at death, the year of birth kept
  await page.locator('#id_status .nm-seg-item', { hasText: 'décédé' }).click(); await page.waitForTimeout(300);
  await page.fill('#id_age', ''); await page.type('#id_age', '70'); await page.press('#id_age', 'Tab'); await page.waitForTimeout(400);
  expect(JSON.stringify(await saved()) === '["70","1950"]', 'deceased, saved: ' + JSON.stringify(await saved()));
});

// The table and the drawing follow each other (js/main_front.js, tableTreeSync): no button
const undoCount = (page) => page.evaluate(() => Number(gtHistory.index(opts)));
const syncMessage = (page) => page.evaluate(() => $('#syncProblem').is(':visible') ? $('#syncProblem').text().replace(/\s+/g, ' ').trim() : '');

test('36. the table and the drawing follow each other: a cell typed redraws the family, the floating menu and Undo of the drawing rewrite the table; no button, no loop', 'fr', async (page, alerts) => {
  expect(await page.evaluate(() => $('#loadFromHot, #loadFromPedigree').length) === 0, 'the buttons are still there');
  await drawExtended(page);
  const c0 = await undoCount(page);
  await g.type(page, 0, 0, 'Paul Test'); await page.waitForTimeout(900);
  expect((await family(page)).find(p => p.proband).display_name === 'Paul Test', 'drawing after typing: ' + (await family(page)).find(p => p.proband).display_name);
  expect(await undoCount(page) === c0 + 1, 'Undo steps of the drawing: ' + (await undoCount(page) - c0) + ' (expected 1)');

  const n = (await data(page)).length, me = (await data(page))[0];
  await clickPerson(page, 'proband');
  await menuButton(page, 'Fils'); await page.waitForTimeout(300);
  let d = await data(page);
  const son = d.find(r => r.Sex === 'M' && (String(r.FathID) === String(me.IndivID) || String(r.MothID) === String(me.IndivID)));
  expect(d.length === (await family(page)).length && d.length > n && son, 'table after Fils: ' + d.length + ' rows (' + n + ' before), son ' + JSON.stringify(son));
  expect(d.find(r => r.proband).Name === 'Paul Test', 'name of the index case kept: ' + d.find(r => r.proband).Name);

  await page.evaluate(() => $('#pedigree_history .fa-undo').click()); await page.waitForTimeout(500);
  d = await data(page);
  expect(d.length === n, 'table after Undo of the drawing: ' + d.length + ' rows (expected ' + n + ')');

  // nothing comes back: the drawing and its Undo history stay as they are
  const c1 = await undoCount(page), t1 = JSON.stringify(await data(page));
  await page.waitForTimeout(1200);
  expect(await undoCount(page) === c1 && JSON.stringify(await data(page)) === t1, 'something changed by itself: ' + (await undoCount(page) - c1) + ' Undo steps');
  expect(alerts.length === 0 && await syncMessage(page) === '', 'messages: ' + JSON.stringify([alerts, await syncMessage(page)]));
});

test('36b. a table that cannot be drawn: the reason above the drawing (no dialog), the drawing and the table kept as they are, the message gone once fixed', 'fr', async (page, alerts) => {
  await drawExtended(page);
  const before = await page.evaluate(() => document.querySelectorAll('#pedigree svg .node').length), c0 = await undoCount(page);
  await page.evaluate(() => hot.setDataAtRowProp(1, 'Option', 'Grossesse')); await page.waitForTimeout(900);
  const msg = await syncMessage(page);
  expect(/ne peut pas être dessiné/.test(msg) && /Père est marqué\(e\) « Grossesse »/.test(msg) && alerts.length === 0, 'message: ' + JSON.stringify([msg, alerts]));
  expect(await page.evaluate(() => document.querySelectorAll('#pedigree svg .node').length) === before, 'drawing changed');
  expect((await data(page))[1].Option === 'Grossesse', 'the table was rewritten from the drawing: ' + (await data(page))[1].Option);
  await page.evaluate(() => hot.setDataAtRowProp(1, 'Option', '')); await page.waitForTimeout(900);
  expect(await syncMessage(page) === '', 'message still shown: ' + await syncMessage(page));
  // the family that could not be drawn is not an Undo step: one step, for the change that worked
  expect(await undoCount(page) - c0 === 1, 'Undo steps: ' + (await undoCount(page) - c0) + ' (expected 1)');
});

test('36c. sex change in the table: the drawing waits for the answer to the question, then follows; Cancel leaves it unchanged', 'fr', async (page, alerts) => {
  await drawExtended(page);
  const father = (await data(page))[1].IndivID, c0 = await undoCount(page);
  await g.type(page, 1, 4, 'F'); await page.waitForTimeout(900);          // father -> F: question open
  expect(await undoCount(page) === c0 && await syncMessage(page) === '', 'drawn while the question was open: ' + JSON.stringify([await undoCount(page) - c0, await syncMessage(page)]));
  await g.dialogButton(page, 0); await page.waitForTimeout(900);
  expect((await family(page)).find(p => p.name === String(father)).sex === 'F' && alerts.length === 0 && await syncMessage(page) === '',
    'drawing after Continue: ' + JSON.stringify([(await family(page)).find(p => p.name === String(father)).sex, alerts, await syncMessage(page)]));
  const c1 = await undoCount(page);
  await g.type(page, 1, 4, 'M'); await g.dialogButton(page, 1); await page.waitForTimeout(900);
  expect(await undoCount(page) === c1 && (await family(page)).find(p => p.name === String(father)).sex === 'F', 'drawing after Cancel changed');
});

test('37. legend window (menu Affichage, "Maladies et couleurs…"): the look of the person editor; a disease added (its name as text), a colour changed (Enter or leaving the field), a disease removed, patterns and colours back, reset', 'fr', async (page, alerts) => {
  const list = () => page.evaluate(() => opts.diseases.map(d => d.type + ':' + d.colour));
  const button = (text) => page.locator('.gt-legend-dialog:visible .ui-dialog-buttonset .ui-button', { hasText: text });
  const openList = async () => { await page.locator('#viewMenu').click(); await page.locator('#fh_edit_settings').click(); await page.waitForTimeout(300); };
  await openList();
  const first = await list();
  const look = await page.evaluate(() => ({ editor: $('#fh_settings').closest('.ui-dialog').is('.nm-editor.gt-legend-dialog'), rows: $('#disease_table .nm-disease').length }));
  expect(look.editor && look.rows === first.length, 'look: ' + JSON.stringify(look));
  await page.fill('#dis_name', 'Maladie <b>X'); await page.locator('#add_disease').click();
  expect((await list()).pop() === 'Maladie_<b>X:red' && await page.locator('#disease_table b').count() === 0, 'added: ' + (await list()).pop());
  await page.locator('#disease_table .gt-icon-btn').last().click();
  expect(JSON.stringify(await list()) === JSON.stringify(first), 'removed: ' + await list());
  await page.locator('#disease_table .nm-input').first().fill('#00FF00'); await page.keyboard.press('Enter');
  expect((await list())[0].endsWith(':#00FF00'), 'colour: ' + (await list())[0]);
  // typed, the mouse away: nothing is read before the field is left; a wrong colour puts the former one back
  const field = page.locator('#disease_table .nm-input').first();
  await field.fill('#12'); await field.hover(); await page.mouse.move(5, 5); await page.waitForTimeout(100);
  expect(!alerts.length && await field.inputValue() === '#12', 'read while typed: ' + JSON.stringify(alerts));
  await page.keyboard.press('Enter'); await page.waitForTimeout(100);
  expect(alerts.length === 1 && await field.inputValue() === '#00FF00', 'wrong colour: ' + JSON.stringify([alerts, await field.inputValue()]));
  // left by a click on the cross of another disease: the colour is kept and the click counts
  await field.fill('blue'); await page.locator('#disease_table .gt-icon-btn').last().click();
  expect((await list())[0].endsWith(':blue') && (await list()).length === first.length - 1, 'left by a click: ' + await list());
  // "Motifs": the setting of the menu Affichage; the colours are not touched
  await button('Motifs').click(); await page.waitForTimeout(300);
  expect((await list())[0].endsWith(':blue') && await page.evaluate(() => opts.use_patterns), 'patterns: ' + (await list())[0]);
  expect(await button('Motifs').count() === 0 && await button('Couleurs').count() === 1, 'button: Couleurs');
  await button('OK').click(); await openList();
  await page.locator('#disease_table .nm-input').nth(1).fill('#123456'); await page.keyboard.press('Enter');
  await button('Couleurs').click(); await page.waitForTimeout(300);
  const back = await list(), wanted = first.slice(0, -1); wanted[0] = wanted[0].replace(/:.*/, ':blue'); wanted[1] = wanted[1].replace(/:.*/, ':#123456');
  expect(JSON.stringify(back) === JSON.stringify(wanted), 'colours back: ' + back);
  expect(await button('Motifs').count() === 1 && await button('Couleurs').count() === 0, 'button: Motifs again');
  await button('Réinitialiser').click(); await button('Oui').click(); await page.waitForTimeout(300);
  expect(JSON.stringify(await list()) === JSON.stringify(first), 'reset: ' + await list());
  expect(await button('Motifs').count() === 1, 'button: Motifs after a reset');
  await button('OK').click();
  expect(await page.locator('.gt-legend-dialog:visible').count() === 0, 'closed by OK');
});

// Picture and SVG file: the family framed as for the print, whatever the screen shows
test('38. picture and SVG: the whole family, the same with the editor open, a person selected and under the mouse, another zoom', 'fr', async (page) => {
  await page.setInputFiles('#submitLoad', path.join(__dirname, 'fixtures', 'layout', '02-oncles-tantes-maries.json')); await page.waitForTimeout(1200);
  const file = async (id) => { const dl = page.waitForEvent('download'); await page.evaluate(i => $(i).click(), id); return fs.readFileSync(await (await dl).path()); };
  const before = (await file('#svg_download')).toString('utf8');
  await page.evaluate(() => document.getElementById('pedigree').scrollIntoView()); await page.waitForTimeout(300);
  const person = await page.evaluate(() => { const r = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__.data.display_name === 'GP pat').querySelector('.indi_rect').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await page.mouse.click(...person); await page.waitForTimeout(400);
  const screen = await page.evaluate(() => ({ editor: $('#pedigree_area').hasClass('gt-side-open'), rect: $('.nm-selected .indi_rect').css('opacity') }));
  expect(screen.editor && +screen.rect > 0, 'a person selected, the editor open: ' + JSON.stringify(screen));
  await page.evaluate(() => gtZoom.zoomBy(opts, 1.6)); await page.waitForTimeout(300);
  const svg = (await file('#svg_download')).toString('utf8');
  const r = await page.evaluate(([a, b]) => [a, b].map(t => { const d = new DOMParser().parseFromString(t, 'image/svg+xml').documentElement;
    return { box: d.getAttribute('viewBox').split(' ').map(x => Math.round(x)).join(' '), ns: d.namespaceURI, grey: d.querySelectorAll('.indi_rect').length,
      hidden: [...d.querySelectorAll('.indi_details')].filter(e => e.style.opacity === '0').length, text: d.textContent }; }), [before, svg]);
  expect(r[0].ns === 'http://www.w3.org/2000/svg' && !r[1].grey && !r[1].hidden && /GP pat/.test(r[1].text) && r[0].box.split(' ').every((v, i) => Math.abs(v - r[1].box.split(' ')[i]) <= 1) && r[0].text === r[1].text, 'SVG: ' + JSON.stringify(r.map(x => ({ ...x, text: x.text.length }))));
  // the JPEG has the proportions of the family, not of the screen
  const jpg = (await file('#png_download')).toString('base64');
  const size = await page.evaluate(async b => { const i = new Image(); i.src = 'data:image/jpeg;base64,' + b; await i.decode(); return i.naturalWidth / i.naturalHeight; }, jpg);
  const [, , w, h] = r[0].box.split(' ').map(Number);
  expect(Math.abs(size - w / h) < 0.02, 'JPEG: ' + size + ', family: ' + w / h);
});

// Legend of the print: 9 pt, as the legend of the diseases, close to the texts of the drawing
test('39. print: the legend in 9 pt, for a small family as for a large one (only the people with a disease or a comment are listed), always on one page', 'fr', async (page) => {
  await page.evaluate(() => $('#a4_name_mode').val('number').trigger('change'));   // numbers and legend
  await page.evaluate(() => { const real = window.open; window.open = function () { const w = real.apply(this, arguments); w.print = function () {}; w.close = function () {}; return w; }; });
  for (const file of ['layout/01-base-nucleaire.json', 'layout/19-lynch-asymetrique.json', 'layout/20-monstre.json', 'grande-famille.json']) {
    await page.setInputFiles('#submitLoad', path.join(__dirname, 'fixtures', file)); await page.waitForTimeout(1200);
    const [pop] = await Promise.all([page.waitForEvent('popup'), page.evaluate(() => $('#print').click())]);
    await pop.setViewportSize({ width: 1123, height: 794 }); await pop.waitForTimeout(400);
    const r = await pop.evaluate(() => { const f = document.querySelector('.print-footer'); return { pt: parseFloat(getComputedStyle(f).fontSize) * 0.75, bottom: f.getBoundingClientRect().bottom }; });
    await pop.close();
    expect(Math.abs(r.pt - 9) < 0.1 && r.bottom < 794, file + ': ' + JSON.stringify(r));
  }
});

// "Motifs": the patterns are defined in the page, outside the drawing
test('40. patterns: in the SVG file, the picture and the print, an affected person keeps his/her pattern', 'fr', async (page) => {
  await page.setInputFiles('#submitLoad', path.join(__dirname, 'fixtures', 'layout', '02-oncles-tantes-maries.json')); await page.waitForTimeout(1200);
  await page.evaluate(() => { opts.diseases.forEach((d, i) => { d.colour = patterns()[i % patterns().length]; }); $('#a4_name_mode').val('number').trigger('change'); opts.dataset = ptree.copy_dataset(gtHistory.current(opts)); ptree.rebuild(opts); });
  const dl = page.waitForEvent('download'); await page.evaluate(() => $('#svg_download').click());
  const svg = fs.readFileSync(await (await dl).path(), 'utf8');
  const file = await page.evaluate(t => { const d = new DOMParser().parseFromString(t, 'image/svg+xml').documentElement; 
    const used = [...new Set([...d.innerHTML.matchAll(/url\((?:&quot;|["'])?#([\w-]+)/g)].map(m => m[1]))];
    return { patterns: d.querySelectorAll('pattern').length, missing: used.filter(id => !d.querySelector('[id="' + id + '"]')) }; }, svg);
  expect(file.patterns > 0 && !file.missing.length, 'SVG: ' + JSON.stringify(file));
  await page.evaluate(() => { const real = window.open; window.open = function () { const w = real.apply(this, arguments); w.print = function () {}; w.close = function () {}; return w; }; });
  const [pop] = await Promise.all([page.waitForEvent('popup'), page.evaluate(() => $('#print').click())]); await pop.waitForTimeout(400);
  const print = await pop.evaluate(() => ({ patterns: document.querySelectorAll('svg.print-pedigree pattern').length, keys: document.querySelectorAll('.gt-legend-print .gt-legend-colour').length, swatches: [...document.querySelectorAll('.gt-legend-print .gt-legend-colour')].filter(e => /url/.test(e.style.fill)).length }));
  await pop.close();
  expect(print.patterns > 0 && print.keys > 0 && print.swatches === print.keys, 'print: ' + JSON.stringify(print));
});

// "Fiche détaillée", the person editor of the drawing, CanRisk
const info = async (page, row) => { await page.evaluate(r => { hot.selectCell(r, 0); $('#cancerList').dialog('close'); $('#supp_edit_info').click(); }, row); await page.waitForTimeout(400); };
const saveInfo = async (page) => { await page.click('.gt-info-dialog:visible .gt-tb-primary'); await page.waitForTimeout(600); };
const clickId = async (page, id) => {
  const at = await page.evaluate(i => { document.getElementById('pedigree').scrollIntoView(); const r = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__.data.name === i).querySelector('.indi_rect').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, id);
  await page.mouse.click(...at); await page.waitForTimeout(400);
};
const drawRows = async (page, rows) => { await setRows(page, rows); await page.evaluate(() => tableTreeSync.toTree()); };
const people = (page) => page.evaluate(() => document.querySelectorAll('#pedigree .diagram > g .indi_rect').length);
const canriskFile = async (page, id = '#save_canrisk') => {
  const dl = page.waitForEvent('download', { timeout: 5000 }); await page.evaluate(i => $(i).click(), id);
  return fs.readFileSync(await (await dl).path(), 'utf8');
};
const canriskRow = (text, id) => text.split('\n').filter(l => !l.startsWith('##')).map(l => l.split('\t')).find(c => c[3] === id);

test('41. Réinitialiser (bar at the top, and above the drawing): the free text and its preview are emptied, the information box closed', 'fr', async (page) => {
  for (const button of ['#reset', '#pedigree_history .fa-refresh']) {
    await page.fill('#freeText', 'Elle a une sœur.'); await page.click('#freeTextAnalyse');
    await info(page, 0); await page.fill('#hgt', '170');
    await page.evaluate(b => $(b).click(), button); await page.waitForTimeout(300);
    await page.evaluate(() => $('.ui-dialog:visible').filter(function () { return $(this).find('#msgDialog').length; }).find('.ui-dialog-buttonset button').first().click()); await page.waitForTimeout(600);
    const r = await page.evaluate(() => [$('#freeText').val(), $('#freeTextResult').text(), $('#freeTextApply').is(':visible'), $('.gt-info-dialog:visible').length, $('#hgt').val()]);
    expect(JSON.stringify(r) === '["","",false,0,""]', button + ': ' + JSON.stringify(r));
  }
});

test('42. Informations: height, weight and BMI on one line, the BMI computed while typing, saved, in the text and the CanRisk file', 'fr', async (page) => {
  await template(page, 'nuclear'); await info(page, 0);
  await page.click('#dbirth'); await page.keyboard.type('07071978');
  await page.fill('#hgt', '165'); await page.fill('#wgt', '60');
  const r = await page.evaluate(() => ({ bmi: $('#bmi').val(), tops: ['#hgt', '#wgt', '#bmi'].map(i => Math.round($(i).offset().top)) }));
  expect(r.bmi === '22.04' && new Set(r.tops).size === 1, JSON.stringify(r));
  await saveInfo(page);
  const d = (await data(page))[0];
  expect(d.hgt === '165' && d.wgt === '60' && d.bmi === '22.04', JSON.stringify(d));
  const text = await canriskFile(page);
  expect(/##BMI=22\.04\n##height=165/.test(text) && canriskRow(text, '1')[9] === '48' && canriskRow(text, '1')[10] === '1978', text.slice(0, 600));
  const story = await page.evaluate(() => $('#story').text());
  expect(/cancéreuse\. Son IMC est calculé à 22,04 kg\/m². Sa taille est de 165 cm\. Son poids est de 60 kg\./.test(story), 'story: ' + story.slice(0, 400));
  await info(page, 0); await page.fill('#wgt', ''); await saveInfo(page);
  expect(!('bmi' in (await data(page))[0]), 'weight removed: the BMI too');
});

test('43. Informations: one tab shown at a time; emptied for another person, whose data are not those of the one before', 'fr', async (page) => {
  await template(page, 'nuclear');
  const visible = () => page.evaluate(() => $('#info .hideTab:visible').map(function () { return this.id; }).get().join());
  const tab = async (id) => { await page.click('#tablist a[href="#' + id + '"]'); await page.waitForTimeout(300); return visible(); };
  await info(page, 0);
  const seen = [await visible(), await tab('gene_test'), await tab('canrisk'), await tab('bc_pathology'), await tab('canrisk')];
  expect(seen.join(' ') === 'canrisk gene_test canrisk bc_pathology canrisk', seen.join(' '));
  await page.fill('#hgt', '165'); await page.selectOption('#mdensity', 'c'); await page.fill('#form_id_comment', 'note');
  await page.evaluate(() => { $('#brca1_gene_test').val('S'); $('#brca1_gene_test_result').val('P'); $('#er_bc_pathology').val('P'); });
  await saveInfo(page);
  await info(page, 2);                                            // the mother
  const blank = await page.evaluate(() => ['hgt', 'mdensity', 'form_id_comment', 'brca1_gene_test', 'brca1_gene_test_result', 'er_bc_pathology'].map(i => $('#' + i).val()).join('|'));
  expect(blank === '|-||-|-|-', 'mother: ' + blank);
  await saveInfo(page);
  const d = await data(page);
  expect(d[0].brca1_gene_test.result === 'P' && d[0].er_bc_pathology === 'P' && d[0].hgt === '165', JSON.stringify(d[0]));
  expect(!d[2].brca1_gene_test && !d[2].hgt && !d[2].mdensity && !d[2].er_bc_pathology && !d[2].ovary2, JSON.stringify(d[2]));
  await info(page, 1);                                            // the father: genetic tests only
  expect(await visible() === 'gene_test', 'father: ' + await visible());
});

test('44. Informations: another family loaded, the box closes; saved after a change of the table, only what it changed is written', 'fr', async (page) => {
  await template(page, 'nuclear'); await info(page, 0); await page.fill('#hgt', '165');
  await page.evaluate(() => $('#extended1').click()); await page.waitForTimeout(500);
  expect(await page.evaluate(() => $('.gt-info-dialog:visible').length) === 0, 'still open');
  await info(page, 0); await page.fill('#form_id_comment', 'note');
  await page.evaluate(() => hot.setDataAtRowProp(1, 'Age', 70)); await page.waitForTimeout(500);
  await saveInfo(page);
  const d = await data(page);
  expect(d.length === 7 && d[0].comment === 'note' && String(d[1].Age) === '70', JSON.stringify(d.slice(0, 2)));
});

test('45. Informations: changing the sex asks the question of the table (partner, children), also with the editor of the drawing open; Cancel restores', 'fr', async (page) => {
  await template(page, 'extended1');
  await clickId(page, '3'); await page.keyboard.press('Escape');          // the mother's editor has a "sex" of its own
  const before = JSON.stringify(await data(page));
  await info(page, 1); await page.check('#id_sex_1'); await page.click('.gt-info-dialog:visible .gt-tb-primary'); await page.waitForTimeout(400);
  const question = await page.evaluate(() => $('.msgDialog:visible').text());
  expect(/Père/.test(question) && /Mère/.test(question) && /Consultant\(e\)/.test(question), 'question: ' + question);
  await page.evaluate(() => $('.msgDialog:visible').closest('.ui-dialog').find('.ui-dialog-buttonset button').eq(1).click()); await page.waitForTimeout(300);
  expect(JSON.stringify(await data(page)) === before && await page.isChecked('#id_sex_0'), 'cancelled');
  await page.check('#id_sex_1'); await page.click('.gt-info-dialog:visible .gt-tb-primary'); await page.waitForTimeout(400);
  await page.evaluate(() => $('.msgDialog:visible').closest('.ui-dialog').find('.ui-dialog-buttonset button').first().click()); await page.waitForTimeout(600);
  const d = await data(page);
  expect(d[1].Sex === 'F' && d[2].Sex === 'M' && d[0].FathID === '3' && d[0].MothID === '2', JSON.stringify(d.slice(0, 3).map(r => [r.Sex, r.FathID, r.MothID])));
  expect(await people(page) === 7 && !(await page.isVisible('#syncProblem')), 'drawn: ' + await people(page));
  await info(page, 0); await page.check('#id_sex_0'); await saveInfo(page);      // nobody else concerned: no question
  expect((await data(page))[0].Sex === 'M', 'index');
});

test('46. editor of the drawing: changing the sex of a parent asks the same question, the drawing is never emptied', 'fr', async (page) => {
  await template(page, 'extended1'); await clickId(page, '2');
  await page.evaluate(() => $('#id_sex input[value=U]').click()); await page.waitForTimeout(400);
  expect(await people(page) === 7 && await page.isVisible('#id_identity_warn') && (await data(page))[1].Sex === 'M', 'unknown sex refused');
  await page.evaluate(() => $('#id_sex input[value=F]').click()); await page.waitForTimeout(400);
  await page.evaluate(() => $('.msgDialog:visible').closest('.ui-dialog').find('.ui-dialog-buttonset button').first().click()); await page.waitForTimeout(600);
  const d = await data(page);
  expect(d[1].Sex === 'F' && d[2].Sex === 'M' && await people(page) === 7, JSON.stringify(d.slice(0, 3).map(r => r.Sex)) + await people(page));
});

test('47. editor of the drawing: "Nom" and "Prénom", date of birth, age or year of death', 'fr', async (page) => {
  await template(page, 'nuclear'); await clickId(page, '2');
  const set = async (id, v) => { await page.fill('#' + id, v); await page.press('#' + id, 'Tab'); await page.waitForTimeout(400); };
  await set('id_civil_last', 'Marvelin'); await set('id_civil_first', 'jean'); await set('id_dbirth', '7/7/1938');
  let d = (await data(page))[1];
  expect(d.Name === 'MARVELIN Jean' && d.civil_name === 'MARVELIN Jean' && d.dbirth === '07/07/1938' && String(d.Yob) === '1938' && String(d.Age) === '88', JSON.stringify(d));
  await set('id_dbirth', '31/02/1938');
  expect(await page.isVisible('#id_identity_warn') && (await data(page))[1].dbirth === '07/07/1938', 'a date that does not exist');
  await set('id_dbirth', '07/07/1938');
  await page.evaluate(() => $('#id_status input[value=1]').click()); await page.waitForTimeout(400);
  expect(await page.textContent('#id_age_label') === 'Âge ou année de décès', 'label');
  await set('id_age', '2010'); d = (await data(page))[1];
  expect(String(d.Age) === '72' && d.Deceased === '1' && String(d.Yob) === '1938' && d.dbirth === '07/07/1938', JSON.stringify(d));
  await page.keyboard.press('Escape'); await clickId(page, '3');   // the mother: no year of birth yet
  await page.evaluate(() => $('#id_status input[value=1]').click()); await page.waitForTimeout(400);
  await set('id_age', '2015');
  expect(await page.isVisible('#id_identity_warn') && !(await data(page))[2].Age, 'year of death alone: ' + JSON.stringify((await data(page))[2]));
  await set('id_yob', '1940'); d = (await data(page))[2];
  expect(String(d.Age) === '75' && String(d.Yob) === '1940', JSON.stringify(d));
});

test('48. editor of the drawing: button "CanRisk" (detailed form), its genes, also for someone just added; genetic tests kept by the editor', 'fr', async (page) => {
  await template(page, 'nuclear'); await clickId(page, '1');
  await page.evaluate(() => [...document.querySelectorAll('#node_menu .nm-btn')].find(b => /^Sœur$/.test(b.textContent.trim())).click()); await page.waitForTimeout(150);
  const sister = await page.evaluate(() => gtHistory.current(opts).find(p => p.mother === '3' && p.name !== '1').name);
  await page.keyboard.press('Escape'); await clickId(page, sister);
  await page.fill('#id_civil_last', 'Marvelin'); await page.fill('#id_civil_first', 'Zoé'); await page.press('#id_civil_first', 'Tab'); await page.waitForTimeout(300);
  await page.click('#id_info_tabs [data-info-tab="canrisk"]'); await page.waitForTimeout(400); await page.click('#tablist a[href="#gene_test"]'); await page.selectOption('#brca1_gene_test', 'S'); await page.selectOption('#brca1_gene_test_result', 'P');
  await saveInfo(page);
  const row = (await data(page)).find(r => r.civil_name === 'MARVELIN Zoé');
  expect(row && row.MothID === '3' && row.brca1_gene_test.result === 'P', JSON.stringify(await data(page)));
  expect(await page.inputValue('#id_civil_last') === 'MARVELIN' && await page.inputValue('#id_civil_first') === 'Zoé' && await page.inputValue('#id_name') === row.IndivID, 'editor not refreshed');
  await page.fill('#id_age', '40'); await page.press('#id_age', 'Tab'); await page.waitForTimeout(400);
  const after = (await data(page)).find(r => r.civil_name === 'MARVELIN Zoé');
  expect(String(after.Age) === '40' && after.brca1_gene_test && after.brca1_gene_test.result === 'P', JSON.stringify(after));
});

test('49. picture: the name of the index case above the family, nothing for "Consultant(e)"', 'fr', async (page) => {
  await template(page, 'nuclear');
  const size = async () => { const dl = page.waitForEvent('download'); await page.evaluate(() => $('#png_download').click()); const b = fs.readFileSync(await (await dl).path()).toString('base64');
    return page.evaluate(async b => { const i = new Image(); i.src = 'data:image/jpeg;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
      const top = x.getImageData(0, 0, c.width, 150).data; let ink = 0; for (let k = 0; k < top.length; k += 4) if (top[k] < 100) ink++; return { w: i.naturalWidth, h: i.naturalHeight, ink }; }, b); };
  const plain = await size();
  await page.evaluate(() => { hot.setDataAtRowProp(0, 'civil_name', 'MARVELIN-DURANT Marie-Hélène'); tableTreeSync.toTree(); }); await page.waitForTimeout(400);
  const named = await size();
  expect(named.h > plain.h + 100 && named.ink > 500, JSON.stringify([plain, named]));
});

test('50. CanRisk: a deceased relative with a cancer and no year of birth: an estimate is asked for, written in the file only', 'fr', async (page, alerts) => {
  await template(page, 'extended1');
  await drawRows(page, { 0: { Age: 46, Yob: 1980 }, 1: { Age: 60, Deceased: '1', Disease1: 'cancer_prostate', Age1: 55 }, 4: { Age: 70, Deceased: '1', Disease1: 'cancer_sein', Age1: 50 } });
  const before = JSON.stringify(await data(page));
  await page.evaluate(() => $('#save_canrisk').click()); await page.waitForTimeout(400);
  const asked = await page.evaluate(() => $('#canrisk_yob input').map(function () { return this.value; }).get().join());
  expect(asked === '1952,1924' && !alerts.length, asked + ' ' + alerts);
  await page.fill('#canrisk_yob input >> nth=1', '1990'); await page.click('.gt-info-dialog:visible .gt-tb-primary');
  expect(await page.isVisible('#canrisk_yob .nm-warn'), 'a year that does not fit the age at death');
  await page.fill('#canrisk_yob input >> nth=1', '1926');
  const dl = page.waitForEvent('download'); await page.click('.gt-info-dialog:visible .gt-tb-primary');
  const text = fs.readFileSync(await (await dl).path(), 'utf8');
  expect(canriskRow(text, '2').slice(8, 11).join() === '1,60,1952' && canriskRow(text, '5').slice(8, 11).join() === '1,70,1926', text);
  expect(JSON.stringify(await data(page)) === before, 'table changed');
  // a living relative without an age, in the same window, without an estimate; alone: still blocked (test 7)
  await drawRows(page, { 2: { Disease1: 'cancer_sein', Age1: 50 } });
  await page.evaluate(() => $('#save_canrisk').click()); await page.waitForTimeout(300);
  expect(!alerts.length && await page.evaluate(() => $('#canrisk_yob input').map(function () { return this.value; }).get().join()) === '1952,1924,', JSON.stringify(alerts));
  await page.click('.gt-info-dialog:visible .gt-tb-primary');
  expect(/Mère/.test(await page.textContent('#canrisk_yob .nm-warn')), 'saved without the year of the mother');
  await page.evaluate(() => $('#canrisk_yob').dialog('close'));
  // the year of the two others known: refused, and said
  await drawRows(page, { 1: { Yob: 1952 }, 4: { Yob: 1924 } });
  await page.evaluate(() => $('#save_canrisk').click()); await page.waitForTimeout(300);
  expect(alerts.length === 1 && /Mère/.test(alerts[0]) && !(await page.isVisible('#canrisk_yob')), JSON.stringify(alerts));
});

test('51. CanRisk: the year of birth and the age come from the date of birth; a man keeps no risk factor of a woman', 'fr', async (page) => {
  await template(page, 'nuclear');
  await drawRows(page, { 0: { dbirth: '08/12/1980', Sex: 'M', parity: '2' }, 2: { dbirth: '01/02/1950', Age: 60, Deceased: '1' } });
  const text = await canriskFile(page);
  expect(canriskRow(text, '1').slice(9, 11).join() === '45,1980' && canriskRow(text, '3').slice(9, 11).join() === '60,1950', JSON.stringify(text));
  expect(!/parity/.test(text), 'parity: ' + JSON.stringify(text));
});

test('52. CanRisk, hormone therapy: former (F), current oestrogen only (E), current other or unknown (C); Cancel keeps what was recorded', 'fr', async (page) => {
  await template(page, 'nuclear'); await drawRows(page, { 0: { Age: 60, Yob: 1966 } });
  const press = async (n) => { await page.evaluate(i => $('#mht_use_div').closest('.ui-dialog').find('.ui-dialog-buttonset button').eq(i).click(), n); await page.waitForTimeout(200); };
  const exported = async () => ((await canriskFile(page)).match(/##mht_use=(.*)/) || [])[1];
  const answer = async (recent, type, years) => {
    await info(page, 0);
    if (await page.isVisible('#mht_use_detail')) await page.click('#mht_use_detail'); else await page.selectOption('#mht_use', 'Y');
    await page.check(`input[name=mht_use_5][value=${recent}]`);
    if (type) await page.check(`input[name=mht_use_radio][value=${type}]`);
    await page.fill('#mht_use_yrs', years); await press(0); await saveInfo(page);
    return exported();
  };
  const got = [await answer('No', null, '3'), await answer('Yes', 'KnownEtype', '4'), await answer('Yes', 'KnownCtype', '4'), await answer('Yes', 'KnownOthertype', '4'), await answer('Yes', 'Unknown', '4'), await answer('Yes', 'KnownEtype', '6'), await answer('No', null, '6')];
  expect(got.join('') === 'FECCCEF', got.join(''));
  let d = (await data(page))[0];
  expect(d.mht_use_yrs === 6 && !d.mht_use_type, JSON.stringify(d));
  expect(/substitutif \(arrêté depuis plus de cinq ans\) pendant une durée cumulée de 6 ans\./.test(await page.textContent('#story')), await page.textContent('#story'));
  // Cancel, and "Oui" without the answer
  await info(page, 0); await page.click('#mht_use_detail');
  expect(await page.isChecked('input[name=mht_use_5][value=No]'), 'the answer recorded is shown');
  await page.check('input[name=mht_use_5][value=Yes]'); await press(1);
  expect(await page.inputValue('#mht_use') === 'Y' && /ancien/.test(await page.textContent('#mht_use_detail')), 'cancelled');
  await saveInfo(page); expect(await exported() === 'F', 'F kept');
  await info(page, 2); await page.selectOption('#mht_use', 'Y'); await press(0);
  expect(await page.isVisible('#mht_use_msg'), 'an answer is needed'); await press(1);
  expect(await page.inputValue('#mht_use') === '-', 'nothing recorded'); await saveInfo(page);
  expect(!('mht_use' in (await data(page))[2]), 'mother: ' + JSON.stringify((await data(page))[2]));
  // never; then a family saved by an earlier version ("E" without its type): to be checked
  await info(page, 0); await page.selectOption('#mht_use', 'N'); await saveInfo(page); d = (await data(page))[0];
  expect(await exported() === 'N' && !('mht_use_yrs' in d), JSON.stringify(d));
  await drawRows(page, { 0: { mht_use: 'E' } }); await info(page, 0);
  expect(/à vérifier/.test(await page.textContent('#mht_use_detail')), 'E without its type');
});

// a CanRisk 4 file (28 columns, HOXB13 last), invented family
const canrisk4 = (hoxb13 = '0:0', version = 4) => {
  const row = (name, target, id, f, m, sex, age, yob, bc, brca1, hox) => ['1696', name, target, id, f, m, sex, 0, 0, age, yob, bc, 0, 0, 0, 0, 0, brca1, ...Array(8).fill('0:0'), hox, '0:0:0:0:0'].join('\t');
  return ['##CanRisk ' + version, '##menarche=11', '##parity=1', '##first_live_birth=28', '##oc_use=F:15', '##mht_use=N', '##BMI=19.48', '##alcohol=6.54869916408378', '##menopause=N', '##birads=b', '##height=168', '##TL=Y',
    '##FamID\tName\tTarget\tIndivID\tFathID\tMothID\tSex\tMZtwin\tDead\tAge\tYob\tBC1\tBC2\tOC\tPRO\tPAN\tAshkn\tBRCA1\tBRCA2\tPALB2\tATM\tCHEK2\tBARD1\tRAD51D\tRAD51C\tBRIP1\tHOXB13\tER:PR:HER2:CK14:CK56',
    row('Père', 0, 2, 0, 0, 'M', 72, 1954, 0, '0:0', hoxb13), row('Mère', 0, 3, 0, 0, 'F', 71, 1955, 37, 'S:N', '0:0'), row('Cas', 1, 1, 2, 3, 'F', 44, 1982, 0, 'S:N', '0:0'),
    row('NA', 0, 'eOBH', 0, 0, 'M', 0, 0, 0, '0:0', '0:0'), row('Fils', 0, 'zxyj', 'eOBH', 1, 'M', 16, 2010, 0, '0:0', '0:0')].join('\n');
};
const loadText = async (page, text, name) => { await page.setInputFiles('#submitLoad', { name, mimeType: 'text/plain', buffer: Buffer.from(text) }); await page.waitForTimeout(900); };

test('53. CanRisk 4 file: loaded, with the risk factors, and written back; HOXB13 kept', 'fr', async (page, alerts) => {
  await loadText(page, canrisk4(), 'canrisk4.txt');
  const d = await data(page), me = d.find(r => r.proband);
  expect(d.length === 5 && !alerts.length && me.Name === 'Cas' && me.FathID === '2' && me.brca1_gene_test.result === 'N', JSON.stringify([alerts, d]));
  expect([me.first_birth, me.bmi, me.mdensity, me.hgt, me.tl].join() === '28,19.48,b,168,Y', JSON.stringify(me));
  const story = await page.textContent('#story');
  expect(['est de 6,5 g/j.', "n'est pas ménopausée.", 'a eu une ligature des trompes.'].every(t => story.includes(t)) && !/##/.test(story), story);
  const text = await canriskFile(page);
  expect(/^##CanRisk 4\.0\n/.test(text) && ['first_live_birth=28', 'BMI=19.48', 'birads=b', 'height=168', 'TL=Y'].every(l => text.includes('\n##' + l + '\n')), text);
  await loadText(page, canrisk4('T:HET'), 'canrisk4.txt');
  const v4 = await canriskFile(page);
  expect(/^##CanRisk 4\.0\n/.test(v4) && canriskRow(v4, '2').length === 28 && canriskRow(v4, '2')[26] === 'T:HET', v4);
  await loadText(page, v4, 'again.txt');
  expect((await data(page)).length === 5 && !alerts.length, 'read again: ' + JSON.stringify(alerts));
});

test('54. a file that cannot be read: a message, the family shown unchanged', 'fr', async (page, alerts) => {
  await template(page, 'extended1'); const before = JSON.stringify(await data(page));
  await loadText(page, canrisk4('0:0', 9), 'v9.txt');
  await loadText(page, canrisk4().replace(/\t0:0:0:0:0/, ''), 'colonne.txt');
  await loadText(page, 'bonjour', 'famille.json');
  expect(alerts.length === 3 && alerts.every(a => /^Fichier illisible/.test(a)) && /version 9/.test(alerts[0]) && /27.*expected 28/.test(alerts[1]) && /famille\.json/.test(alerts[2]), JSON.stringify(alerts));
  // a .txt that is no family file is a letter: into the free text, no message of an unreadable file
  await loadText(page, 'bonjour', 'lettre.txt');
  expect(alerts.length === 3 && await page.inputValue('#freeText') === 'bonjour', 'letter: ' + JSON.stringify(alerts));
  expect(JSON.stringify(await data(page)) === before, 'family changed');
});

// "Nom" and "Prénom" are two fields, one value in the data ("DUPONT Marie")
test('55. "Nom" and "Prénom": split and joined, older names unchanged until edited, the same in both editors', 'fr', async (page) => {
  const split = await page.evaluate(() => ['DUPONT Marie', 'DE LA TOUR Anne Laure', 'de LA TOUR Anne', 'MARVELIN-DURANT Marie-Hélène', 'DUPONT J.', 'Martin Paul', 'Le Goff Anne', 'Lucienne', 'DUPONT', '', undefined]
    .map(n => { const p = splitCivilName(n); return p.last + '|' + p.first; }).join(' ; '));
  expect(split === 'DUPONT|Marie ; DE LA TOUR|Anne Laure ; de LA TOUR|Anne ; MARVELIN-DURANT|Marie-Hélène ; DUPONT|J. ; Martin|Paul ; Le Goff|Anne ; |Lucienne ; DUPONT| ; | ; |', split);
  const back = await page.evaluate(() => [['dupont', 'MARIE'], ['Lefèvre', 'jean-pierre'], [' de la  tour ', 'Anne'], ['', 'Anne Marie'], ['Petit', ''], ['', '']]
    .map(([l, f]) => { const j = joinCivilName(l, f), p = splitCivilName(j); return j.replace(/\u00a0/g, '_') + '>' + p.last + '|' + p.first; }).join(' ; '));
  expect(back === 'DUPONT Marie>DUPONT|Marie ; LEFÈVRE Jean-Pierre>LEFÈVRE|Jean-Pierre ; DE LA TOUR Anne>DE LA TOUR|Anne ; Anne_Marie>|Anne Marie ; PETIT>PETIT| ; >|', back);
  await template(page, 'nuclear'); await setRows(page, { 0: { civil_name: 'Martin Paul' } });
  await info(page, 0);
  expect(await page.inputValue('#civil_last') === 'Martin' && await page.inputValue('#civil_first') === 'Paul', 'read');
  await page.fill('#form_id_comment', 'note'); await saveInfo(page);
  expect((await data(page))[0].civil_name === 'Martin Paul', 'not edited: unchanged');
  await info(page, 0); await page.fill('#civil_last', 'durand'); await saveInfo(page);
  let d = (await data(page))[0];
  expect(d.civil_name === 'DURAND Paul' && !Object.keys(d).some(k => /civil_(last|first)/.test(k) || k === ''), JSON.stringify(d));
  await clickId(page, '1'); await page.fill('#id_civil_last', ''); await page.press('#id_civil_last', 'Tab'); await page.waitForTimeout(300);
  await page.fill('#id_civil_first', ''); await page.press('#id_civil_first', 'Tab'); await page.waitForTimeout(400);
  d = (await data(page))[0];
  expect(!d.civil_name && !Object.keys(d).some(k => /civil_(last|first)/.test(k) || k === ''), 'emptied: ' + JSON.stringify(d));
});

test('56. the comment is the last line under a symbol, on the screen, in A4 and on the print; printed with the names by default', 'fr', async (page) => {
  await template(page, 'nuclear');
  await drawRows(page, { 0: { Name: 'DUPONT Marie', civil_name: 'DUPONT Marie', Age: '46', Yob: '1980', dbirth: '01/02/1980', Disease1: 'cancer_sein', Age1: '40', Disease2: 'cancer_ovaire', Age2: '44', comment: 'BRCA2 c.68' },
    1: { Age: '70', Yob: '1956', comment: 'suivi' }, 2: { comment: 'seul' } });
  await page.waitForTimeout(500);
  const lines = (root) => { const out = {}; document.querySelectorAll(root + ' .diagram > g').forEach(g => {
    const t = [...g.querySelectorAll('text.ped_label')].filter(e => e.textContent).map(e => [e.getBBox().y, e.textContent]).sort((a, b) => a[0] - b[0]);
    if (t.some((e, i) => i && e[0] - t[i - 1][0] < 5)) out.overlap = t; if (t.length) out[t[0][1]] = t.map(e => e[1]); }); return out; };
  const check = (o, where) => expect(!o.overlap && JSON.stringify(o['DUPONT Marie']) === '["DUPONT Marie","46 ans","01/02/1980","ca. sein: 40","ca. ovaire: 44","BRCA2 c.68"]'
    && JSON.stringify(o['Père']) === '["Père","70 ans","1956","suivi"]' && JSON.stringify(o['Mère']) === '["Mère","seul"]', where + ': ' + JSON.stringify(o));
  check(await page.evaluate(lines, '#pedigree'), 'screen');
  await page.evaluate(() => { const real = window.open; window.open = function () { const w = real.apply(this, arguments); w.print = function () {}; w.close = function () {}; return w; }; });
  const [pop] = await Promise.all([page.waitForEvent('popup'), page.evaluate(() => $('#print').click())]); await pop.waitForTimeout(400);
  check(await pop.evaluate(lines, 'svg'), 'print');
  expect(await pop.evaluate(() => !document.querySelector('.print-footer')), 'no legend with the names'); await pop.close();
  await page.evaluate(() => $('#a4_toggle').click()); await page.waitForTimeout(500); await a4Idle(page);
  check(await page.evaluate(lines, '#pedigree'), 'A4');
});

// "Nom" and "Prénom" are also two keys of the file: read back as typed, whatever the names
test('57. "Nom" and "Prénom" in the file: read back as typed, older files open, a guess is shown and can be confirmed', 'fr', async (page) => {
  const bad = await page.evaluate(() => { const out = [];
    for (const [l, f, L, F] of [['Dupont Martin', 'Marie Claire', 'DUPONT MARTIN', 'Marie Claire'], ['de la Tour', 'Anne Laure', 'DE LA TOUR', 'Anne Laure'], ['Dupont', 'MARIE Claire', 'DUPONT', 'MARIE Claire'],
      ['Dupont', 'LE Marie', 'DUPONT', 'LE Marie'], ['X Y', 'Marie', 'X Y', 'Marie'], ['Dupont M.', 'Marie', 'DUPONT M.', 'Marie'], ['Dupont 2', 'Marie', 'DUPONT 2', 'Marie'], ['Dupont', 'JP', 'DUPONT', 'JP'], ['Dupont', 'JP Marie', 'DUPONT', 'JP Marie'],
      ['', 'Anne Marie', '', 'Anne Marie'], ['', 'JP', '', 'JP'], ['Dupont Martin', '', 'DUPONT MARTIN', ''], ["N'Guyen", 'Van Anh', "N'GUYEN", 'Van Anh'], ['Dupont', 'Léa', 'DUPONT', 'Léa']]) {
      const o = {}; setCivilName(o, l, f); const p = civilNameParts(JSON.parse(JSON.stringify(o)));
      if (p.last !== L || p.first !== F || !p.sure) out.push([l, f, o, p]); }
    return JSON.stringify(out); });
  expect(bad === '[]', bad);
  const old = await page.evaluate(() => ['DUPONT Marie', 'DUPONT MARTIN Marie Claire', 'DUPONT J.', 'Marie DUPONT', 'Anne-Laure DE LA TOUR', 'Lucienne', 'DUPONT', '', 'Dupont Marie', 'Dupont Martin Marie', 'DUPONT MARIE', 'Dupont JP', 'DUPONT née MARTIN Marie']
    .map(n => { const p = civilNameParts({ civil_name: n }); return p.last + '|' + p.first + (p.sure ? '' : '?'); }).join(' ; '));
  expect(old === 'DUPONT|Marie ; DUPONT MARTIN|Marie Claire ; DUPONT|J. ; DUPONT|Marie ; DE LA TOUR|Anne-Laure ; |Lucienne ; DUPONT| ; | ; Dupont|Marie? ; Dupont|Martin Marie? ; DUPONT MARIE|? ; Dupont|JP? ; DUPONT|née MARTIN Marie?', old);
  expect(await page.evaluate(() => { const p = civilNameParts({ civil_name: 'DURAND Paul', last_name: 'DUPONT', first_name: 'Marie' }); return p.last + '|' + p.first; }) === 'DURAND|Paul', 'civil_name changed elsewhere: the two keys are not used');

  // typed in the drawing's editor, through the table and the file, read in both editors
  await template(page, 'nuclear');
  await clickId(page, '1'); await page.fill('#id_civil_last', 'dupont m.'); await page.press('#id_civil_last', 'Tab'); await page.waitForTimeout(300);
  await page.fill('#id_civil_first', 'MARIE Claire'); await page.press('#id_civil_first', 'Tab'); await page.waitForTimeout(400);
  let d = (await data(page))[0];
  expect(d.civil_name === 'DUPONT M. MARIE Claire' && d.last_name === 'DUPONT M.' && d.first_name === 'MARIE Claire' && d.Name === d.civil_name, JSON.stringify(d));
  expect(!await page.isVisible('#id_civil_check'), 'note shown for a name typed in two fields');
  await page.evaluate(() => $('.ui-dialog-content').dialog('close'));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => $('#exportJson3').click())]);
  const text = require('fs').readFileSync(await dl.path(), 'utf8'), me = JSON.parse(text).find(r => r.proband);
  expect(me.civil_name === 'DUPONT M. MARIE Claire' && me.last_name === 'DUPONT M.' && me.first_name === 'MARIE Claire', 'file: ' + JSON.stringify(me));
  await template(page, 'nuclear'); expect(!(await data(page))[0].last_name, 'template not empty');
  await page.setInputFiles('#submitLoad', { name: 'famille.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await page.waitForTimeout(1200);
  await info(page, 0);
  expect(await page.inputValue('#civil_last') === 'DUPONT M.' && await page.inputValue('#civil_first') === 'MARIE Claire' && !await page.isVisible('#civil_check'), 'read back');
  await saveInfo(page);

  // an older file: the note, nothing changed until confirmed or edited
  await setRows(page, { 0: { civil_name: 'Martin Paul', last_name: undefined, first_name: undefined } });
  await info(page, 0); expect(await page.isVisible('#civil_check'), 'no note'); await saveInfo(page);
  d = (await data(page))[0]; expect(d.civil_name === 'Martin Paul' && !d.last_name, 'changed without editing: ' + JSON.stringify(d));
  await info(page, 0); await page.click('#civil_confirm'); expect(!await page.isVisible('#civil_check'), 'note kept'); await saveInfo(page);
  d = (await data(page))[0]; expect(d.civil_name === 'MARTIN Paul' && d.last_name === 'MARTIN' && d.first_name === 'Paul', 'confirmed: ' + JSON.stringify(d));
  await info(page, 0); await page.fill('#civil_last', ''); await page.fill('#civil_first', ''); await saveInfo(page);
  d = (await data(page))[0]; expect(!d.civil_name && !d.last_name && !d.first_name, 'emptied: ' + JSON.stringify(d));
  await setRows(page, { 0: { civil_name: 'Martin Paul' } }); await page.evaluate(() => tableTreeSync.toTree()); await page.waitForTimeout(500);
  await clickId(page, '1'); expect(await page.isVisible('#id_civil_check'), 'no note in the editor of the drawing');
  await page.click('#id_civil_confirm'); await page.waitForTimeout(400);
  d = (await data(page))[0]; expect(d.civil_name === 'MARTIN Paul' && d.first_name === 'Paul' && !await page.isVisible('#id_civil_check'), 'confirmed in the editor: ' + JSON.stringify(d));
});

// "Décès" ticked: the age of today, worked out from the year of birth, was kept as the age at death ("décédé à 76 ans")
const cell = (page, row, prop, value) => page.evaluate(([r, p, v]) => hot.setDataAtRowProp(r, p, v), [row, prop, value]);
const ages = async (page, row) => { await page.waitForTimeout(450); const r = (await data(page))[row]; return [r.Deceased, r.Age, r.Yob].map(v => (v == null ? '' : String(v))).join('|'); };
test('40. deceased: the age of today is not kept as the age at death (table, editor of the drawing); alive again: the age of today', 'fr', async (page) => {
  await cell(page, 1, 'Yob', '1950'); expect(await ages(page, 1) === '0|76|1950', await ages(page, 1));
  await cell(page, 1, 'Deceased', '1'); expect(await ages(page, 1) === '1||1950', 'ticked: ' + await ages(page, 1));
  await cell(page, 1, 'Age', '2010'); expect(await ages(page, 1) === '1|60|1950', 'year of death: ' + await ages(page, 1));
  await cell(page, 1, 'Deceased', '0'); expect(await ages(page, 1) === '0|76|1950', 'alive again: ' + await ages(page, 1));
  await cell(page, 2, 'Age', '76'); await cell(page, 2, 'Deceased', '1');
  expect(await ages(page, 2) === '1|76|', 'the age typed is the age at death: ' + await ages(page, 2));
  await clickId(page, '2'); await page.locator('#id_status .nm-seg-item').last().click();
  expect(await ages(page, 1) === '1||1950' && await page.inputValue('#id_age') === '', 'editor: ' + await ages(page, 1));
  await page.fill('#id_age', '61'); await page.keyboard.press('Tab');
  expect(await ages(page, 1) === '1|61|1950', 'age at death typed in the editor: ' + await ages(page, 1));
});
test('41. the names typed or pasted in the table of a new page are written on the drawing', 'fr', async (page) => {
  await page.evaluate(() => { sessionStorage.clear(); localStorage.removeItem('genetree_a4'); sessionStorage.setItem('__a4_default', '1'); sessionStorage.setItem('__keep', '1'); window.onbeforeunload = null; });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1000);
  await cell(page, 0, 'Name', 'DURAND Claire'); await cell(page, 1, 'Name', 'Paul'); await page.waitForTimeout(600);
  const names = await page.evaluate(() => [...document.querySelectorAll('#pedigree .ped_name')].map(e => e.textContent).filter(Boolean).sort().join());
  expect(names === 'DURAND Claire,Paul', names);      // "Mère", the name GeneTree gave, stays hidden
});
test('42. two children of unknown sex: "Elle a deux enfants", not pregnancies, also after a change on the drawing', 'fr', async (page) => {
  await page.fill('#freeText', 'Elle a 2 enfants de 12 et 9 ans.'); await page.click('#freeTextAnalyse'); await page.check('#freeTextChildrenOk'); await page.click('#freeTextApply'); await page.waitForTimeout(700);
  await clickId(page, '2'); await page.fill('#id_yob', '1950'); await page.keyboard.press('Tab'); await page.waitForTimeout(500);
  const kids = (await data(page)).filter(r => r.Sex === 'U');
  expect(kids.length === 2 && kids.every(r => !r.Option), JSON.stringify(kids));
  expect(await page.locator('#pedigree .pregnancy-mark').count() === 0, '"P" on the drawing');
  const s = await page.evaluate(() => document.getElementById('story').textContent);
  expect(/Elle a deux enfants : un enfant \(12 ans\), un enfant \(9 ans\)\./.test(s), s);
});

(async () => {
  const b = await chromium.launch(); let failed = 0;
  const only = process.argv[3];                                    // a part of the name, to run a few tests
  for (const t of tests.filter(x => !only || new RegExp(only).test(x.name))) {
    const { ctx, page, errors, alerts } = await openTool(b, url, t.lang);
    try {
      await t.fn(page, alerts);
      expect(!errors.length, 'page errors: ' + errors.join(' | '));
      console.log('PASS ' + t.name);
    } catch (e) { failed++; console.log('FAIL ' + t.name + '\n     ' + e.message.split('\n')[0]); }
    await ctx.close();
  }
  const run = tests.filter(x => !only || new RegExp(only).test(x.name)).length; console.log(`${run - failed}/${run} passed`); await b.close(); process.exit(failed ? 1 : 0);
})();
