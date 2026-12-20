// Moving people on the drawing (js/pedigree.js, add_move): Position "dx,dy" in symbol sizes, kept in the table and
// the file, read by GenoTree as its offsets; "Réorganiser" puts everyone back.
//   node move.js http://localhost:8000/GeneTree/tool.html
const { chromium, openTool } = require('./harness');
const url = process.argv[2] || 'http://localhost:8000/GeneTree/tool.html';
const expect = (c, m) => { if (!c) throw new Error(m); };
const tests = [];
const test = (name, lang, fn) => tests.push({ name, lang, fn });

const template = async (page, id) => { await page.evaluate(i => $('#' + i).click(), id); await page.waitForTimeout(400); await page.evaluate(() => tableTreeSync.toTree()); await page.waitForTimeout(600); };
// a person of the drawing: the screen point of his/her symbol, and his/her place in the drawing
const node = (page, name) => page.evaluate(n => {
  const g = $('#pedigree .diagram > g').filter(function () { const x = this.__data__; return x && x.data && !x.data.hidden && (n === 'proband' ? x.data.proband : x.data.name === n); }).get(0);
  if (!g) return null;
  g.scrollIntoView({ block: 'center' });
  const r = g.querySelector('path').getBoundingClientRect(), d = g.__data__;
  return { sx: r.left + r.width / 2, sy: r.top + r.height / 2, x: d.x, y: d.y, name: d.data.name };
}, name);
const drag = async (page, name, dx, dy, mod) => {
  const p = await node(page, name);
  if (mod) await page.keyboard.down(mod);
  await page.mouse.move(p.sx, p.sy); await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(p.sx + dx * i / 8, p.sy + dy * i / 8);
  await page.mouse.up();
  if (mod) await page.keyboard.up(mod);
  await page.waitForTimeout(700);
};
const row = (page, id) => page.evaluate(i => hot.getSourceData().find(r => String(r.IndivID) === String(i)), id);
const scale = (page) => page.evaluate(() => { const m = document.querySelector('#pedigree .diagram').getCTM(); return { k: m.a, S: opts.symbol_size }; });
const childLink = (page, name) => page.evaluate(n => { const p = [...document.querySelectorAll('#pedigree .diagram > path.link')].find(e => e.__data__ && e.__data__.target && e.__data__.target.data.name === n); return p ? p.getAttribute('d') : null; }, name);
const rearrange = (page) => page.evaluate(() => $('#pedigree_history .fa-th').is(':visible'));

test('1. the index case dragged: moved with its line, Position in the table (symbol sizes), one Undo step; Redo', 'fr', async (page) => {
  await template(page, 'extended1');
  expect(!(await rearrange(page)), '"Réorganiser" shown with nobody moved');
  const before = await node(page, '1'), { k, S } = await scale(page);
  await drag(page, '1', 90, 30);
  const after = await node(page, '1'), r = await row(page, '1');
  const [dx, dy] = String(r.Position).split(',').map(Number);
  expect(Math.abs(after.x - before.x - 90 / k) < 2 && Math.abs(after.y - before.y - 30 / k) < 2, JSON.stringify([before, after, k]));
  expect(Math.abs(dx - 90 / k / S) < 0.02 && Math.abs(dy - 30 / k / S) < 0.02, 'Position ' + r.Position);
  expect(new RegExp('H' + after.x.toFixed(0)).test((await childLink(page, '1')).replace(/(\d+)\.\d+/g, '$1')) || (await childLink(page, '1')).includes(String(Math.round(after.x))), 'the line goes to the new place: ' + await childLink(page, '1'));
  expect(await rearrange(page), '"Réorganiser" not shown');
  expect(!(await page.evaluate(() => $('#node_menu:visible').length)), 'a drag opened the menu');
  await page.evaluate(() => $('#pedigree_history .fa-undo').click()); await page.waitForTimeout(700);
  expect(!(await row(page, '1')).Position && Math.abs((await node(page, '1')).x - before.x) < 1, 'undo: ' + JSON.stringify(await row(page, '1')));
  await page.evaluate(() => $('#pedigree_history .fa-repeat').click()); await page.waitForTimeout(700);
  expect((await row(page, '1')).Position === r.Position, 'redo');
});

test('2. a click without moving: the floating menu, nothing moved', 'fr', async (page) => {
  await template(page, 'extended1');
  const p = await node(page, '1');
  await page.mouse.click(p.sx, p.sy); await page.waitForTimeout(400);
  expect(await page.evaluate(() => $('#node_menu:visible').length) === 1, 'no menu');
  expect(!(await row(page, '1')).Position, 'moved by a click');
});

test('3. a partner dragged: the couple line and the line to the children follow, between the partners', 'fr', async (page) => {
  await template(page, 'extended1');
  const fa = (await row(page, '1')).FathID;
  const mo = (await row(page, '1')).MothID;
  await drag(page, fa, -80, 0);
  const f = await node(page, fa), m = await node(page, mo);
  const couple = await page.evaluate(([a, b]) => { const p = [...document.querySelectorAll('#pedigree .diagram > path.partner')].find(e => { const d = e.__data__; return d && d.father && d.father.data.name === a && d.mother.data.name === b; }); return p && p.getAttribute('d'); }, [fa, mo]);
  const xs = couple.match(/-?\d+(?:\.\d+)?/g).map(Number).filter((v, i) => i % 2 === 0);
  expect(Math.abs(Math.min(...xs) - f.x) < 1 && Math.abs(Math.max(...xs) - m.x) < 1, 'couple line ' + couple + ' ' + JSON.stringify([f, m]));
  const link = await childLink(page, '1'), drop = Number(link.match(/^M(-?[\d.]+)/)[1]);
  expect(drop > f.x && drop < m.x, 'the line to the children leaves between the partners: ' + link);
});

test('4. two people selected with Ctrl+click move together', 'fr', async (page) => {
  await template(page, 'extended1');
  const fa = (await row(page, '1')).FathID, mo = (await row(page, '1')).MothID;
  for (const n of [fa, mo]) { const p = await node(page, n); await page.keyboard.down('Control'); await page.mouse.click(p.sx, p.sy); await page.keyboard.up('Control'); await page.waitForTimeout(200); }
  expect(await page.evaluate(() => $('.indi_rect').filter(function () { return +$(this).css('opacity') > 0.4; }).length) === 2, 'the selection not shown');
  await drag(page, fa, 0, -40);
  const a = (await row(page, fa)).Position, b = (await row(page, mo)).Position;
  expect(a && a === b && !(await row(page, '1')).Position, JSON.stringify([a, b]));
});

test('5. "Réorganiser": everybody back in place, one Undo step', 'fr', async (page) => {
  await template(page, 'extended1');
  const before = await node(page, '1');
  await drag(page, '1', 60, 0);
  await page.evaluate(() => $('#pedigree_history .fa-th').click()); await page.waitForTimeout(700);
  expect(!(await row(page, '1')).Position && Math.abs((await node(page, '1')).x - before.x) < 1 && !(await rearrange(page)), 'not put back');
  await page.evaluate(() => $('#pedigree_history .fa-undo').click()); await page.waitForTimeout(700);
  expect(!!(await row(page, '1')).Position, 'undo of Réorganiser');
});

test('6. a file with Position (as saved): drawn moved, on the screen and in Format A4, written back', 'fr', async (page) => {
  await template(page, 'extended1');
  const rows = await page.evaluate(() => JSON.parse(JSON.stringify(hot.getSourceData())));
  const base = await node(page, '1');
  rows.find(r => String(r.IndivID) === '1').Position = '2,0.5';
  await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, rows); await page.waitForTimeout(800);
  const { S } = await scale(page), moved = await node(page, '1');
  expect(Math.abs(moved.x - base.x - 2 * S) < 1 && Math.abs(moved.y - base.y - 0.5 * S) < 1, JSON.stringify([base, moved, S]));
  expect((await page.evaluate(() => FormatToTable(JSON.parse(JSON.stringify(gtHistory.current(opts)))).find(r => String(r.IndivID) === '1').Position)) === '2,0.5', 'not written back');
  // Format A4: the same move, in symbol sizes of the page (with and without it, the same family)
  await page.evaluate(() => { if (!opts.a4) $('#a4_toggle').click(); });
  await page.waitForFunction(() => !window.a4Busy && opts.a4, null, { timeout: 30000 }); await page.waitForTimeout(300);
  const at = () => page.evaluate(() => { const g = [...document.querySelectorAll('#pedigree .diagram > g')].map(e => e.__data__).filter(d => d && d.data && !d.data.hidden); const i = g.find(d => d.data.name === '1'); return { x: i.x, y: i.y, S: opts.symbol_size }; });
  const withMove = await at();
  rows.find(r => String(r.IndivID) === '1').Position = '';
  await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, rows); await page.waitForTimeout(800);
  await page.waitForFunction(() => !window.a4Busy, null, { timeout: 30000 }); await page.waitForTimeout(300);
  const without = await at();
  expect(Math.abs(withMove.x - without.x - 2 * without.S) < 1.5 && Math.abs(withMove.y - without.y - 0.5 * without.S) < 1.5, 'Format A4: ' + JSON.stringify([withMove, without]));
});

test('7. a drag on the background still moves the whole drawing (no Position)', 'fr', async (page) => {
  await template(page, 'extended1');
  // an empty point of the drawing: left of the family, at the height of the index case
  const p = await node(page, '1');
  const box = await page.evaluate(([x, y]) => { const r = document.querySelector('#pedigree svg').getBoundingClientRect(); return { x: r.left + 20, y }; }, [p.sx, p.sy]);
  const t0 = await page.evaluate(() => document.querySelector('#pedigree .diagram').getAttribute('transform'));
  await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move(box.x + 60, box.y + 20, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(300);
  const t1 = await page.evaluate(() => document.querySelector('#pedigree .diagram').getAttribute('transform'));
  expect(t0 !== t1 && !(await page.evaluate(() => hot.getSourceData().some(r => r.Position))), JSON.stringify([t0, t1]));
});

test('8. English: the title of "Rearrange"', 'eng', async (page) => {
  expect(/^Rearrange/.test(await page.evaluate(() => $('#pedigree_history .fa-th').attr('title'))), 'title');
});

(async () => {
  const b = await chromium.launch();
  let failed = 0;
  for (const t of tests) {
    const { ctx, page, errors } = await openTool(b, url, t.lang);
    try { await t.fn(page); expect(!errors.length, 'page errors: ' + errors.join(' | ')); console.log('PASS ' + t.name); }
    catch (e) { failed++; console.log('FAIL ' + t.name + '\n     ' + String(e.message).slice(0, 700)); }
    await ctx.close();
  }
  await b.close();
  console.log(`${tests.length - failed}/${tests.length} passed`);
  process.exit(failed ? 1 : 0);
})();
