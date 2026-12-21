// js/history.js (Undo, Redo, the view of the drawing) without a browser, and with a url the toolbar in the tool
// (js/toolbar.js): node history.js [<tool url>]
const assert = require('assert');
const path = require('path');

function fakeStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k),
    clear: () => m.clear(), get length() { return m.size; }, key: i => [...m.keys()][i], _m: m };
}
function fresh(store) {
  globalThis.sessionStorage = store;
  const file = path.join(__dirname, '../../js/history.js');
  delete require.cache[require.resolve(file)];
  return require(file);
}
const fam = n => [{ name: 'p' + n, sex: 'F', proband: true }];
const names = d => d && d[0].name;
let passed = 0;
const unit = (name, fn) => { fn(); passed++; console.log('PASS ' + name); };

unit('empty: no state, nothing to undo or redo', () => {
  const H = fresh(fakeStorage()), o = { btn_target: 'b' };
  assert.strictEqual(H.current(o), null); assert.strictEqual(H.size(o), 0); assert.strictEqual(H.index(o), 0);
  assert.strictEqual(H.undo(o), null); assert.strictEqual(H.redo(o), null);
});
unit('undo and redo walk the states, stop at both ends; each call gives a copy', () => {
  const H = fresh(fakeStorage()), o = { btn_target: 'b' };
  [1, 2, 3].forEach(n => { o.dataset = fam(n); H.add(o); });
  assert.deepStrictEqual([H.size(o), H.index(o), names(H.current(o))], [3, 3, 'p3']);
  assert.strictEqual(names(H.undo(o)), 'p2'); assert.strictEqual(names(H.undo(o)), 'p1'); assert.strictEqual(names(H.undo(o)), 'p1');
  assert.strictEqual(H.index(o), 1);
  assert.strictEqual(names(H.redo(o)), 'p2'); assert.strictEqual(names(H.redo(o)), 'p3'); assert.strictEqual(names(H.redo(o)), 'p3');
  const a = H.current(o); a[0].name = 'changed'; assert.strictEqual(names(H.current(o)), 'p3');
});
unit('an edit after Undo drops the states Redo would have given', () => {
  const H = fresh(fakeStorage()), o = { btn_target: 'b' };
  [1, 2, 3].forEach(n => { o.dataset = fam(n); H.add(o); });
  H.undo(o); H.undo(o); o.dataset = fam(9); H.add(o);
  assert.deepStrictEqual([H.size(o), H.index(o), names(H.current(o))], [2, 2, 'p9']);
  assert.strictEqual(names(H.redo(o)), 'p9'); assert.strictEqual(names(H.undo(o)), 'p1');
});
unit('at most LIMIT states, the oldest dropped; the index stays on the newest', () => {
  const H = fresh(fakeStorage()), o = { btn_target: 'b' };
  for (let n = 1; n <= H.LIMIT + 5; n++) { o.dataset = fam(n); H.add(o); }
  assert.deepStrictEqual([H.size(o), H.index(o), names(H.current(o))], [H.LIMIT, H.LIMIT, 'p' + (H.LIMIT + 5)]);
  for (let i = 0; i < 100; i++) H.undo(o);
  assert.strictEqual(names(H.current(o)), 'p6');
});
unit('kept in sessionStorage: a reload finds the family, its history and the view; one history per toolbar', () => {
  const store = fakeStorage();
  let H = fresh(store); const o = { btn_target: 'b' }, other = { btn_target: 'c' };
  [1, 2].forEach(n => { o.dataset = fam(n); H.add(o); });
  H.undo(o); other.dataset = fam(7); H.add(other); H.saveView(o, 12.5, -40, 1.5);
  H = fresh(store);
  assert.deepStrictEqual([H.size(o), H.index(o), names(H.current(o)), names(H.current(other))], [2, 1, 'p1', 'p7']);
  assert.deepStrictEqual(H.view(o), [12.5, -40, 1.5]); assert.deepStrictEqual(H.view(other), [null, null]);
  H.saveView(o, 0, 0, 1); assert.deepStrictEqual(H.view(o), [0, 0, 1]);
});
unit('clear: the history, the view and the rest of the tab storage forgotten; a damaged record ignored', () => {
  const store = fakeStorage();
  let H = fresh(store); const o = { btn_target: 'b', dataset: fam(1) };
  H.add(o); H.saveView(o, 1, 2); store.setItem('hotData', '[]');
  H.clear(o);
  assert.deepStrictEqual([H.size(o), H.current(o), H.view(o)[0], store.length], [0, null, null, 0]);
  store.setItem('GT_HISTORY_b', '{not json'); H = fresh(store);
  assert.strictEqual(H.size(o), 0); o.dataset = fam(2); H.add(o); assert.strictEqual(names(H.current(o)), 'p2');
});
unit('no sessionStorage (refused): the history works in memory', () => {
  const H = fresh({ getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, clear() { throw new Error('denied'); } });
  const o = { btn_target: 'b' };
  [1, 2].forEach(n => { o.dataset = fam(n); H.add(o); });
  assert.strictEqual(names(H.undo(o)), 'p1'); H.clear(o); assert.strictEqual(H.size(o), 0);
});
console.log(passed + '/7 without a browser');

const [url] = process.argv.slice(2);
if (!url) process.exit(0);
const { chromium, openTool } = require('./harness');
(async () => {
  const b = await chromium.launch();
  const { ctx, page, errors } = await openTool(b, url, 'fr');
  let failed = 0;
  const test = async (name, fn) => {
    try { await fn(); assert.ok(!errors.length, 'page errors: ' + errors.join(' | ')); console.log('PASS ' + name); }
    catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e.message).slice(0, 600)); }
  };
  const state = () => page.evaluate(() => ({ undo: !$('#pedigree_history .fa-undo').hasClass('disabled'),
    redo: !$('#pedigree_history .fa-repeat').hasClass('disabled'), n: opts.dataset.length, size: gtHistory.size(opts), at: gtHistory.index(opts) }));
  const click = async (icon) => { await page.evaluate(i => $('#pedigree_history .' + i).click(), icon); await page.waitForTimeout(500); };
  await test('toolbar: Undo and Redo greyed out as they should, a new person undone and redone, then dropped by a new edit', async () => {
    const s0 = await state();
    assert.strictEqual(await page.evaluate(() => $('#pedigree_history .gt-history-btn > i.fa').map(function () { return this.className.split(' ').filter(c => c.indexOf('fa-') === 0 && c !== 'fa-lg')[0]; }).get().join(' ')),
      'fa-undo fa-repeat fa-refresh fa-arrows fa-arrows-alt fa-th');
    // side by side, on one line (a list item each, before: one under the other)
    const tops = await page.evaluate(() => $('#pedigree_history .gt-history-btn > i.fa:visible').map(function () { return Math.round(this.getBoundingClientRect().top); }).get());
    assert.ok(tops.length >= 5 && tops.every(t => Math.abs(t - tops[0]) <= 2), 'not on one line: ' + tops);
    await page.evaluate(() => { const ds = ptree.copy_dataset(gtHistory.current(opts)); family.addSibling(ds, ds.find(p => p.proband).name, 'M'); opts.dataset = ds; ptree.rebuild(opts); });
    await page.waitForTimeout(400);
    const s1 = await state();
    assert.deepStrictEqual([s1.n, s1.undo, s1.redo, s1.at], [s0.n + 1, true, false, s0.at + 1]);
    await click('fa-undo');
    const s2 = await state();
    assert.deepStrictEqual([s2.n, s2.redo, s2.at], [s0.n, true, s0.at]);
    await click('fa-repeat');
    assert.strictEqual((await state()).n, s0.n + 1);
    await click('fa-undo');
    await page.evaluate(() => { const ds = ptree.copy_dataset(gtHistory.current(opts)); family.addSibling(ds, ds.find(p => p.proband).name, 'F'); opts.dataset = ds; ptree.rebuild(opts); });
    await page.waitForTimeout(400);
    const s3 = await state();
    assert.deepStrictEqual([s3.redo, s3.size, s3.at], [false, s0.at + 1, s0.at + 1]);
  });
  await test('toolbar: New family asks first; Annuler keeps the family, Continuer gives the index case and the parents, history empty but for it', async () => {
    await page.evaluate(() => { const ds = ptree.copy_dataset(gtHistory.current(opts)); family.addSibling(ds, ds.find(p => p.proband).name, 'M'); opts.dataset = ds; ptree.rebuild(opts); });
    const n = (await state()).n;
    await click('fa-refresh');
    await page.evaluate(() => $('.ui-dialog:visible .ui-dialog-buttonset button').last().click()); await page.waitForTimeout(400);
    assert.strictEqual((await state()).n, n);
    await click('fa-refresh');
    await page.evaluate(() => $('.ui-dialog:visible .ui-dialog-buttonset button').first().click()); await page.waitForTimeout(800);
    const s = await state();
    assert.deepStrictEqual([s.n, s.size, s.undo, s.redo], [3, 1, false, false]);
  });
  await test('the family and its history found again after a reload of the page', async () => {
    await page.evaluate(() => { const ds = ptree.copy_dataset(gtHistory.current(opts)); family.addSibling(ds, ds.find(p => p.proband).name, 'M'); opts.dataset = ds; ptree.rebuild(opts); });
    await page.waitForTimeout(400);
    const before = await state();
    await page.evaluate(() => { window.onbeforeunload = null; sessionStorage.setItem('__keep', '1'); });
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
    const after = await state();
    assert.deepStrictEqual([after.n, after.undo], [before.n, true]);
    await click('fa-undo');
    assert.strictEqual((await state()).n, before.n - 1);
  });
  await ctx.close(); await b.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
