// "Charger un courrier": the text of a PDF, a Word file or a .txt put in the free text and in the HPO text
// (js/text-file.js). The letters are in fixtures/letters/ (invented, made by make.py).
// usage: node text_file.js                the tests without a browser
//        node text_file.js <tool url>     all of them
const fs = require('fs'), path = require('path');
const { joinLines, linesOf, decodeText, MESSAGES } = require('../../js/text-file.js');
const [url] = process.argv.slice(2);
const DIR = path.join(__dirname, 'fixtures', 'letters');
const at = (name) => path.join(DIR, name);
const tests = [];
const test = (name, opts, fn) => tests.push({ name, opts, fn });
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const same = (got, want, what) => expect(got === want, (what || 'text') + '\n     got:  ' + JSON.stringify(got) + '\n     want: ' + JSON.stringify(want));

// ---------------------------------------------------------------- without a browser

// lines of a column, 5 points a character, as printed: [text, x, y] or a text (the next line, 14 points below)
function page(list, x0 = 50, y0 = 700) {
  let y = y0 + 14;
  return list.map(l => { const [s, x = x0, yy = y - 14] = [].concat(l); y = yy; return { s, x, r: x + 5 * s.length, y: yy, h: 11 }; });
}

test('1. PDF: the lines of a paragraph put back together, the end of a paragraph kept', null, () => {
  same(joinLines([page([
    'Sa mère a eu un cancer du sein à 45 ans, puis un cancer de',
    "l'ovaire à 61 ans. Elle est décédée à 63 ans. Son père a eu",
    'un mélanome.',
    ['Elle a deux sœurs en bonne santé.', 50, 650]])]),
  "Sa mère a eu un cancer du sein à 45 ans, puis un cancer de l'ovaire à 61 ans. Elle est décédée à 63 ans. Son père a eu un mélanome.\n\nElle a deux sœurs en bonne santé.");
});
test('2. PDF: a list stays a list', null, () => {
  const list = ['Mère : cancer du sein à 45 ans, décédée', 'Père : mélanome', 'Sœur : cancer du côlon à 50 ans, en vie', '- un oncle maternel, bien portant, 70 ans', '- une tante'];
  same(joinLines([page(list)]), list.join('\n'));
  const names = ['Cancer du sein chez la mère à 45 ans', 'Mélanome chez le père', 'Cancer du côlon chez la sœur à 50 an', 'Polypes chez le frère'];
  same(joinLines([page(names)]), names.join('\n'));
  const table = ['Lien | Maladie | Âge au diagnostic en années', 'Mère | cancer du sein | 45'];
  same(joinLines([page(table)]), table.join('\n'));
  const dash = ['Un frère né en 1950 et deux filles nées en 1975 et en 1978', '– cancer du sein à 40 ans pour la seconde – et un fils.'];
  same(joinLines([page(dash)]), dash.join(' '));
});
test('3. PDF: a word cut at the end of a line, a hyphen that belongs to the word', null, () => {
  same(joinLines([page(['Dans la famille on retrouve un cas de can-', 'cer du sein chez la mère, et chez la grand-', 'mère maternelle ; le frère, prénommé Jean-', 'Marc, a une demi-', 'sœur.'])]),
    'Dans la famille on retrouve un cas de cancer du sein chez la mère, et chez la grand-mère maternelle ; le frère, prénommé Jean-Marc, a une demi-sœur.');
});
test('4. PDF: two columns, a sentence that goes on in the next one', null, () => {
  const left = page(['Sa mère a eu un cancer du sein à 45', "ans et un cancer de l'ovaire. Son", 'père va bien. Son frère a eu un']);
  const right = page(['cancer du côlon à 50 ans. Sa sœur', 'est en bonne santé.'], 320);
  same(joinLines([left.concat(right)]), "Sa mère a eu un cancer du sein à 45 ans et un cancer de l'ovaire. Son père va bien. Son frère a eu un cancer du côlon à 50 ans. Sa sœur est en bonne santé.");
});
test('5. PDF: the letterhead once, neither the page numbers nor the address at the foot; a number of the letter kept', null, () => {
  const one = (body, n) => page([['CHU de Testville', 50, 800], ...body, ['12 rue des Essais - Page ' + n + '/2', 50, 30]], 50);
  const a = one([['Elle a été vue pour un antécédent familial de cancer du sein, et sa', 50, 700], ['mère a eu un', 50, 686]], 1);
  const b = one([['cancer du sein.', 50, 700], ['45', 50, 686], ['Fin.', 50, 672]], 2);
  same(joinLines([a, b]), 'CHU de Testville\n\nElle a été vue pour un antécédent familial de cancer du sein, et sa mère a eu un cancer du sein.\n45\nFin.');
});
test('6. PDF: the pieces of a line: spaces, a raised letter, a table cell, a watermark left out', null, () => {
  const it = (str, x, y, width, more) => Object.assign({ str, width, height: 10, transform: [10, 0, 0, 10, x, y], hasEOL: false }, more);
  const lines = linesOf([it('La 2', 50, 700, 20), it('e', 70, 703, 4), it('fille', 78, 700, 20), it('', 0, 0, 0, { hasEOL: true }),
    it('Mère', 50, 680, 25), it('cancer', 200, 680, 30, { hasEOL: true }), it('BROUILLON', 100, 400, 300, { transform: [7, 7, -7, 7, 100, 400] })]);
  same(lines.map(l => l.s).join('|'), 'La 2e fille|Mère\tcancer');
  // an empty cell stays empty; a cell close to the next one is still a cell
  const row = (y, ...cells) => cells.map(([s, x, w]) => it(s, x, y, w));
  const table = linesOf([...row(700, ['Lien', 50, 20], ['Maladie', 150, 35], ['Âge', 250, 15]), ...row(686, ['Tante', 50, 25], ['45', 250, 10]), ...row(672, ['Oncle', 50, 25], ['cancer du côlon droit', 150, 90], ['60', 250, 10])]);
  same(joinLines([table]), 'Lien\tMaladie\tÂge\nTante\t\t45\nOncle\tcancer du côlon droit\t60');
});
test('7. .txt: UTF-8, UTF-16 and the encoding of Windows', null, () => {
  const want = "Sa sœur a été opérée d'un cancer du côlon à 45 ans.";
  for (const f of ['ansi.txt', 'utf16.txt']) same(decodeText(new Uint8Array(fs.readFileSync(at(f)))).replace(/^\ufeff/, '').trim(), want, f);
  same(decodeText(new Uint8Array(Buffer.from(want))), want, 'utf-8');
  expect(Object.keys(MESSAGES.fr).sort().join() === Object.keys(MESSAGES.en).sort().join(), 'the same messages in both languages');
});

const oldWord = require('../../js/old-word.js');
const doc = (name) => new Uint8Array(fs.readFileSync(at(name)));
const refused = (bytes) => { try { return 'read: ' + oldWord(bytes).slice(0, 60); } catch (e) { return e.code; } };
test('7b. .doc (Word 97 to 2003): tracked changes, hidden text, list, table with empty cells', null, () => {
  same(oldWord(doc('word-particularites.doc')).trim(), 'Sa mère a eu un cancer du sein à 45 ans.\nElle a un frère de 50 ans.Cliquez ici\n- Père : 80 ans\n- Tante paternelle : mélanome à 40 ans\nLien\tMaladie\tÂge\nSœur\tcancer du rein\t39 ans\nEncadré');
  same(oldWord(doc('tableau.doc')).trim(), "Antécédents familiaux de la patiente :\nLien\tMaladie\tÂge au diagnostic\tÂge actuel\tDécès\nMère\tcancer du sein\t45\t\t52\nPère\t\t\t80\nTante maternelle\tcancer de l'ovaire\t61\t70\nFrère\t\t\t50\nElle a deux filles.");
});
test('7c. .doc refused: a password, Word 95, a damaged file, whatever its bytes', null, () => {
  const good = doc('courrier.doc'), at0 = Buffer.from(good).indexOf(Buffer.from([0xEC, 0xA5]));
  const changed = (i, v) => { const b = good.slice(); b[at0 + i] = v; return b; };
  same(refused(changed(11, good[at0 + 11] | 1)), 'password'); same(refused(doc('protege.docx')), 'password', '.docx with a password');
  same(refused(changed(0, 0xDC)), 'doc', 'Word 95');
  for (const n of [0, 100, 600, 5000, 15000]) same(refused(good.slice(0, n)), 'damaged', 'cut at ' + n);
  let seed = 1; const random = (n) => (seed = seed * 48271 % 2147483647) % n;
  for (let k = 0; k < 300; k++) {                                     // changed at random: read or refused, never stuck nor another error
    const b = good.slice(); for (let j = 0; j < 20; j++) b[random(b.length)] = random(256);
    const r = refused(b); expect(/^read|^(password|doc|damaged)$/.test(r), 'error without a reason: ' + r);
  }
});

// ---------------------------------------------------------------- in the tool

const status = (page, sel = '#freeTextFileStatus') => page.textContent(sel);
const box = (page) => page.inputValue('#freeText');
async function loaded(page, sel = '#freeTextFileStatus') {
  await page.waitForFunction(s => { const t = document.querySelector(s).textContent; return t && !/^(Lecture de|Reading)/.test(t); }, sel, { timeout: 20000 });
  return status(page, sel);
}
async function put(page, name) { await page.setInputFiles('#freeTextFileInput', [].concat(name).map(n => typeof n === 'string' ? at(n) : n)[0]); return loaded(page); }
const family = async (page) => {
  await page.click('#freeTextAnalyse'); await page.waitForFunction(() => !document.querySelector('.freeTextHpoWait'), null, { timeout: 30000 });
  if (await page.$('#freeTextChildrenOk')) await page.check('#freeTextChildrenOk');
  await page.click('#freeTextApply'); await page.waitForTimeout(500);
  return page.evaluate(() => hot.getSourceData().map(r => [r.Sex, r.Age, r.Deceased, r.Disease1, r.Age1].map(v => v == null ? '' : v).join(' ')).sort().join('\n'));
};

test('8. the same letter in Word (.docx, .doc) and in PDF: the same text and the same family', { lang: 'fr' }, async (page, t) => {
  const got = {};
  for (const f of ['courrier.docx', 'courrier.doc', 'courrier.pdf']) {
    expect(/chargé\. Relisez le texte, puis « Analyser »/.test(await put(page, f)), f + ': ' + await status(page));
    const text = await box(page);
    expect(!/rue des Essais|Page \d/.test(text), f + ': the foot of the page is in the text');
    expect(text.includes("Elle a présenté un cancer du sein à l'âge de 52 ans, traité par chirurgie, puis par radiothérapie"), f + ': ' + text.slice(-1200));
    got[f] = { text: text.replace(/^CHU.*\n+/, '').replace(/\n+/g, '\n'), family: await family(page) };
    await page.click('#freeTextClear');
    expect(await box(page) === '' && await status(page) === '', 'Effacer: ' + await status(page));
    await page.evaluate(() => sessionStorage.clear()); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(800);   // the family of the start again
  }
  same(got['courrier.pdf'].text, got['courrier.docx'].text);
  same(got['courrier.pdf'].family, got['courrier.docx'].family, 'family');
  same(got['courrier.doc'].text, got['courrier.docx'].text, '.doc'); same(got['courrier.doc'].family, got['courrier.docx'].family, 'family, .doc');
  for (const d of ['cancer_ovaire 61', 'cancer_sein 52', 'cancer_sein 48', 'cancer_sein 45', 'cancer_prostate 75', 'cancer_colon 50']) expect(got['courrier.pdf'].family.includes(d), d + ' missing:\n' + got['courrier.pdf'].family);
  expect(t.errors.length === 0 && t.csp().length === 0 && t.outside.length === 0, 'errors, blocked or sent out: ' + [...t.errors, ...t.csp(), ...t.outside].join(' | '));
});
test('9. Word: tracked changes, hidden text, empty field, list, table, text box', { lang: 'fr' }, async (page) => {
  await put(page, 'word-particularites.docx');
  same(await box(page), 'Sa mère a eu un cancer du sein à 45 ans.\nElle a un frère de 50 ans.\n- Père : 80 ans\n- Tante paternelle : mélanome à 40 ans\nLien\tMaladie\tÂge\nSœur\tcancer du rein\t39 ans\nEncadré\nUne fille de 20 ans.');
});
test('9b. a table in Word and in PDF: every cell under its column, the empty ones too', { lang: 'fr' }, async (page) => {
  const want = "Antécédents familiaux de la patiente :\nLien\tMaladie\tÂge au diagnostic\tÂge actuel\tDécès\nMère\tcancer du sein\t45\t\t52\nPère\t\t\t80\nTante maternelle\tcancer de l'ovaire\t61\t70\nFrère\t\t\t50\nElle a deux filles.";
  for (const f of ['tableau.docx', 'tableau.doc', 'tableau.pdf']) { await put(page, f); same(await box(page), want, f); await page.click('#freeTextClear'); }
});
test('10. .txt; a second letter goes after the first, and it is said', { lang: 'fr' }, async (page) => {
  await put(page, 'ansi.txt');
  same(await box(page), "Sa sœur a été opérée d'un cancer du côlon à 45 ans.");
  expect(/même patient/.test(await put(page, 'utf16.txt')), 'status: ' + await status(page));
  same(await box(page), "Sa sœur a été opérée d'un cancer du côlon à 45 ans.\n\nSa sœur a été opérée d'un cancer du côlon à 45 ans.");
});
test('11. refused with the reason, the text already typed kept', { lang: 'fr' }, async (page, t) => {
  await page.fill('#freeText', 'Sa mère va bien.');
  const cases = [['scan.pdf', /scanné/], ['mot-de-passe.pdf', /mot de passe/], ['ancien.doc', /abîmé/], ['protege.docx', /mot de passe/],
    [{ name: 'rtf.doc', mimeType: '', buffer: Buffer.from('{\\rtf1 Bonjour}') }, /RTF/],
    [{ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from([0x89, 0x50, 0x4E, 0x47, 13, 10]) }, /format non reconnu/],
    [{ name: 'abime.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 rien') }, /abîmé/],
    [{ name: 'coupe.docx', mimeType: '', buffer: fs.readFileSync(at('courrier.docx')).subarray(0, 9000) }, /abîmé/],
    [{ name: 'vide.txt', mimeType: 'text/plain', buffer: Buffer.from(' \n') }, /aucun texte/]];
  for (const [f, why] of cases) { const s = await put(page, f); expect(why.test(s), (f.name || f) + ': ' + s); }
  same(await box(page), 'Sa mère va bien.');
  expect(t.errors.length === 0, 'page errors: ' + t.errors.join(' | '));
});
test('12. a scanned page among the others is said, its number too', { lang: 'fr' }, async (page) => {
  const s = await put(page, 'page-scannee.pdf');
  expect(/aucun texte dans la page 2 /.test(s), 'status: ' + s);
  expect(/DUPONT Marie/.test(await box(page)), 'the first page is not read');
});
test('13. a file dropped on the box is loaded; a text emptied meanwhile stays empty', { lang: 'fr' }, async (page) => {
  const drop = (name) => page.evaluate(([name, b64]) => {
    const d = new DataTransfer(); d.items.add(new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], name));
    const e = new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true });
    document.querySelector('#freeText').dispatchEvent(e); return e.defaultPrevented;
  }, [name, fs.readFileSync(at(name)).toString('base64')]);
  expect(await drop('courrier.pdf'), 'the browser would open the file');
  await loaded(page);
  expect(/DUPONT Marie/.test(await box(page)), 'not loaded');
  await page.click('#freeTextClear');
  await page.evaluate(b64 => {
    const f = new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'courrier.docx'), d = new DataTransfer(); d.items.add(f);
    document.querySelector('#freeText').dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true }));
    document.querySelector('#freeTextClear').click();
  }, fs.readFileSync(at('courrier.docx')).toString('base64'));
  await page.waitForTimeout(1500);
  same(await box(page), ''); same(await status(page), '', 'status');
});
// a drag by the browser itself (CDP): the page covers itself with a veil while a file is over it
async function drag(page, selector, file) {
  const at0 = await page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 20 }; }, selector);
  const c = await page.context().newCDPSession(page), data = { items: [], files: [file], dragOperationsMask: 1 };
  for (const type of ['dragEnter', 'dragOver', 'dragOver', 'drop']) { await c.send('Input.dispatchDragEvent', { type, ...at0, data }); await page.waitForTimeout(100); }
}
test('13b. a real drag: a letter goes to the text, wherever it is dropped; a family to the tree', { lang: 'fr' }, async (page, t) => {
  await drag(page, '#freeText', at('courrier.docx')); await loaded(page);
  expect(/DUPONT Marie/.test(await box(page)), 'on the box: ' + await status(page));
  await page.click('#freeTextClear');
  await drag(page, '#title_table', at('courrier.pdf')); await loaded(page);
  expect(/DUPONT Marie/.test(await box(page)), 'elsewhere on the page');
  await page.click('#freeTextClear');
  await page.setInputFiles('#submitLoad', at('ansi.txt')); await loaded(page);
  expect(/opérée/.test(await box(page)), 'chosen with "Charger"');
  await page.click('#freeTextClear');
  // a CanRisk file is a .txt too
  const [d] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => { document.querySelector('#demoOnco').click(); setTimeout(() => { const b = [...document.querySelectorAll('.ui-dialog-buttonset button')].find(x => x.offsetParent); if (b) b.click(); setTimeout(() => document.querySelector('#save_canrisk').click(), 900); }, 500); })]);
  const file = path.join(require('os').tmpdir(), 'canrisk-' + process.pid + '.txt'); await d.saveAs(file);
  const people = await page.evaluate(() => hot.countRows());
  await page.evaluate(() => document.querySelector('#nuclear').click()); await page.waitForTimeout(800);
  await drag(page, '#freeText', file); await page.waitForTimeout(1200); fs.unlinkSync(file);
  same(await box(page), '', 'a family file is not a letter'); expect(await page.evaluate(() => hot.countRows()) > 5 && people > 5, 'family not loaded');
  // the HPO window; then the drawing mode, where the free text is in a window
  await page.evaluate(() => GeneTreePhenotypeUI.openForRow(1)); await page.click('[data-gtp-action="tab"][data-val="freetext"]');
  await drag(page, '#gtpFreeTextarea', at('courrier.docx')); await loaded(page, '#gtpFileStatus');
  expect(/DUPONT Marie/.test(await page.inputValue('#gtpFreeTextarea')) && await box(page) === '', 'the HPO window');
  await page.evaluate(() => { GeneTreePhenotypeUI.close(); gtView.set({ draw: true }); }); await page.waitForTimeout(500);
  await drag(page, '#pedigree', at('courrier.docx')); await loaded(page);
  expect(await page.isVisible('#freeText') && /DUPONT Marie/.test(await box(page)), 'drawing mode');
  expect(t.alerts.length === 0 && t.errors.length === 0, 'alerts or errors: ' + [...t.alerts, ...t.errors].join(' | '));
});
test('14. the HPO window: the text in the box, the signs read; not in the window of another person', { lang: 'fr' }, async (page, t) => {
  const file = { name: 'signes.txt', mimeType: 'text/plain', buffer: Buffer.from('Enfant avec une scoliose et une microcéphalie, sans épilepsie.') };
  await page.evaluate(() => GeneTreePhenotypeUI.openForRow(0));
  await page.click('[data-gtp-action="tab"][data-val="freetext"]');
  await page.setInputFiles('#gtpFileInput', file);
  expect(/vérifiez chaque signe/.test(await loaded(page, '#gtpFileStatus')), 'status');
  await page.waitForFunction(() => /Scoliose/i.test(document.querySelector('#gtpFreeTextResults').textContent), null, { timeout: 20000 });
  // the window closed and opened for the father while a letter is being read
  const other = await page.evaluate(async b64 => {
    const d = new DataTransfer(); d.items.add(new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'courrier.docx'));
    document.querySelector('#gtpFreeTextarea').dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true }));
    GeneTreePhenotypeUI.close(); GeneTreePhenotypeUI.openForRow(1);
    document.querySelector('[data-gtp-action="tab"][data-val="freetext"]').click();
    await new Promise(r => setTimeout(r, 1500));
    return document.querySelector('#gtpFreeTextarea').value;
  }, fs.readFileSync(at('courrier.docx')).toString('base64'));
  same(other, '', "the father's text");
  expect(t.csp().length === 0, 'blocked: ' + t.csp().join(' | '));
});
test('15. phenotype.html: a PDF read under its own Content-Security-Policy', { lang: 'fr' }, async (page, t) => {
  await page.goto(url.replace('tool.html', 'phenotype.html')); await page.waitForSelector('#gtpFileInput', { state: 'attached' });
  await page.setInputFiles('#gtpFileInput', at('courrier.pdf'));
  await loaded(page, '#gtpFileStatus');
  expect(/DUPONT Marie/.test(await page.inputValue('#gtpFreeTextarea')), 'text');
  expect(t.csp().length === 0 && t.errors.length === 0, 'blocked or errors: ' + [...t.csp(), ...t.errors].join(' | '));
});
test('16. English', { lang: 'eng' }, async (page) => {
  expect((await page.textContent('#freeTextFile')).trim() === 'Load a letter', 'button');
  expect(/loaded\. Read the text through, then "Analyse"/.test(await put(page, 'ansi.txt')), 'status: ' + await status(page));
  expect(/scanned document/.test(await put(page, 'scan.pdf')), 'status: ' + await status(page));
});

(async () => {
  let failed = 0, b = null;
  if (url) b = await require('./harness').chromium.launch();
  for (const { name, opts, fn } of tests) {
    if (opts && !url) continue;
    if (/^13b\./.test(name) && (process.env.BROWSER || 'chromium') !== 'chromium') { console.log('SKIP ' + name + ' (a drag needs Chromium)'); continue; }
    let t = null;
    try {
      if (opts) {
        const origin = new URL(url).origin, outside = [], blocked = [], orig = b.newContext.bind(b);
        b.newContext = async (o) => {       // any request to another site, and anything the policy blocks, is recorded
          const c = await orig(o);
          await c.route('**/*', r => { const u = r.request().url(); if (/^(blob|data):/.test(u) || u.startsWith(origin)) return r.continue(); outside.push(u); return r.abort(); });
          await c.exposeFunction('__blocked', s => blocked.push(s));
          await c.addInitScript(() => document.addEventListener('securitypolicyviolation', e => window.__blocked(e.violatedDirective + ' ' + e.blockedURI)));
          return c;
        };
        try { t = await require('./harness').openTool(b, url, opts.lang); } finally { b.newContext = orig; }
        Object.assign(t, { outside, csp: () => blocked });
      }
      await fn(t && t.page, t);
      console.log('PASS ' + name);
    } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); }
    if (t) await t.ctx.close();
  }
  if (b) await b.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
