// Tests of the table's spreadsheet features on the tool page.
// usage: node grid_features.js http://localhost:8000/GeneTree/tool.html
const { chromium, openTool } = require('./harness');
const g = require('./grid_driver');
const drv = require('./drive_new');
const url = process.argv[2];
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const data = (page) => page.evaluate(() => hot.getSourceData());
const active = (page) => page.evaluate(() => hot.getSelectedLast());

test('typing, Enter, Tab, arrows, Escape', async (page) => {
  await g.click(page, 0, 0); await page.keyboard.type('Anne'); await page.keyboard.press('Enter');
  expect((await data(page))[0].Name === 'Anne', 'typing + Enter did not save');
  expect(JSON.stringify(await active(page)) === '[1,0,1,0]', 'Enter did not move down: ' + JSON.stringify(await active(page)));
  await page.keyboard.press('Tab'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowLeft');
  expect(JSON.stringify(await active(page)) === '[2,0,2,0]', 'Tab/arrows: ' + JSON.stringify(await active(page)));
  await page.keyboard.type('xyz'); await page.keyboard.press('Escape');
  expect((await data(page))[2].Name === 'Mère', 'Escape did not cancel the edit');
  await page.keyboard.press('F2'); await page.keyboard.press('End'); await page.keyboard.type(' B'); await page.keyboard.press('Enter');
  expect((await data(page))[2].Name === 'Mère B', 'F2 edit: ' + (await data(page))[2].Name);
});

test('one Ctrl+Z undoes an age and the year of birth it filled in; Ctrl+Y redoes both', async (page) => {
  await g.type(page, 1, 6, '60');
  let p = (await data(page))[1]; expect(p.Age === 60 && p.Yob === 1966, 'sync: ' + JSON.stringify([p.Age, p.Yob]));
  await page.keyboard.press('Control+Z');
  p = (await data(page))[1]; expect(p.Age === '' && p.Yob === '', 'after undo: ' + JSON.stringify([p.Age, p.Yob]));
  await page.keyboard.press('Control+Y');
  p = (await data(page))[1]; expect(p.Age === 60 && p.Yob === 1966, 'after redo: ' + JSON.stringify([p.Age, p.Yob]));
});

const birth = async (page, row) => { const p = (await data(page))[row]; return JSON.stringify([p.Yob, p.dbirth || '', p.Age]); };
const shown = (page, row) => page.evaluate(r => hot.getCell(r, 7).textContent, row);
test('Ddn: a full date gives the year and the age; a year alone replaces it; one Ctrl+Z', async (page) => {
  await g.type(page, 1, 7, '07/12/1950');                                 // birthday still to come on 11/11/2026
  expect(await birth(page, 1) === '[1950,"07/12/1950",75]' && await shown(page, 1) === '07/12/1950', 'date: ' + await birth(page, 1) + ' ' + await shown(page, 1));
  await page.waitForTimeout(800);
  const drawn = await page.evaluate(() => $('#pedigree').text());
  expect(drawn.includes('07/12/1950'), 'not on the drawing: ' + drawn.slice(0, 200));
  await g.type(page, 1, 6, '75');                                         // the age it already gives: date kept
  expect(await birth(page, 1) === '[1950,"07/12/1950",75]', 'same age: ' + await birth(page, 1));
  await g.type(page, 1, 6, '70');                                         // another age: a year only
  expect(await birth(page, 1) === '[1956,"",70]', 'other age: ' + await birth(page, 1));
  await page.keyboard.press('Control+Z');
  expect(await birth(page, 1) === '[1950,"07/12/1950",75]', 'undo: ' + await birth(page, 1));
  await g.type(page, 1, 7, '1950');
  expect(await birth(page, 1) === '[1950,"",76]' && await shown(page, 1) === '1950', 'year alone: ' + await birth(page, 1));
  await g.type(page, 2, 6, '60');                                         // the link age <-> year still works after that
  expect(await birth(page, 2) === '[1966,"",60]', 'age alone: ' + await birth(page, 2));
  await g.type(page, 2, 7, '1960');
  expect(await birth(page, 2) === '[1960,"",66]', 'year: ' + await birth(page, 2));
  await g.type(page, 2, 7, '7.7.1961'); await g.click(page, 2, 7); await page.keyboard.press('Delete');
  expect(JSON.parse(await birth(page, 2)).slice(0, 2).every(v => !v) && await shown(page, 2) === '', 'Delete: ' + await birth(page, 2));
});

test('Ddn: pasted dates, copy, age at death kept, a date that does not exist is marked', async (page) => {
  await g.paste(page, 0, 7, '1978-07-07\r\n07071948\r\n1950\r\n');
  expect([await birth(page, 0), await birth(page, 1)].join() === '[1978,"07/07/1978",48],[1948,"07/07/1948",78]' && (await data(page))[2].Yob === 1950, 'paste: ' + JSON.stringify(await data(page)));
  await g.click(page, 0, 7); await g.click(page, 1, 7, { modifiers: ['Shift'] }); await page.keyboard.press('Control+C');
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip === '07/07/1978\n07/07/1948', 'copy: ' + JSON.stringify(clip));
  await page.evaluate(() => { hot.setDataAtRowProp(1, 'Deceased', '1'); hot.setDataAtRowProp(1, 'Age', 60); });
  await g.type(page, 1, 7, '08/08/1948');
  expect((await data(page))[1].Age === 60 && (await data(page))[1].dbirth === '08/08/1948', 'age at death: ' + await birth(page, 1));
  await g.type(page, 2, 7, '31/02/1978');
  const td = await page.evaluate(() => { const c = hot.getCell(2, 7); return [c.textContent, c.classList.contains('gt-dx-over-age'), c.title]; });
  expect(td[0] === '31/02/1978' && td[1] && /07\/07\/1978/.test(td[2]) && !(await data(page))[2].dbirth, 'bad date: ' + JSON.stringify(td));
});

test('Ddn: the person editor of the drawing keeps the date, the year and the age together', async (page) => {
  await g.type(page, 0, 7, '07/07/1978'); await page.waitForTimeout(300);
  const fields = () => page.evaluate(() => [$('#id_dbirth').val(), $('#id_yob').val(), $('#id_age').val()].join());
  const set = (id, v) => page.evaluate(([id, v]) => { $('#' + id).val(v).trigger('input').trigger('change'); }, [id, v]);
  await page.locator('#pedigree .diagram > g', { hasText: 'Consultant(e)' }).first().locator('path, rect, circle').first().click({ force: true });
  await page.waitForTimeout(400);
  expect(await fields() === '07/07/1978,1978,48', 'opened: ' + await fields());
  await set('id_dbirth', '08/12/1980'); await page.waitForTimeout(300);
  expect(await birth(page, 0) === '["1980","08/12/1980","45"]', 'date: ' + await birth(page, 0));
  await set('id_yob', '1970'); await page.waitForTimeout(300);
  expect(await birth(page, 0) === '["1970","","56"]' && await shown(page, 0) === '1970', 'year: ' + await birth(page, 0));
});

test('"Nouvelle famille" is in the bar at the top, its menu works there', async (page) => {
  const at = await page.evaluate(() => ({ bar: !!$('#dropdownFam').closest('.gt-topbar').length, table: $('#gtToolbar #dropdownFam').length }));
  expect(at.bar && !at.table, JSON.stringify(at));
  await page.click('#dropdownFam > button'); await page.waitForTimeout(200);
  const box = await page.locator('.gt-fam-menu').boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= 1400, 'menu: ' + JSON.stringify(box));
  await page.fill('#brother', '2'); await page.click('#submitCustomFam'); await page.waitForTimeout(500);
  expect((await data(page)).filter(r => /^Fr/.test(r.Name)).length === 2 && !(await page.locator('.gt-fam-menu').isVisible()), JSON.stringify((await data(page)).map(r => r.Name)));
});

test('copy a block to Excel (Ctrl+C), with a multi-line cell', async (page) => {
  await page.evaluate(() => hot.setDataAtRowProp(1, 'comment', 'ligne 1\nligne 2'));
  await g.click(page, 0, 0); await g.click(page, 1, 4, { modifiers: ['Shift'] }); await page.keyboard.press('Control+C');
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip === 'Consultant(e)\t1\t2\t3\tF\nPère\t2\t0\t0\tM', 'clipboard: ' + JSON.stringify(clip));
  await g.click(page, 1, 15); await page.keyboard.press('Control+C');
  expect(await page.evaluate(() => navigator.clipboard.readText()) === '"ligne 1\nligne 2"', 'multi-line cell not quoted');
});

test('paste from Excel (CRLF, trailing new line, quoted cell)', async (page) => {
  await g.paste(page, 1, 0, 'Jean\t20\r\n"Marie\r\nClaire"\t21\r\n');
  const d = await data(page);
  expect(d[1].Name === 'Jean' && d[1].IndivID === '20' && d[2].Name === 'Marie\nClaire' && d[2].IndivID === '21' && d.length === 3, JSON.stringify(d.map(r => [r.Name, r.IndivID])));
});

test('delete a row with its button, then undo', async (page) => {
  await page.evaluate(() => $('#extended1').click()); await page.waitForTimeout(400);
  await g.click(page, 0, 0); await g.closeCancerList(page);
  await page.evaluate(() => { $('#brother').val(1); $('#submitAddBranch').click(); }); await page.waitForTimeout(500);
  const before = (await data(page)).map(r => r.IndivID).join(',');   // row 1 is the new brother (no children)
  await drv.removeRow(page, 1);
  expect((await data(page)).length === 7, 'row not removed');
  await g.click(page, 0, 0); await g.closeCancerList(page); await page.keyboard.press('Control+Z');
  expect((await data(page)).map(r => r.IndivID).join(',') === before, 'undo did not restore the row: ' + (await data(page)).map(r => r.IndivID).join(','));
});

test('drag a row; the index (first row) cannot be displaced', async (page, alerts) => {
  await page.evaluate(() => $('#extended1').click()); await page.waitForTimeout(400);
  await drv.moveRow(page, 2, 5);
  expect(JSON.stringify((await data(page)).map(r => r.IndivID)) === '["1","2","4","5","3","6","7"]', 'order: ' + JSON.stringify((await data(page)).map(r => r.IndivID)));
  await drv.moveRow(page, 3, 0);
  expect(JSON.stringify((await data(page)).map(r => r.IndivID)) === '["1","2","4","5","3","6","7"]' && alerts.length === 1, 'moving above the index was not refused');
});

test('tick box with the mouse and with Space', async (page) => {
  await g.check(page, 1, 5); expect((await data(page))[1].Deceased === '1', 'click');
  const b = await g.cellBox(page, 2, 5);                // click the cell beside the box, then Space
  await page.mouse.click(b.x - 15, b.y); await page.waitForTimeout(150);
  await page.keyboard.press('Space'); expect((await data(page))[2].Deceased === '1', 'Space');
  await page.keyboard.press('Space'); expect((await data(page))[2].Deceased === '0', 'Space again');
});

test('a single click opens the Sexe / Option list; click, arrows + Enter, or typing choose a value', async (page) => {
  const listShown = () => page.evaluate(() => { const l = document.querySelector('.dg-dropdown'); return l && l.style.display !== 'none' ? [...l.children].map(o => o.textContent) : null; });
  await g.click(page, 1, 8); await page.waitForTimeout(150);
  expect(JSON.stringify(await listShown()) === JSON.stringify(['FCS', 'IMG', 'MFIU', 'GEU', 'Grossesse', 'JumMZ', 'JumDZ', 'Jum?', 'Adopté', 'SansEnfant', 'Infertilité']), 'Option list: ' + JSON.stringify(await listShown()));
  await page.locator('.dg-dropdown .dg-option', { hasText: 'Adopté' }).click(); await page.waitForTimeout(150);
  expect((await data(page))[1].Option === 'Adopté' && !(await listShown()), 'click on a value: ' + (await data(page))[1].Option);
  await g.click(page, 2, 4);                                     // Sexe of the mother: F
  expect(JSON.stringify(await listShown()) === '["M","F","U"]', 'Sexe list: ' + JSON.stringify(await listShown()));
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
  expect((await data(page))[2].Sex === 'U', 'ArrowDown + Enter: ' + (await data(page))[2].Sex);
  await g.click(page, 2, 4); await page.keyboard.type('f'); await page.keyboard.press('Enter');
  expect((await data(page))[2].Sex === 'F', 'typing: ' + (await data(page))[2].Sex);
  await g.click(page, 1, 4); await page.keyboard.press('Escape');
  expect((await data(page))[1].Sex === 'M' && !(await listShown()), 'Escape');
});

test('"Grossesse" on someone who has children: clear message above the drawing (no dialog), previous drawing kept', async (page, alerts) => {
  await page.evaluate(() => tableTreeSync.toTree()); await page.waitForTimeout(500);
  const before = await page.evaluate(() => document.querySelectorAll('#pedigree svg .node').length);
  await page.evaluate(() => { hot.setDataAtRowProp(1, 'Option', 'Grossesse'); tableTreeSync.toTree(); }); await page.waitForTimeout(500);
  const after = await page.evaluate(() => document.querySelectorAll('#pedigree svg .node').length);
  const shown = await page.evaluate(() => $('#syncProblem').is(':visible') ? $('#syncProblem').text().replace(/\s+/g, ' ').trim() : '');
  expect(alerts.length === 0 && /Père est marqué\(e\) « Grossesse »/.test(shown), 'message: ' + JSON.stringify([shown, alerts]));
  expect(before > 0 && after === before, `drawing: ${before} people before, ${after} after`);
});

test('year of diagnosis without year of birth: cell turns red', async (page) => {
  await g.type(page, 2, 10, '2000');
  const cls = await page.evaluate(() => hot.getCell(2, 10).className);
  expect(/\bred\b/.test(cls), 'class: ' + cls);
});

test('age at diagnosis above the age: cell and person editor warn, the value is kept', async (page) => {
  // father (row 1): 50 years old, a cancer at 62 (and "40, 75" for the same disease twice)
  await page.evaluate(() => { hot.setDataAtRowProp(1, 'Age', 50); hot.setDataAtRowProp(1, 'Disease1', 'cancer_prostate'); });
  await g.type(page, 1, 10, '62');
  const cell = () => page.evaluate(() => [hot.getCell(1, 10).className, hot.getCell(1, 10).title]);
  let c = await cell();
  expect(/gt-dx-over-age/.test(c[0]) && /dépasse l'âge/.test(c[1]), 'cell: ' + c);
  expect((await data(page))[1].Age1 == 62, 'value not kept');
  // the age raised: the warning goes
  await page.evaluate(() => hot.setDataAtRowProp(1, 'Age', 70)); c = await cell();
  expect(!/gt-dx-over-age/.test(c[0]) && !c[1], 'warning kept with age 70: ' + c);
  await page.evaluate(() => hot.setDataAtRowProp(1, 'Age1', '40, 75')); c = await cell();
  expect(/gt-dx-over-age/.test(c[0]), '"40, 75" at 70 not flagged: ' + c);
  // no warning for an age at diagnosis equal to the age, an unknown age or a year
  await page.evaluate(() => hot.setDataAtRowProp(1, 'Age1', '70')); c = await cell();
  expect(!/gt-dx-over-age/.test(c[0]), 'age at diagnosis = age flagged');
  expect(await page.evaluate(() => [diagnosisAboveAge('', 50), diagnosisAboveAge('AU', 50), diagnosisAboveAge(60, ''), diagnosisAboveAge('2000', 50)].every(a => !a.length)), 'unknown values flagged');
  // person editor
  await page.evaluate(() => { hot.setDataAtRowProp(1, 'Age1', '62'); hot.setDataAtRowProp(1, 'Age', 50); tableTreeSync.toTree(); }); await page.waitForTimeout(500);
  const sym = await page.evaluate(() => {
    const g = $('#pedigree .diagram > g').filter(function () { const x = this.__data__; return x && x.data && String(x.data.name) === '2'; }).get(0);
    g.scrollIntoView({ block: 'center' }); const p = g.querySelector('path').getBoundingClientRect();
    return { x: p.left + p.width / 2, y: p.top + p.height / 2 };
  });
  await page.mouse.dblclick(sym.x, sym.y);
  await page.locator('#node_properties').waitFor({ state: 'visible' });
  const warn = () => page.evaluate(() => [$('#id_dx_warn').is(':visible'), $('#id_dx_warn').text(), $('#node_properties .nm-dx-over-age').length]);
  let w = await warn();
  expect(w[0] && /dépasse l'âge/.test(w[1]) && /62/.test(w[1]) && w[2] === 1, 'editor: ' + JSON.stringify(w));
  await page.evaluate(() => { $('#id_age').val('65').trigger('input'); }); w = await warn();
  expect(!w[0] && w[2] === 0, 'editor warning kept at 65: ' + JSON.stringify(w));
});

(async () => {
  const b = await chromium.launch(); let failed = 0;
  for (const t of tests) {
    const { ctx, page, errors, alerts } = await openTool(b, url, 'fr');
    const ext = []; page.on('request', r => { if (!/^(http:\/\/localhost|data:|blob:)/.test(r.url())) ext.push(r.url()); });
    try {
      await t.fn(page, alerts);
      expect(!errors.length, 'page errors: ' + errors.join(' | '));
      expect(!ext.length, 'external requests: ' + ext.join(' '));
      expect(await page.evaluate(() => typeof Handsontable) === 'undefined', 'Handsontable is loaded');
      console.log('PASS ' + t.name);
    } catch (e) { failed++; console.log('FAIL ' + t.name + '\n     ' + e.message.split('\n')[0]); }
    await ctx.close();
  }
  console.log(`${tests.length - failed}/${tests.length} passed`); await b.close(); process.exit(failed ? 1 : 0);
})();
