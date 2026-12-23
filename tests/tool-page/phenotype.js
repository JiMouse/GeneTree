// The phenotype window (js/phenotype-ui.js): HPO signs and Orphanet diseases of a person, read from
// the table, written back in it and in the drawing. Invented families.
// usage: node phenotype.js <tool url> [folder for screenshots]
const fs = require('fs'), path = require('path');
const { chromium, openTool } = require('./harness');
const g = require('./grid_driver');
const [url, shots] = process.argv.slice(2);
const tests = [];
const test = (name, fn, lang = 'fr') => tests.push({ name, fn, lang });
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const row = (page, i = 0) => page.evaluate(i => hot.getSourceData()[i], i);
const shot = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, name + '.png') }); };
const open = async (page, i = 0) => {
  await page.evaluate(i => GeneTreePhenotypeUI.openForRow(i), i);
  await page.waitForSelector('#gtpSearchInput', { timeout: 15000 });
};
const act = (page, a, id, val) => page.click(`#gtPhenotypeModal [data-gtp-action="${a}"]` + (id ? `[data-id="${id}"]` : '') + (val ? `[data-val="${val}"]` : ''));
const search = async (page, q) => { await act(page, 'tab', null, 'catalog'); await page.fill('#gtpSearchInput', q); await page.waitForTimeout(80); };
const save = async (page) => { await act(page, 'save'); await page.waitForTimeout(500); };
const drawing = (page) => page.evaluate(() => $('#pedigree svg').text());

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

test('1. a sign found by its abbreviation, present, saved in the table and on the drawing; one Ctrl+Z', async (page, t) => {
  const before = JSON.stringify(await row(page));
  await page.click('#pheno_edit_btn'); await page.waitForSelector('#gtpSearchInput');
  await page.fill('#gtpSearchInput', 'RCIU'); await page.waitForTimeout(80);
  await shot(page, '1-catalogue');
  await act(page, 'hpo-status', 'HP:0001511', 'present');
  await save(page);
  const r = await row(page);
  expect(r.phenotype.hpo[0].id === 'HP:0001511' && /intra-ut/.test(r.Disease1), JSON.stringify(r));
  expect(/intra-ut/.test(await drawing(page)), 'not drawn');
  expect(await page.textContent('#phenoBtnBadge') === '1', 'badge');
  await page.evaluate(() => hot.undo()); await page.waitForTimeout(600);
  const u = await row(page);
  expect(!u.Disease1 && !u.phenotype, 'undo: ' + JSON.stringify(u) + before);
  expect(!/intra-ut/.test(await drawing(page)), 'still drawn after the undo');
});

test('2. the signs of a disease are consulted without adding it; suspected "(?)" drawn; removed for good', async (page) => {
  await open(page); await search(page, 'ORPHA:558');
  await act(page, 'orpha-checklist', 'ORPHA:558');
  expect(await page.$$eval('.gtp-freq-head', e => e.length) >= 2, 'no checklist');
  expect(/0 Orphanet/.test(await page.textContent('#gtpHeader')), 'disease added by consulting');
  await shot(page, '2-signes');
  await act(page, 'orpha-status', 'ORPHA:558', 'suspected');
  await act(page, 'hpo-status', 'HP:0001166', 'present');
  await save(page);
  expect(/Marfan.*\(\?\)$/.test((await row(page)).Disease1), 'Disease1: ' + (await row(page)).Disease1);
  expect(/Marfan.*\(\?\)/.test(await drawing(page)), 'the doubt is not drawn');
  await open(page); await act(page, 'tab', null, 'exports');
  await act(page, 'remove-orpha', 'ORPHA:558'); await save(page);
  await open(page);
  expect(/0 Orphanet/.test(await page.textContent('#gtpHeader')), 'the disease came back');
  expect(!/Marfan/.test(JSON.stringify(await row(page))), 'left in the table');
});

test('2b. diseases close to the signs: suggested only while no disease is recorded', async (page) => {
  const shown = async () => { await act(page, 'tab', null, 'orpha'); return /Pistes Orphanet suggérées/.test(await page.textContent('#gtpBody')); };
  await open(page); await search(page, 'arachnodactylie'); await act(page, 'hpo-status', 'HP:0001166', 'present');
  expect(await shown(), 'no suggestion for a sign alone');
  for (const [status, want] of [['excluded', true], ['suspected', false], ['confirmed', false]]) {
    await search(page, 'ORPHA:586'); await act(page, 'orpha-status', 'ORPHA:586', status);
    expect(await shown() === want, 'with a disease ' + status);
  }
  await shot(page, '2b-sans-pistes');
});

test('3. diseases of the table kept: cancer with its age, free text, age of a sign', async (page) => {
  await page.evaluate(() => hot.setDataAtRowProp([[0, 'Disease1', 'cancer_sein'], [0, 'Age1', '45'], [0, 'Disease2', 'Scoliose'], [0, 'Age2', '12'], [0, 'Disease3', 'diabète']]));
  await page.waitForTimeout(500);
  await open(page); await search(page, 'nystagmus');
  await act(page, 'hpo-status', 'HP:0000639', 'present');
  await act(page, 'tab', null, 'exports');
  expect(/cancer sein/.test(await page.textContent('#gtpBody')) && /diabète/.test(await page.textContent('#gtpBody')), 'not listed');
  await shot(page, '3-dossier');
  await save(page);
  const r = await row(page), all = JSON.stringify(r);
  const age = n => { for (let i = 1; i <= 3; i++) if (r['Disease' + i] === n) return String(r['Age' + i]); return r[n + '_diagnosis_age']; };
  expect(age('cancer_sein') === '45' && age('Scoliose') === '12' && /diabète/.test(all) && /Nystagmus/.test(all), all);
  await page.evaluate(() => hot.undo()); await page.waitForTimeout(600);
  expect(!/Nystagmus/.test(await drawing(page)), 'a fourth disease is left after the undo');
});

test('4. free text: negation, relative and doubt left to the clinician, applied twice without harm', async (page) => {
  await open(page); await act(page, 'tab', null, 'freetext');
  await page.fill('#gtpFreeTextarea', "Microcéphalie, fente labio-palatine. Pas d'épilepsie, hypotonie. Sa mère a une scoliose.");
  await page.waitForTimeout(300); await shot(page, '4-texte');
  for (let i = 0; i < 2; i++) { await act(page, 'tab', null, 'freetext'); await act(page, 'ext-apply'); }
  await save(page);
  const h = Object.fromEntries((await row(page)).phenotype.hpo.map(x => [x.id, x.status]));
  expect(JSON.stringify(h) === JSON.stringify({ 'HP:0000252': 'present', 'HP:0000202': 'present', 'HP:0001250': 'excluded' }), JSON.stringify(h));
});

test('5. the phenotype survives an edit on the drawing and a saved file', async (page) => {
  await open(page); await search(page, 'arachnodactylie'); await act(page, 'hpo-status', 'HP:0001166', 'present'); await save(page);
  await page.evaluate(() => { const ds = ptree.copy_dataset(gtHistory.current(opts)); ds.find(p => p.proband).age = '33'; opts.dataset = ds; ptree.rebuild(opts); });
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => hot.getSourceData().find(x => x.proband));
  expect(String(r.Age) === '33' && r.phenotype && r.phenotype.hpo[0].id === 'HP:0001166', JSON.stringify(r));
  expect(!/object Object/.test(await drawing(page)) && !/object Object/.test(await page.evaluate(() => $('#story').text())), '[object Object] shown');
  const rows = await page.evaluate(() => hot.getSourceData());
  fs.writeFileSync('/tmp/pheno-family.json', JSON.stringify(rows));
  await page.evaluate(() => $('#nuclear').click()); await page.waitForTimeout(400);
  await page.setInputFiles('#submitLoad', '/tmp/pheno-family.json'); await page.waitForTimeout(800);
  expect((await page.evaluate(() => hot.getSourceData().find(x => x.proband))).phenotype.hpo.length === 1, 'lost in the file');
});

test('6. HPO mode: a click on a disease cell opens the window, the menu of the drawing too', async (page) => {
  await page.evaluate(() => $('#myCheckHPO').click()); await page.waitForTimeout(300);
  const col = await page.evaluate(() => hot.getSettings().columns.findIndex(c => c.data === 'Disease1'));
  await g.click(page, 1, col); await page.waitForSelector('#gtpSearchInput');
  const name = await page.evaluate(() => hot.getSourceData()[1].Name);
  expect((await page.textContent('#gtpHeader')).includes(name), 'not the person of the row');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  expect(!(await page.isVisible('#gtPhenotypeModal')), 'Escape');
  await clickPerson(page, 'proband');
  expect(await page.isVisible('#node_menu .nm-pheno'), 'no button in the menu');
  await shot(page, '6-menu');
  await page.click('#node_menu .nm-pheno'); await page.waitForSelector('#gtpSearchInput');
});

test('7. exports: Phenopacket and TSV of the family', async (page) => {
  await open(page); await search(page, 'scoliose'); await act(page, 'hpo-status', 'HP:0002650', 'present'); await save(page);
  const get = async (sel) => { const [d] = await Promise.all([page.waitForEvent('download'), page.evaluate(s => $(s).click(), sel)]); return fs.readFileSync(await d.path(), 'utf8'); };
  const p = JSON.parse(await get('#exportPhenopacket'));
  expect(p.proband.phenotypicFeatures[0].type.id === 'HP:0002650', 'feature');
  expect(p.pedigree.persons.filter(x => x.affectedStatus === 'MISSING').length === p.pedigree.persons.length - 1, 'status: ' + p.pedigree.persons.map(x => x.affectedStatus));
  expect(/HP:0002650/.test(await get('#exportPhenotypeTsv')), 'tsv');
});

test('9. the clinical history: the signs in words, the box "Codes", kept after reloading, the copy, a corrected text kept', async (page) => {
  expect(!(await page.isVisible('#storyCodesBox')), 'box shown without a phenotype');
  await open(page); await search(page, 'ORPHA:558'); await act(page, 'orpha-status', 'ORPHA:558', 'suspected');
  await search(page, 'arachnodactylie'); await act(page, 'hpo-status', 'HP:0001166', 'present');
  await search(page, 'HP:0001250'); await act(page, 'hpo-status', 'HP:0001250', 'excluded'); await save(page);
  const seen = () => page.evaluate(() => document.getElementById('story').innerText);
  const copied = async () => { await page.click('#copyToClip'); return page.evaluate(() => navigator.clipboard.readText()); };
  const WORDS = 'présente un syndrome de Marfan suspecté, associé à une arachnodactylie, sans épilepsie.';
  expect((await seen()).includes(WORDS), await seen());
  expect((await copied()).includes(WORDS) && !/\[HP:/.test(await copied()), 'copy without codes: ' + await copied());
  await page.click('#story'); await page.keyboard.press('Control+End'); await page.keyboard.type(' Texte ajouté.');
  await page.check('#storyCodes');
  expect(/Marfan \[ORPHA:558\] suspecté.*\[HP:0001166\], sans épilepsie \[HP:0001250\]/.test(await seen()) && /Texte ajouté/.test(await seen()), 'codes: ' + await seen());
  expect(/\[HP:0001166\]/.test(await copied()), 'copy with codes');
  await page.locator('#story').scrollIntoViewIfNeeded(); await shot(page, '9-courrier');
  await page.evaluate(() => sessionStorage.setItem('__keep', '1')); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
  expect(await page.isChecked('#storyCodes') && /\[ORPHA:558\]/.test(await seen()), 'choice not kept: ' + await seen());
});

test('10. phenotype.html, without a pedigree: from the home page, text read, choices kept, codes copied, English, cleared', async (page, t) => {
  const site = url.replace(/tool\.html.*/, '');
  await page.goto(site + 'index.html', { waitUntil: 'networkidle' });
  if (shots) await page.screenshot({ path: path.join(shots, '10-accueil.png'), fullPage: true });
  await page.click('a.tool-card[href="phenotype.html"]'); await page.waitForSelector('#gtpFreeTextarea', { timeout: 15000 });
  const actp = (a, id, val) => page.click(`#phenotypePage [data-gtp-action="${a}"]` + (id ? `[data-id="${id}"]` : '') + (val ? `[data-val="${val}"]` : ''));
  await page.fill('#gtpFreeTextarea', "Retard psychomoteur, microcéphalie. Pas d'épilepsie. Sa mère a une scoliose.");
  await page.waitForTimeout(300);
  await actp('ext-sel', 'HP:0000252', 'off');
  await actp('tab', null, 'catalog'); await actp('tab', null, 'freetext');
  expect(await page.$eval('[data-gtp-action="ext-sel"][data-id="HP:0000252"][data-val="off"]', e => e.classList.contains('gtp-on')), 'choice lost on coming back');
  await shot(page, '10-page');
  await actp('ext-apply'); await page.check('#gtpInclExclCheck'); await actp('copy-codes');
  expect(await page.evaluate(() => navigator.clipboard.readText()) === 'HP:0001263; NOT HP:0001250', await page.evaluate(() => navigator.clipboard.readText()));
  expect(!(await page.$('.gtp-btn-pin, [data-gtp-action="save"], [data-gtp-action="close"], [data-gtp-action="dl-phenopacket-fam"]')), 'a control of the pedigree is left');
  await shot(page, '10-dossier');
  const [d] = await Promise.all([page.waitForEvent('download'), actp('dl-phenopacket-ind')]);
  const pk = JSON.parse(fs.readFileSync(await d.path(), 'utf8'));
  expect(pk.phenotypicFeatures.length === 2 && pk.subject.vitalStatus.status === 'UNKNOWN_STATUS', JSON.stringify(pk.subject));
  await page.evaluate(() => document.getElementById('LangSetterEng').click()); await page.waitForTimeout(200);
  expect(/Global developmental delay/.test(await page.textContent('#phenotypePage')) && /HPO terms/.test(await page.textContent('#pheno_title')), 'not in English');
  await actp('tab', null, 'freetext'); await page.fill('#gtpFreeTextarea', 'Syndrome pyramidal et cérébelleux.'); await page.waitForTimeout(300);   // data/hpo-expressions.txt is loaded
  expect((await page.$$('[data-gtp-action="ext-sel"][data-id="HP:0007256"], [data-gtp-action="ext-sel"][data-id="HP:0001251"]')).length >= 2, 'hpo-expressions.txt not read');
  await actp('reset'); await page.waitForTimeout(100);
  expect(t.alerts.some(a => /Clear the text/.test(a)) && await page.inputValue('#gtpFreeTextarea') === '' && /0 HPO \+/.test(await page.textContent('#gtpHeader')), 'not cleared');
});

test('12. proposals to check: a typing mistake and another wording, ignored until chosen, another choice in the list, English', async (page, t) => {
  const site = url.replace(/tool\.html.*/, '');
  await page.goto(site + 'phenotype.html', { waitUntil: 'networkidle' }); await page.waitForSelector('#gtpFreeTextarea', { timeout: 15000 });
  const actp = (a, id, val) => page.click(`#phenotypePage [data-gtp-action="${a}"]` + (id ? `[data-id="${id}"]` : '') + (val ? `[data-val="${val}"]` : ''));
  await page.fill('#gtpFreeTextarea', 'Scoliose. Ptosys bilatéral. Hyperractivité. Il fuit le regard.');
  await page.waitForSelector('#gtpSuggestions', { timeout: 30000 });
  const rows = await page.$$eval('#gtpSuggestions .gtp-row', l => l.map(e => e.textContent));
  expect(rows.length === 3 && /Faute de frappe/.test(rows[0]) && /Hyperactivité/.test(rows[1]) && !/Faute de frappe/.test(rows[2]), JSON.stringify(rows));
  expect(await page.$$eval('#gtpSuggestions .gtp-on', l => l.length === 3 && l.every(e => e.dataset.val === 'off')), 'a proposal is chosen by itself');
  expect(await page.$$eval('.gtp-hl-sugg', l => l.map(e => e.textContent).join('|')) === 'Ptosys bilatéral|Hyperractivité|fuit le regard', 'highlight: ' + await page.$$eval('.gtp-hl-sugg', l => l.map(e => e.textContent).join('|')));
  await shot(page, '12-propositions');
  // nothing chosen: only the sign that was read goes in the record
  await actp('ext-apply'); await actp('copy-codes');
  expect(await page.evaluate(() => navigator.clipboard.readText()) === 'HP:0002650', await page.evaluate(() => navigator.clipboard.readText()));
  await actp('tab', null, 'freetext');
  await page.click('#gtpSuggestions .gtp-row:nth-of-type(1) [data-val="present"]');
  const select = page.locator('#gtpSuggestions select').first();
  const other = await select.locator('option').nth(1).getAttribute('value');
  await select.selectOption(other); await page.waitForTimeout(100);
  await page.locator('#gtpSuggestions .gtp-row').filter({ has: page.locator('select') }).first().locator('[data-val="present"]').click();
  await actp('ext-apply'); await actp('copy-codes');
  const codes = await page.evaluate(() => navigator.clipboard.readText());
  expect(/HP:0002650/.test(codes) && /HP:0001488/.test(codes) && codes.includes(other) && !/HP:0000752/.test(codes), codes + ' / ' + other);
  await page.evaluate(() => document.getElementById('LangSetterEng').click()); await page.waitForTimeout(200);
  await actp('tab', null, 'freetext'); await page.fill('#gtpFreeTextarea', 'Subependymal nodues.');
  await page.waitForFunction(() => /Typing mistake/.test($('#gtpSuggestions').text()), null, { timeout: 30000 });
});

test('11. signs added by hand: in the free columns Pathologie 1..3, then in the comment; drawn as "+ N signes HPO"; removed, gone from the comment', async (page) => {
  await page.evaluate(() => hot.setDataAtRowProp([[0, 'Disease1', 'cancer_sein'], [0, 'Age1', '45'], [0, 'comment', 'suivie']]));
  await page.waitForTimeout(500);
  await open(page);
  for (const [q, id] of [['épilepsie', 'HP:0001250'], ['strabisme', 'HP:0000486'], ['scoliose', 'HP:0002650'], ['nystagmus', 'HP:0000639']]) {
    await search(page, q); await act(page, 'hpo-status', id, 'present');
  }
  await search(page, 'microcéphalie'); await act(page, 'hpo-status', 'HP:0000252', 'excluded');
  await save(page);
  let r = await row(page);
  expect(r.Disease1 === 'cancer_sein' && String(r.Age1) === '45' && r.Disease2 === 'Épilepsie' && r.Disease3 === 'Strabisme', JSON.stringify(r));
  expect(r.comment === 'suivie, Scoliose (HPO), Nystagmus (HPO)', r.comment);   // the excluded sign: in the record only
  expect(r.phenotype.hpo.map(h => h.pin).join() === 'true,true,false,false,false', JSON.stringify(r.phenotype.hpo));
  const d = await drawing(page);
  expect(/suivie\s*\+ 2 signes HPO/.test(d) && !/Scoliose|Nystagmus|Microcéphalie/.test(d), d);
  // the scoliosis taken off: gone from the comment; the epilepsy too: its column freed
  await open(page); await search(page, 'scoliose'); await act(page, 'hpo-status', 'HP:0002650', 'present');
  await search(page, 'épilepsie'); await act(page, 'hpo-status', 'HP:0001250', 'present');
  await save(page);
  r = await row(page);
  expect(r.comment === 'suivie, Nystagmus (HPO)' && !/Épilepsie/.test(JSON.stringify([r.Disease1, r.Disease2, r.Disease3])), JSON.stringify(r));
  expect(/suivie\s*\+ 1 signe HPO/.test(await drawing(page)), await drawing(page));
});

test('8. English; Escape asks before losing changes', async (page, t) => {
  await open(page); await search(page, 'seizure'); await act(page, 'hpo-status', 'HP:0001250', 'excluded');
  expect(/Seizure/.test(await page.textContent('#gtpCatalogList')), 'not in English');
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  expect(t.alerts.some(a => /without saving/.test(a)) && !(await page.isVisible('#gtPhenotypeModal')), 'alerts: ' + t.alerts);
  expect(!(await row(page)).phenotype, 'saved by Escape');
}, 'eng');

(async () => {
  const browser = await chromium.launch(); let bad = 0;
  for (const { name, fn, lang } of tests) {
    const t = await openTool(browser, url, lang);
    try { await fn(t.page, t); expect(!t.errors.length, 'page errors: ' + t.errors.join(' | ')); console.log('ok   ' + name); }
    catch (e) { bad++; console.log('FAIL ' + name + '\n     ' + e.message.slice(0, 900)); await shot(t.page, 'fail-' + name[0]); }
    await t.ctx.close();
  }
  await browser.close(); console.log(`${tests.length - bad}/${tests.length}`); process.exit(bad ? 1 : 0);
})();
