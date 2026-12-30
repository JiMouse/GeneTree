// "Compte rendu": the consultation report started from the user's Word template (js/report.js, js/docx-template.js).
// The templates are in fixtures/report/ (made by make.py, with the examples of the site).
// usage: node report.js <tool url>
const fs = require('fs'), path = require('path');
const { chromium, openTool, rewritten } = require('./harness');
const [url] = process.argv.slice(2);
if (!url) { console.error('usage: node report.js <tool url>'); process.exit(2); }
const at = (name) => path.join(__dirname, 'fixtures', 'report', name);
const example = (name) => path.join(__dirname, '..', '..', 'data', 'report-templates', name);
const EXAMPLE = example('fr-cancer.docx');
const tests = [];
const test = (name, opts, fn) => tests.push({ name, opts, fn });
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const same = (got, want, what) => expect(got === want, (what || 'text') + '\n     got:  ' + JSON.stringify(got) + '\n     want: ' + JSON.stringify(want));

// The family of the tool with changes: { row: { key: value } }; the index case is the row whose proband is ticked
const change = (page, rows) => rewritten(page, () => page.evaluate(rows => {
  const data = hot.getSourceData().map(r => Object.assign({}, r));
  for (const who in rows) {
    const index = data.find(r => r.proband == true) || data[0];
    const r = { index: index, mother: data.find(x => x.IndivID == index.MothID), father: data.find(x => x.IndivID == index.FathID) }[who] || data.find(x => x.IndivID == who);
    Object.assign(r, rows[who]);
  }
  hot.loadData(data);
}, rows));
const addPeople = (page, rows) => rewritten(page, () => page.evaluate(rows => { hot.loadData(hot.getSourceData().concat(rows)); }, rows));
const MARIE = { civil_name: 'DUPONT Marie', last_name: 'DUPONT', first_name: 'Marie', Sex: 'F', Yob: '1980', Age: '46', Disease1: 'cancer_sein', Age1: '44' };
const BRCA2 = { brca2_gene_test: { type: 'S', result: 'P' } };
const val = (page, tag) => page.evaluate(t => { const v = gtReport.value(t); return v.missing ? 'missing' : v.text; }, tag);
const status = (page) => page.textContent('#reportStatus');

// Without the file window of Chrome, the templates go through <input type="file">, as in Firefox and Safari
async function add(page, files) {
  // A template is in the list before it is stored; once stored, the status is written (empty, or why the file was refused).
  // A report made in between would have its own message wiped: wait for the end.
  await page.evaluate(() => { window.showOpenFilePicker = undefined; document.querySelector('#reportStatus').textContent = 'being added'; });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#reportAdd')]);
  await chooser.setFiles(files);
  await page.waitForFunction(() => document.querySelector('#reportStatus').textContent !== 'being added');
  const last = path.basename([].concat(files).pop()).replace(/\.\w+$/, '');
  await page.waitForFunction(n => { const o = document.querySelector('#report_template').selectedOptions[0]; return o && o.textContent === n; }, last);
}
async function create(page, template) {
  if (template) await add(page, template);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#reportCreate')]);
  const file = await download.path(), bytes = fs.readFileSync(file).toString('base64');
  await page.waitForFunction(() => /créé|created/.test(document.querySelector('#reportStatus').textContent));
  const got = await page.evaluate(async b64 => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), files = GeneTreeTextFile.unzip(bytes), xml = {};
    for (const n of Object.keys(files)) if (/\.xml$/.test(n)) xml[n] = new TextDecoder().decode(await files[n]());
    return { text: (await GeneTreeTextFile.read(new File([bytes], 'x.docx'))).text, xml, names: Object.keys(files), images: Object.keys(files).filter(n => /media/.test(n)).map(n => files[n].raw().crc) };
  }, bytes);
  return Object.assign(got, { name: download.suggestedFilename() });
}

const labels = (page) => page.$$eval('#report_template option', l => l.map(o => o.textContent));
const boxes = (page) => page.$$eval('#reportFields label', l => l.map(x => x.querySelector('span').textContent));
const fill = (page, name, text) => rewritten(page, () => page.locator('#reportFields label', { hasText: name }).locator('textarea').fill(text));

test('1. the example of the site: a woman; the boxes; the history typed in as paragraphs', { lang: 'fr' }, async (page, t) => {
  await change(page, { index: MARIE });
  await add(page, EXAMPLE);
  same((await boxes(page)).join('|'), 'médecin destinataire|motif de consultation|conclusion', 'boxes');
  await fill(page, 'médecin destinataire', 'Dr Essai'); await fill(page, 'motif', 'cancer du sein jeune');
  const r = await create(page), today = await page.evaluate(() => new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }));
  expect(/^CR_DUPONT_Marie_\d{4}-\d\d-\d\d\.docx$/.test(r.name), r.name);
  expect(r.text.includes('Le ' + today + "\nÀ l'attention de Dr Essai\nMadame Marie DUPONT, née en 1980, a été vue en consultation de génétique. Motif : cancer du sein jeune."), r.text);
  expect(r.text.includes('Antécédents personnels : cancer du sein à 44 ans.'), r.text);
  const story = await page.evaluate(() => document.querySelector('#story').innerText.trim().split(/\n+/));
  story.forEach(line => expect(r.text.split('\n').includes(line.trim()), 'line of the history missing: ' + line));
  expect(!/<w:br\/>/.test(r.xml['word/document.xml']), 'the history is one paragraph a line');
  expect(/DUPONT Marie/.test(r.xml['word/header1.xml'].replace(/<[^>]+>/g, '')), 'header');
  same((await status(page)).replace(/^.*créé\. /, ''), 'À compléter, en jaune : {{conclusion}}.');
  expect(t.errors.length === 0 && t.blocked.length === 0 && t.outside.length === 0, 'errors, blocked or sent out: ' + [...t.errors, ...t.blocked, ...t.outside].join(' | '));
});
test('2. a man, no cancer: the agreements, the default text said to be checked', { lang: 'fr' }, async (page) => {
  await change(page, { index: { Sex: 'M', civil_name: 'MARTIN Paul', last_name: 'MARTIN', first_name: 'Paul', Yob: '1970', Disease1: '', Age1: '' } });
  const r = await create(page, EXAMPLE);
  expect(r.text.includes('Monsieur Paul MARTIN, né en 1970, a été vu en consultation'), r.text);
  expect(r.text.includes("Antécédents personnels : aucun cancer noté dans l'arbre."), r.text);
  expect(/Texte par défaut, à vérifier : \{\{type_cancer\}\}\./.test(await status(page)), await status(page));
});
test('3. a relative: the variant found in the mother, read from the tree, when the template asks for it', { lang: 'fr' }, async (page) => {
  await change(page, { index: { ...MARIE, Disease1: '', Age1: '' }, mother: { ...BRCA2, Disease1: 'cancer_ovaire', Age1: '60' } });
  await add(page, EXAMPLE);
  expect(!(await page.isVisible('#reportVariant')), 'this template has no tag of the variant');
  await add(page, example('fr-general.docx'));
  same(await page.inputValue('#report_gene'), 'BRCA2', 'gene');
  same(await page.inputValue('#report_carrier'), 'sa mère', 'carrier');
  same(await page.textContent('#reportSentence'), 'Une variation du gène BRCA2 a en effet été identifiée chez sa mère.', 'sentence');
  await page.fill('#report_variant', 'c.5946del, p.(Ser1982Argfs*22)');
  const want = 'Une variation du gène BRCA2 (c.5946del, p.(Ser1982Argfs*22)) a en effet été identifiée chez sa mère.';
  same(await page.textContent('#reportSentence'), want, 'sentence');
  const r = await create(page);
  expect(r.text.includes(want), r.text);
  await page.fill('#report_gene', '');
  same(await page.textContent('#reportSentence'), 'Indiquez chez qui la variation a été identifiée (« sa mère »).', 'no gene, no carrier');
  await page.fill('#report_carrier', 'son cousin germain');
  same(await val(page, 'variation_familiale'), 'Une variation (c.5946del, p.(Ser1982Argfs*22)) a en effet été identifiée chez son cousin germain.');
});
test('3b. the ways to write a tag: words by sex, default text, own boxes, names in both languages', { lang: 'fr' }, async (page) => {
  await change(page, { index: { ...MARIE, Disease1: '', Age1: '', dbirth: '12/03/1980' } });
  await add(page, at('balises.docx'));
  same((await boxes(page)).join('|'), 'type cancer|médecin traitant|numéro de dossier', 'one box a name, also for a fact the tree does not have');
  await fill(page, 'numéro', '42');
  let r = await create(page);
  same(r.text, 'Madame DUPONT|DUPONT née she vue. femme\nA aucun cancer connu B {{type_cancer}} C {{médecin traitant}} D non précisé E 42 F 12/03/1980');
  await fill(page, 'type cancer', 'cancer du sein'); await fill(page, 'médecin', 'Dr Essai');
  r = await create(page);
  expect(r.text.endsWith('A cancer du sein B cancer du sein C Dr Essai D Dr Essai E 42 F 12/03/1980'), r.text);
  await change(page, { index: { Sex: 'M' } });
  r = await create(page);
  expect(r.text.startsWith('Monsieur DUPONT|DUPONT né he vu. homme'), r.text);
  await change(page, { index: { Sex: 'U' } });
  r = await create(page);
  expect(r.text.startsWith('{{Title}} DUPONT|DUPONT {{sexe : né | née}} they vu{{sex: | e}}. {{sex}}'), r.text);
});
test('4. the relatives in words', { lang: 'fr' }, async (page) => {
  await rewritten(page, () => page.evaluate(() => document.querySelector('#extended1').click()));
  await add(page, example('fr-general.docx'));
  await change(page, { index: MARIE });
  const base = await page.evaluate(() => JSON.stringify(hot.getSourceData()));
  const person = (id, sex, father, mother, more) => Object.assign({ FamID: '1', Name: 'P' + id, IndivID: String(id), FathID: String(father), MothID: String(mother), Sex: sex, Affected: '1', Deceased: '0', Age: '', Yob: '', Option: '', Disease1: '', Age1: '', Disease2: '', Age2: '', Disease3: '', Age3: '', comment: '' }, more);
  const ids = JSON.parse(base), index = ids.find(r => r.proband == true) || ids[0], F = index.FathID, M = index.MothID;
  const mother = ids.find(r => r.IndivID == M), gf = mother.FathID, gm = mother.MothID;
  expect(gf != '0' && gm != '0', 'the family of the start has the grandparents');
  const said = async (rows) => { await page.evaluate(b => hot.loadData(JSON.parse(b)), base); await addPeople(page, rows); return page.inputValue('#report_carrier'); };
  same(await said([person(91, 'F', F, M, BRCA2)]), 'sa sœur');
  same(await said([person(91, 'F', F, M, BRCA2), person(92, 'F', F, M)]), "l'une de ses sœurs");
  same(await said([person(91, 'M', F, M, BRCA2), person(92, 'M', F, M, BRCA2)]), 'ses deux frères');
  same(await said([person(91, 'M', F, M, BRCA2), person(92, 'M', F, M, BRCA2), person(93, 'M', F, M)]), 'deux de ses frères');
  same(await said([person(91, 'F', gf, gm, BRCA2)]), 'sa tante maternelle');
  same(await said([person(91, 'F', gf, gm, BRCA2), person(92, 'M', '94', '91', BRCA2), person(94, 'M', 0, 0)]), 'sa tante maternelle et son cousin maternel');
  same(await said([person(95, 'M', 0, 0), person(91, 'F', '95', index.IndivID, BRCA2)]), 'sa fille');
  same(await said([person(95, 'F', 0, 0), person(91, 'M', F, '95', BRCA2)]), 'son demi-frère');
  same(await said([person(95, 'F', 0, 0, BRCA2)]), '', 'not a relative: to be typed');
});
test('5. a tag cut by Word, table, text box, header, footer, image; the look kept', { lang: 'fr' }, async (page) => {
  await change(page, { index: MARIE });
  const r = await create(page, at('modele.docx')), body = r.xml['word/document.xml'];
  expect(r.text.startsWith('Patient : Madame Marie DUPONT, née en 1980. Elle vient seule ; elle va bien.'), r.text.slice(0, 200));
  expect(/<w:b\/>(?:(?!<\/w:rPr>).)*<w:color w:val="C80000"\/>(?:(?!<\/w:rPr>).)*<\/w:rPr><w:t[^>]*>Madame</.test(body), 'the look of {{civilité}}: ' + body.slice(body.indexOf('Madame') - 300, body.indexOf('Madame') + 20));
  expect((body.match(/<w:jc w:val="both"\/>/g) || []).length > 3, 'each line of the history keeps the look of its paragraph');
  expect(/En bref : /.test(r.text) && /<w:br\/>/.test(body), 'a history inside a sentence: line breaks');
  same((body.match(/Encadré <\/w:t>|46 ans/g) || []).filter(x => x === '46 ans').length >= 2, true, 'text box, both versions');
  for (const tag of ['{{gene}}', '{{variation}}', '{{variation_familiale}}', '{{porteur}}', '{{inconnue}}'])
    expect(new RegExp('<w:highlight w:val="yellow"/>(?:(?!</w:r>).)*' + tag.replace(/[{}]/g, '\\$&')).test(body), tag + ' is not on yellow');
  expect(/À compléter, en jaune : .*\{\{inconnue\}\}/.test(await status(page)), await status(page));
  same((await boxes(page)).join('|'), 'inconnue', 'boxes');
  expect(/Dossier de.*DUPONT/.test(r.xml['word/header1.xml'].replace(/<[^>]+>/g, '')) && !/\{\{/.test(r.xml['word/footer1.xml']), 'header and footer');
  expect(r.images.length === 1 && r.names[0] === '[Content_Types].xml', 'image or order of the files: ' + r.names.join());
  const d = await create(page, at('modele.dotx'));
  expect(!/template\.main/.test(d.xml['[Content_Types].xml']) && /document\.main/.test(d.xml['[Content_Types].xml']), 'a .dotx gives a document');
});
test('6. the text typed by the user, "<" and "&" as typed; the codes hidden are left out', { lang: 'fr' }, async (page) => {
  await change(page, { index: { ...MARIE, comment: 'A < B & C' } });
  await page.waitForTimeout(500);
  expect((await val(page, 'commentaire')).includes('A < B & C'), await val(page, 'commentaire'));
  await page.evaluate(() => { const s = document.querySelector('#story'); s.innerHTML = 'Texte corrigé <b>à la main</b><br>ligne 2 <span class="story-code">[HP:1]</span><div>ligne 3</div>'; s.classList.add('story-no-codes'); s.dispatchEvent(new Event('input', { bubbles: true })); });
  same(await val(page, 'commentaire'), 'Texte corrigé à la main\nligne 2\nligne 3');
  const r = await create(page, EXAMPLE);
  expect(r.text.includes('Texte corrigé à la main\nligne 2\nligne 3'), r.text);
});
test('7. another family: neither the variant, the boxes nor the corrected text of the one before', { lang: 'fr' }, async (page) => {
  await add(page, example('fr-general.docx'));
  await change(page, { mother: BRCA2 });
  await fill(page, 'motif', 'MOTIF PRÉCÉDENT');
  await page.fill('#report_variant', 'c.1A>G');
  await page.evaluate(() => { const s = document.querySelector('#story'); s.innerHTML = 'PATIENT PRÉCÉDENT'; s.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.evaluate(() => document.querySelector('#nuclear').click());
  await page.waitForTimeout(900);
  same(await page.inputValue('#report_variant'), '', 'variant');
  same(await page.inputValue('#report_carrier'), '', 'carrier');
  const r = await create(page);
  expect(!/PRÉCÉDENT|c\.1A/.test(r.text), r.text);
});
test('8. the list of templates: several at once, renamed, removed, found again after a reload', { lang: 'fr' }, async (page) => {
  expect(await page.isVisible('#reportNoTemplate') && !(await page.isVisible('#report_template')), 'no template yet');
  await add(page, [EXAMPLE, example('fr-general.docx'), at('modele.docx')]);
  same((await labels(page)).join('|'), 'fr-cancer|fr-general|modele');
  await page.selectOption('#report_template', { label: 'fr-general' });
  await page.click('#reportRename'); await page.fill('#reportName', 'Apparenté'); await page.press('#reportName', 'Enter');
  same((await labels(page)).join('|'), 'fr-cancer|Apparenté|modele');
  await page.selectOption('#report_template', { label: 'modele' });
  await page.click('#reportRemove'); await page.click('.ui-dialog:visible .ui-dialog-buttonset .ui-button:first-child');
  await page.waitForFunction(() => document.querySelectorAll('#report_template option').length === 2);
  await page.selectOption('#report_template', { label: 'Apparenté' });
  await page.waitForTimeout(300);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelectorAll('#report_template option').length === 2);
  same((await labels(page)).join('|'), 'fr-cancer|Apparenté');
  same(await page.$eval('#report_template', x => x.selectedOptions[0].textContent), 'Apparenté', 'the last one used');
  await create(page);
  await add(page, EXAMPLE);
  same((await labels(page)).length, 2, 'the same file again takes its place');
});
test('9. Chrome: a link to the file is kept, a change made in Word is followed, its new boxes first', { lang: 'fr' }, async (page) => {
  const write = (file) => page.evaluate(async b64 => {
    const dir = await navigator.storage.getDirectory(), h = await dir.getFileHandle('Mon_CR.docx', { create: true }), w = await h.createWritable();
    await w.write(Uint8Array.from(atob(b64), c => c.charCodeAt(0))); await w.close();
    window.showOpenFilePicker = async () => [h];
  }, fs.readFileSync(file).toString('base64'));
  await write(EXAMPLE);
  expect(/À l'attention de/.test((await create(page)).text), 'the template is asked for by the button itself');
  same((await labels(page)).join('|'), 'Mon CR');
  await write(at('balises.docx'));
  await page.click('#reportCreate');
  await page.waitForFunction(() => /Le modèle a changé/.test(document.querySelector('#reportStatus').textContent));
  await fill(page, 'numéro', '42');
  expect(/E 42/.test((await create(page)).text), 'the new version of the file');
  await page.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry('Mon_CR.docx'));
  await page.click('#reportCreate');
  await page.waitForFunction(() => /n'est plus à sa place/.test(document.querySelector('#reportStatus').textContent));
});
test('10. refused with the reason, and not in the list: no tag (the "#" of before), not a .docx', { lang: 'fr' }, async (page) => {
  await page.evaluate(() => { window.showOpenFilePicker = undefined; });
  for (const [file, why] of [[at('sans-balise.docx'), /aucune balise/], [path.join(__dirname, 'fixtures', 'letters', 'ancien.doc'), /n'est pas un modèle/], [path.join(__dirname, 'fixtures', 'letters', 'courrier.pdf'), /aucun champ à remplir/]]) {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#reportAdd')]);
    await chooser.setFiles(file);
    await page.waitForFunction(n => document.querySelector('#reportStatus').textContent.includes(n), path.basename(file));
    expect(why.test(await status(page)), path.basename(file) + ': ' + await status(page));
    same((await labels(page)).length, 0, 'templates');
  }
});
test('11. the list of the tags and their value', { lang: 'fr' }, async (page) => {
  await change(page, { index: MARIE });
  await page.click('#reportTagsBox summary');
  await page.waitForFunction(() => document.querySelectorAll('#reportTags tr').length > 10);
  const rows = await page.$$eval('#reportTags tr', l => l.map(r => [...r.cells].map(c => c.textContent).join(' = ')));
  expect(rows.includes('{{civilite}} = Madame') && rows.includes('{{gene}} = à compléter'), rows.join('\n'));
  await change(page, { index: { dbirth: '12/03/1980' } });
  same(await val(page, 'naissance'), 'le 12/03/1980'); same(await val(page, 'born'), 'le 12/03/1980'); same(await val(page, 'date of birth'), '12/03/1980');
  await change(page, { index: { ...MARIE, Sex: 'U', civil_name: '', last_name: '', first_name: '' } });
  for (const tag of ['civilite', 'Il', 'e', 'nom']) same(await val(page, tag), 'missing', tag);
  same(await val(page, 'Genre'), 'missing'); same(await val(page, 'foo'), 'missing');
});
test('12. English', { lang: 'eng' }, async (page) => {
  await change(page, { index: MARIE, mother: BRCA2 });
  await add(page, example('en-general.docx'));
  same(await page.textContent('#reportCreateText'), 'Create the report');
  same((await boxes(page)).join('|'), 'referring doctor|reason for referral|conclusion');
  const r = await create(page);
  expect(r.text.includes('Ms Marie DUPONT, born in 1980, was seen') && r.text.includes('A variant of the BRCA2 gene was indeed found in her mother.') && /\nHer personal history: .*44/.test(r.text), r.text);
  expect(/^Report_/.test(r.name), r.name);
  await page.click('#reportTagsBox summary');
  await page.waitForFunction(() => /last_name/.test(document.querySelector('#reportTags').textContent));
  same(await page.getAttribute('#reportExample', 'href'), 'data/report-templates/en-cancer.docx');
});

const passages = (page) => page.$$eval('#reportPassages label', l => l.map(x => (x.querySelector('input').checked ? '+' : '-') + x.textContent));
const tick = (page, name) => page.locator('#reportPassages label', { hasText: name }).locator('input').click();
test('13. passages: ticked from the tree, by hand, one inside another; what is left out asks for nothing', { lang: 'fr' }, async (page) => {
  await change(page, { index: { ...MARIE, Disease1: '', Age1: '' }, mother: { msh2_gene_test: { type: 'S', result: 'P', variant: 'c.942+3A>T', acmg: 5 } } });
  await add(page, at('passages.docx'));
  same((await passages(page)).join('|'), '+Lynch|-Déjà opérée|-Sein et ovaire|-Un VSI|-Plusieurs VSI|-Mélanome');
  same((await boxes(page)).join('|'), "coloscopie|d'un cancer", 'the boxes of the passages kept only');
  await fill(page, 'coloscopie', 'tous les 2 ans');
  let r = await create(page);
  expect(r.text.startsWith("Début MSH2\nLYNCH tous les 2 ans\nENDOMÈTRE\nNON OPÉRÉE\nElle va bien, elle.\nContexte d'une histoire familiale.\nP : Madame"), r.text);
  expect(!/\{\{|TABLEAU/.test(r.text), r.text);
  expect(/Passages gardés : Lynch\./.test(await status(page)), await status(page));
  await tick(page, 'Déjà opérée'); await tick(page, 'Sein et ovaire'); await fill(page, 'date opération', '2020');
  r = await create(page);
  expect(/ENDOMÈTRE\nOPÉRÉE 2020\nSEIN\nTABLEAU\nElle/.test(r.text), r.text);
  await tick(page, 'Lynch');
  same((await passages(page)).join('|'), '-Lynch|+Sein et ovaire|-Un VSI|-Plusieurs VSI|-Mélanome', 'the one inside is not asked for');
  await page.fill('#report_gene', 'BRCA1');
  await page.evaluate(() => document.querySelector('#nuclear').click());
  await page.waitForTimeout(900);
  same((await passages(page)).join('|'), '-Lynch|-Sein et ovaire|-Un VSI|-Plusieurs VSI|-Mélanome', 'another family: nothing kept from the one before');
});
test('14. the sex, the disease and the uncertain variants tick the passages; the index case found positive gives the gene', { lang: 'fr' }, async (page) => {
  await add(page, at('passages.docx'));
  await change(page, { index: { ...MARIE, Disease2: 'mélanome', Age2: '45', brca1_gene_test: { type: 'S', result: 'P', variant: 'c.68_69del' }, atm_gene_test: { type: 'S', result: 'V', variant: 'c.1A>G', acmg: 3 } } });
  same((await passages(page)).join('|'), '-Lynch|+Sein et ovaire|+Un VSI|-Plusieurs VSI|+Mélanome');
  same(await val(page, 'gene') + ' ' + await val(page, 'variation'), 'BRCA1 c.68_69del');
  let r = await create(page);
  expect(r.text.includes("VSI : c.1A>G du gène ATM\nElle surveille sa peau, elle.\nContexte d'un cancer du sein et d'un mélanome."), r.text);
  await change(page, { index: { Sex: 'M', chek2_gene_test: { type: 'S', result: 'V' } } });
  same((await passages(page)).join('|'), '-Lynch|-Sein et ovaire|-Un VSI|+Plusieurs VSI|+Mélanome');
  r = await create(page);
  expect(r.text.includes('DES VSI : c.1A>G du gène ATM et gène CHEK2\nElle surveille sa peau, lui.'), r.text);
  await page.evaluate(() => { window.showOpenFilePicker = undefined; });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#reportAdd')]);
  await chooser.setFiles(at('passage-ouvert.docx'));
  await page.waitForFunction(() => /ne vont pas ensemble/.test(document.querySelector('#reportStatus').textContent));
});
test('15. the first line of the history and the rest; a relative seen for the variant of the family', { lang: 'fr' }, async (page) => {
  await change(page, { index: { ...MARIE, Disease1: '', Age1: '' }, mother: BRCA2 });
  await page.waitForTimeout(400);
  const all = await val(page, 'commentaire'), one = await val(page, 'présentation');
  expect(/se présente en consultation de génétique dans le cadre de la recherche d'une prédisposition liée à une variation familiale connue de BRCA2\. Elle ne présente pas, au jour de la consultation, de pathologie cancéreuse\./.test(one), one);
  same(one + '\n' + await val(page, 'famille'), all.replace(/\n+/, '\n'), 'the two parts are the whole');
  await change(page, { index: { ...MARIE } });
  expect(/connue de BRCA2\. Elle a présenté un cancer du sein.* à 44 ans/.test(await val(page, 'présentation')), await val(page, 'présentation'));
  await change(page, { index: BRCA2 });
  expect(/pour évaluation d'une éventuelle prédisposition familiale dans le cadre d'un cancer du sein/.test(await val(page, 'présentation')), 'the first of the family: ' + await val(page, 'présentation'));
});

const words = (page) => page.$$eval('#reportPassages .report-passage', l => l.map(x => { const w = x.querySelector('.report-words'); return w.offsetParent ? w.textContent.replace(/\u00a0/g, ' ') : ''; }));
test('16. under each box, the words of the report: ticked, unticked, written instead; the missing fields on yellow', { lang: 'fr' }, async (page) => {
  await change(page, { index: MARIE });
  await add(page, at('choix.docx'));
  same((await passages(page)).join('|'), '-Résultats limités|-Lynch');
  same((await words(page)).join('|'), 'Écrit à la place : « Madame DUPONT souhaite connaître toutes les variations retrouvées »|Non écrit : « Coloscopie tous les 2 ans. Non opérée. » (et ailleurs dans le modèle)');
  let r = await create(page);
  same(r.text, 'Vu ce jour. Madame DUPONT souhaite connaître toutes les variations retrouvées.\nFin .', 'the report says what was announced');
  await tick(page, 'Résultats limités'); await tick(page, 'Lynch');
  same((await words(page))[0], 'Écrit : « Madame DUPONT souhaite connaître uniquement les variations du gène [gène demandé] »');
  await tick(page, 'Déjà opérée');
  same((await words(page)).slice(1).join('|'), 'Écrit : « Coloscopie tous les 2 ans. Opérée. » (et ailleurs dans le modèle)|Écrit : « Opérée. »');
  const yellow = () => page.$$eval('#reportFields textarea', l => l.map(x => x.dataset.field + (x.classList.contains('report-missing') ? '!' : '')).join('|'));
  same(await page.textContent('#reportFieldsTitle'), 'Champs manquants, à remplir'); same(await yellow(), 'gene_demande!|rythme');
  same(await page.getAttribute('[data-field="rythme"]', 'placeholder'), 'Par défaut : tous les 2 ans');
  await fill(page, 'gène demandé', 'BRCA1'); await fill(page, 'rythme', 'chaque année');
  same(await page.textContent('#reportFieldsTitle'), 'Champs du modèle'); same(await yellow(), 'gene_demande|rythme');
  await page.waitForFunction(() => /du gène BRCA1.*Coloscopie chaque année/.test(document.querySelector('#reportPassages').textContent));
  r = await create(page);
  same(r.text, 'Vu ce jour. Madame DUPONT souhaite connaître uniquement les variations du gène BRCA1.\nColoscopie chaque année.\nOpérée.\nFin Lynch.');
  const sizes = await page.$$eval('#reportBlock .report-body *', l => [...new Set(l.filter(e => e.offsetParent && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).map(e => getComputedStyle(e).fontSize))]);
  same(sizes.join('|'), '14px', 'one size of text');
});
test('17. a template added before the passages were read: at once from a copy, by the button from a file that Chrome asks for', { lang: 'fr' }, async (page) => {
  const old = (change) => page.evaluate(change => new Promise(done => {
    const open = indexedDB.open('genetree_reports', 1);
    open.onsuccess = () => { const s = open.result.transaction('templates', 'readwrite').objectStore('templates'), all = s.getAll();
      all.onsuccess = () => { const x = all.result[0]; if (change) { delete x.passages; s.put(x, x.id); } s.transaction.oncomplete = () => { open.result.close(); done(!!x.passages); }; }; };
  }), change);
  await add(page, at('choix.docx'));
  await page.waitForTimeout(300); await old(true);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => /toutes les variations/.test((document.querySelector('#reportPassages') || {}).textContent));
  await page.waitForTimeout(300); same(await old(false), true, 'kept');
  if ((process.env.BROWSER || 'chromium') !== 'chromium') return;
  await page.click('#reportRemove'); await page.click('.ui-dialog:visible .ui-dialog-buttonset .ui-button:first-child');
  await page.evaluate(async b64 => {
    const h = await (await navigator.storage.getDirectory()).getFileHandle('Choix.docx', { create: true }), w = await h.createWritable();
    await w.write(Uint8Array.from(atob(b64), c => c.charCodeAt(0))); await w.close();
    window.showOpenFilePicker = async () => [h];
    const read = GeneTreeDocx.read;                                  // read once as before: its tags only; then Chrome asks again
    GeneTreeDocx.read = async bytes => { GeneTreeDocx.read = read; window.__asks = true; return { tags: (await read(bytes)).tags }; };
    FileSystemHandle.prototype.queryPermission = async () => window.__asks ? 'prompt' : 'granted';
    FileSystemHandle.prototype.requestPermission = async () => { window.__asks = false; return 'granted'; };
  }, fs.readFileSync(at('choix.docx')).toString('base64'));
  await page.click('#reportAdd');
  await page.waitForSelector('#reportWordsShow', { state: 'visible' });
  expect(!/toutes les variations/.test(await page.textContent('#reportPassages')) && !(await page.isVisible('#reportPassagesHint')), 'nothing is announced before the file is read');
  await page.click('#reportWordsShow');
  await page.waitForFunction(() => /toutes les variations/.test(document.querySelector('#reportPassages').textContent));
  expect(!(await page.isVisible('#reportWordsShow')) && await page.isVisible('#reportPassagesHint'), 'the button leaves');
});
test('18. a yes / no choice: its title and its default are those of the template, whatever the tree', { lang: 'fr' }, async (page) => {
  await add(page, at('oui-non.docx'));
  for (const index of [MARIE, { ...MARIE, Sex: 'M', Disease1: '', Age1: '' }]) {
    await change(page, { index });
    same((await passages(page)).join('|'), '+Choix patient : découverte incidentale|-Accord recherche|+Sample kept');
  }
  expect(!(await page.isVisible('#reportVariant')), 'YES is not a gene');
  let r = await create(page);
  same(r.text, 'Monsieur DUPONT souhaite connaître toutes les variations.\nRecherche : non. Kept.');
  await tick(page, 'découverte incidentale'); await tick(page, 'Accord recherche');
  same((await words(page))[0], 'Écrit à la place : « Monsieur DUPONT souhaite connaître uniquement celles en lien avec son tableau »');
  r = await create(page);
  same(r.text, 'Monsieur DUPONT souhaite connaître uniquement celles en lien avec son tableau.\nRecherche : oui. Kept.');
  await page.evaluate(() => document.querySelector('#nuclear').click());
  await page.waitForTimeout(900);
  same((await passages(page)).join('|'), '+Choix patient : découverte incidentale|-Accord recherche|+Sample kept', 'another family: the default again');
});
test('19. the boxes of Word ticked by a passage: their sign and their state; the others left as they are', { lang: 'fr' }, async (page) => {
  await change(page, { index: MARIE });
  const state = (r) => (r.xml['word/document.xml'].match(/w14:checked w14:val="\d"/g) || []).map(x => x.slice(-2, -1)).join('');
  let r = await create(page, at('cases-word.docx'));
  same(r.text + '|' + state(r), '☒ majeur\n☐ mineur\n☐ à cocher DUPONT|100');
  await tick(page, 'Majeur');
  r = await create(page);
  same(r.text + '|' + state(r), '☐ majeur\n☒ mineur\n☐ à cocher DUPONT|010');
});

(async () => {
  let failed = 0; const b = await chromium.launch(), only = process.argv[3];
  for (const { name, opts, fn } of tests) {
    if (only && !name.startsWith(only + '.')) continue;
    if (/^9\./.test(name) && (process.env.BROWSER || 'chromium') !== 'chromium') { console.log('SKIP ' + name); continue; }
    const origin = new URL(url).origin, outside = [], blocked = [], orig = b.newContext.bind(b);
    b.newContext = async (o) => {           // any request to another site, and anything the policy blocks, is recorded
      const c = await orig(Object.assign({ acceptDownloads: true }, o));
      await c.route('**/*', r => { const u = r.request().url(); if (/^(blob|data):/.test(u) || u.startsWith(origin)) return r.continue(); outside.push(u); return r.abort(); });
      await c.exposeFunction('__blocked', s => blocked.push(s));
      await c.addInitScript(() => document.addEventListener('securitypolicyviolation', e => window.__blocked(e.violatedDirective + ' ' + e.blockedURI)));
      return c;
    };
    let t = null;
    try {
      try { t = await openTool(b, url, opts.lang); } finally { b.newContext = orig; }
      t.page.setDefaultTimeout(12000);
      await fn(t.page, Object.assign(t, { outside, blocked }));
      console.log('PASS ' + name);
    } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message.slice(0, 1200)); }
    if (t) await t.ctx.close();
  }
  await b.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
