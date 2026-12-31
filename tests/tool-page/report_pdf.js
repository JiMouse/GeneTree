// The section "Prescription", before the report: PDF forms, whose fields have the names of the tags (js/report.js, js/pdf-template.js).
// The forms are invented: data/report-templates/*-prescription.pdf and fixtures/report/, made by make-pdf.js.
// usage: node report_pdf.js <tool url>
const fs = require('fs'), path = require('path');
const { chromium, openTool, rewritten } = require('./harness');
const PDFLib = require('../../package/vendor/pdf-lib/pdf-lib.min.js');
const [url] = process.argv.slice(2);
if (!url) { console.error('usage: node report_pdf.js <tool url>'); process.exit(2); }
const at = (name) => path.join(__dirname, 'fixtures', 'report', name);
const example = (name) => path.join(__dirname, '..', '..', 'data', 'report-templates', name);
const FORM = example('fr-prescription.pdf');
const tests = [];
const test = (name, opts, fn) => tests.push({ name, opts, fn });
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const same = (got, want, what) => expect(got === want, (what || 'text') + '\n     got:  ' + JSON.stringify(got) + '\n     want: ' + JSON.stringify(want));

const change = (page, rows) => rewritten(page, () => page.evaluate(rows => {
  const data = hot.getSourceData().map(r => Object.assign({}, r));
  for (const who in rows) {
    const index = data.find(r => r.proband == true) || data[0];
    Object.assign({ index: index, mother: data.find(x => x.IndivID == index.MothID) }[who], rows[who]);
  }
  hot.loadData(data);
}, rows));
const MARIE = { civil_name: 'DUPONT Marie', last_name: 'DUPONT', first_name: 'Marie', Sex: 'F', Yob: '1980', Age: '46', Disease1: 'cancer_sein', Age1: '44' };
const status = (page) => page.textContent('#prescStatus');
async function add(page, file) {
  // A template is in the list before it is stored; once stored, the status is written (empty, or why the file was refused).
  // A report made in between would have its own message wiped: wait for the end.
  await page.evaluate(() => { window.showOpenFilePicker = undefined; document.querySelector('#prescStatus').textContent = 'being added'; });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#prescAdd')]);
  await chooser.setFiles(file);
  await page.waitForFunction(() => document.querySelector('#prescStatus').textContent !== 'being added');
}
async function added(page, file) {
  await add(page, file);
  await page.waitForFunction(n => { const o = document.querySelector('#presc_template').selectedOptions[0]; return o && o.textContent === n; }, path.basename(file).replace(/\.\w+$/, ''));
}
// The PDF made: { name, bytes, fields: { name: text, true / false, option } }
async function create(page) {
  await page.evaluate(() => { document.querySelector('#prescStatus').textContent = ''; });
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#prescCreate')]);
  const bytes = fs.readFileSync(await download.path()), doc = await PDFLib.PDFDocument.load(bytes), fields = {};
  await page.waitForFunction(() => /créé|created/.test(document.querySelector('#prescStatus').textContent));
  doc.getForm().getFields().forEach(f => { fields[f.getName()] = f.getText ? f.getText() || '' : f.isChecked ? f.isChecked() : f.getSelected ? [].concat(f.getSelected()).join() : null; });
  return { name: download.suggestedFilename(), bytes, doc, fields };
}
const boxes = (page) => page.$$eval('#prescFields label', l => l.map(x => x.querySelector('span').textContent));
const ticks = (page) => page.$$eval('#prescPassages label', l => l.map(x => (x.querySelector('input').checked ? '+' : '-') + x.textContent.trim()));
const fill = (page, name, text) => rewritten(page, () => page.locator('#prescFields label', { has: page.locator('span', { hasText: new RegExp('^' + name + '$') }) }).locator('textarea').fill(text));
const ticked = (r) => Object.keys(r.fields).filter(k => r.fields[k] === true).join('|');

test('1. an index case: the facts of the tree, the boxes ticked beforehand, nothing sent out', { lang: 'fr' }, async (page, t) => {
  await change(page, { index: MARIE });
  await added(page, FORM);
  same((await boxes(page)).join('|'), 'prescripteur|prescripteur RPPS|prescripteur service|réponse souhaitée le', 'boxes, in the order of the page');
  same((await ticks(page)).join('|'), '-Sang EDTA|-Salive|-ADN extrait|+Cas index|+Sein|-Ovaire|-Côlon, rectum|-Prostate|-Pancréas|-Autre panel|-Apparenté|-Urgent');
  same(await page.textContent('#prescCreateText'), 'Remplir le PDF');
  await fill(page, 'prescripteur', 'Dr ESSAI Anne'); await fill(page, 'prescripteur RPPS', '00000000000');
  await page.locator('#prescPassages label', { hasText: 'Sang EDTA' }).click();
  const r = await create(page);
  expect(/^fr_prescription_DUPONT_Marie_\d{4}-\d\d-\d\d\.pdf$/.test(r.name), r.name);
  same([r.fields.nom, r.fields['prénom'], r.fields.date_naissance, r.fields['pathologies | aucune pathologie notée'], r.fields.date_courte, r.fields['prescripteur RPPS']].join(' / '),
    'DUPONT / Marie / 1980 / cancer du sein à 44 ans / 11/11/2026 / 00000000000');
  same(ticked(r), 'si femme|Sang EDTA|si Cas index | sans variation familiale|si Sein | sein + sans variation familiale');
  same((await status(page)).replace(/^.*créé\. /, ''), 'Cases cochées : Sang EDTA ; Cas index ; Sein. Restés vides, à compléter : {{prescripteur service}}.');
  expect(t.errors.length === 0 && t.blocked.length === 0 && t.outside.length === 0, 'errors, blocked or sent out: ' + [...t.errors, ...t.blocked, ...t.outside].join(' | '));
});
test('2. a relative: the familial variant and in whom, "Apparenté" ticked and not "Cas index"', { lang: 'fr' }, async (page) => {
  await change(page, { index: { ...MARIE, Disease1: '', Age1: '' }, mother: { brca2_gene_test: { type: 'S', result: 'P', variant: 'c.1A>G' } } });
  await added(page, FORM);
  const r = await create(page);
  same(ticked(r), 'si femme|si Apparenté | variation familiale');
  same([r.fields['gène familial | '], r.fields['variation connue | '], r.fields['porteur | '], r.fields['pathologies | aucune pathologie notée']].join(' / '), 'BRCA2 / c.1A>G / sa mère / aucune pathologie notée');
  expect(/Texte par défaut, à vérifier : \{\{pathologies\}\}\./.test(await status(page)), await status(page));
});
test('2b. an affected relative: no indication of the panel; a first person tested, positive: nothing on the line of the relative', { lang: 'fr' }, async (page) => {
  await change(page, { index: MARIE, mother: { brca2_gene_test: { type: 'S', result: 'P', variant: 'c.1A>G' } } });
  await added(page, FORM);
  same(ticked(await create(page)), 'si femme|si Apparenté | variation familiale');
  await change(page, { index: { ...MARIE, brca1_gene_test: { type: 'S', result: 'P', variant: 'c.2T>C' } }, mother: { brca2_gene_test: undefined } });
  const r = await create(page);
  same(ticked(r), 'si femme|si Cas index | sans variation familiale|si Sein | sein + sans variation familiale');
  same(r.fields['gène familial | '] + r.fields['variation connue | '], '');
});
test('3. the prescriber stays for the next family and after a reload; the other boxes do not', { lang: 'fr' }, async (page) => {
  await added(page, FORM);
  await fill(page, 'prescripteur RPPS', '00000000000'); await fill(page, 'réponse souhaitée le', '01/02/2027');
  same(await page.locator('#prescFields .report-kept').count(), 3, 'said to be kept');
  await page.evaluate(() => document.querySelector('#nuclear').click());
  await page.waitForTimeout(900);
  const value = (n) => page.locator('#prescFields [data-field="' + n + '"]').inputValue();
  same([await value('prescripteur_rpps'), await value('reponse_souhaitee_le')].join('|'), '00000000000|');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#prescFields [data-field="prescripteur_rpps"]');
  same(await value('prescripteur_rpps'), '00000000000');
  await fill(page, 'prescripteur RPPS', '');
  same(await page.evaluate(() => localStorage.getItem('genetree_prescriber')), '{}', 'emptied, it is forgotten');
});
test('4. braces, "#2", two places, a list, words already there; what does not fit is said, not cut', { lang: 'fr' }, async (page) => {
  await change(page, { index: MARIE });
  await added(page, at('champs.pdf'));
  same((await boxes(page)).join('|'), 'hôpital|remarque|code');
  await fill(page, 'remarque', 'Deux lignes\nde remarque'); await fill(page, 'code', '12345');
  const r = await create(page);
  same([r.fields['{{nom}}'], r.fields['nom#2'], r.fields['prénom'], r.fields['sexe: Masculin | Féminin'], r.fields['hôpital'], r.fields.remarque].join('|'), 'DUPONT|DUPONT|Marie|Féminin|Hôpital inventé|Deux lignes\nde remarque');
  same([r.fields.histoire_clinique, r.fields.code].join('|'), '|', 'left empty');
  same(r.fields.pathologies, 'cancer du sein à 44 ans', 'in smaller letters');
  same(r.fields.transport, 'A', 'a radio button is left as it is');
  same(r.fields._heure + '|' + r.fields._Autre, '8 h|false', '"_": left as it is'); expect(!/Autre/.test((await ticks(page)).join()), 'and not asked for');
  const said = await status(page);
  expect(said.includes('Texte par défaut, à vérifier : {{hôpital}}.') && said.includes('Texte trop long pour son champ, non écrit : {{histoire_clinique}}, {{code}}.'), said);
  same(r.doc.getForm().getTextField('prénom').acroField.getWidgets().length, 2);
  expect(r.doc.getForm().getTextField('prénom').acroField.getWidgets().every(w => w.getAppearances()), 'both places are drawn');
  const { PDFName } = PDFLib, look = r.doc.getForm().getTextField('prénom').acroField.getDefaultAppearance(), font = /\/(\S+)\s+[\d.]+\s+Tf/.exec(look)[1];
  expect(r.doc.getForm().acroForm.dict.lookup(PDFName.of('DR')).lookup(PDFName.of('Font')).get(PDFName.of(font)), 'the font of the fields is in the form: ' + look);
});
test('5. letters that the PDF does not have: replaced and said; another alphabet: left empty and said', { lang: 'fr' }, async (page) => {
  await change(page, { index: { ...MARIE, civil_name: 'ŁUKASZEWİCZ Zoé', last_name: 'ŁUKASZEWİCZ', first_name: 'Zoé' } });
  await added(page, at('champs.pdf'));
  await fill(page, 'remarque', 'Мария'); await fill(page, 'code', 'œ');
  const r = await create(page), said = await status(page);
  same([r.fields['{{nom}}'], r.fields['prénom'], r.fields.remarque, r.fields.code].join('|'), 'LUKASZEWICZ|Zoé||œ');
  expect(said.includes('remplacées, à vérifier : {{nom}}.') && /Restés vides, à compléter : \{\{remarque\}\}/.test(said), said);
});
test('6. a PDF without a field, one with a password, one cut short: refused, with the reason', { lang: 'fr' }, async (page) => {
  const refused = async (file, reason) => {
    await page.evaluate(() => { document.querySelector('#prescStatus').textContent = ''; });
    await add(page, file);
    await page.waitForFunction(() => document.querySelector('#prescStatus').textContent);
    expect((await status(page)).includes(reason), await status(page));
    same(await page.locator('#presc_template option').count(), 0);
  };
  await refused(at('sans-champ.pdf'), "« sans-champ.pdf » n'a aucun champ à remplir");
  await refused(at('protege.pdf'), 'protégé par un mot de passe');
  await refused({ name: 'coupe.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\nrien') }, "n'a pas pu être lu");
});
test('7. in English, in the words of the section', { lang: 'eng' }, async (page) => {
  await change(page, { index: { ...MARIE, Disease1: 'breast_cancer' } });
  await added(page, example('en-prescription.pdf'));
  same(await page.textContent('#prescCreateText'), 'Fill in the PDF');
  same(await page.textContent('#prescPassagesText'), 'Boxes of the form');
  const r = await create(page);
  same(ticked(r), 'if woman|if Index case | no familial variant|if Breast | breast + no familial variant');
  same(r.fields.last_name + '|' + r.fields.short_date, 'DUPONT|11/11/2026');
  same(await page.textContent('#prescTagsText'), 'How to prepare a form: the tags, and their value for this person');
});

test('8. two sections, the prescription first: each has its own list, kept after a reload; what is typed serves both', { lang: 'fr' }, async (page, t) => {
  const list = (id) => page.$$eval('#' + id + '_template option', l => l.map(o => o.textContent).join('|'));
  const addTo = async (id, file) => {
    await page.evaluate(id => { window.showOpenFilePicker = undefined; document.querySelector('#' + id + 'Status').textContent = 'being added'; }, id);
    const n = await page.locator('#' + id + '_template option').count(), [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#' + id + 'Add')]);
    await chooser.setFiles(file);
    await page.waitForFunction(([id, n]) => document.querySelector('#' + id + 'Status').textContent !== 'being added' && document.querySelectorAll('#' + id + '_template option').length > n, [id, n]);
  };
  same(await page.$$eval('#storyBlock > [data-gt-section]', l => l.map(x => x.dataset.gtSection).filter(x => x !== 'story').join('|')), 'prescription|report', 'order on the page');
  same(await page.evaluate(() => { const ids = [...document.querySelectorAll('[id]')].map(x => x.id); return ids.filter((x, i) => /^(presc|report)/.test(x) && ids.indexOf(x) !== i).join(); }), '', 'an id is used once');
  await change(page, { index: MARIE });
  await addTo('presc', FORM); await addTo('presc', at('modele.docx')); await addTo('report', example('fr-cancer.docx')); await addTo('report', FORM);
  same(await list('presc') + ' / ' + await list('report'), 'fr-prescription|modele / fr-cancer|fr-prescription');
  same(await page.textContent('#prescCreateText') + '|' + await page.textContent('#reportCreateText'), 'Créer le document|Remplir le PDF');
  await page.selectOption('#presc_template', { label: 'fr-prescription' });
  await fill(page, 'prescripteur RPPS', '00000000000'); await page.fill('#presc_gene', 'PALB2');
  await page.locator('#prescPassages label', { hasText: 'Ovaire' }).click();
  await page.waitForTimeout(500);
  same(await page.locator('#reportFields [data-field="prescripteur_rpps"]').inputValue() + '|' + await page.inputValue('#report_gene'), '00000000000|PALB2');
  expect(await page.locator('#reportPassages label', { hasText: 'Ovaire' }).locator('input').isChecked(), 'the same box in the other section');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelectorAll('#presc_template option').length === 2 && document.querySelectorAll('#report_template option').length === 2);
  same(await list('presc') + ' / ' + await list('report'), 'fr-prescription|modele / fr-cancer|fr-prescription');
  same(await page.$eval('#presc_template', x => x.selectedOptions[0].textContent), 'fr-prescription', 'the one chosen last');
  expect(t.errors.length === 0, t.errors.join(' | '));
});

test('9. the index case ticked in the tree: name and relationship proposed in the boxes of the form, kept as corrected, nothing without the tick', { lang: 'fr' }, async (page) => {
  const doc = await PDFLib.PDFDocument.create(), sheet = doc.addPage([400, 200]);
  ['nom', 'nom du cas index', 'lien avec le cas index'].forEach((n, i) => doc.getForm().createTextField(n).addToPage(sheet, { x: 20, y: 150 - 30 * i, width: 300, height: 18 }));
  const file = path.join(fs.mkdtempSync(path.join(require('os').tmpdir(), 'gt-')), 'cas-index.pdf');
  fs.writeFileSync(file, await doc.save());
  const seen = () => page.$$eval('#prescFields textarea', l => l.map(x => x.value).join(' / '));
  await change(page, { index: MARIE });
  await added(page, file);
  same(await seen(), ' / ');
  await change(page, { mother: { civil_name: 'DURAND Anne', index_case: true } });
  same(await seen(), 'DURAND Anne / fille du cas index');
  let r = await create(page);
  same([r.fields.nom, r.fields['nom du cas index'], r.fields['lien avec le cas index']].join(' / '), 'DUPONT / DURAND Anne / fille du cas index');
  await fill(page, 'nom du cas index', 'DURAND Paul');         // the laboratory's index case is somebody else
  await fill(page, 'lien avec le cas index', '');
  r = await create(page);
  same([r.fields['nom du cas index'], r.fields['lien avec le cas index']].join(' / '), 'DURAND Paul / ');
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
