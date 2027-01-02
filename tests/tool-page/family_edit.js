// Editing a family on its list of people (js/family.js): add parents, a partner, siblings, children, twins;
// delete as the table does. Without a url: the functions alone; with it, also the floating menu of the tool.
//   node family_edit.js [http://localhost:8000/GeneTree/tool.html]
const path = require('path');
const F = require(path.join(__dirname, '../../js/family.js'));
const url = process.argv[2];
const expect = (c, m) => { if (!c) throw new Error(m); };
const units = [];
const unit = (name, fn) => units.push({ name, fn });

// grandparents, parents, the index case; a paternal uncle with his wife (married in) and two cousins.
// As the drawing reads it: the wife "noparents", given the parents of her husband (not hers)
const family = () => [
  { name: 'gp', sex: 'M', top_level: true }, { name: 'gm', sex: 'F', top_level: true },
  { name: 'pa', sex: 'M', father: 'gp', mother: 'gm' },
  { name: 'ma', sex: 'F', noparents: true, father: 'gp', mother: 'gm' },
  { name: 'on', sex: 'M', father: 'gp', mother: 'gm' },
  { name: 'ta', sex: 'F', noparents: true, father: 'gp', mother: 'gm' },
  { name: 'c1', sex: 'F', father: 'on', mother: 'ta' }, { name: 'c2', sex: 'M', father: 'on', mother: 'ta' },
  { name: 'ix', sex: 'F', father: 'pa', mother: 'ma', proband: true },
];
const names = ds => ds.map(p => p.name).join(',');

unit('the parents given to a partner (noparents) are not his/her parents', () => {
  const ds = family();
  expect(F.realParents(ds, F.get(ds, 'ma')) === null && F.realParents(ds, F.get(ds, 'pa')).join() === 'gp,gm', 'parents');
  expect(F.childrenOf(ds, 'gp').map(p => p.name).join() === 'pa,on', 'children of gp: ' + F.childrenOf(ds, 'gp').map(p => p.name));
  expect(F.partnersOf(ds, 'on').join() === 'ta' && F.partnersOf(ds, 'ix').length === 0, 'partners');
  expect(F.siblingsOf(ds, F.get(ds, 'pa')).map(p => p.name).join() === 'on', 'siblings');
});
unit('a son for the index case: the son, then a partner (married in, no parents), after her as in the table', () => {
  const ds = family();
  const [c] = F.addChild(ds, 'ix', 'M', 1);
  const partner = F.get(ds, c.father);
  expect(c.mother === 'ix' && partner.sex === 'M' && partner.noparents && !partner.father && !partner.mother, JSON.stringify([c, partner]));
  expect(F.idx(ds, c.name) === F.idx(ds, 'ix') + 1 && F.idx(ds, partner.name) === F.idx(ds, 'ix') + 2, names(ds));
  const [d] = F.addChild(ds, 'ix', 'F', 1);
  expect(d.father === partner.name && F.childrenOf(ds, 'ix').length === 2 && F.partnersOf(ds, 'ix').length === 1, 'the same partner');
});
unit('the Ids.: the highest number of the family + 1, as in the table (no more random letters)', () => {
  const ds = [{ name: '1', sex: 'F', father: '2', mother: '3', proband: true }, { name: '2', sex: 'M', top_level: true }, { name: '12', sex: 'F', top_level: true }];
  ds[0].mother = '12';
  const s = F.addSibling(ds, '1', 'M'), [fa, mo] = F.addParents(ds, '2'), [q, c] = F.addPartner(ds, '1');
  expect([s, fa, mo, q, c].map(p => p.name).join() === '13,15,14,16,17', [s, fa, mo, q, c].map(p => p.name).join());
  expect(ds[0].name === '1', 'the index case is no longer first: ' + names(ds));
});
unit('twins: a pair of children, or a twin for someone, with the same id; a twin alone loses it', () => {
  const ds = family();
  const kids = F.addChild(ds, 'ix', 'U', 2, 'mztwin');
  expect(kids.length === 2 && kids[0].mztwin && kids[0].mztwin === kids[1].mztwin, JSON.stringify(kids));
  const t = F.addSibling(ds, 'c1', 'F', false, 'dztwin');
  expect(t.dztwin && F.get(ds, 'c1').dztwin === t.dztwin && t.father === 'on' && F.idx(ds, t.name) === F.idx(ds, 'c1') + 1, JSON.stringify(t));
  const out = F.remove(ds, [t.name]);
  expect(!F.get(out, 'c1').dztwin, 'a twin alone');
});
unit('parents for a founder and for a partner married in (her husband\'s parents not kept)', () => {
  const ds = family();
  const [fa, mo] = F.addParents(ds, 'ma');
  const ma = F.get(ds, 'ma');
  expect(ma.father === fa.name && ma.mother === mo.name && !ma.noparents && fa.sex === 'M' && mo.sex === 'F', JSON.stringify(ma));
  expect(F.realParents(ds, ma) && !F.consanguineous(ds, 'pa', 'ma'), 'related to her husband');
  expect(F.addParents(ds, 'pa') === null, 'parents added to someone who has some');
  const [f2] = F.addParents(ds, 'gp');
  expect(F.get(ds, 'gp').father === f2.name && !F.get(ds, 'gp').top_level, 'grandfather');
});
unit('a partner: married in, of the other sex, and a son (a couple is drawn through a child)', () => {
  const ds = family(), n = ds.length;
  const [q, c] = F.addPartner(ds, 'on');
  expect(ds.length === n + 2 && q.sex === 'F' && q.noparents && !q.father && c.father === 'on' && c.mother === q.name && c.sex === 'M', JSON.stringify([q, c]));
  expect(F.partnersOf(ds, 'on').length === 2, 'two partners');
});
unit('deleting: the index case and his/her ancestors refused; a brother alone; an uncle with his wife and children', () => {
  const ds = family();
  expect(F.deletePlan(ds, 'pa').locked.join() === 'pa' && F.deletePlan(ds, 'gm').locked.join() === 'gm', 'index line');
  expect(F.deletePlan(ds, 'c1').extra.length === 0, 'a cousin alone');
  const p = F.deletePlan(ds, 'on');
  expect(p.remove.sort().join() === 'c1,c2,on,ta' && p.extra.sort().join() === 'c1,c2,ta', JSON.stringify(p));
  const q = F.deletePlan(ds, 'ta');
  expect(q.remove.sort().join() === 'c1,c2,ta', 'the wife: her children, not her husband ' + JSON.stringify(q));
  const out = F.remove(ds, p.remove);
  expect(names(out) === 'gp,gm,pa,ma,ix', names(out));
});
unit('related partners: an ancestor in common', () => {
  const ds = family();
  ds.push({ name: 'x', sex: 'M', father: 'pa', mother: 'ma' }, { name: 'y', sex: 'F', father: 'on', mother: 'ta' });
  expect(F.consanguineous(ds, 'x', 'y') && !F.consanguineous(ds, 'pa', 'ta'), 'first cousins related, in-laws not');
});

let failed = 0;
for (const u of units) {
  try { u.fn(); console.log('ok   ' + u.name); } catch (e) { failed++; console.log('FAIL ' + u.name + '\n     ' + e.message); }
}
console.log(`${units.length - failed}/${units.length} without a browser`);

if (url) (async () => {
  const { chromium, openTool } = require('./harness');
  const b = await chromium.launch();
  const tests = [];
  const test = (name, fn) => tests.push({ name, fn });
  const ds = (page) => page.evaluate(() => JSON.parse(JSON.stringify(gtHistory.current(opts))));
  const click = async (page, name) => {
    const s = await page.evaluate(n => { const g = $('#pedigree .diagram > g').filter(function () { const x = this.__data__; return x && x.data && !x.data.hidden && x.data.name === n; }).get(0); g.scrollIntoView({ block: 'center' }); const r = g.querySelector('path').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, name);
    await page.mouse.click(s.x, s.y); await page.waitForTimeout(300);
  };
  const menu = async (page, label) => { await page.locator('#node_menu .nm-btn', { hasText: label }).first().click(); await page.waitForTimeout(500); };
  const draw = async (page) => { await page.evaluate(() => $('#extended2').click()); await page.waitForTimeout(400); await page.evaluate(() => tableTreeSync.toTree()); await page.waitForTimeout(700); };
  // an uncle of the index case with his wife and a child, added from the menu, then deleted
  const uncleFamily = async (page) => {
    await draw(page);
    let d = await ds(page);
    const ix = d.find(p => p.proband), pa = d.find(p => p.name === ix.father);
    await click(page, pa.name); await menu(page, 'Frère'); await page.keyboard.press('Escape');
    d = await ds(page);
    const on = d.find(p => p.father === pa.father && p.mother === pa.mother && p.sex === 'M' && p.name !== pa.name && !p.noparents && !p.top_level);
    await click(page, on.name); await menu(page, 'Fils'); await page.keyboard.press('Escape');
    d = await ds(page);
    const child = d.find(p => p.father === on.name), wife = d.find(p => p.name === child.mother);
    return { on, child, wife, n: d.length };
  };
  test('the uncle deleted from the menu: his wife and son listed, kept on "Annuler"', async (page) => {
    const { on, child, wife, n } = await uncleFamily(page);
    await click(page, on.name); await menu(page, 'Supprimer');
    const text = await page.evaluate(() => $('.msgDialog:visible').text());
    expect(text.includes(wife.display_name) || text.includes('Id. '), 'dialog: ' + text);
    await page.locator('.ui-dialog:visible button', { hasText: 'Annuler' }).click(); await page.waitForTimeout(500);
    expect((await ds(page)).length === n, 'deleted after Annuler');
  });
  test('…and deleted with them on "Continuer", one Undo step', async (page) => {
    const { on, child, wife, n } = await uncleFamily(page);
    await click(page, on.name); await menu(page, 'Supprimer');
    await page.locator('.ui-dialog:visible button', { hasText: 'Continuer' }).click(); await page.waitForTimeout(700);
    const d = await ds(page);
    expect(d.length === n - 3 && ![on.name, child.name, wife.name].some(x => d.some(p => p.name === x)), 'left: ' + d.map(p => p.name));
    await page.evaluate(() => $('#pedigree_history .fa-undo').click()); await page.waitForTimeout(700);
    expect((await ds(page)).length === n, 'undo');
  });
  test('parents for a partner married in: added from the menu, the menu then offers them no more', async (page) => {
    await draw(page);
    const ix = (await ds(page)).find(p => p.proband);
    await click(page, ix.name); await menu(page, 'Conjoint et un enfant'); await page.keyboard.press('Escape');
    let d = await ds(page);
    const partner = d.find(p => F.partnersOf(d, ix.name).includes(p.name));
    expect(partner && !F.realParents(d, partner), 'partner: ' + JSON.stringify(partner));
    await click(page, partner.name);
    expect(await page.locator('#node_menu .nm-btn', { hasText: 'Ajouter les parents' }).count() === 1, 'no button');
    await menu(page, 'Ajouter les parents');
    d = await ds(page);
    const p2 = d.find(p => p.name === partner.name);
    expect(F.realParents(d, p2) && F.get(d, p2.father).sex === 'M' && F.get(d, p2.mother).sex === 'F', JSON.stringify(p2));
    expect(await page.locator('#node_menu .nm-btn', { hasText: 'Ajouter les parents' }).count() === 0, 'still offered');
    const drawn = await page.evaluate(n => $('#pedigree .diagram > g').filter(function () { const x = this.__data__; return x && x.data && !x.data.hidden && (x.data.name === n.f || x.data.name === n.p); }).map(function () { return this.__data__.y; }).get(), { f: p2.father, p: p2.name });
    expect(drawn.length === 2 && drawn[0] !== drawn[1], 'the parents drawn on another generation: ' + JSON.stringify(drawn));
  });
  test('people added on the drawing: the same Ids., names and order as with the buttons of the table; the Ids. kept', async (page) => {
    const table = () => page.evaluate(() => hot.getSourceData().map(r => [r.IndivID, r.Name, r.FathID, r.MothID, r.Sex, r.Option || ''].join('|')));
    const steps = [['2', 'parents', 'Ajouter les parents'], ['2', 'brother', 'Frère'], ['2', 'brother', 'Frère'], ['1', 'sister', 'Sœur'], ['1', 'daughter', 'Fille'], ['1', 'son', 'Fils'], ['1', 'son', 'Fils'], ['6', 'son', 'Fils']];
    const start = async () => { await page.evaluate(() => { $('#nuclear').click(); tableTreeSync.toTree(); }); await page.waitForTimeout(600); };
    await start();
    for (const [id, add] of steps) { await page.evaluate(([id, add]) => { hot.selectCell(hot.getSourceData().findIndex(r => String(r.IndivID) === id), 0); $('#add-' + add).click(); }, [id, add]); await page.waitForTimeout(450); }
    const wanted = await table();
    await start();
    for (const [id, , label] of steps) { await page.keyboard.press('Escape'); await click(page, id); await menu(page, label); }
    const got = await table();
    expect(JSON.stringify(got) === JSON.stringify(wanted), '\n     drawing ' + got.join(' ') + '\n     table   ' + wanted.join(' '));
    expect(got.some(r => /^7\|Oncle pat2\|/.test(r)) && got.some(r => /\|Fils2-Consultant\(e\)\|/.test(r)) && got.some(r => /\|Fils-Oncle pat\|/.test(r)), got.join(' '));
    await page.keyboard.press('Escape'); await click(page, '1'); await page.click('#node_menu .nm-fetus > .nm-btn'); await page.click('#node_menu .nm-confirm'); await page.waitForTimeout(600);
    const after = await table();
    expect(got.every(r => after.includes(r)) && after.length === got.length + 1 && after.some(r => /\|Grossesse\|.*\|U\|Grossesse$/.test(r)), 'Ids. changed: ' + after.join(' '));
  });
  for (const t of tests) {
    const { ctx, page, errors } = await openTool(b, url, 'fr');
    try { await t.fn(page); expect(!errors.length, 'page errors: ' + errors.join(' | ')); console.log('PASS ' + t.name); }
    catch (e) { failed++; console.log('FAIL ' + t.name + '\n     ' + String(e.message).slice(0, 600)); }
    await ctx.close();
  }
  await b.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})(); else process.exit(failed ? 1 : 0);
