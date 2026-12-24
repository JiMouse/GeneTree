// "Compte rendu": the consultation report started from the user's Word template (js/report.js, js/docx-template.js).
// The templates are in fixtures/report/ (made by make.py, with the example of the site).
// usage: node report.js <tool url>
const fs = require('fs'), path = require('path');
const { chromium, openTool } = require('./harness');
const [url] = process.argv.slice(2);
if (!url) { console.error('usage: node report.js <tool url>'); process.exit(2); }
const at = (name) => path.join(__dirname, 'fixtures', 'report', name);
const EXAMPLE = path.join(__dirname, '..', '..', 'data', 'modele-compte-rendu.docx');
const tests = [];
const test = (name, opts, fn) => tests.push({ name, opts, fn });
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const same = (got, want, what) => expect(got === want, (what || 'text') + '\n     got:  ' + JSON.stringify(got) + '\n     want: ' + JSON.stringify(want));

// The family of the tool with changes: { row: { key: value } }; the index case is the row whose proband is ticked
const change = (page, rows) => page.evaluate(rows => {
  const data = hot.getSourceData().map(r => Object.assign({}, r));
  for (const who in rows) {
    const index = data.find(r => r.proband == true) || data[0];
    const r = { index: index, mother: data.find(x => x.IndivID == index.MothID), father: data.find(x => x.IndivID == index.FathID) }[who] || data.find(x => x.IndivID == who);
    Object.assign(r, rows[who]);
  }
  hot.loadData(data); gtReport.show();
}, rows);
const add = (page, rows) => page.evaluate(rows => { hot.loadData(hot.getSourceData().concat(rows)); gtReport.show(); }, rows);
const MARIE = { civil_name: 'DUPONT Marie', last_name: 'DUPONT', first_name: 'Marie', Sex: 'F', Yob: '1980', Age: '46', Disease1: 'cancer_sein', Age1: '44' };
const BRCA2 = { brca2_gene_test: { type: 'S', result: 'P' } };
const val = (page, tag) => page.evaluate(t => { const v = gtReport.value(t); return v === undefined ? 'unknown' : v.missing ? 'missing' : v.text; }, tag);
const status = (page) => page.textContent('#reportStatus');

// Without the file window of Chrome, the template goes through <input type="file">, as in Firefox and Safari
async function create(page, template) {
  if (template) {
    await page.evaluate(() => { delete window.showOpenFilePicker; window.showOpenFilePicker = undefined; });
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#reportChoose')]);
    await chooser.setFiles(template);
    await page.waitForFunction(n => document.querySelector('#reportTemplate').textContent === n, path.basename(template));
  }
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

test('1. the example of the site: a woman, index case; the history typed in as paragraphs', { lang: 'fr' }, async (page, t) => {
  await change(page, { index: MARIE });
  const r = await create(page, EXAMPLE), today = await page.evaluate(() => new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }));
  expect(/^CR_DUPONT_Marie_\d{4}-\d\d-\d\d\.docx$/.test(r.name), r.name);
  expect(r.text.includes('Le ' + today) && r.text.includes('Madame Marie DUPONT, née en 1980, a été vue en consultation de génétique.'), r.text);
  expect(r.text.includes('Antécédents personnels : cancer du sein à 44 ans'), r.text);
  expect(r.text.includes('Elle sera revue pour le rendu du résultat.'), r.text);
  const story = await page.evaluate(() => document.querySelector('#story').innerText.trim().split(/\n+/));
  story.forEach(line => expect(r.text.split('\n').includes(line.trim()), 'line of the history missing: ' + line));
  expect(!/<w:br\/>/.test(r.xml['word/document.xml']), 'the history is one paragraph a line');
  expect(/DUPONT Marie/.test(r.xml['word/header1.xml'].replace(/<[^>]+>/g, '')), 'header');
  expect(/À compléter, en jaune : \{\{variation_familiale\}\}\.$/.test(await status(page)), await status(page));
  expect(t.errors.length === 0 && t.blocked.length === 0 && t.outside.length === 0, 'errors, blocked or sent out: ' + [...t.errors, ...t.blocked, ...t.outside].join(' | '));
});
test('2. a man: the agreements', { lang: 'fr' }, async (page) => {
  await change(page, { index: { Sex: 'M', civil_name: 'MARTIN Paul', last_name: 'MARTIN', first_name: 'Paul', Yob: '1970', Disease1: '', Age1: '' } });
  const r = await create(page, EXAMPLE);
  expect(r.text.includes('Monsieur Paul MARTIN, né en 1970, a été vu en consultation') && r.text.includes('Il sera revu pour'), r.text);
  expect(r.text.includes('Antécédents personnels : {{type_cancer}}'), 'no cancer: the tag stays: ' + r.text);
});
test('3. a relative: the variant found in the mother, read from the tree', { lang: 'fr' }, async (page) => {
  same(await page.inputValue('#report_situation'), 'index', 'without a carrier');
  await change(page, { index: { ...MARIE, Disease1: '', Age1: '' }, mother: { ...BRCA2, Disease1: 'cancer_ovaire', Age1: '60' } });
  same(await page.inputValue('#report_situation'), 'relative', 'situation');
  same(await page.inputValue('#report_prescription'), 'onco', 'prescription');
  same(await page.inputValue('#report_gene'), 'BRCA2', 'gene');
  same(await page.inputValue('#report_carrier'), 'sa mère', 'carrier');
  same(await page.textContent('#reportSentence'), 'Une variation du gène BRCA2 a en effet été identifiée chez sa mère.', 'sentence');
  await page.fill('#report_variant', 'c.5946del, p.(Ser1982Argfs*22)');
  const want = 'Une variation du gène BRCA2 (c.5946del, p.(Ser1982Argfs*22)) a en effet été identifiée chez sa mère.';
  same(await page.textContent('#reportSentence'), want, 'sentence');
  const r = await create(page, EXAMPLE);
  expect(r.text.includes(want), r.text);
  await page.fill('#report_gene', '');
  same(await page.textContent('#reportSentence'), 'Indiquez chez qui la variation a été identifiée (« sa mère »).', 'no gene, no carrier');
  await page.fill('#report_carrier', 'son cousin germain');
  same(await val(page, 'variation_familiale'), 'Une variation (c.5946del, p.(Ser1982Argfs*22)) a en effet été identifiée chez son cousin germain.');
  await page.selectOption('#report_situation', 'index');
  same(await val(page, 'variation_familiale'), 'missing', 'index case');
});
test('4. the relatives in words', { lang: 'fr' }, async (page) => {
  await page.evaluate(() => document.querySelector('#extended1').click());
  await change(page, { index: MARIE });
  const base = await page.evaluate(() => JSON.stringify(hot.getSourceData()));
  const person = (id, sex, father, mother, more) => Object.assign({ FamID: '1', Name: 'P' + id, IndivID: String(id), FathID: String(father), MothID: String(mother), Sex: sex, Affected: '1', Deceased: '0', Age: '', Yob: '', Option: '', Disease1: '', Age1: '', Disease2: '', Age2: '', Disease3: '', Age3: '', comment: '' }, more);
  const ids = JSON.parse(base), index = ids.find(r => r.proband == true) || ids[0], F = index.FathID, M = index.MothID;
  const mother = ids.find(r => r.IndivID == M), gf = mother.FathID, gm = mother.MothID;
  expect(gf != '0' && gm != '0', 'the family of the start has the grandparents');
  const said = async (rows) => { await page.evaluate(b => hot.loadData(JSON.parse(b)), base); await add(page, rows); return page.inputValue('#report_carrier'); };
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
  expect(/Balises inconnues, laissées en jaune : \{\{inconnue\}\}/.test(await status(page)), await status(page));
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
test('7. another family: neither the variant nor the corrected text of the one before', { lang: 'fr' }, async (page) => {
  await change(page, { mother: BRCA2 });
  await page.fill('#report_variant', 'c.1A>G');
  await page.evaluate(() => { const s = document.querySelector('#story'); s.innerHTML = 'PATIENT PRÉCÉDENT'; s.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.evaluate(() => document.querySelector('#nuclear').click());
  await page.waitForTimeout(900);
  same(await page.inputValue('#report_variant'), '', 'variant');
  same(await page.inputValue('#report_situation'), 'index', 'situation');
  expect(!/PRÉCÉDENT/.test(await val(page, 'commentaire')), 'the history of the family before');
});
test('8. a template for each case, found again after a reload', { lang: 'fr' }, async (page) => {
  await page.selectOption('#report_prescription', 'onco');
  await create(page, EXAMPLE);
  const name = () => page.textContent('#reportTemplate');
  await page.selectOption('#report_prescription', 'other');
  const first = await name();
  await page.selectOption('#report_prescription', 'none');
  same([first, await name()].sort().join(), ['aucun', 'aucun'].join(), 'one of the three has a template');
  await page.reload({ waitUntil: 'networkidle' });
  await page.selectOption('#report_prescription', 'onco');
  await page.waitForFunction(() => document.querySelector('#reportTemplate').textContent === 'modele-compte-rendu.docx');
  await create(page);
});
test('9. Chrome: a link to the file is kept, a change made in Word is followed', { lang: 'fr' }, async (page) => {
  const write = (file) => page.evaluate(async b64 => {
    const dir = await navigator.storage.getDirectory(), h = await dir.getFileHandle('Mon CR.docx', { create: true }), w = await h.createWritable();
    await w.write(Uint8Array.from(atob(b64), c => c.charCodeAt(0))); await w.close();
    window.showOpenFilePicker = async () => [h];
  }, fs.readFileSync(file).toString('base64'));
  await write(EXAMPLE);
  expect(/Cher confrère/.test((await create(page)).text), 'the template is asked for by the button itself');
  same(await page.textContent('#reportTemplate'), 'Mon CR.docx');
  await write(at('modele.docx'));
  expect(/^Patient : /.test((await create(page)).text), 'the new version of the file');
  await page.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry('Mon CR.docx'));
  await page.click('#reportCreate');
  await page.waitForFunction(() => /n'est plus à sa place/.test(document.querySelector('#reportStatus').textContent));
});
test('10. refused with the reason: no tag (the "#" of before), not a .docx', { lang: 'fr' }, async (page) => {
  await page.evaluate(() => { window.showOpenFilePicker = undefined; });
  for (const [file, why] of [[at('sans-balise.docx'), /aucune balise/], [path.join(__dirname, 'fixtures', 'letters', 'ancien.doc'), /pas un modèle|n'est pas/], [path.join(__dirname, 'fixtures', 'letters', 'courrier.pdf'), /n'est pas/]]) {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#reportChoose')]);
    await chooser.setFiles(file);
    await page.waitForFunction(n => document.querySelector('#reportTemplate').textContent === n, path.basename(file));
    await page.click('#reportCreate');
    await page.waitForFunction(() => !/^$|Création/.test(document.querySelector('#reportStatus').textContent));
    expect(why.test(await status(page)), path.basename(file) + ': ' + await status(page));
  }
});
test('11. the list of the tags and their value', { lang: 'fr' }, async (page) => {
  await change(page, { index: MARIE });
  await page.click('#reportTagsBox summary');
  await page.waitForFunction(() => document.querySelectorAll('#reportTags tr').length > 10);
  const rows = await page.$$eval('#reportTags tr', l => l.map(r => [...r.cells].map(c => c.textContent).join(' = ')));
  expect(rows.includes('{{civilite}} = Madame') && rows.includes('{{gene}} = à compléter'), rows.join('\n'));
  await change(page, { index: { dbirth: '12/03/1980' } });
  same(await val(page, 'naissance'), 'le 12/03/1980');
  await change(page, { index: { ...MARIE, Sex: 'U', civil_name: '', last_name: '', first_name: '' } });
  for (const tag of ['civilite', 'Il', 'e', 'nom']) same(await val(page, tag), 'missing', tag);
  same(await val(page, 'Genre'), 'missing'); same(await val(page, 'foo'), 'unknown');
});
test('12. English', { lang: 'eng' }, async (page) => {
  await change(page, { index: MARIE, mother: BRCA2 });
  same(await page.textContent('#reportCreateText'), 'Create the report');
  same(await page.textContent('#reportSentence'), 'A variant of the BRCA2 gene was indeed found in her mother.');
  same(await val(page, 'civilite'), 'Ms'); same(await val(page, 'Il'), 'She');
});

(async () => {
  let failed = 0; const b = await chromium.launch(), only = process.argv[3];
  for (const { name, opts, fn } of tests) {
    if (only && !name.startsWith(only + '.')) continue;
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
