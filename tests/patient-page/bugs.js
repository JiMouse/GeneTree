// One test per fixed bug of the patient page.
// usage: node bugs.js <page url>
const { runTests, pedigree } = require('./harness');
const { openPanel, editField, addRelatives, fillIndexFields } = require('./drive_common');
const url = process.argv[2];

const rows = (page, hot) => page.evaluate(h => window[h].getSourceData(), hot);
const tests = [];
const test = (name, lang, fn) => tests.push({ name, lang, fn });
function expect(cond, msg) { if (!cond) throw new Error(msg); }

test('1. a new group of relatives starts empty (no carry-over from the previous one)', 'fr', async (page) => {
  await addRelatives(page, 'fatherSiblings', [{ sex: 'F', yob: '1950', d1: 'cancer_ovaire', a1: '60', d2: 'cancer_sein', a2: '65', comment: 'tante' }]);
  await addRelatives(page, 'motherSiblings', [{ sex: 'M', yob: '1948' }]);
  const uncle = (await rows(page, 'hotMotherSiblings'))[0];
  expect(!uncle.Disease1 && !uncle.Disease2 && !uncle.comment && uncle.K1 === null, 'uncle inherited: ' + JSON.stringify(uncle));
});

test('1b. a cancer answered "no" after being filled in is not sent', 'fr', async (page) => {
  await addRelatives(page, 'children', [{ sex: 'F', yob: '1995', d1: 'cancer_sein', a1: '25' }]);
  await editField(page, 'children', 0, 'K1', '0');
  const child = (await pedigree(page)).find(r => r.Name === 'Fille 1');
  expect(child && !child.Disease1 && !child.Age1, 'hidden cancer sent: ' + JSON.stringify(child));
});

test('2. year of diagnosis gives the right age', 'fr', async (page) => {
  await openPanel(page, 'parents');
  await editField(page, 'parents', 1, 'Yob', '1954');
  await editField(page, 'parents', 1, 'K1', '1');
  await editField(page, 'parents', 1, 'Disease1', 'cancer_ovaire');
  await editField(page, 'parents', 1, 'Dx1', '2015');
  const m = (await pedigree(page)).find(r => r.IndivID === '3');
  expect(m.Age1 === 61 && m.Year1 === 2015, 'mother: ' + JSON.stringify(m));
});

test('2b. age at diagnosis gives the year of diagnosis', 'fr', async (page) => {
  await addRelatives(page, 'children', [{ sex: 'M', yob: '2000', d1: 'cancer_colon', a1: '24' }]);
  const c = (await pedigree(page)).find(r => r.Name === 'Fils 1');
  expect(c.Age1 === 24 && c.Year1 === 2024, 'child: ' + JSON.stringify(c));
});

test('3. clearing an age keeps the year of birth', 'fr', async (page) => {
  await openPanel(page, 'parents');
  await editField(page, 'parents', 0, 'Age', '60');
  await editField(page, 'parents', 0, 'Age', '');
  const f = (await rows(page, 'hotParents'))[0];
  expect(f.Yob === 1966 && (f.Age === null || f.Age === ''), 'father: ' + JSON.stringify(f));
});

test('4. text in an age field does not erase the year of birth, and is flagged', 'fr', async (page) => {
  await openPanel(page, 'parents');
  await editField(page, 'parents', 1, 'Yob', '1950');
  await editField(page, 'parents', 1, 'Age', 'plus de 76');
  const m = (await rows(page, 'hotParents'))[1];
  expect(m.Yob === 1950, 'mother: ' + JSON.stringify(m));
  expect(await page.locator('#hotParents [id$="-r1-Age"]').evaluate(e => e.classList.contains('pt-invalid')), 'age field not marked invalid');
});

test('5. clicking the words "Homme", "Fille" and "Oui" selects the right button', 'fr', async (page) => {
  await page.locator('label[for="index_id_sex_0"]').click();
  expect(await page.isChecked('#index_id_sex_0'), 'clicking "Homme" does not select the patient as a man');
  await addRelatives(page, 'children', [{}]);
  await page.locator('#hotChildren [data-prop=Sex] label', { hasText: 'Fille' }).click();
  await page.locator('#hotChildren [data-prop=K1] label', { hasText: 'Oui' }).click();
  const c = (await rows(page, 'hotChildren'))[0];
  expect(c.Sex === 'F' && c.K1 === '1', 'clicking the words gave ' + JSON.stringify([c.Sex, c.K1]));
});

test('6. relatives get readable names', 'fr', async (page) => {
  await addRelatives(page, 'siblings', [{ sex: 'M', yob: '1970' }, { sex: 'F', yob: '1972' }]);
  await addRelatives(page, 'fatherSiblings', [{ sex: 'F', yob: '1945' }]);
  const names = [...(await rows(page, 'hotSiblings')), ...(await rows(page, 'hotFatherSiblings'))].map(r => r.Name);
  expect(JSON.stringify(names) === JSON.stringify(['Frère 1', 'Sœur 1', 'Tante paternelle 1']), 'names: ' + JSON.stringify(names));
});

test('6b. names and questions in English', 'eng', async (page) => {
  await addRelatives(page, 'children', [{}]);
  const before = (await rows(page, 'hotChildren'))[0].Name;
  await editField(page, 'children', 0, 'Sex', 'M');
  const q = await page.locator('#hotChildren [data-prop=K1] .pt-label').innerText();
  expect(before === 'Child 1' && (await rows(page, 'hotChildren'))[0].Name === 'Son 1' && q === 'Has this child had cancer?', JSON.stringify([before, q]));
});

test('7. English page: no French yes/no, download button text', 'eng', async (page) => {
  const t = await page.evaluate(() => ({ yes: $('label[for=cancer_Yes]').text().trim(), no: $('label[for=siblings_No]').text().trim(), q: $('#ui_cancer').text(), dl: $('#ui_dl').text() }));
  expect(t.yes === 'Yes' && t.no === 'No' && t.q === 'Have you ever had cancer?' && t.dl === 'Download the file to send to your doctor', JSON.stringify(t));
});

test('8. deceased relative: the age is the age at death, the year of birth is not recalculated', 'fr', async (page) => {
  await addRelatives(page, 'siblings', [{ sex: 'M', dead: true, yob: '1950', age: '60' }]);
  const s = (await rows(page, 'hotSiblings'))[0];
  const label = await page.locator('#hotSiblings [data-prop=Age] .pt-label').innerText();
  expect(s.Yob === 1950 && s.Age === 60 && label === 'Âge au décès', JSON.stringify([s.Yob, s.Age, label]));
});

test('9. nothing answered for the patient; the file asks for the sex; "Je ne sais pas" and a cancer without its type are said', 'fr', async (page) => {
  expect(await page.evaluate(() => $('#questionnaire_col input[type=radio]:checked').filter(function () { return !/-Sex$|^consultation$/.test(this.name); }).length) === 0, 'an answer already ticked');
  let got = false; page.on('download', () => { got = true; });
  await page.click('#exportPatientFile'); await page.waitForTimeout(600);
  expect(!got && await page.isVisible('#index_sex_msg'), 'downloaded without the sex');
  await page.evaluate(() => { document.getElementById('index_id_sex_1').click(); ['fatherSiblings_Unknown', 'motherSiblings_No', 'siblings_No'].forEach(v => document.querySelector('input[value=' + v + ']').click()); });
  await openPanel(page, 'parents');
  await editField(page, 'parents', 0, 'K1', '?'); await editField(page, 'parents', 1, 'K1', '1');
  const f = await pedigree(page), of = id => f.find(r => String(r.IndivID) === id);
  expect(of('1').Sex === 'F' && of('1').only_child === true && of('3').only_child === true && !of('2').only_child, 'only child: ' + JSON.stringify(f));
  expect(/cancer : ne sait pas/.test(of('2').comment) && /frères et sœurs : ne sait pas/.test(of('2').comment) && /cancer, type non précisé/.test(of('3').comment), of('2').comment + ' / ' + of('3').comment);
});

test('10. a year of diagnosis without a year of birth is sent', 'fr', async (page) => {
  await openPanel(page, 'parents');
  await editField(page, 'parents', 1, 'K1', '1'); await editField(page, 'parents', 1, 'Disease1', 'cancer_sein'); await editField(page, 'parents', 1, 'Dx1', '2001');
  const m = (await pedigree(page)).find(r => r.IndivID === '3');
  expect(String(m.Age1) === '2001', JSON.stringify(m));
});

test('11. a reload keeps the answers of this tab; "Effacer mes réponses" clears them', 'fr', async (page, answers) => {
  // the harness clears the storage of the tab each time the page opens: another tab, without it
  const tab = await (await page.context().browser().newContext({ locale: 'fr-FR' })).newPage();
  tab.on('dialog', d => d.accept());
  await tab.goto(url, { waitUntil: 'networkidle' });
  await tab.fill('#civil_last', 'DURAND'); await tab.evaluate(() => { document.getElementById('index_id_sex_1').click(); });
  await addRelatives(tab, 'siblings', [{ sex: 'F', age: '40', d1: 'cancer_sein', a1: '38' }]);
  await tab.reload({ waitUntil: 'networkidle' }); await tab.waitForTimeout(400);
  const kept = await tab.evaluate(() => [$('#civil_last').val(), $('input[name=index_sex]:checked').val(), hotSiblings.getSourceData().map(r => [r.Sex, r.Disease1, String(r.Dx1)].join())]);
  expect(JSON.stringify(kept) === JSON.stringify(['DURAND', 'F', ['F,cancer_sein,38']]), JSON.stringify(kept));
  if (!await tab.isVisible('#dbirth')) { await tab.click('#collapseCancer'); await tab.waitForTimeout(600); }
  await tab.click('#dbirth'); await tab.keyboard.type('09099990'); await tab.keyboard.press('Tab'); await tab.waitForTimeout(500);
  await tab.reload({ waitUntil: 'networkidle' }); await tab.waitForTimeout(400);
  expect(await tab.evaluate(() => $('#dbirth').val() === '09/09/9990' && /Date invalide/.test($('#dbirth_msg').text()) && $('#dbirth_msg').css('display') !== 'none'), 'an invalid date no longer pointed out after a reload');
  await tab.click('#patient_clear'); await tab.waitForTimeout(1200);
  expect(await tab.evaluate(() => $('#civil_last').val() === '' && !$('input[name=index_sex]:checked').length && !$('input[name=siblings_radio]:checked').length), 'not cleared');
  await tab.context().close();
});

test('12. a question left without an answer is not a "no": said in the file, not on the drawing', 'fr', async (page) => {
  await page.evaluate(() => document.getElementById('index_id_sex_1').click());
  await addRelatives(page, 'siblings', [{ sex: 'M' }]);
  await openPanel(page, 'parents'); await editField(page, 'parents', 0, 'K1', '0');
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('#exportPatientFile')]);
  const file = JSON.parse(require('fs').readFileSync(await d.path(), 'utf8')), said = n => (file.find(p => p.name === n) || {}).comment || '';
  expect(said('1') === 'cancer : sans réponse, enfants : sans réponse' && said('2') === '' && said('3') === 'cancer : sans réponse' && said('4') === '' && said('8') === 'cancer : sans réponse', JSON.stringify(file.map(p => [p.name, p.comment])));
  expect(!/_unanswered/.test(JSON.stringify(file)) && !/sans réponse/.test(await page.innerHTML('#pedigrees')), 'the marks are left in the file, or on the drawing');
  const text = await page.evaluate(f => { const t = buildStoryText(f); return typeof t === 'string' ? t : ''; }, file);
  expect(!/n'a pas d'enfant/.test(text) && /Son père ne présente pas de pathologie cancéreuse/.test(text) && !/Sa mère ne présente pas/.test(text), text);
});

// the file for the doctor, and what is written on the drawing
const fileAndDrawing = async page => {
  await page.waitForTimeout(700);
  const labels = await page.evaluate(() => [...document.querySelectorAll('#pedigree .ped_label')].map(t => t.textContent));
  // with answers to check, they are listed first (test 16)
  const [d] = await Promise.all([page.waitForEvent('download'), (async () => {
    await page.click('#exportPatientFile');
    if (await page.locator('#export_anyway').isVisible()) await page.click('#export_anyway');
  })()]);
  const file = JSON.parse(require('fs').readFileSync(await d.path(), 'utf8'));
  return { labels, file, of: n => file.find(p => p.name === n) };
};

test('13. a date of birth that cannot be true: neither on the drawing nor in the age; as typed in the comment for the doctor', 'fr', async (page) => {
  await page.evaluate(() => document.getElementById('index_id_sex_1').click());
  await page.click('#dbirth'); await page.keyboard.type('09099990'); await page.keyboard.press('Tab');
  let r = await fileAndDrawing(page);
  expect(!r.labels.some(l => /9990|-\d/.test(l)), 'drawn: ' + r.labels.join(' | '));
  expect(!r.of('1').dbirth && !r.of('1').yob && !r.of('1').age && /à vérifier, tel que saisi : date de naissance « 09\/09\/9990 »$/.test(r.of('1').comment), JSON.stringify(r.of('1')));
  expect(await page.isVisible('#dbirth_msg') && await page.inputValue('#dbirth') === '09/09/9990', 'the field is not left as typed, with its message');
  // corrected: as before (the harness is on 9 November 2026: 45 years old until the 10th)
  await page.click('#dbirth'); await page.keyboard.press('Control+a'); await page.keyboard.press('Delete'); await page.keyboard.press('Home'); await page.keyboard.type('10111980'); await page.keyboard.press('Tab');
  r = await fileAndDrawing(page);
  expect(r.of('1').dbirth === '10/11/1980' && String(r.of('1').yob) === '1980' && r.of('1').age === 45 && !/à vérifier/.test(r.of('1').comment), JSON.stringify(r.of('1')));
  expect(r.labels.includes('10/11/1980') && r.labels.some(l => /^45/.test(l)), 'drawn: ' + r.labels.join(' | '));
});

test('14. impossible ages, years and diagnoses of the relatives: the same; an answer only unlikely is kept', 'fr', async (page) => {
  await page.evaluate(() => document.getElementById('index_id_sex_1').click());
  await addRelatives(page, 'siblings', [{ sex: 'F', yob: '3000', age: 'abc', d1: 'cancer_sein', a1: '44' }, { sex: 'M', age: '250' }, { sex: 'F', yob: '1980', d1: 'cancer_ovaire', a1: '2050' },
    { sex: 'F', yob: '1980', d1: 'cancer_sein', a1: '1970' }, { sex: 'F', age: '40', d1: 'cancer_sein', a1: '45' }]);
  const { labels, file, of } = await fileAndDrawing(page), said = n => ((of(n).comment || '').match(/à vérifier, tel que saisi : (.*)$/) || [])[1];
  expect(!labels.some(l => /abc|3000|250|2050|1970|: -|: 70/.test(l)), 'drawn: ' + labels.join(' | '));
  expect(said('8') === 'âge « abc », année de naissance « 3000 »' && said('9') === 'âge « 250 »', JSON.stringify([of('8'), of('9')]));
  expect(!of('8').age && !of('8').yob && of('8').cancer_sein_diagnosis_age === '44' && !of('9').age, 'the right answers kept, the others not: ' + JSON.stringify([of('8'), of('9')]));
  expect(said('10') === 'âge ou année du diagnostic « 2050 » (cancer ovaire)' && 'cancer_ovaire_diagnosis_age' in of('10') && !of('10').cancer_ovaire_diagnosis_age && of('10').yob === 1980, JSON.stringify(of('10')));
  expect(said('11') === 'âge ou année du diagnostic « 1970 » (cancer sein)' && !of('11').cancer_sein_diagnosis_age, JSON.stringify(of('11')));
  expect(of('12').cancer_sein_diagnosis_age === '45' && of('12').age === 40 && !said('12'), 'a diagnosis above the age, for the tool to point out: ' + JSON.stringify(of('12')));
  expect(!/to_check|3044|"Year1":(1970|2050)/.test(JSON.stringify(file)), 'a mark or a year left in the file: ' + JSON.stringify(file));
});

test("15. the patient's own diagnosis before the birth; the wording in English", 'eng', async (page) => {
  await page.evaluate(() => document.getElementById('index_id_sex_1').click());
  await page.click('#dbirth'); await page.keyboard.type('10111980'); await page.keyboard.press('Tab');
  await openPanel(page, 'cancer'); await page.check('#cancer_Yes'); await page.waitForTimeout(300);
  await editField(page, 'cancer', 0, 'Cancer', 'cancer_sein'); await editField(page, 'cancer', 0, 'Dx', '1975');
  const { of } = await fileAndDrawing(page), p = of('1');
  expect(/to check, as typed: age or year of diagnosis “1975” \(breast cancer\)$/.test(p.comment) && !p.breast_cancer_diagnosis_age && p.age === 45, JSON.stringify(p));
});

test('16. answers to check, the file asked for: listed with the way to each field, corrected or sent as they are', 'fr', async (page) => {
  let files = 0; page.on('download', () => files++);
  const list = () => page.evaluate(() => { const b = document.getElementById('export_checks'); return b.hidden ? [] : [b.querySelector('p').textContent, ...[...b.querySelectorAll('li span')].map(s => s.textContent.replace(/\u00a0/g, ' '))]; });
  await page.evaluate(() => document.getElementById('index_id_sex_1').click());
  await page.click('#dbirth'); await page.keyboard.type('09099990'); await page.keyboard.press('Tab');
  await addRelatives(page, 'children', [{ sex: 'M', yob: '3000' }]);
  await page.check('#children_No');       // no children after all: nothing to check there
  await addRelatives(page, 'siblings', [{ sex: 'F', age: '250' }]); await page.waitForTimeout(500);
  await Promise.all([page.waitForEvent('download'), page.click('#png_download')]);    // slow in WebKit: not to be counted as the file below
  expect(!(await list()).length, 'asked for the picture too'); files = 0;
  await page.click('#exportPatientFile'); await page.waitForTimeout(500);
  const first = await list();
  expect(files === 0 && JSON.stringify(first) === JSON.stringify(["2 réponses sont à vérifier avant d'envoyer le fichier :",
    'Vous, date de naissance « 09/09/9990 » : Date invalide : jj/mm/aaaa, année entre 1900 et 2026.', "Sœur 1, âge « 250 » : L'âge doit être compris entre 0 et 120 ans."]), files + ' ' + JSON.stringify(first));
  expect(await page.evaluate(() => document.getElementById('export_anyway').getBoundingClientRect().bottom <= innerHeight), 'the list does not fit the screen');
  // the way to a field whose part is folded
  expect(!await page.isVisible('#dbirth'), 'the part of the patient should be folded here');
  await page.locator('#export_checks li button').first().click(); await page.waitForTimeout(900);
  expect(await page.evaluate(() => { const f = document.activeElement, r = f.getBoundingClientRect(); return f.id === 'dbirth' && r.top >= 0 && r.bottom <= innerHeight; }), 'the field is not shown');
  await page.keyboard.press('Control+a'); await page.keyboard.press('Delete'); await page.keyboard.press('Home'); await page.keyboard.type('10111980'); await page.keyboard.press('Tab'); await page.waitForTimeout(700);
  const left = await list();
  expect(left.length === 2 && left[0] === "Une réponse est à vérifier avant d'envoyer le fichier :" && /^Sœur 1/.test(left[1]), 'after the correction: ' + JSON.stringify(left));
  await page.click('#export_anyway'); await page.waitForTimeout(500);
  expect(files === 1 && !(await list()).length, 'sent as it is: ' + files);
  // all corrected: straight to the file
  await openPanel(page, 'siblings'); await editField(page, 'siblings', 0, 'Age', '50'); await page.waitForTimeout(500);
  await page.click('#exportPatientFile'); await page.waitForTimeout(500);
  expect(files === 2, 'files: ' + files);
});

test('the file saved: its name, where it is and what to do, in the language of the page; gone once an answer has changed; shared from the phone when it can', 'fr', async (page) => {
  await page.evaluate(() => { navigator.canShare = () => true; window.__shared = []; navigator.share = (d) => { window.__shared.push(d.files[0].name); return Promise.resolve(); }; });
  await fillIndexFields(page, { index: { name: 'Dupont Anne', sex: 'F', dbirth: '10/11/1980' } });
  expect(!await page.isVisible('#export_saved'), 'shown before the download');
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('#exportPatientFile')]); await page.waitForTimeout(300);
  const name = d.suggestedFilename(), said = () => page.innerText('#export_saved');
  expect((await said()).includes(name) && /Téléchargements/.test(await said()) && /médecin/.test(await said()), await said());
  await page.click('#share_file');
  expect((await page.evaluate(() => window.__shared.join())) === name, 'not shared');
  await page.evaluate(() => document.getElementById('LangSetterEng').click()); await page.waitForTimeout(1500);
  expect(/File saved/.test(await said()) && (await said()).includes(name), 'in English: ' + await said());
  await page.fill('#civil_first', 'Jeanne'); await page.keyboard.press('Tab'); await page.waitForTimeout(600);
  expect(!await page.isVisible('#export_saved'), 'the file is not the last one any more');
});

test('the date of birth in English: dd/mm/yyyy, also after a change of language; the date typed stays', 'eng', async (page) => {
  const hint = () => page.evaluate(() => document.getElementById('dbirth').placeholder);
  expect(await hint() === 'dd/mm/yyyy', await hint());
  await page.click('#dbirth'); await page.keyboard.type('10111980'); await page.keyboard.press('Tab');
  await page.evaluate(() => document.getElementById('LangSetterFr').click()); await page.waitForTimeout(1500);
  expect(await hint() === 'jj/mm/aaaa' && await page.inputValue('#dbirth') === '10/11/1980', await hint() + ' ' + await page.inputValue('#dbirth'));
});

test('a general consultation, often for a child: "Masculin", "Féminin"; a year given for a disease is told, one worked out is not', 'fr', async (page) => {
  await page.evaluate(() => document.getElementById('consultation_general').click()); await page.waitForTimeout(400);
  const sexes = () => page.evaluate(() => [$('#ui_man').text(), $('#ui_woman').text()].join());
  expect(await sexes() === 'Masculin,Féminin', await sexes());
  await page.evaluate(() => document.getElementById('consultation_onco').click()); await page.waitForTimeout(400);
  expect(await sexes() === 'Homme,Femme', await sexes());
  await fillIndexFields(page, { index: { name: 'Anne', sex: 'F', dbirth: '10/11/1980' } });
  await addRelatives(page, 'siblings', [{ sex: 'F', yob: '1975', d1: 'cancer_sein', a1: '2020' }, { sex: 'M', yob: '1970', d1: 'cancer_colon', a1: '50' }]);
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('#exportPatientFile')]);
  const people = JSON.parse(require('fs').readFileSync(await d.path(), 'utf8'));
  const sister = people.find(p => p.cancer_sein_diagnosis_age !== undefined), brother = people.find(p => p.cancer_colon_diagnosis_age !== undefined);
  expect(String(sister.cancer_sein_diagnosis_year) === '2020' && brother.cancer_colon_diagnosis_year === undefined, JSON.stringify([sister, brother]));
});

test('the language changed: the cancers keep their colours, and a disease chosen has one', 'fr', async (page) => {
  const fill = () => page.evaluate(() => [...document.querySelectorAll('#pedigree_legend rect')].map(r => r.style.fill).join('|'));
  await fillIndexFields(page, { index: { name: 'Anne', sex: 'F', dbirth: '10/11/1980' } });
  await addRelatives(page, 'siblings', [{ sex: 'F', yob: '1975', d1: 'cancer_sein', a1: '45' }]); await page.waitForTimeout(600);
  const before = await fill(); expect(before !== '', 'no legend');
  await page.evaluate(() => document.getElementById('LangSetterEng').click()); await page.waitForTimeout(1500);
  expect(await fill() === before, before + ' -> ' + await fill());
});

test('a year of birth alone: the age is about; the words for the doctor are in the file, not on the drawing; where to write of a cousin', 'fr', async (page) => {
  await fillIndexFields(page, { index: { name: 'Anne', sex: 'F', dbirth: '10/11/1980', comment: 'Ma cousine vit loin' } });
  expect(/neveu.*cousin.*cancer/.test(await page.innerText('#ui_comment_hint')), await page.innerText('#ui_comment_hint'));
  await addRelatives(page, 'siblings', [{ sex: 'M', yob: '1992' }, { sex: 'F', age: '30' }]); await page.waitForTimeout(600);
  const drawing = await page.evaluate(() => document.getElementById('pedigrees').textContent);
  expect(/~34 ans/.test(drawing) && !/cousine/.test(drawing), drawing);
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('#exportPatientFile')]);
  const people = JSON.parse(require('fs').readFileSync(await d.path(), 'utf8'));
  expect(people[0].patient_note === 'Ma cousine vit loin' && people.filter(p => p.age_approx).length === 1, JSON.stringify(people.map(p => [p.display_name, p.age, p.age_approx])));
});

runTests(tests, url);
