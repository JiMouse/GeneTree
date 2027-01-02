// What a user meets while typing and drawing: an age or a year that is not one, a year of diagnosis without a year of
// birth, people added on the drawing (name, Id., place of the menu), an ongoing pregnancy or an unknown sex, an only
// child, another family opened over changes, the year of birth asked for BOADICEA, the names of the files.
// usage: node entry_and_menu.js http://localhost:8000/GeneTree/tool.html
const assert = require('assert');
const fs = require('fs');
const { chromium, openTool } = require('./harness');
const url = process.argv[2] || 'http://localhost:8000/GeneTree/tool.html';

(async () => {
  let pass = 0, fail = 0;
  const browser = await chromium.launch();
  async function test(name, lang, fn) {
    const t = await openTool(browser, url, lang);
    try { await fn(t.page, t.alerts); assert.deepStrictEqual(t.errors, []); pass++; console.log('  ok   ' + name); }
    catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + String(e.message).split('\n').slice(0, 14).join('\n       ')); }
    await t.ctx.close();
  }
  const row = (page, id) => page.evaluate(i => JSON.parse(JSON.stringify(hot.getSourceData())).find(r => String(r.IndivID) === i), id);
  const type = async (page, changes) => { await page.evaluate(c => c.forEach(([r, p, v]) => hot.setDataAtRowProp(r, p, v)), changes); await page.waitForTimeout(700); };
  const story = (page) => page.evaluate(() => { loadStory(); return document.getElementById('story').innerText; });
  const people = (page) => page.evaluate(() => gtHistory.current(opts).map(p => p.name + ':' + p.display_name));
  const open = async (page, id) => {
    const at = await page.evaluate(i => {
      const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data && String(g.__data__.data.name) === i);
      g.scrollIntoView({ block: 'center' }); const r = g.querySelector('.indi_rect').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2];
    }, id);
    await page.mouse.click(...at); await page.waitForTimeout(500);
  };
  const menu = async (page, id, label) => {
    await open(page, id);
    await page.evaluate(t => [...document.querySelectorAll('#node_menu button')].find(b => b.innerText.trim() === t).click(), label); await page.waitForTimeout(500);
  };
  const load = async (page, data) => { await page.setInputFiles('#submitLoad', { name: 'family.json', mimeType: 'application/json', buffer: Buffer.from(typeof data === 'string' ? data : JSON.stringify(data)) }); await page.waitForTimeout(700); };
  const marked = (page) => page.evaluate(() => [...document.querySelectorAll('#dataTable td.gt-dx-over-age')].map(td => [td.innerText.trim(), td.title]));

  await test('1. "72 ans" in the table: 72; an age or a year of birth that is not one: marked, nothing worked out from it, not told', 'fr', async page => {
    await type(page, [[1, 'Age', '72 ans'], [2, 'Yob', '2090'], [0, 'Age', '2015']]);
    const f = await row(page, '2'), m = await row(page, '3'), i = await row(page, '1');
    assert.deepStrictEqual([String(f.Age), String(f.Yob), String(m.Age || ''), String(i.Yob || '')], ['72', '1954', '', '']);
    assert.deepStrictEqual((await marked(page)).map(x => x[0]).sort(), ['2015', '2090']);
    const s = await story(page);
    assert.ok(/^Madame se présente/.test(s) && /Son père est âgé de 72 ans\./.test(s) && !/2015|2090/.test(s), s);
  });
  await test('2. a year of diagnosis without the year of birth: told as a year, then the age', 'fr', async page => {
    await type(page, [[2, 'Disease1', 'cancer_sein'], [2, 'Age1', '2001']]);
    assert.ok(/Sa mère a présenté un cancer du sein en 2001\./.test(await story(page)), await story(page));
    assert.ok((await marked(page)).some(x => /année ou la date de naissance/.test(x[1])));
    await type(page, [[2, 'Yob', '1950']]);
    assert.strictEqual(String((await row(page, '3')).Age1), '51');
    assert.ok(/Elle a présenté un cancer du sein en 2001, à 51 ans\./.test(await story(page)), await story(page));
  });
  await test('3. a file of the patient page made before: the year of diagnosis kept apart (Year1) is read', 'fr', async page => {
    await load(page, [{ proband: true, famid: '1', display_name: 'Index', name: '1', father: '2', mother: '3', sex: 'F' }, { famid: '1', display_name: 'Père', name: '2', sex: 'M', top_level: true },
      { famid: '1', display_name: 'Mère', name: '3', sex: 'F', top_level: true, cancer_sein_diagnosis_age: '', Year1: 2001 }]);
    assert.strictEqual(String((await row(page, '3')).Age1), '2001');
  });
  await test('4. people added on the drawing: the next Id., the names the table gives, hidden as a default name', 'fr', async page => {
    await menu(page, '1', 'Frère'); await menu(page, '4', 'Fils'); await menu(page, '2', 'Ajouter les parents'); await menu(page, '2', 'Sœur'); await menu(page, '9', 'Fille');
    const got = await people(page);
    const names = got.map(x => x.split(':')[1]).sort();
    assert.deepStrictEqual(names, ['Conjoint(e) de Frère', 'Conjoint(e) de Tante pat', 'Fille-Tante pat', 'Frère', 'Grand-Mère pat', 'Grand-Père pat', 'Consultant(e)', 'Mère', 'Fils-Frère', 'Père', 'Tante pat'].sort());
    assert.ok(got.every(x => /^\d+:/.test(x)), got.join());
    assert.ok(await page.evaluate(() => gtHistory.current(opts).every(p => isDefaultName(p.display_name, { IndivID: p.name }))));
    assert.deepStrictEqual((await page.evaluate(() => hot.getSourceData().map(r => r.IndivID + ':' + r.Name))).sort(), got.slice().sort());
  });
  await test('5. the menu of a person never covers him/her, nor the partner when there is room', 'fr', async page => {
    await menu(page, '1', 'Fils'); await open(page, '1');
    const over = await page.evaluate(() => {
      const m = document.getElementById('node_menu').getBoundingClientRect();
      return gtHistory.current(opts).filter(p => { const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data && g.__data__.data.name === p.name), b = g.querySelector('.indi_rect').getBoundingClientRect();
        return b.left < m.right && b.right > m.left && b.top < m.bottom && b.bottom > m.top; }).map(p => p.display_name);
    });
    assert.deepStrictEqual(over.filter(n => n === 'Consultant(e)' || /^Conjoint/.test(n)), []);
  });
  await test('6. an ongoing pregnancy is told with its term; someone of unknown sex is not one; the box of the sheet', 'fr', async page => {
    await open(page, '1');
    await page.evaluate(() => { document.querySelector('.nm-fetus > button').click(); document.querySelector('.nm-weeks').value = 12; document.querySelector('.nm-confirm').click(); }); await page.waitForTimeout(600);
    assert.ok(/Elle n'a pas d'enfant\. Grossesse en cours \(12 SA\)\./.test(await story(page)), await story(page));
    const id = await page.evaluate(() => gtHistory.current(opts).find(p => p.ongoing).name);
    assert.strictEqual((await row(page, id)).Option, 'Grossesse');
    await page.evaluate(() => NodeMenu.close()); await open(page, id); await page.evaluate(() => NodeMenu.close());
    assert.ok(await page.isChecked('#id_ongoing'));
    await page.evaluate(() => document.getElementById('id_ongoing').click()); await page.waitForTimeout(700);
    assert.strictEqual((await row(page, id)).Option, '');
    assert.strictEqual(await page.locator('#pedigree .pregnancy-mark').count(), 0);
    assert.ok(/Elle a un enfant/.test(await story(page)), await story(page));
  });
  await test('7. an only child: not told until the box is ticked; kept in the file', 'fr', async page => {
    assert.ok(!/unique/.test(await story(page)));
    await open(page, '1'); await page.evaluate(() => { NodeMenu.close(); document.getElementById('id_only_child').click(); }); await page.waitForTimeout(700);
    assert.ok(/Elle est enfant unique\./.test(await story(page)), await story(page));
    assert.strictEqual((await row(page, '1')).only_child, true);
  });
  await test('8. another family opened: a question only when this one has changed since it was saved', 'fr', async (page, alerts) => {
    await page.evaluate(() => $('#extended1').click()); await page.waitForTimeout(400);
    assert.deepStrictEqual(alerts, []);
    await type(page, [[0, 'Age', '40']]);
    await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.getElementById('exportJson0').click())]); await page.waitForTimeout(300);
    await page.evaluate(() => $('#nuclear').click()); await page.waitForTimeout(400);
    assert.deepStrictEqual(alerts, []);
    await type(page, [[0, 'Age', '41']]);
    await page.evaluate(() => $('#nuclear').click()); await page.waitForTimeout(400);
    assert.strictEqual(alerts.length, 1); assert.ok(/a changé depuis/.test(alerts[0]));
  });
  await test('9. an unreadable file: one sentence, without the English of the browser', 'fr', async (page, alerts) => {
    await load(page, '{not json');
    assert.deepStrictEqual(alerts, ["Fichier illisible : family.json. La famille affichée n'a pas été modifiée."]);
  });
  await test('10. BOADICEA: the year of birth missing for someone deceased is asked for, as for CanRisk', 'fr', async page => {
    await type(page, [[0, 'Age', '46'], [2, 'Deceased', '1'], [2, 'Age', '60'], [2, 'Disease1', 'cancer_sein'], [2, 'Age1', '50']]);
    await page.click('#boadicea_download'); await page.waitForTimeout(500);
    const said = await page.evaluate(() => $('.ui-dialog:visible').text());
    assert.ok(/BOADICEA refuse un fichier/.test(said) && !/CanRisk/.test(said), said);
    const [d] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => $('.ui-dialog:visible .ui-dialog-buttonset button').first().click())]);
    const text = fs.readFileSync(await d.path(), 'utf8').split('\r\n').find(l => l.split('\t')[3] === '3').split('\t');
    assert.deepStrictEqual([text[9], text[10], text[11]], ['60', '1952', '50']);
  });
  await test('11. the picture is named after the index case; Onco / HPO in the view menu, for the drawing mode', 'fr', async page => {
    await page.evaluate(() => { const d = JSON.parse(JSON.stringify(hot.getSourceData())); d[0].civil_name = 'DUPONT Marie'; hot.loadData(d); tableTreeSync.toTree(); }); await page.waitForTimeout(400);
    const [d] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.getElementById('svg_download').click())]);
    assert.ok(/_DUPONT_Marie_2026-11-11\.svg$/.test(d.suggestedFilename()), d.suggestedFilename());
    await page.evaluate(() => gtView.set({ draw: true })); await page.waitForTimeout(400);
    await page.click('#viewMenu'); await page.locator('label', { hasText: 'Maladies et signes proposés' }).click(); await page.waitForTimeout(400);
    assert.deepStrictEqual(await page.evaluate(() => [myCheckOnco.checked, myCheckHPO.checked, $('[data-gt-diseases=myCheckOnco]').prop('checked')]), [false, true, false]);
  });
  await test('12. free text: whose sister? listed, nobody added; the receptors reach the CanRisk fields', 'fr', async page => {
    await page.fill('#freeText', "Sa mère, 70 ans, a eu un cancer du sein triple négatif à 50 ans et sa sœur un cancer de l'ovaire à 55 ans.");
    await page.click('#freeTextAnalyse'); await page.waitForTimeout(500);
    const seen = await page.innerText('#freeTextResult');
    assert.ok(/RO- RP- HER2-/.test(seen) && /du consultant, ou de la personne citée/.test(seen), seen);
    await page.click('#freeTextApply'); await page.waitForTimeout(700);
    const m = await row(page, '3');
    assert.deepStrictEqual([m.er_bc_pathology, m.pr_bc_pathology, m.her2_bc_pathology, await page.evaluate(() => hot.getSourceData().length)], ['N', 'N', 'N', 3]);
  });
  await test('13. Ctrl+Z after a button that adds someone: the person and the partner go, then the change before; Ctrl+Y', 'fr', async page => {
    const names = () => page.evaluate(() => hot.getSourceData().map(r => r.Name).join());
    const first = await names();
    await type(page, [[1, 'Name', 'Paul']]);
    await page.evaluate(() => hot.selectCell(0, 0));
    await page.click('#add-son'); await page.waitForTimeout(400);
    assert.strictEqual((await names()).split(',').length, 5);
    await page.keyboard.press('Control+z'); await page.waitForTimeout(500);       // the focus is still on the button
    assert.strictEqual(await names(), first.replace('Père', 'Paul'));
    assert.strictEqual(await page.evaluate(() => gtHistory.current(opts).length), 3, 'the drawing follows');
    await page.keyboard.press('Control+y'); await page.waitForTimeout(500);
    assert.strictEqual((await names()).split(',').length, 5);
    await page.click('#add-miscarriage'); await page.waitForTimeout(400);
    assert.ok(/FCS/.test(await names()), await names());
    await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
    assert.strictEqual((await names()).split(',').length, 5, 'a miscarriage: one Ctrl+Z');
    await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z'); await page.waitForTimeout(500);
    assert.strictEqual(await names(), first);
  });
  await test('14. a clinical history corrected by hand: said when the family has changed since, no longer once it is back or rebuilt', 'fr', async page => {
    const said = () => page.isVisible('#storyStale');
    await page.click('#story'); await page.keyboard.press('Control+End'); await page.keyboard.type(' Texte corrigé.');
    await page.waitForTimeout(500); assert.ok(!(await said()), 'nothing has changed yet');
    await type(page, [[1, 'Age', 70]]);
    assert.ok(await said()); assert.ok(/L'arbre a changé/.test(await page.innerText('#storyStale')));
    assert.ok(/Texte corrigé\./.test(await page.innerText('#story')), 'the text is kept');
    await page.evaluate(() => hot.undo()); await page.waitForTimeout(700);
    assert.ok(!(await said()), 'the family of the text again');
    await type(page, [[1, 'Age', 70]]); assert.ok(await said());
    await page.click('#loadStory'); await page.waitForTimeout(300);
    const s = await page.innerText('#story');
    assert.ok(!(await said()) && /70 ans/.test(s) && !/Texte corrigé/.test(s), s);
  });
  await test('15. a CanRisk file: the people in the order of the file; saved and loaded again, the same order', 'fr', async page => {
    const fam = [['1', 'Claire', '2', '3', 'F', '45', '1981'], ['2', 'Paul', '0', '0', 'M', '70', '1956'], ['3', 'Anne', '0', '0', 'F', '68', '1958'], ['4', 'Luc', '2', '3', 'M', '40', '1986'], ['5', 'Marie', '2', '3', 'F', '38', '1988']]
      .map(([IndivID, Name, FathID, MothID, Sex, Age, Yob], i) => ({ FamID: '1', Name, IndivID, FathID, MothID, Sex, Affected: '1', Deceased: '0', Age, Yob, ...(i ? {} : { proband: true }) }));
    await page.evaluate(f => { hot.loadData(f); tableTreeSync.toTree(); }, fam); await page.waitForTimeout(400);
    const order = () => page.evaluate(() => hot.getSourceData().map(r => r.Name).join());
    const text = await page.evaluate(() => get_pedigree(gtHistory.current(opts), '1', '', false));
    const wanted = text.split('\n').filter(l => l && l.indexOf('##') !== 0).map(l => l.split('\t')[1]).join();
    assert.strictEqual(wanted, 'Claire,Paul,Anne,Luc,Marie', text);
    await load(page, text);
    assert.strictEqual(await order(), wanted);
  });
  const P = (IndivID, Name, FathID, MothID, Sex, more) => ({ FamID: '1', Name, IndivID, FathID, MothID, Sex, Affected: '1', Deceased: '0', Age: '', Yob: '', Option: '', ...more });
  const six = (change) => { const f = [P('1', 'Claire', '2', '3', 'F', { proband: true }), P('2', 'Paul', '4', '5', 'M'), P('3', 'Anne', '0', '0', 'F'), P('4', 'Jean', '0', '0', 'M'), P('5', 'Rose', '0', '0', 'F'), P('6', 'Dominique', '2', '3', 'U'), P('7', 'Lise', '0', '0', 'F'), P('8', 'Hugo', '2', '7', 'M')]; if (change) change(f); return f; };
  const drawn = (page) => page.evaluate(() => [...document.querySelectorAll('#pedigree .diagram > g')].filter(g => g.__data__ && g.__data__.data && !g.__data__.data.hidden).length);
  const buttons = (page) => page.evaluate(() => [...document.querySelectorAll('#node_menu button')].filter(b => b.offsetParent).map(b => b.innerText.trim()));
  await test('16. a table that cannot be drawn: the reason in plain words (one parent only, an Id. twice or missing, a father who is not a man)', 'fr', async page => {
    const said = async (change) => { await page.evaluate(f => { hot.loadData(f); tableTreeSync.toTree(); }, six(change)); await page.waitForTimeout(300); return page.evaluate(() => [...document.querySelectorAll('[role=alert], .alert, .nm-warn')].filter(e => e.offsetParent).map(e => e.innerText).join(' ')); };
    assert.strictEqual(await said(), '');
    for (const [change, what] of [[f => { f[2].MothID = '5'; }, /un parent \(père\) de Anne/], [f => { f[5].IndivID = '4'; }, /Jean et Dominique ont le même Id\. \(4\)/], [f => { f[1].Sex = 'U'; }, /Le père de Claire doit être un homme/]]) {
      const text = await said(change);
      assert.ok(what.test(text) && !/undefined|IndivID/.test(text), text);
      assert.ok(await drawn(page) >= 8, 'the drawing is kept');
    }
  });
  await test('17. someone whose sex is not known: no partner nor child offered, and why; once it is given, they are', 'fr', async page => {
    await load(page, six()); await open(page, '6');
    let b = await buttons(page);
    assert.ok(b.includes('Frère') && !b.some(x => /^(Fils|Fille|Conjoint|Ajouter une grossesse|Lier)/.test(x)), b.join());
    assert.ok(/Indiquez le sexe/.test(await page.innerText('#node_menu .nm-sex-hint')));
    await page.evaluate(() => $('#id_sex input[value=F]').prop('checked', true).trigger('change')); await page.waitForTimeout(500);
    const n = await drawn(page);
    await menu(page, '6', 'Conjoint et un enfant');
    assert.strictEqual(await drawn(page), n + 2);
  });
  await test('18. linked to the partner of a parent, which cannot be drawn: said, nothing changed', 'fr', async page => {
    await load(page, six(f => { f[7].Name = 'Hugo'; }));
    const n = await drawn(page), before = await people(page);
    await menu(page, '1', 'Lier à un conjoint existant'); await open(page, '4');
    assert.ok(/ni ascendant/.test(await page.innerText('#node_menu_banner')));
    await page.keyboard.press('Escape');
    await load(page, six(f => { f[6].Sex = 'F'; f[0].Sex = 'M'; }));
    await menu(page, '1', 'Lier à un conjoint existant'); await open(page, '7');
    assert.ok(/ne peut pas être dessiné/.test(await page.innerText('#node_menu_banner')));
    assert.deepStrictEqual([await drawn(page), await people(page)], [n, before]);
    await page.keyboard.press('Escape');
  });
  await test("the patient's questionnaire of general genetics: opened in the mode HPO, the user's own mode kept for the next time", 'fr', async page => {
    const mode = () => page.evaluate(() => (document.getElementById('myCheckHPO').checked ? 'hpo' : 'onco') + ' ' + localStorage.getItem('genetree_diseases'));
    const P = (name, sex, more) => Object.assign({ famid: '1', name, display_name: 'P' + name, sex, level: 1, top_level: true }, more);
    const family_ = (more) => [P('1', 'F', Object.assign({ proband: true, father: '2', mother: '3', top_level: undefined, level: 0 }, more)), P('2', 'M'), P('3', 'F')];
    await load(page, family_({})); assert.strictEqual(await mode(), 'onco null');
    await load(page, family_({ consultation: 'generale' })); assert.strictEqual(await mode(), 'hpo null');
  });
  await browser.close();
  console.log(`${pass}/${pass + fail} passed`);
  process.exit(fail ? 1 : 0);
})();
