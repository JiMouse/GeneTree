// Folder storage (js/folder-storage.js) and Content-Security-Policy of the tool page.
// The folder picker of Chrome cannot be driven by a test: showDirectoryPicker() is replaced by
// the browser's private folder (navigator.storage.getDirectory()), a real folder handle that
// reads, writes and is remembered like a chosen folder.
// usage: node folder_csp.js <tool url>
const fs = require('fs'), os = require('os'), path = require('path');
const { chromium, openTool } = require('./harness');
const [url] = process.argv.slice(2);
const tests = [];
const test = (name, opts, fn) => tests.push({ name, opts, fn });
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const FAMILY = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'courrier-oncogenetique.json'), 'utf8'));

// collects CSP violations and makes the picker return the private folder
async function prepare(ctx, { picker = true } = {}) {
  await ctx.addInitScript((picker) => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
    if (picker) window.showDirectoryPicker = async () => navigator.storage.getDirectory();
    else delete window.showDirectoryPicker;
  }, picker);
}
async function openToolWith(browser, lang, opts) {
  const orig = browser.newContext.bind(browser);
  browser.newContext = async (o) => { const c = await orig(o); await prepare(c, opts); return c; };
  try { return await openTool(browser, url, lang); } finally { browser.newContext = orig; }
}
const menu = async (page) => { await page.click('#folderMenu'); await page.waitForTimeout(300); };
const listed = (page) => page.$$eval('#folderList .folder-name', els => els.map(e => e.textContent));
const csp = (page) => page.evaluate(() => window.__csp);

test('1. the tool loads with the CSP and nothing is blocked', { lang: 'fr' }, async (page, t) => {
  const policy = await page.$eval('meta[http-equiv="Content-Security-Policy"]', m => m.content);
  expect(/connect-src 'self'/.test(policy) && /script-src 'self'/.test(policy), 'policy: ' + policy);
  expect(!(await page.$('script:not([src])')), 'an inline <script> is left in the page');
  await page.evaluate(() => $('#extended1').click()); await page.waitForTimeout(500);
  expect(await page.evaluate(() => $('#pedigree svg .node').length) > 3, 'pedigree not drawn');
  await page.evaluate(() => $('#loadStory').click()); await page.waitForTimeout(300);
  expect((await page.evaluate(() => $('#story').text())).length > 20, 'no story text');
  expect((await csp(page)).length === 0, 'blocked: ' + (await csp(page)).join(' | '));
  expect(t.errors.length === 0, 'page errors: ' + t.errors.join(' | '));
});

test('2. the CSP blocks a request to another site', { lang: 'fr' }, async (page) => {
  const r = await page.evaluate(() => fetch('https://example.org/collect', { method: 'POST', body: 'x' }).then(() => 'sent', e => 'blocked'));
  expect(r === 'blocked', 'fetch: ' + r);
  await page.waitForTimeout(200);
  expect((await csp(page)).some(v => /connect-src/.test(v) && /example\.org/.test(v)), 'no violation: ' + (await csp(page)).join(' | '));
});

test('3. folder: choose, save, list, reopen a saved tree', { lang: 'fr' }, async (page, t) => {
  await page.evaluate(async () => { const d = await navigator.storage.getDirectory(); for await (const [n] of d.entries()) await d.removeEntry(n); });
  await page.setInputFiles('#submitLoad', path.join(__dirname, 'fixtures', 'courrier-oncogenetique.json')); await page.waitForTimeout(800);
  await menu(page);
  expect(/Aucun dossier/.test(await page.textContent('#folderStatus')), 'status: ' + await page.textContent('#folderStatus'));
  await page.click('#folderChoose'); await page.waitForTimeout(500);
  expect(await page.isVisible('#folderSave'), 'no save button after choosing');
  await page.click('#folderSave'); await page.waitForTimeout(500);
  const names = await listed(page);
  expect(names.length === 1 && /^GeneTree_data_.+_2026-11-11\.json$/.test(names[0]), 'listed: ' + names);
  expect(/VOHMANN|Veronique|_2026/.test(names[0]), 'file name: ' + names[0]);
  // the file holds the table
  const saved = await page.evaluate(async n => JSON.parse(await (await (await (await navigator.storage.getDirectory()).getFileHandle(n)).getFile()).text()), names[0]);
  expect(saved.length === FAMILY.length, 'saved rows: ' + saved.length);
  // same name again: asks before replacing
  await page.click('#folderSave'); await page.waitForTimeout(500);
  expect(t.alerts.some(a => /existe déjà/.test(a)), 'no overwrite question: ' + t.alerts.join(' | '));
  expect((await listed(page)).length === 1, 'duplicate file');
  // empty family, then reopen from the list
  await page.evaluate(() => { $('#nuclear').click(); }); await page.waitForTimeout(400);
  expect(await page.evaluate(() => hot.getSourceData().length) !== FAMILY.length, 'family not changed');
  await menu(page);
  await page.click('#folderList .folder-file'); await page.waitForTimeout(800);
  const rows = await page.evaluate(() => hot.getSourceData());
  expect(rows.length === FAMILY.length && rows[0].IndivID === FAMILY[0].IndivID, 'reopened rows: ' + rows.length);
  expect(!(await page.isVisible('#folderPanel')), 'menu still open after opening a tree');
  expect((await csp(page)).length === 0 && t.errors.length === 0, 'errors: ' + (await csp(page)).concat(t.errors).join(' | '));
});

test('4. folder: remembered on the next visit; filter', { lang: 'fr' }, async (page) => {
  // On GitHub (CI set), Chromium closes this page when it is reloaded with the folder kept by the browser (a folder
  // of the browser's private storage stands in for one chosen on the computer): checked on the machines of the tests only.
  if (process.env.CI) { console.log('SKIP 4. on GitHub: the page reloaded with the browser\'s private folder is closed by Chromium there'); return; }
  // choose the folder, put two trees in it, then reload the page
  await menu(page); await page.click('#folderChoose'); await page.waitForTimeout(400);
  await page.evaluate(async () => {
    const d = await navigator.storage.getDirectory();
    for (const n of ['GeneTree_data_MARTIN_Paul_2026-10-01.json', 'GeneTree_data_DURAND_Lea_2026-11-02.json']) {
      const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write(JSON.stringify(myData)); await w.close();
    }
  });
  await page.evaluate(() => { window.onbeforeunload = null; sessionStorage.setItem('__keep', '1'); });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
  await menu(page);
  const status = await page.textContent('#folderStatus');
  expect(/^Dossier : /.test(status) && !/autoriser/.test(status), 'status: ' + status);
  expect((await listed(page)).length === 2, 'listed: ' + await listed(page));
  await page.fill('#folderFilter', 'martin'); await page.waitForTimeout(200);
  const f = await listed(page);
  expect(f.length === 1 && /MARTIN/.test(f[0]), 'filtered: ' + f);
  await page.evaluate(async () => { const d = await navigator.storage.getDirectory(); for await (const [n] of d.entries()) await d.removeEntry(n); });
});

test('5. English texts follow the language switch', { lang: 'eng' }, async (page) => {
  await menu(page);
  expect(await page.textContent('#folderMenuText') === 'Folder', 'menu: ' + await page.textContent('#folderMenuText'));
  expect(await page.textContent('#folderChoose') === 'Choose a folder', 'button: ' + await page.textContent('#folderChoose'));
  await page.keyboard.press('Escape'); await page.click('body', { position: { x: 5, y: 600 } });
  await page.evaluate(() => $('#LangSetterFr').click()); await page.waitForTimeout(1000);
  expect(await page.textContent('#folderChoose') === 'Choisir un dossier', 'after switch: ' + await page.textContent('#folderChoose'));
});

test('6. without the folder API (Firefox, Safari): read-only folder', { lang: 'fr', picker: false }, async (page, t) => {
  await menu(page);
  expect(await page.textContent('#folderChoose') === 'Ouvrir un dossier (lecture seule)', 'button: ' + await page.textContent('#folderChoose'));
  expect(/Chrome et Edge/.test(await page.textContent('#folderNote')), 'note: ' + await page.textContent('#folderNote'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gt-')), sub = path.join(dir, 'Arbres');
  fs.mkdirSync(path.join(sub, 'archives'), { recursive: true });
  fs.writeFileSync(path.join(sub, 'GeneTree_data_VOHMANN_2026-11-11.json'), JSON.stringify(FAMILY));
  fs.writeFileSync(path.join(sub, 'notes.docx'), 'x');
  fs.writeFileSync(path.join(sub, 'archives', 'old.json'), '[]');
  await page.setInputFiles('#folderInput', sub); await page.waitForTimeout(500);
  const names = await listed(page);
  expect(names.length === 1 && names[0] === 'GeneTree_data_VOHMANN_2026-11-11.json', 'listed: ' + names);
  expect(/Arbres \(lecture seule\)/.test(await page.textContent('#folderStatus')), 'status: ' + await page.textContent('#folderStatus'));
  expect(!(await page.isVisible('#folderSave')), 'save shown without write access');
  await page.click('#folderList .folder-file'); await page.waitForTimeout(800);
  expect(await page.evaluate(() => hot.getSourceData().length) === FAMILY.length, 'not reopened');
  expect((await csp(page)).length === 0 && t.errors.length === 0, 'errors: ' + (await csp(page)).concat(t.errors).join(' | '));
});

// Chrome does not fetch ahead the files after a Content-Security-Policy <meta>: each script and
// stylesheet of the page must be preloaded before it, or the page loads one file after the other.
// The libraries must not point to source maps either (fetched by the developer tools, blocked by connect-src).
test('7. every script and stylesheet is preloaded before the CSP; no source map', { lang: 'fr' }, async () => {
  const root = path.join(__dirname, '..', '..');
  for (const page of ['index.html', 'phenotype.html', 'tool.html']) {
    const html = fs.readFileSync(path.join(root, page), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    const cut = html.indexOf('http-equiv="Content-Security-Policy"');
    expect(cut > 0, page + ': no CSP');
    const before = html.slice(0, cut), after = html.slice(cut);
    const preloaded = new Set([...before.matchAll(/<link rel="preload" href="([^"]+)"/g)].map(m => m[1]));
    const used = [...after.matchAll(/<script[^>]*\ssrc="([^"]+)"/g), ...after.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"|<link[^>]*href="([^"]+)"[^>]*rel="stylesheet"/g)]
      .map(m => m[1] || m[2]).filter(Boolean);
    const missing = used.filter(u => !preloaded.has(u));
    expect(missing.length === 0, page + ': not preloaded before the CSP: ' + missing.join(', '));
    for (const u of preloaded) expect(fs.existsSync(path.join(root, u.replace(/^\/GeneTree\//, '').split('?')[0])), page + ': preloaded file missing: ' + u);
  }
  const maps = [];
  const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p); else if (/\.(js|css)$/.test(f.name) && /sourceMappingURL=/.test(fs.readFileSync(p, 'utf8').slice(-300))) maps.push(path.relative(root, p)); } };
  ['package', 'js', 'css', 'lang'].forEach(d => walk(path.join(root, d)));
  expect(maps.length === 0, 'source map comments left: ' + maps.join(', '));
});

// jQuery must not run the ready handlers before the last deferred script ("hot is not defined" on a slow connection).
test('8. a script that arrives late does not break the page', { lang: 'fr' }, async (page, t) => {
  for (const late of ['data-grid.js', 'grid-init.js', 'indexWidgets.js', 'patterns.js']) {
    const slow = async (route) => { await new Promise(r => setTimeout(r, 1000)); await route.continue(); };
    await page.route('**/js/' + late, slow);
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(300);
    await page.unroute('**/js/' + late, slow);
    expect(t.errors.length === 0, late + ' late: ' + t.errors.join(' | '));
    expect(await page.evaluate(() => hot.countRows() >= 3 && $('#pedigree svg .node').length >= 3), late + ' late: table or pedigree missing');
  }
});

(async () => {
  const b = await chromium.launch(); let failed = 0;
  for (const { name, opts, fn } of tests) {
    const t = await openToolWith(b, opts.lang, opts);
    try { await fn(t.page, t); console.log('PASS ' + name); }
    catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); }
    await t.ctx.close();
  }
  await b.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
