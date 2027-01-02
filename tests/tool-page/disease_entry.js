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
    await open(page, 'Consultant(e)');
    const s = await steps(page);
    await add(page, 'épilepsie', '250');
    assert.ok(await page.isVisible('#id_dx_new_warn'));
    assert.match(await page.textContent('#id_dx_new_warn'), /0 à 110/);
    await page.fill('#id_dx_new', ''); await page.fill('#id_dx_new_age', '');
    await page.click('#id_dx_add'); await page.waitForTimeout(300);
    assert.strictEqual(await steps(page), s);
    assert.ok(!Object.keys(await person(page, 'Consultant(e)')).some(k => /_diagnosis_age$/.test(k)));
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('4. a NeuroDev diagnosis typed: its key and GenoTree colour, ticked in its tab of "Fiche détaillée"; the remove button takes a disease off in one step', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await open(page, 'Consultant(e)');
    await add(page, 'épilepsie', '3');
    const p = await person(page, 'Consultant(e)');
    assert.strictEqual(p['Épilepsie_diagnosis_age'], '3', JSON.stringify(p));
    assert.ok((await legend(page)).includes('Épilepsie #059669'));
    const nd = await page.evaluate(() => { tableTreeSync.toTable(); return gtNeurodev.keyPairs().epilepsy.some(k => hot.getSourceData()[0].Disease1 === k); });
    assert.ok(nd, 'the row has the key the NeuroDev tab looks for');
    const s = await steps(page);
    await page.click('#node_properties .nm-dx-del[data-type="Épilepsie"]');
    await page.waitForTimeout(400);
    assert.ok(!('Épilepsie_diagnosis_age' in (await person(page, 'Consultant(e)'))));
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

  await test('7. a term of the catalogue added: in the record as the window "Phénotype HPO" records it (present, pinned, its age), shown by the window; taken off with the disease', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await page.evaluate(() => GeneTreePhenotypeUI.ensureCatalog());
    const t = await page.evaluate(() => GeneTreePhenotype.getTerm('HP:0000365', 'fr'));   // hearing impairment
    await open(page, 'Consultant(e)');
    await add(page, t.labelFr.toLowerCase(), '4');
    let p = await person(page, 'Consultant(e)');
    const key = Object.keys(p).find(k => /_diagnosis_age$/.test(k));
    assert.ok(key && p[key] === '4', JSON.stringify(p));
    const h = p.phenotype && p.phenotype.hpo.find(x => x.id === 'HP:0000365');
    assert.ok(h && h.status === 'present' && h.pin === true && h.age === '4', JSON.stringify(p.phenotype));
    // the table's row, and the window: the sign pinned, shown under the same name, no "(HPO)" added to the comment
    const r = await row(page, 'Consultant(e)');
    assert.strictEqual(r.Disease1, key.slice(0, -14));
    assert.ok(r.phenotype && r.phenotype.hpo.some(x => x.id === 'HP:0000365'));
    const shown = await page.evaluate(r => GeneTreePhenotype.buildPinnedConditions(r.phenotype, [], 'fr').map(c => GeneTreePhenotype.normalizeText(c.name) + ':' + c.age), r);
    assert.deepStrictEqual(shown, [await page.evaluate(k => GeneTreePhenotype.normalizeText(k), key.slice(0, -14)) + ':4']);
    // nothing the window would take for a sign of before: its pin kept once the record is read back with the row
    const back = await page.evaluate(r => GeneTreePhenotype.ensurePhenotype(r.phenotype, [{ name: r.Disease1, age: r.Age1 }]).hpo[0], r);
    assert.ok(back.pin === true && back.age === '4', JSON.stringify(back));
    assert.ok(!/\(HPO\)/.test(await page.evaluate(r => GeneTreePhenotype.commentWithHpo(r.comment, r.phenotype, 'fr'), r)));
    // the window of the person: the sign in its record, nothing to save
    await page.evaluate(() => GeneTreePhenotypeUI.openForIndivId('1'));
    await page.waitForTimeout(500);
    const win = (await page.textContent('#gtPhenotypeModal')).replace(/\s+/g, ' ');
    assert.match(win, /0 Orphanet ?1 HPO/, win.slice(0, 120));   // the window's count of the record
    await page.evaluate(() => GeneTreePhenotypeUI.close());
    await page.waitForTimeout(300);
    // an Orphanet disease: in the record's diseases, confirmed
    const o = await page.evaluate(() => GeneTreePhenotype.getTerm('ORPHA:558', 'fr'));   // Marfan syndrome
    await add(page, o.labelFr);
    p = await person(page, 'Consultant(e)');
    assert.ok(p.phenotype.diseases.some(d => d.id === 'ORPHA:558' && d.status === 'confirmed' && d.pin === true), JSON.stringify(p.phenotype));
    // a cancer of the list is not a term
    await add(page, 'cancer du sein', '40');
    p = await person(page, 'Consultant(e)');
    assert.strictEqual(p.phenotype.hpo.length + p.phenotype.diseases.length, 2);
    // taken off: out of the record too
    await page.click(`#node_properties .nm-dx-del[data-type="${key.slice(0, -14)}"]`);
    await page.waitForTimeout(400);
    p = await person(page, 'Consultant(e)');
    assert.ok(!p.phenotype.hpo.some(x => x.id === 'HP:0000365') && p.phenotype.diseases.length === 1, JSON.stringify(p.phenotype));
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('8. the legend follows Undo and Redo: a disease added by the editor leaves it once no one has it, and comes back with its colour; the cancers stay', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    const undo = () => page.evaluate(() => $('#pedigree_history .fa-undo').click()).then(() => page.waitForTimeout(400));
    const redo = () => page.evaluate(() => $('#pedigree_history .fa-repeat').click()).then(() => page.waitForTimeout(400));
    const before = await legend(page);
    await open(page, 'Père');
    await add(page, 'insuffisance rénale', '70');
    await add(page, 'cancer du poumon', '66');
    assert.ok((await legend(page)).includes('insuffisance rénale #e6194b'));
    await undo(); await undo();
    assert.deepStrictEqual(await legend(page), before, 'the legend of before');
    assert.deepStrictEqual(await page.evaluate(() => JSON.parse(sessionStorage.getItem('diseases')).map(d => d.type + ' ' + d.colour)), before, 'kept for a reload');
    await redo();
    assert.ok((await legend(page)).includes('insuffisance rénale #e6194b'), 'back with its colour');
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('#pedigree *')].some(e => e.style && e.style.fill === 'rgb(230, 25, 75)')), 'drawn in its colour');
    // a colour changed with "Modifier la légende" is the one that comes back
    await page.evaluate(() => { opts.diseases.find(d => d.type === 'insuffisance rénale').colour = '#123456'; });
    await undo();
    assert.ok(!(await legend(page)).some(x => x.startsWith('insuffisance rénale')));
    await redo();
    assert.ok((await legend(page)).includes('insuffisance rénale #123456'));
    // a table that gives the disease again (Ctrl+Z of the drawing, then typed in the table): in the legend
    await undo();
    await page.evaluate(() => { tableTreeSync.toTable(); const i = hot.getSourceData().findIndex(r => r.Name === 'Mère'); hot.setDataAtRowProp(i, 'Disease1', 'insuffisance rénale'); tableTreeSync.toTree(); });
    await page.waitForTimeout(400);
    assert.ok((await legend(page)).some(x => x.startsWith('insuffisance rénale ')));
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('9. a disease without an age: its name alone under the symbol and in the legend of the print, no ":"; with an age, "name: age", in the legend "name à age ans"', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await open(page, 'Père');
    await add(page, 'insuffisance rénale');
    await add(page, 'Cancer du côlon', '61');
    const labels = () => page.evaluate(() => [...document.querySelectorAll('#pedigree text.indi_details')].map(t => t.textContent));
    let l = await labels();
    assert.ok(l.includes('insuffisance rénale') && l.includes('ca. colon: 61'), l.join(' | '));
    assert.ok(!l.some(x => /:\s*$/.test(x)), 'a ":" with nothing after it: ' + l.join(' | '));
    // the age given afterwards
    await add(page, 'insuffisance rénale', '70');
    l = await labels();
    assert.ok(l.includes('insuffisance rénale: 70') && !l.includes('insuffisance rénale'), l.join(' | '));
    // the legend of the printed page; an age missing from a file (null, spaces) as an empty one
    const printed = await page.evaluate(() => [null, ' ', '', '70', '1', '0', '56, 62', '44, ?', '2012', 'vers 50'].map(age => {
      const o = Object.assign({}, opts, { print_legend: true, name_mode: 'number', screen_names: false, dataset: JSON.parse(JSON.stringify(gtHistory.current(opts))) });
      o.dataset.find(p => p.display_name === 'Père')['insuffisance rénale_diagnosis_age'] = age;
      ptree.build(o);
      return ptree.legends[o.targetDiv].map(x => x.diseases).filter(Boolean).join(' / ').replace(/\u00a0/g, ' ');
    }));
    const only = 'ca. colon à 61 ans, insuffisance rénale';
    assert.deepStrictEqual(printed, [only, only, only, only + ' à 70 ans', only + ' à 1 an', only + ': < 1 an', only + ' à 56 et 62 ans', only + ': 44, ?', only + ' en 2012', only + ': vers 50']);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
