// The questionnaire of the patient page: cards without the step-by-step dialog,
// yes / no questions, a single "age or year of diagnosis" field, warnings, comment.
// usage: node questionnaire.js <page url>
const { runTests, pedigree } = require('./harness');
const { openPanel, editField, addRelatives, fillIndexFields, fillCard } = require('./drive_common');
const url = process.argv[2];

const rows = (page, hot) => page.evaluate(h => window[h].getSourceData(), hot);
const visible = (page, sel) => page.locator(sel).isVisible();
const message = (page, table, row, prop) => page.evaluate(([t, r, p]) => {
  const m = document.querySelector(`${t} [data-row="${r}"] [data-prop="${p}"] .pt-msg`); return m && m.style.display !== 'none' ? m.textContent : '';
}, [table, row, prop]);
const tests = [];
const test = (name, lang, fn) => tests.push({ name, lang, fn });
function expect(cond, msg) { if (!cond) throw new Error(msg); }

test('the number of children shows the cards at once, named "Enfant 1", "Enfant 2" (no dialog)', 'fr', async (page) => {
  await addRelatives(page, 'children', [{}, {}]);
  const names = (await rows(page, 'hotChildren')).map(r => r.Name);
  const dialogs = await page.locator('.ui-dialog:visible').count();
  expect(JSON.stringify(names) === '["Enfant 1","Enfant 2"]' && dialogs === 0, JSON.stringify(names) + ', open dialogs: ' + dialogs);
});

test('a default name follows the sex; a name typed by the patient is kept', 'fr', async (page) => {
  await addRelatives(page, 'children', [{ sex: 'F' }, {}]);
  await editField(page, 'children', 1, 'Name', 'Paul');
  await editField(page, 'children', 1, 'Sex', 'M');
  await editField(page, 'children', 0, 'Sex', 'M');
  const names = (await rows(page, 'hotChildren')).map(r => r.Name);
  expect(JSON.stringify(names) === '["Fils 1","Paul"]', JSON.stringify(names));
});

test('default names are numbered per sex: Sœur 1, Frère 1, Sœur 2', 'fr', async (page) => {
  await addRelatives(page, 'siblings', [{ sex: 'F' }, { sex: 'M' }, {}, {}]);
  let names = (await rows(page, 'hotSiblings')).map(r => r.Name);
  expect(JSON.stringify(names) === '["Sœur 1","Frère 1","Frère/Sœur 1","Frère/Sœur 2"]', 'first: ' + JSON.stringify(names));
  await editField(page, 'siblings', 2, 'Sex', 'F');
  await editField(page, 'siblings', 0, 'Name', 'Marie');
  await editField(page, 'siblings', 3, 'Sex', 'F');
  names = (await rows(page, 'hotSiblings')).map(r => r.Name);
  expect(JSON.stringify(names) === '["Marie","Frère 1","Sœur 2","Sœur 3"]', 'then: ' + JSON.stringify(names));
  await editField(page, 'siblings', 2, 'Sex', 'M');
  names = (await rows(page, 'hotSiblings')).map(r => r.Name);
  expect(JSON.stringify(names) === '["Marie","Frère 1","Frère 2","Sœur 2"]', 'after a change of sex: ' + JSON.stringify(names));
});

test('fewer relatives: empty cards removed; filled cards only after confirmation', 'fr', async (page, answers) => {
  await addRelatives(page, 'siblings', [{}, {}, { yob: '1990' }]);
  await page.fill('#siblings_input', '2'); await page.keyboard.press('Tab'); await page.waitForTimeout(200);
  expect((await rows(page, 'hotSiblings')).length === 3 && await page.inputValue('#siblings_input') === '3', 'filled card removed without confirmation');
  answers.confirm = true;
  await page.fill('#siblings_input', '1'); await page.keyboard.press('Tab'); await page.waitForTimeout(200);
  expect((await rows(page, 'hotSiblings')).length === 1, 'cards not removed after confirmation');
  answers.confirm = false;
  await page.fill('#siblings_input', '2'); await page.keyboard.press('Tab'); await page.waitForTimeout(200);
  await page.fill('#siblings_input', '1'); await page.keyboard.press('Tab'); await page.waitForTimeout(200);
  expect((await rows(page, 'hotSiblings')).length === 1, 'empty card not removed');
});

test('cancer question: the site and the "age or year" field appear on a yes only', 'fr', async (page) => {
  await addRelatives(page, 'siblings', [{ sex: 'F' }]);
  const box = '#hotSiblings [data-row="0"]';
  const q = await page.locator(`${box} [data-prop=K1] .pt-label`).innerText();
  expect(q === 'Cette sœur a-t-elle eu un cancer ?', 'question: ' + q);
  expect(!await visible(page, `${box} [data-prop=Disease1]`) && !await visible(page, `${box} [data-prop=Dx1]`), 'fields shown before the yes');
  await editField(page, 'siblings', 0, 'K1', '1');
  const label = await page.locator(`${box} [data-prop=Dx1] .pt-label`).innerText();
  expect(await visible(page, `${box} [data-prop=Disease1]`) && label === 'Âge ou année du diagnostic', 'after yes: ' + label);
  expect(!await visible(page, `${box} [data-prop=Disease2]`) && await page.locator(`${box} [data-prop=K2] .pt-label`).innerText() === 'A-t-elle eu un autre cancer ?', 'second question');
});

test('parents and grandparents: "Votre père a-t-il eu un cancer ?"...', 'fr', async (page) => {
  const qs = await page.evaluate(() => ['#hotParents', '#hotGpp', '#hotGpm'].flatMap(t => [0, 1].map(r => document.querySelector(`${t} [data-row="${r}"] [data-prop=K1] .pt-label`).textContent)));
  expect(JSON.stringify(qs) === JSON.stringify(['Votre père a-t-il eu un cancer ?', 'Votre mère a-t-elle eu un cancer ?',
    'Votre grand-père paternel a-t-il eu un cancer ?', 'Votre grand-mère paternelle a-t-elle eu un cancer ?',
    'Votre grand-père maternel a-t-il eu un cancer ?', 'Votre grand-mère maternelle a-t-elle eu un cancer ?']), JSON.stringify(qs));
  const sexShown = await page.evaluate(() => [...document.querySelectorAll('#hotParents [data-prop=Sex], #hotGpp [data-prop=Sex]')].some(e => e.style.display !== 'none'));
  expect(!sexShown, 'the sex of parents and grandparents is asked');
});

test('uncles and aunts: same card as brothers and sisters, second cancer sent', 'fr', async (page) => {
  await addRelatives(page, 'motherSiblings', [{ sex: 'M', yob: '1950', d1: 'cancer_colon', a1: '2010', d2: 'cancer_prostate', a2: '70' }]);
  expect(await page.locator('#hotMotherSiblings [data-prop=K1] .pt-label').innerText() === 'Cet oncle a-t-il eu un cancer ?', 'question');
  const u = (await pedigree(page)).find(r => r.Name === 'Oncle maternel 1');
  expect(u.FathID === '6' && u.MothID === '7' && u.Disease1 === 'cancer_colon' && u.Age1 === 60 && u.Year1 === 2010 && u.Disease2 === 'cancer_prostate' && u.Age2 === 70,
    JSON.stringify(u));
  expect(!('K1' in u) && !('Dx1' in u) && !('NameAuto' in u), 'questionnaire fields sent: ' + JSON.stringify(u));
});

test('age and year of birth are calculated from each other', 'fr', async (page) => {
  await addRelatives(page, 'children', [{ age: '20' }, { yob: '2010' }]);
  const r = await rows(page, 'hotChildren');
  expect(r[0].Yob === 2006 && r[1].Age === 16, JSON.stringify(r.map(x => [x.Age, x.Yob])));
});

test('year of birth checks: range, children after the patient, parents before', 'fr', async (page) => {
  await page.click('#dbirth'); await page.keyboard.type('15031980'); await page.keyboard.press('Tab');
  await addRelatives(page, 'children', [{ yob: '3000' }, { yob: '1985' }, { yob: '2005' }]);
  const r = await rows(page, 'hotChildren');
  expect(r[0].Age == null, '3000 gave an age: ' + r[0].Age);
  const m = [await message(page, '#hotChildren', 0, 'Yob'), await message(page, '#hotChildren', 1, 'Yob'), await message(page, '#hotChildren', 2, 'Yob')];
  expect(/entre 1900 et 2026/.test(m[0]) && /au moins 12 ans après vous/.test(m[1]) && m[2] === '', JSON.stringify(m));
  await openPanel(page, 'parents');
  await editField(page, 'parents', 0, 'Yob', '1975');
  expect(/au moins 12 ans avant vous/.test(await message(page, '#hotParents', 0, 'Yob')), 'parent too young not flagged');
  await editField(page, 'parents', 0, 'Yob', '1950');
  await openPanel(page, 'gpp');
  await editField(page, 'gpp', 0, 'Yob', '1945');
  expect(/avant votre parent/.test(await message(page, '#hotGpp', 0, 'Yob')), 'grandparent too young not flagged');
  await editField(page, 'gpp', 0, 'Age', '130');
  expect(/entre 0 et 120/.test(await message(page, '#hotGpp', 0, 'Age')), 'age 130 not flagged');
});

test('diagnosis checks: before birth, in the future, above the age', 'fr', async (page) => {
  await addRelatives(page, 'siblings', [{ yob: '1990', d1: 'cancer_sein', a1: '1985' }, { yob: '1990', d1: 'cancer_sein', a1: '2030' }, { yob: '1990', d1: 'cancer_sein', a1: '50' }, { yob: '1990', d1: 'cancer_sein', a1: '30' }]);
  const m = [];
  for (let i = 0; i < 4; i++) m.push(await message(page, '#hotSiblings', i, 'Dx1'));
  expect(/précéder la naissance/.test(m[0]) && /dans le futur/.test(m[1]) && /dépasse l'âge/.test(m[2]) && m[3] === '', JSON.stringify(m));
});

test('date of birth: an impossible or incomplete date is flagged', 'fr', async (page) => {
  await page.click('#dbirth'); await page.keyboard.type('31021980'); await page.keyboard.press('Tab');
  expect(await page.isVisible('#dbirth_msg'), 'no message for 31/02/1980 (' + await page.inputValue('#dbirth') + ')');
  await page.click('#dbirth'); await page.keyboard.press('Control+A'); await page.keyboard.press('Delete');
  await page.keyboard.type('28021980'); await page.keyboard.press('Tab');
  expect(await page.inputValue('#dbirth') === '28/02/1980', 'typed: ' + await page.inputValue('#dbirth'));
  expect(!await page.isVisible('#dbirth_msg'), 'message for a valid date');
});

test('patient\'s cancers: "another cancer?" adds and removes a block; year converted with the date of birth', 'fr', async (page, answers) => {
  await page.click('#dbirth'); await page.keyboard.type('15031980'); await page.keyboard.press('Tab');
  await page.check('#cancer_Yes');
  await editField(page, 'cancer', 0, 'Cancer', 'cancer_sein');
  await editField(page, 'cancer', 0, 'Dx', '2015');
  expect((await rows(page, 'hotCancer')).length === 1, 'a spare block is shown');
  await editField(page, 'cancer', 0, 'More', '1');
  await editField(page, 'cancer', 1, 'Cancer', 'cancer_ovaire');
  await editField(page, 'cancer', 1, 'Dx', '44');
  let p = (await pedigree(page))[0];
  expect(p.Disease1 === 'cancer_sein' && p.Age1 === 35 && p.Disease2 === 'cancer_ovaire' && p.Age2 === 44, JSON.stringify(p));
  await editField(page, 'cancer', 0, 'More', '0');                 // cancelled: the second cancer is kept
  expect((await rows(page, 'hotCancer')).length === 2 && (await rows(page, 'hotCancer'))[0].More === '1', 'second cancer removed without confirmation');
  answers.confirm = true;
  await editField(page, 'cancer', 0, 'More', '0');
  p = (await pedigree(page))[0];
  expect((await rows(page, 'hotCancer')).length === 1 && !p.Disease2, 'second cancer still there');
});

test('a group answered "no" after filling it in is not sent', 'fr', async (page) => {
  await addRelatives(page, 'siblings', [{ sex: 'M', yob: '1970' }]);
  await page.check('#siblings_No');
  expect(!(await pedigree(page)).some(r => r.Name === 'Frère 1'), 'brother sent');
});

test('the comment is the last section of the questionnaire, and is sent', 'fr', async (page) => {
  const last = await page.evaluate(() => { const p = [...document.querySelectorAll('#accordion > .panel')]; return p[p.length - 1].contains(document.getElementById('form_id_comment')); });
  const inHistory = await page.evaluate(() => document.getElementById('collapse1').contains(document.getElementById('form_id_comment')));
  expect(last && !inHistory, 'comment not at the end');
  await fillIndexFields(page, { index: { name: 'Anne', sex: 'F', comment: 'rien' } });
  expect((await pedigree(page))[0].comment === 'rien', 'comment not sent');
});

test('a whole family: what is sent to the pedigree', 'fr', async (page) => {
  await fillIndexFields(page, { index: { name: 'Dupont Anne', dbirth: '15/03/1980', sex: 'F', comment: 'note' } });
  await openPanel(page, 'cancer'); await page.check('#cancer_Yes');
  await editField(page, 'cancer', 0, 'Cancer', 'cancer_sein'); await editField(page, 'cancer', 0, 'Dx', '42');
  await addRelatives(page, 'children', [{ sex: 'M', yob: '2008' }]);
  await addRelatives(page, 'siblings', [{ sex: 'F', yob: '1978', d1: 'cancer_ovaire', a1: '45' }]);
  await openPanel(page, 'parents');
  await fillCard(page, 'parents', 1, { dead: true, yob: '1950', age: '62', d1: 'cancer_sein', a1: '1995' });
  await addRelatives(page, 'fatherSiblings', [{ sex: 'M', age: '70' }]);
  const ped = await pedigree(page);
  const brief = ped.map(r => [r.IndivID, r.Name, r.FathID, r.MothID, r.Sex, r.Deceased, r.Yob, r.Age, r.Disease1 || '', r.Age1 == null ? '' : r.Age1].join('|'));
  const expected = [
    '1|DUPONT Anne|2|3|F|0|1980|46|cancer_sein|42',
    '2|Père|4|5|M|0|||| ',
    '3|Mère|6|7|F|1|1950|62|cancer_sein|45',
    '4|Grand-père paternel|0|0|M|0||||', '5|Grand-mère paternelle|0|0|F|0||||',
    '6|Grand-père maternel|0|0|M|0||||', '7|Grand-mère maternelle|0|0|F|0||||',
    '8|Conjoint|0|0|M|0||||',
    '9|Fils 1|8|1|M|0|2008|18||',
    '10|Sœur 1|2|3|F|0|1978|48|cancer_ovaire|45',
    '11|Oncle paternel 1|4|5|M|0|1956|70||'].map(s => s.trim());
  const got = brief.map(s => s.trim());
  expect(JSON.stringify(got) === JSON.stringify(expected), '\n' + got.join('\n'));
});

test('language switch: default names and questions follow, typed names are kept', 'fr', async (page) => {
  await addRelatives(page, 'children', [{ sex: 'F' }, {}]);
  await editField(page, 'children', 1, 'Name', 'Paul');
  await page.evaluate(() => $('#LangSetterEng').click()); await page.waitForTimeout(1500);
  const names = (await rows(page, 'hotChildren')).map(r => r.Name);
  const q = await page.locator('#hotChildren [data-row="0"] [data-prop=K1] .pt-label').innerText();
  expect(JSON.stringify(names) === '["Daughter 1","Paul"]' && q === 'Has this child had cancer?', JSON.stringify([names, q]));
});

test('"Autre, précisez": the cancer typed by the patient is kept and sent', 'fr', async (page) => {
  await addRelatives(page, 'siblings', [{ sex: 'M', yob: '1970' }]);
  await editField(page, 'siblings', 0, 'K1', '1');
  await page.locator('#hotSiblings [id$="-r0-Disease1"]').click();
  await page.locator('#cancerList2').waitFor({ state: 'visible' });
  await page.click('#other_cancer_ok');                                     // nothing typed: the list stays open
  expect(await page.isVisible('#cancerList2'), 'list closed without a cancer');
  await page.fill('#other_cancer_input', '  lymphome   hodgkinien ');
  await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  expect(!await page.isVisible('#cancerList2'), 'list still open after Enter');
  const shown = await page.locator('#hotSiblings [id$="-r0-Disease1"]').inputValue();
  expect((await rows(page, 'hotSiblings'))[0].Disease1 === 'lymphome hodgkinien' && shown === 'Lymphome hodgkinien', JSON.stringify([(await rows(page, 'hotSiblings'))[0].Disease1, shown]));
  await page.locator('#hotSiblings [id$="-r0-Disease1"]').click();         // reopened: the typed cancer is there to correct
  expect(await page.inputValue('#other_cancer_input') === 'lymphome hodgkinien', 'not prefilled: ' + await page.inputValue('#other_cancer_input'));
  await page.fill('#other_cancer_input', 'lymphome'); await page.click('#other_cancer_ok'); await page.waitForTimeout(200);
  await editField(page, 'siblings', 0, 'Dx1', '40');
  const b = (await pedigree(page)).find(r => r.Name === 'Frère 1');
  expect(b.Disease1 === 'lymphome' && b.Age1 === 40, JSON.stringify(b));
  await page.locator('#hotSiblings [id$="-r0-Disease1"]').click();         // a cancer of the list: the field is empty
  expect(await page.inputValue('#other_cancer_input') === 'lymphome', 'typed cancer not shown');
  await page.locator('#cancerList2 input[name=cancerListradio]').first().click(); await page.waitForTimeout(200);
  await page.locator('#hotSiblings [id$="-r0-Disease1"]').click();
  expect(await page.inputValue('#other_cancer_input') === '', 'field not emptied for a cancer of the list');
});

test('"Other, please specify" in English, and for the patient\'s own cancer', 'eng', async (page) => {
  await page.check('#cancer_Yes');
  await page.locator('#hotCancer [id$="-r0-Cancer"]').click();
  await page.locator('#cancerList2').waitFor({ state: 'visible' });
  const label = await page.locator('label[for=other_cancer_input]').innerText();
  await page.fill('#other_cancer_input', 'thyroid cancer'); await page.click('#other_cancer_ok'); await page.waitForTimeout(200);
  await editField(page, 'cancer', 0, 'Dx', '35');
  const p = (await pedigree(page))[0];
  expect(label === 'Other, please specify:' && p.Disease1 === 'thyroid cancer' && p.Age1 === 35, JSON.stringify([label, p.Disease1, p.Age1]));
});

test('"Décédé(e)" ticked after the year of birth: the age of today is not sent as the age at death', 'fr', async (page) => {
  await addRelatives(page, 'siblings', [{ sex: 'M', yob: '1950' }, { sex: 'F', age: '70' }]);
  await editField(page, 'siblings', 0, 'Deceased'); await editField(page, 'siblings', 1, 'Deceased');
  const r = await rows(page, 'hotSiblings');
  expect(r[0].Yob === 1950 && !r[0].Age && r[1].Age === 70 && !r[1].Yob, JSON.stringify(r.map(x => [x.Age, x.Yob])));
});

test('the year of a diagnosis without the year of birth is sent as a year, for each cancer; "92 ans" is an age', 'fr', async (page) => {
  await addRelatives(page, 'siblings', [{ sex: 'F', d1: 'cancer_ovaire', a1: '2001', d2: 'cancer_sein', a2: '2010' }, { age: '92 ans' }]);
  const p = await pedigree(page), a = p.find(r => r.Name === 'Sœur 1'), b = p.find(r => r.Sex === 'U' && !r.proband);
  expect(a.Age1 === 2001 && a.Age2 === 2010 && !a.comment, JSON.stringify(a));
  expect(b.Age === 92 && b.Yob === 2026 - 92, JSON.stringify(b));
});

test('general genetics: no question speaks of cancer, the list of health problems, the address; the answers kept when it changes', 'fr', async (page) => {
  await page.fill('#civil_first', 'Tom');
  await page.click('label[for=consultation_general]'); await page.waitForTimeout(200);
  expect(/consultation=generale/.test(page.url()) && await page.inputValue('#civil_first') === 'Tom', page.url());
  const text = () => page.evaluate(() => document.getElementById('questionnaire_col').textContent.replace(/un risque de cancer/, ''));
  expect(!/cancer/i.test(await text()), (await text()).match(/.{0,60}cancer.{0,30}/i));
  await page.check('#cancer_Yes');
  await page.locator('#hotCancer [id$="-r0-Cancer"]').click(); await page.waitForTimeout(300);
  await page.locator('#cancerList2 input[value="épilepsie"]').click();
  expect((await pedigree(page))[0].Disease1 === 'épilepsie', JSON.stringify((await pedigree(page))[0]));
  await page.click('label[for=consultation_onco]'); await page.waitForTimeout(200);
  expect(!/consultation=/.test(page.url()) && await page.innerText('#ui_cancer') === 'Avez-vous eu un cancer ?' && (await rows(page, 'hotCancer'))[0].Cancer === 'épilepsie', 'back to a cancer');
});

test('general genetics, opened by its address, in English; the other language keeps it', 'eng', async (page) => {
  await page.goto(url + '?consultation=generale', { waitUntil: 'networkidle' }); await page.waitForTimeout(400);
  expect(await page.innerText('#ui_cancer') === 'Have you ever had a serious health problem?', await page.innerText('#ui_cancer'));
  await page.evaluate(() => document.getElementById('LangSetterFr').click()); await page.waitForTimeout(700);
  expect(await page.innerText('#ui_cancer') === 'Avez-vous eu un problème de santé important ?' && /^Suite : Vos enfants$/.test(await page.locator('.pq-next').first().textContent()), await page.innerText('#ui_cancer'));
});

test('general genetics: miscarriages and related parents in the family; the file does not speak of a cancer consultation', 'fr', async (page) => {
  await page.click('label[for=consultation_general]');
  await page.click('label[for=index_id_sex_1]');
  await openPanel(page, 'children'); await page.fill('#losses_input', '2'); await page.keyboard.press('Tab');
  await openPanel(page, 'parents'); await page.click('label[for=related_Yes]');
  const p = await pedigree(page), lost = p.filter(r => r.Option === 'FCS');
  expect(lost.length === 2 && lost.every(r => r.MothID == 1 && p.some(q => q.IndivID === r.FathID && q.Sex === 'M')), JSON.stringify(lost));
  expect(p.find(r => r.IndivID === '2').consanguineous === '3', JSON.stringify(p[1]));
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#exportPatientFile')]);
  const saved = JSON.parse(require('fs').readFileSync(await file.path(), 'utf8'));
  expect(saved[0].consultation === 'generale' && /^maladie : sans réponse$/.test(saved.find(r => r.name === '3').comment), JSON.stringify(saved.slice(0, 3)));
});

test('half-brothers and half-sisters: the children of one other partner of the father, of the mother; no answer: the same parents', 'fr', async (page) => {
  await addRelatives(page, 'siblings', [{ sex: 'M' }, { sex: 'F' }, { sex: 'F' }, { sex: 'M' }]);
  const same = async (row, v) => { await page.locator(`#hotSiblings [data-row="${row}"] [id$="-Parents"] input[value="${v}"]`).click(); await page.waitForTimeout(100); };
  await same(0, 'M'); await same(1, 'P'); await same(2, 'P');
  const p = await pedigree(page), by = n => p.find(r => r.Name === n);
  const her = by('Autre conjoint de la mère'), his = by('Autre conjointe du père');
  expect(her.Sex === 'M' && his.Sex === 'F' && by('Frère 1').FathID === her.IndivID && by('Frère 1').MothID === '3', JSON.stringify(by('Frère 1')));
  expect(['Sœur 1', 'Sœur 2'].every(n => by(n).MothID === his.IndivID && by(n).FathID === '2') && by('Frère 2').FathID === '2' && by('Frère 2').MothID === '3', JSON.stringify(p));
  expect(!p.some(r => 'Parents' in r), 'the answer is in the file');
});

test('before one year: "3 mois" typed as an age, or 0 then what is more precise; in the comment for the doctor', 'fr', async (page) => {
  await page.click('label[for=consultation_general]'); await page.click('label[for=index_id_sex_1]');
  await page.check('#cancer_Yes'); await page.locator('#hotCancer [id$="-r0-Cancer"]').click(); await page.waitForTimeout(300); await page.locator('#cancerList2 input[value="épilepsie"]').click();
  await page.locator('#hotCancer [id$="-r0-Dx"]').fill('3 mois'); await page.keyboard.press('Tab');
  await addRelatives(page, 'siblings', [{ sex: 'M', dead: true, yob: '2023' }, { sex: 'F', age: '18 mois' }, { sex: 'F', age: '7' }]);
  const box = '#hotSiblings [data-row="0"]', label = () => page.locator(`${box} [data-prop=Age] .pt-label`).innerText();
  expect(await label() === 'Âge au décès (0 avant 1 an)' && !await visible(page, `${box} [data-prop=AgeP]`), await label());
  await editField(page, 'siblings', 0, 'Age', '0'); expect(await visible(page, `${box} [data-prop=AgeP]`), 'nothing to be more precise');
  await editField(page, 'siblings', 0, 'AgeP', '2');                     // a number alone: months
  const said = (await pedigree(page)), by = n => said.find(r => r.Name === n);
  expect(!await page.evaluate(() => [...document.querySelectorAll('.pt-msg')].some(m => m.textContent)), 'an age in months refused');
  expect(String(said[0].Age1) === '0' && said[0].comment === 'début à 3 mois', JSON.stringify(said[0]));
  expect(by('Frère 1').Age === 0 && /décès à 2 mois/.test(by('Frère 1').comment), JSON.stringify(by('Frère 1')));
  expect(by('Sœur 1').Age === 1 && by('Sœur 1').Yob === 2025 && /âge : 18 mois/.test(by('Sœur 1').comment), JSON.stringify(by('Sœur 1')));
  expect(!said.some(r => 'AgeP' in r || 'Dx1P' in r), 'the answer as typed is in the file');
  await editField(page, 'siblings', 0, 'Age', '4');
  expect(!await visible(page, `${box} [data-prop=AgeP]`) && !/mois/.test((await pedigree(page)).find(r => r.Name === 'Frère 1').comment || ''), 'months kept beside 4 years');
});

test('general genetics: an ongoing pregnancy, the miscarriages of the parents; the pregnancy of the mother for a child only', 'fr', async (page) => {
  expect(!await page.isVisible('#pregnancy_div'), 'asked for a cancer consultation');
  await page.click('label[for=consultation_general]'); await page.click('label[for=index_id_sex_1]');
  await openPanel(page, 'children'); await page.click('label[for=pregnancy_Yes]'); await page.fill('#pregnancy_input', '13'); await page.keyboard.press('Tab');
  await openPanel(page, 'siblings'); expect(!await page.isVisible('#parentPregnancy_div'), 'asked of an adult');
  await page.fill('#parentLosses_input', '1'); await page.keyboard.press('Tab');
  let p = await pedigree(page), g = p.find(r => r.Option === 'Grossesse'), lost = p.filter(r => r.Option === 'FCS');
  expect(g && g.MothID == 1 && g.comment === '13 SA' && p.some(r => r.IndivID === g.FathID && r.Sex === 'M'), JSON.stringify(g));
  expect(lost.length === 1 && lost[0].FathID === '2' && lost[0].MothID === '3', JSON.stringify(lost));
  await openPanel(page, 'cancer'); await page.click('#dbirth'); await page.waitForTimeout(200); await page.keyboard.type('02032024'); await page.keyboard.press('Tab');
  await openPanel(page, 'siblings'); await page.click('label[for=parentPregnancy_Yes]'); await page.fill('#parentPregnancy_input', '20'); await page.keyboard.press('Tab');
  p = await pedigree(page); expect(p.some(r => r.Option === 'Grossesse' && r.MothID === '3' && r.comment === '20 SA'), JSON.stringify(p.filter(r => r.Option)));
  expect(await page.evaluate(() => [...document.querySelectorAll('.pregnancy-mark')].length) === 2, 'the pregnancies are not marked on the drawing');
});

test('"Suite : …" opens the next part', 'fr', async (page) => {
  await page.locator('.pq-next:visible').click(); await page.waitForTimeout(900);
  const open = await page.evaluate(() => [...document.querySelectorAll('#accordion .panel-collapse.in')].map(e => e.id).join());
  expect(open === 'collapse2' && await page.locator('.pq-next:visible').textContent() === 'Suite : Vos frères et sœurs', open);
});

// ---------- audit of the three journeys (2027-01-01) ----------
const fs = require('fs');
const fileOf = async page => {
  await page.waitForTimeout(500);
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('#exportPatientFile')]);
  return JSON.parse(fs.readFileSync(await d.path(), 'utf8'));
};
const toEnglish = async page => { await page.evaluate(() => updateLangage('fr', 'eng')); await page.waitForTimeout(1200); };

test('an age and a year of birth both typed, a year apart (before the birthday): both kept; else one follows the other', 'fr', async (page) => {
  await addRelatives(page, 'siblings', [{ age: '40', yob: '1985' }, { yob: '1985', age: '40' }, { age: '40', yob: '1970' }, { age: '40' }].map(p => ({ age: p.age })));
  const r = async i => (await rows(page, 'hotSiblings'))[i];
  await editField(page, 'siblings', 0, 'Yob', '1985');
  expect((await r(0)).Age === 40 && (await r(0)).Yob === 1985, 'the age, then the year: ' + JSON.stringify(await r(0)));
  await editField(page, 'siblings', 0, 'Yob', '1986');
  expect((await r(0)).Age === 40, 'the year of this year\'s birthday: ' + JSON.stringify(await r(0)));
  await editField(page, 'siblings', 1, 'Yob', '1970');
  expect((await r(1)).Age === 56, 'another year: the age follows: ' + JSON.stringify(await r(1)));
  await editField(page, 'siblings', 1, 'Age', '55');
  expect((await r(1)).Yob === 1970, 'the year, then the age: ' + JSON.stringify(await r(1)));
  // worked out from the age: said so in the file, not for a year that was typed
  const p = await pedigree(page);
  expect(p.filter(x => x.yob_from_age).length === 2 && p.filter(x => x.Yob == 1970)[0].yob_from_age === undefined, JSON.stringify(p.map(x => [x.Name, x.Yob, x.yob_from_age])));
});

test('"vers 30", "environ 45": the number, drawn "~30 ans"; the box beside the age; the words of a diagnosis in the comment', 'fr', async (page) => {
  await page.click('label[for=index_id_sex_1]');
  await addRelatives(page, 'siblings', [{ sex: 'F', age: 'vers 30' }, { sex: 'M', dead: true, age: 'une vingtaine' }, { sex: 'F', age: '60', d1: 'cancer_sein', a1: 'environ 45' }, { sex: 'M', age: '50' }]);
  await editField(page, 'siblings', 3, 'Age', '51');
  await page.locator('#hotSiblings [data-row="3"] [data-prop=AgeAbout] input').click();
  const file = await fileOf(page), of = n => file.find(p => p.display_name === n);
  expect(String(of('Sœur 1').age) === '30' && of('Sœur 1').age_approx === '30' && String(of('Frère 1').age) === '20' && of('Frère 1').age_approx === '20' && of('Frère 2').age_approx === '51', JSON.stringify(file));
  expect(String(of('Sœur 2').cancer_sein_diagnosis_age) === '45' && of('Sœur 2').comment === 'diagnostic à environ 45 ans' && !of('Sœur 2').age_approx, JSON.stringify(of('Sœur 2')));
  const labels = await page.evaluate(() => [...document.querySelectorAll('#pedigree .ped_label')].map(t => t.textContent));
  expect(['~30 ans', '~20 ans', '~51 ans', '60 ans'].every(t => labels.some(l => l.includes(t))), labels.join('|'));
  const told = await page.evaluate(f => buildStoryText(f), file);
  expect(/âgée? d'environ 30 ans|environ 30 ans/.test(told) && /décédé vers 20 ans/.test(told), told);
});

test('children of several unions: asked from two children; one other parent for each; a child without an answer is said so', 'fr', async (page) => {
  await page.click('label[for=index_id_sex_1]');
  await addRelatives(page, 'children', [{ sex: 'F' }]);
  expect(!await page.isVisible('#sameParent_div'), 'asked for one child');
  await page.fill('#children_input', '4'); await page.keyboard.press('Tab'); await page.waitForTimeout(300);
  expect(await page.isVisible('#sameParent_div') && !await visible(page, '#hotChildren [data-row="0"] [data-prop=Union]'), 'not asked, or asked of each child too soon');
  let p = await pedigree(page); expect(p.filter(r => /^Conjoint/.test(r.Name)).length === 1, 'one partner by default');
  await page.click('label[for=sameParent_No]');
  for (const [i, v] of [[0, '1'], [1, '1'], [2, '2']]) await page.locator(`#hotChildren [data-row="${i}"] [data-prop=Union] input[value="${v}"]`).click();
  p = await pedigree(page);
  const kids = p.filter(r => String(r.MothID) === '1'), father = i => p.find(r => r.IndivID === kids[i].FathID).Name;
  expect(JSON.stringify(kids.map((k, i) => father(i))) === '["Conjoint","Conjoint","Conjoint 2","Conjoint"]', JSON.stringify(kids));
  for (let i = 1; i < 4; i++) await editField(page, 'children', i, 'Sex', 'M');
  const file = await fileOf(page);
  expect(/autre parent : sans réponse/.test(file.find(x => x.display_name === 'Fils 3').comment) && !/autre parent/.test(file.find(x => x.display_name === 'Fils 1').comment || '') && !/_unanswered/.test(JSON.stringify(file)), JSON.stringify(file));
  const told = await page.evaluate(f => buildStoryText(f), file);
  expect(/deux unions/.test(told) && !/autre parent/.test(told), told);
  const kept = await page.evaluate(() => JSON.parse(sessionStorage.getItem('patient_answers')).answers);
  expect(kept.questions.sameParent_radio === 'sameParent_No' && kept.tables.hotChildren[2].Union === '2', 'not kept in the tab');
});

test('general genetics: a termination for medical reasons, a stillborn child, with the term and the reason', 'fr', async (page) => {
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('late_div')).display) === 'none', 'asked for a cancer consultation');
  await page.click('label[for=consultation_general]'); await page.click('label[for=index_id_sex_1]');
  await openPanel(page, 'children'); await page.click('label[for=late_Yes]');
  const block = (t, i, prop) => page.locator(`#${t} [data-row="${i}"] [data-prop=${prop}] input`);
  await block('hotLosses', 0, 'Kind').first().click(); await block('hotLosses', 0, 'Weeks').fill('22'); await block('hotLosses', 0, 'Reason').fill('trisomie 21'); await block('hotLosses', 0, 'More').first().click();
  await block('hotLosses', 1, 'Kind').nth(1).click(); await block('hotLosses', 1, 'Weeks').fill('32'); await page.keyboard.press('Tab');
  await openPanel(page, 'siblings'); await page.click('label[for=parentLate_Yes]'); await block('hotParentLosses', 0, 'Kind').first().click();
  const p = await pedigree(page), said = o => p.filter(r => r.Option === o).map(r => [r.MothID, r.comment || '', r.Sex].join('|'));
  expect(JSON.stringify(said('IMG')) === '["1|22 SA, trisomie 21|U","3||U"]' && JSON.stringify(said('MFIU')) === '["1|32 SA|U"]', JSON.stringify(p.filter(r => r.Option)));
});

test('from French to English: the cancers and the diseases chosen in the list, in the field and in the legend', 'fr', async (page) => {
  await page.click('label[for=index_id_sex_1]');
  await openPanel(page, 'cancer'); await page.check('#cancer_Yes'); await page.waitForTimeout(300);
  await editField(page, 'cancer', 0, 'Cancer', 'cancer_sein'); await editField(page, 'cancer', 0, 'Dx', '40');
  await openPanel(page, 'parents');
  await editField(page, 'parents', 0, 'K1', '1'); await editField(page, 'parents', 0, 'Disease1', 'cancer_estomac');
  await toEnglish(page);
  const now = await page.evaluate(() => [hotCancer.getSourceData()[0].Cancer, hotParents.getSourceData()[0].Disease1, document.querySelector('#hotCancer .pt-disease').value, [...document.querySelectorAll('#pedigree_legend li')].map(l => l.textContent.trim().toLowerCase()).sort().join()]);
  expect(JSON.stringify(now) === JSON.stringify(['breast_cancer', 'stomach_cancer', 'Breast cancer', 'breast cancer,stomach cancer']), JSON.stringify(now));
  await page.evaluate(() => updateLangage('eng', 'fr')); await page.waitForTimeout(1200);
  expect(await page.evaluate(() => hotParents.getSourceData()[0].Disease1) === 'cancer_estomac', 'not back in French');
  const lists = await page.evaluate(() => [patientDiseasePairs.general.map(p => p[0]).join() === lang.ui_general_list.join(), onco_full().filter(k => k !== 'polypes').every(k => patientDiseasePairs.cancer.some(p => p[0] === k))]);
  expect(lists.every(Boolean), 'the lists of the page have changed: ' + lists);
});

runTests(tests, url);
