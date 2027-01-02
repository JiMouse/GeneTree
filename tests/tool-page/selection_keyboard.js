// Several people selected (Shift+click, or Shift + drag: a box), moved or deleted together (Delete);
// the family travelled with the arrow keys; and the person's lists: gender identity, ART role, copy number.
//   node tests/tool-page/selection_keyboard.js http://localhost:8000/GeneTree/tool.html
const assert = require('assert');
const { chromium, openTool } = require('./harness');
const url = process.argv[2] || 'http://localhost:8000/GeneTree/tool.html';
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 4).join('\n     ')); }
}
// grandparents, parents, the index case, two brothers (ages 30, 20) and a sister; the index case has two children
async function draw(page) {
  const rows = await page.evaluate(() => JSON.parse(myDataExtended1Safe));
  const R = (id, name, sex, f, m, extra) => Object.assign({ FamID: '1', Name: name, IndivID: String(id), FathID: String(f), MothID: String(m), Sex: sex, Affected: '1', Deceased: '0', Age: '', Yob: '', Option: '' }, extra || {});
  rows.push(R(8, 'Frère aîné', 'M', 2, 3, { Yob: '1970' }), R(9, 'Sœur', 'F', 2, 3, { Yob: '1990' }), R(10, 'Mari', 'M', 0, 0),
            R(11, 'Fils', 'M', 10, 1, { Yob: '2010' }), R(12, 'Fille', 'F', 10, 1, { Yob: '2012' }));
  await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); gtZoom.fit(opts, 0, 1); }, rows);
  await page.waitForTimeout(400);
  await page.locator('#pedigrees').scrollIntoViewIfNeeded();
}
const pos = (page, name) => page.evaluate(n => {
  const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data && g.__data__.data.display_name === n);
  const r = g.querySelector('path').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}, name);
const editorName = (page) => page.evaluate(() => $('#node_properties').hasClass('ui-dialog-content') && $('#node_properties').dialog('isOpen') ? $('#id_display_name').val() : null);
const selectedNames = (page) => page.evaluate(() => gtNodes.current.selected().map(d => d.data.display_name).sort());

(async () => {
  const browser = await chromium.launch();

  await test('1. the arrow keys: father, mother (Shift), first child, all the children (Shift), brothers and sisters in their order', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await draw(page);
    const p = await pos(page, 'Consultant(e)');
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(300);
    await page.locator('body').focus();
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    const key = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(250); return editorName(page); };
    assert.strictEqual(await editorName(page), 'Consultant(e)');
    assert.strictEqual(await key('ArrowUp'), 'Père');
    assert.strictEqual(await key('ArrowUp'), 'Grand-Père pat');
    assert.strictEqual(await key('ArrowDown'), 'Père');
    // siblings, left to right as drawn
    const order = await page.evaluate(() => gtNodes.current.people().filter(d => ['Consultant(e)', 'Frère aîné', 'Sœur'].includes(d.data.display_name)).sort((a, b) => a.x - b.x).map(d => d.data.display_name));
    await page.evaluate(n => { const d = gtNodes.current.people().find(x => x.data.display_name === n); gtNodes.current.open(d); document.activeElement.blur(); }, order[0]);
    assert.strictEqual(await key('ArrowRight'), order[1]);
    assert.strictEqual(await key('ArrowRight'), order[2]);
    assert.strictEqual(await key('ArrowRight'), order[2], 'the last one: stays');
    assert.strictEqual(await key('ArrowLeft'), order[1]);
    await page.evaluate(() => { const d = gtNodes.current.people().find(x => x.data.display_name === 'Consultant(e)'); gtNodes.current.open(d); document.activeElement.blur(); });
    await key('ArrowUp');                                  // the father
    assert.strictEqual(await key('ArrowLeft'), await editorName(page));   // a man without brothers (founder's son): nothing
    await page.evaluate(() => { const d = gtNodes.current.people().find(x => x.data.display_name === 'Consultant(e)'); gtNodes.current.open(d); document.activeElement.blur(); });
    await page.keyboard.press('Shift+ArrowUp'); await page.waitForTimeout(250);
    assert.strictEqual(await editorName(page), 'Mère');
    await page.evaluate(() => { const d = gtNodes.current.people().find(x => x.data.display_name === 'Consultant(e)'); gtNodes.current.open(d); document.activeElement.blur(); });
    assert.strictEqual(await key('ArrowDown'), 'Fils', 'the first child from the left');
    await page.evaluate(() => { const d = gtNodes.current.people().find(x => x.data.display_name === 'Consultant(e)'); gtNodes.current.open(d); document.activeElement.blur(); });
    await page.keyboard.press('Shift+ArrowDown'); await page.waitForTimeout(250);
    assert.deepStrictEqual(await selectedNames(page), ['Fille', 'Fils']);
    // in a field of the editor, the arrows are the field's
    await page.evaluate(() => { const d = gtNodes.current.people().find(x => x.data.display_name === 'Consultant(e)'); gtNodes.current.open(d); });
    await page.focus('#id_display_name');
    await page.keyboard.press('ArrowUp'); await page.waitForTimeout(200);
    assert.strictEqual(await editorName(page), 'Consultant(e)');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('2. Shift + drag: a box selects the people in it; Shift+click adds one; moved together; Delete with a question, one Undo', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await draw(page);
    const a = await pos(page, 'Fils'), b = await pos(page, 'Fille');
    await page.keyboard.down('Shift');
    await page.mouse.move(Math.min(a.x, b.x) - 46, Math.min(a.y, b.y) - 46);
    await page.mouse.down();
    await page.mouse.move(Math.max(a.x, b.x) + 46, Math.max(a.y, b.y) + 46, { steps: 5 });
    await page.mouse.up();
    await page.keyboard.up('Shift');
    await page.waitForTimeout(200);
    assert.deepStrictEqual(await selectedNames(page), ['Fille', 'Fils']);
    const view = await page.evaluate(() => d3.zoomTransform(document.querySelector('#pedigree > svg')).toString());
    // Shift+click: one more
    const s = await pos(page, 'Sœur');
    await page.keyboard.down('Shift'); await page.mouse.click(s.x, s.y); await page.keyboard.up('Shift');
    assert.deepStrictEqual(await selectedNames(page), ['Fille', 'Fils', 'Sœur']);
    assert.strictEqual(await page.evaluate(() => d3.zoomTransform(document.querySelector('#pedigree > svg')).toString()), view, 'the drawing not moved by the box');
    // Delete: a question, then the three gone, one Undo step
    const rows = await page.evaluate(() => hot.countRows());
    page.removeAllListeners('dialog');
    const asked = [];
    page.on('dialog', d => { asked.push(d.message()); d.accept(); });
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press('Delete');
    await page.waitForTimeout(300);
    if (await page.locator('.ui-dialog:visible button:has-text("Continuer")').count()) {
      asked.push(await page.locator('.ui-dialog:visible .ui-dialog-content').last().textContent());
      await page.locator('.ui-dialog:visible button:has-text("Continuer")').last().click();
    }
    await page.waitForTimeout(400);
    assert.ok(asked.length === 1 && /Supprimer ces 3 personnes : Fils, Fille, Sœur \?\nSeront aussi supprimés : Mari\./.test(asked[0]), JSON.stringify(asked));
    assert.strictEqual(await page.evaluate(() => { tableTreeSync.toTable(); return hot.countRows(); }), rows - 4, 'and the husband, who had only them');
    await page.click('#pedigree_history .fa-undo');
    await page.waitForTimeout(400);
    assert.strictEqual(await page.evaluate(() => { tableTreeSync.toTable(); return hot.countRows(); }), rows);
    // the index case and his/her ancestors: refused
    const p = await pos(page, 'Père');
    await page.mouse.click(p.x, p.y); await page.waitForTimeout(200);
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press('Delete'); await page.waitForTimeout(300);
    assert.ok(asked.length === 2 && /ne peut pas être supprimé/.test(asked[1]), JSON.stringify(asked));
    assert.strictEqual(await page.evaluate(() => { tableTreeSync.toTable(); return hot.countRows(); }), rows);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('3. gender identity, ART role and copy number: in the editor, drawn beside the symbol, in the table', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await draw(page);
    const p = await pos(page, 'Sœur');
    await page.mouse.click(p.x, p.y); await page.waitForTimeout(300);
    assert.ok(!(await page.isVisible('#id_copy_number')), 'copy number: for a carrier');
    await page.click('#person_details .nm-section[data-part="marks"] .nm-fold');
    await page.click('label.nm-chip:has(#id_carrier)'); await page.waitForTimeout(300);
    await page.selectOption('#id_copy_number', 'hom'); await page.waitForTimeout(300);
    await page.selectOption('#id_gender_identity', 'TM'); await page.waitForTimeout(300);
    await page.selectOption('#id_donor_type', 'egg'); await page.waitForTimeout(300);
    const badges = await page.evaluate(() => ['badge-copy', 'art-letter'].map(c => [...document.querySelectorAll('#pedigree text.' + c)].map(t => t.textContent).join()));
    assert.deepStrictEqual(badges, ['Hom', 'D']);
    const assigned = () => page.evaluate(() => [...document.querySelectorAll('#pedigree text.indi_details')].map(t => t.textContent).filter(t => /^A[MF]AB$/.test(t)));
    assert.deepStrictEqual(await assigned(), ['AFAB'], 'the sex assigned at birth, under the symbol');
    const r = await page.evaluate(() => { tableTreeSync.toTable(); return hot.getSourceData().find(x => x.Name === 'Sœur'); });
    assert.deepStrictEqual([r.carrier, r.copy_number, r.gender_identity, r.donor_type], [true, 'hom', 'TM', 'egg']);
    assert.strictEqual(await page.inputValue('#id_gender_identity'), 'TM', 'the editor shown again with the values');
    await page.selectOption('#id_gender_identity', ''); await page.waitForTimeout(300);
    assert.strictEqual(await page.evaluate(() => document.querySelectorAll('#pedigree text.badge-gender').length), 0);
    assert.deepStrictEqual(await assigned(), []);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('4. the box "Fiche détaillée" in English: Save and Cancel; "Age at first birth"', async () => {
    const { ctx, page, errors } = await openTool(browser, url, 'eng');
    await page.click('#supp_edit_info');
    const buttons = await page.$$eval('.gt-info-dialog .ui-dialog-buttonset button', bs => bs.map(b => b.textContent.trim()));
    assert.deepStrictEqual(buttons, ['Save', 'Cancel']);
    assert.match(await page.textContent('#first_birth_txt'), /Age at first birth/);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
