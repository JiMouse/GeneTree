// Any disease added from the person editor of the drawing in one step (js/nodes.js, "Pathologies"), also in the
// drawing mode: the field with its suggestions, an optional age at diagnosis, the legend, the table and the text.
//   node tests/tool-page/disease_entry.js http://localhost:8000/GeneTree/tool.html
const assert = require('assert');
const { chromium, openTool } = require('./harness');

const url = process.argv[2] || 'http://localhost:8000/GeneTree/tool.html';
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 4).join('\n     ')); }
}

const drawingMode = async (page) => {
  await page.click('#viewMenu');
  await page.check('#viewDrawMode');
  await page.keyboard.press('Escape'); await page.mouse.click(5, 300);
  await page.waitForTimeout(300);
};
// a click on a person: his/her floating menu and editor, docked on the right
const open = async (page, name) => {
  const b = await page.evaluate(n => {
    const g = [...document.querySelectorAll('#pedigrees .diagram > g')].find(g => g.__data__ && g.__data__.data && g.__data__.data.display_name === n);
    g.scrollIntoView({ block: 'center' });
    const r = g.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + 12 };
  }, name);
  await page.mouse.click(b.x, b.y);
  await page.waitForTimeout(400);
  await page.locator('#id_dx_new').waitFor({ state: 'visible' });
};
const add = async (page, text, age) => {
  await page.fill('#id_dx_new', text);
  if (age !== undefined) await page.fill('#id_dx_new_age', age);
  await page.press('#id_dx_new', 'Enter');
  await page.waitForTimeout(400);
};
const person = (page, name) => page.evaluate(n => gtHistory.current(opts).find(p => p.display_name === n), name);
const row = (page, name) => page.evaluate(n => { tableTreeSync.toTable(); return hot.getSourceData().find(r => r.Name === n); }, name);
const steps = (page) => page.evaluate(() => gtHistory.index(opts));
const legend = (page) => page.evaluate(() => opts.diseases.map(d => d.type + ' ' + d.colour));

(async () => {
  const browser = await chromium.launch();

  await test('1. drawing mode: a free disease with an age, one without, a cancer of the list by its name; one Undo step each; the legend, the table and the text', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await drawingMode(page);
    await open(page, 'Père');
    assert.ok(await page.isVisible('#pedigree_side .nm-editor #id_dx_new'), 'the field in the docked editor');
    const s0 = await steps(page);
    await add(page, "Maladie d'Alzheimer", '78');
    await add(page, 'insuffisance rénale');
    await add(page, 'Cancer du côlon', '61');
    const p = await person(page, 'Père');
    assert.deepStrictEqual([p["maladie d'Alzheimer_diagnosis_age"], p['insuffisance rénale_diagnosis_age'], p.cancer_colon_diagnosis_age], ['78', '', '61'], JSON.stringify(p));
    assert.strictEqual(await steps(page), s0 + 3, 'one Undo step each');
    const l = await legend(page);
    assert.ok(l.includes("maladie d'Alzheimer #e6194b") && l.includes('insuffisance rénale #3cb44b'), 'in the legend, each its colour: ' + l.slice(-3));
    assert.strictEqual(l.filter(x => x.startsWith('cancer_colon ')).length, 1, 'the cancer of the list not added twice');
    // the person's diseases first in the editor, the field emptied and ready for the next one
    const shown = await page.evaluate(() => $('#node_properties .nm-disease.nm-filled span').map(function () { return $(this).text(); }).get());
    assert.deepStrictEqual(shown.sort(), ['Cancer du côlon', 'Insuffisance rénale', "Maladie d'Alzheimer"]);
    assert.strictEqual(await page.inputValue('#id_dx_new'), '');
    assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'id_dx_new');
    // the table (hidden) and the clinical history
    const r = await row(page, 'Père');
    assert.deepStrictEqual([r.Disease1, r.Age1, r.Disease2, r.Age2, r.Disease3, r.Age3].join('|'),
      "maladie d'Alzheimer|78|insuffisance rénale||cancer_colon|61");
    await page.waitForTimeout(600);
    assert.match(await page.textContent('#story'), /Alzheimer/);
    // one Undo: the last disease only
    await page.evaluate(() => $('#pedigree_history .fa-undo, #pedigree_history [class*="undo"]').first().click());
    await page.waitForTimeout(400);
    const u = await person(page, 'Père');
    assert.ok(!('cancer_colon_diagnosis_age' in u) && "maladie d'Alzheimer_diagnosis_age" in u, JSON.stringify(u));
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('2. the same disease again: an age given to a disease without one, a second age kept as the table writes it; nothing changed, no Undo step', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await open(page, 'Mère');
    await add(page, 'mélanome');
    await add(page, 'Mélanome', '56');
    assert.strictEqual((await person(page, 'Mère'))['mélanome_diagnosis_age'], '56');
    await add(page, 'melanome', '62');
    assert.strictEqual((await person(page, 'Mère'))['mélanome_diagnosis_age'], '56, 62');
    const s = await steps(page);
    await add(page, 'mélanome');
    assert.strictEqual(await steps(page), s, 'no step when nothing changes');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('3. a wrong age refused with its reason, the disease not added; the field empty adds nothing', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await open(page, 'Index');
    const s = await steps(page);
    await add(page, 'épilepsie', '250');
    assert.ok(await page.isVisible('#id_dx_new_warn'));
    assert.match(await page.textContent('#id_dx_new_warn'), /0 à 110/);
    await page.fill('#id_dx_new', ''); await page.fill('#id_dx_new_age', '');
    await page.click('#id_dx_add'); await page.waitForTimeout(300);
    assert.strictEqual(await steps(page), s);
    assert.ok(!Object.keys(await person(page, 'Index')).some(k => /_diagnosis_age$/.test(k)));
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('4. a NeuroDev diagnosis typed: its key and GenoTree colour, ticked in its tab of "Ajouter des informations"; the remove button takes a disease off in one step', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await open(page, 'Index');
    await add(page, 'épilepsie', '3');
    const p = await person(page, 'Index');
    assert.strictEqual(p['Épilepsie_diagnosis_age'], '3', JSON.stringify(p));
    assert.ok((await legend(page)).includes('Épilepsie #059669'));
    const nd = await page.evaluate(() => { tableTreeSync.toTable(); return gtNeurodev.keyPairs().epilepsy.some(k => hot.getSourceData()[0].Disease1 === k); });
    assert.ok(nd, 'the row has the key the NeuroDev tab looks for');
    const s = await steps(page);
    await page.click('#node_properties .nm-dx-del[data-type="Épilepsie"]');
    await page.waitForTimeout(400);
    assert.ok(!('Épilepsie_diagnosis_age' in (await person(page, 'Index'))));
    assert.strictEqual(await steps(page), s + 1);
    assert.strictEqual(await page.locator('#node_properties .nm-disease.nm-filled').count(), 0);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('5. the suggestions: cancers of the list, diseases of the family, then HPO and Orphanet terms once the catalogue is loaded', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await open(page, 'Père');
    await add(page, 'surdité');
    await page.evaluate(() => NodeMenu.close && NodeMenu.close());
    await open(page, 'Mère');
    await page.fill('#id_dx_new', 'sur');
    await page.waitForTimeout(200);
    let options = await page.evaluate(() => [...document.querySelectorAll('#id_dx_list option')].map(o => o.value + (o.label && o.label !== o.value ? ' [' + o.label + ']' : '')));
    assert.ok(options.includes('Surdité'), 'a disease of the family: ' + options.slice(0, 5));
    await page.fill('#id_dx_new', 'sein');
    options = await page.evaluate(() => [...document.querySelectorAll('#id_dx_list option')].map(o => o.value));
    assert.deepStrictEqual(options.slice(0, 2), ['Cancer du sein', 'Cancer du sein controlatéral']);
    // the catalogue, loaded by the first letters typed
    await page.fill('#id_dx_new', 'épilep');
    await page.waitForFunction(() => window.GeneTreePhenotype && GeneTreePhenotype.isLoaded(), null, { timeout: 30000 });
    await page.waitForTimeout(300);
    options = await page.evaluate(() => [...document.querySelectorAll('#id_dx_list option')].map(o => o.value + ' [' + o.label + ']'));
    assert.ok(options.some(o => / \[HPO\]$/.test(o)) && options.some(o => / \[Orphanet\]$/.test(o)), options.slice(0, 8).join('; '));
    // a term of the catalogue chosen: written as a disease, first letter in lower case
    const hpo = options.find(o => / \[HPO\]$/.test(o)).replace(/ \[HPO\]$/, '');
    await add(page, hpo);
    const key = hpo.charAt(0).toLowerCase() + hpo.slice(1);
    assert.ok((key + '_diagnosis_age') in (await person(page, 'Mère')) || (hpo + '_diagnosis_age') in (await person(page, 'Mère')), hpo);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('6. the floating menu: "Ajouter une pathologie" puts the cursor in the field; in English', async () => {
    const { ctx, page, errors } = await openTool(browser, url, 'eng');
    await open(page, 'Father');
    await page.click('.nm-menu .nm-dx');
    await page.waitForTimeout(200);
    assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'id_dx_new');
    assert.match(await page.textContent('#node_properties'), /Diseases \(age at diagnosis\)/);
    await add(page, 'Breast cancer', '44');
    assert.strictEqual((await person(page, 'Father')).breast_cancer_diagnosis_age, '44', 'the key of the English page');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
