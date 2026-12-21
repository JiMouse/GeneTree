// Merging two people who are one (as in GenoTree): js/family.js (mergePlan, merge) without a browser, and the
// floating menu's "Fusionner avec…" in the tool.
//   node tests/tool-page/merge.js [http://localhost:8000/GeneTree/tool.html]
const assert = require('assert');
const F = require('../../js/family.js');
const url = process.argv.slice(2).find(a => /^https?:/.test(a));
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 4).join('\n     ')); }
}

// grandparents, parents, the index case; a paternal uncle entered twice: "u1" (with his parents, age 60) and "u2"
// (alone, age 61, a colon cancer, a wife and a son); the son's wife married in
const family = () => [
  { name: 'gp', sex: 'M', top_level: true }, { name: 'gm', sex: 'F', top_level: true },
  { name: 'pa', sex: 'M', father: 'gp', mother: 'gm' }, { name: 'ma', sex: 'F', noparents: true },
  { name: 'ix', sex: 'F', father: 'pa', mother: 'ma', proband: true, age: '40' },
  { name: 'u1', sex: 'M', father: 'gp', mother: 'gm', age: '60', phenotype: { hpo: [{ id: 'HP:1', label: 'a', observed: true }], diseases: [] } },
  { name: 'u2', sex: 'M', top_level: true, age: '61', cancer_colon_diagnosis_age: '50', comment: 'BRCA2+',
    phenotype: { hpo: [{ id: 'HP:1', label: 'a', observed: true }, { id: 'HP:2', label: 'b', observed: true }], diseases: [] } },
  { name: 'w', sex: 'F', top_level: true }, { name: 's', sex: 'M', father: 'u2', mother: 'w' },
  { name: 'ix2', sex: 'U', top_level: true, comment: 'doublon' },
];

(async () => {
  await test('1. what cannot be merged: a man and a woman, an ancestor, a couple, two pairs of parents', async () => {
    const ds = family();
    assert.strictEqual(F.mergePlan(ds, 'pa', 'ma').error, 'sex');
    assert.strictEqual(F.mergePlan(ds, 'gp', 'pa').error, 'lineage');
    assert.strictEqual(F.mergePlan(ds, 'u2', 'w').error, 'sex');
    assert.strictEqual(F.mergePlan(ds, 'u2', 'u2').error, 'same');
    const couple = family(); couple.push({ name: 'x', sex: 'U', top_level: true }, { name: 'k', sex: 'M', father: 'u2', mother: 'x' });
    // u2 and x have a child together (x of unknown sex: not refused for the sex)
    assert.strictEqual(F.mergePlan(couple, 'u2', 'x').error, 'couple');
    const two = family(); two.push({ name: 'o', sex: 'M', top_level: true }, { name: 'q', sex: 'F', top_level: true }, { name: 'u3', sex: 'M', father: 'o', mother: 'q' });
    assert.strictEqual(F.mergePlan(two, 'u1', 'u3').error, 'parents');
  });

  await test('2. the plan: the details that differ, the children that move; the index case is always kept', async () => {
    const ds = family();
    const p = F.mergePlan(ds, 'u1', 'u2');
    assert.deepStrictEqual(p, { keep: 'u1', remove: 'u2', conflicts: [{ key: 'age', keep: '60', remove: '61' }], children: ['s'] });
    const q = F.mergePlan(ds, 'ix2', 'ix');
    assert.deepStrictEqual([q.keep, q.remove], ['ix', 'ix2']);
  });

  await test('3. the merge: details added, a conflict settled either way, HPO signs together, parents kept, children moved', async () => {
    const ds = family();
    let out = F.merge(ds, 'u1', 'u2');
    assert.strictEqual(out.length, ds.length - 1);
    assert.ok(!F.get(out, 'u2'));
    const u = F.get(out, 'u1');
    assert.deepStrictEqual([u.father, u.mother, u.age, u.cancer_colon_diagnosis_age, u.comment], ['gp', 'gm', '60', '50', 'BRCA2+']);
    assert.deepStrictEqual(u.phenotype.hpo.map(h => h.id), ['HP:1', 'HP:2']);
    assert.strictEqual(F.get(out, 's').father, 'u1', 'the son now u1\'s');
    assert.deepStrictEqual(F.partnersOf(out, 'u1'), ['w']);
    out = F.merge(ds, 'u1', 'u2', { age: 'remove' });
    assert.strictEqual(F.get(out, 'u1').age, '61');
    // kept: the one without parents, who takes the other's
    out = F.merge(ds, 'u2', 'u1');
    const v = F.get(out, 'u2');
    assert.deepStrictEqual([v.father, v.mother, v.top_level, v.age], ['gp', 'gm', undefined, '61']);
    assert.deepStrictEqual(F.childrenOf(out, 'gp').map(c => c.name), ['pa', 'u2']);
    // the dataset given is not changed
    assert.strictEqual(F.get(ds, 'u2').age, '61');
    assert.throws(() => F.merge(ds, 'pa', 'ma'), /sex/);
  });

  if (url) {
    const { chromium, openTool } = require('./harness');
    const browser = await chromium.launch();
    await test('4. in the tool: "Fusionner avec…", the click on the other person, the window, one Undo step, the table', async () => {
      const { ctx, page, errors } = await openTool(browser, url);
      // the paternal uncle entered twice, once by the free text (with a colon cancer), once by hand
      const rows = await page.evaluate(() => JSON.parse(myDataExtended1Safe));
      rows.push({ FamID: '1', Name: 'Oncle pat', IndivID: '8', FathID: '4', MothID: '5', Sex: 'M', Affected: '1', Deceased: '0', Age: '60', Yob: '', Option: '' },
                { FamID: '1', Name: 'Oncle Paul', IndivID: '9', FathID: '0', MothID: '0', Sex: 'M', Affected: '1', Deceased: '0', Age: '61', Yob: '', Option: '',
                  Disease1: 'cancer_colon', Age1: '50' },
                { FamID: '1', Name: 'Tante', IndivID: '10', FathID: '0', MothID: '0', Sex: 'F', Affected: '1', Deceased: '0', Age: '', Yob: '', Option: '' },
                { FamID: '1', Name: 'Cousin', IndivID: '11', FathID: '9', MothID: '10', Sex: 'M', Affected: '1', Deceased: '0', Age: '', Yob: '', Option: '' });
      await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); gtZoom.fit(opts, 0, 1); }, rows);
      await page.waitForTimeout(500);
      const click = async (name) => {
        const b = await page.evaluate(n => {
          const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data && g.__data__.data.display_name === n);
          g.scrollIntoView({ block: 'center' });
          const r = g.querySelector('path').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        }, name);
        await page.mouse.click(b.x, b.y);
        await page.waitForTimeout(300);
      };
      await click('Oncle pat');
      await page.click('#node_menu .nm-merge');
      await page.evaluate(() => gtZoom.fit(opts, 0, 1));     // the docked editor, closed, had moved the drawing
      assert.match(await page.textContent('#node_menu_banner'), /Cliquez sur la personne à fusionner avec Oncle pat/);
      // a woman is refused, the banner says why
      await click('Tante');
      assert.match(await page.textContent('#node_menu_banner'), /Un homme et une femme/);
      await click('Oncle Paul');
      const why = await page.evaluate(() => { const b = document.getElementById('node_menu_banner'); return b ? b.textContent : ''; });
      assert.ok(await page.isVisible('#merge_dialog'), 'the window: ' + why);
      assert.match(await page.textContent('#merge_dialog'), /Informations différentes/);
      assert.match(await page.textContent('#merge_dialog'), /Ses enfants passent à la personne gardée : Cousin/);
      const before = await page.evaluate(() => hot.countRows());
      // keep "Oncle Paul"'s name: the other side for the name
      await page.click('#merge_dialog .nm-merge-conflict:has-text("Nom affiché") label:has-text("Oncle Paul")');
      await page.click('.nm-merge-ok');
      await page.waitForTimeout(500);
      const after = await page.evaluate(() => { tableTreeSync.toTable(); return hot.getSourceData(); });
      assert.strictEqual(after.length, before - 1);
      const uncle = after.find(r => r.Name === 'Oncle Paul');
      assert.ok(uncle && uncle.FathID === '4' && uncle.MothID === '5' && uncle.Age === '60' && uncle.Disease1 === 'cancer_colon' && uncle.Age1 === '50', JSON.stringify(uncle));
      assert.strictEqual(after.find(r => r.Name === 'Cousin').FathID, uncle.IndivID);
      // one Undo step
      await page.click('#pedigree_history .fa-undo');
      await page.waitForTimeout(400);
      assert.strictEqual(await page.evaluate(() => { tableTreeSync.toTable(); return hot.countRows(); }), before);
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    });

    await test('5. in English; the index case kept whatever is chosen', async () => {
      const { ctx, page, errors } = await openTool(browser, url, 'eng');
      await page.evaluate(() => {
        const ds = ptree.copy_dataset(gtHistory.current(opts));
        ds.push({ name: 'dup', display_name: 'Index again', sex: 'F', top_level: true, age: '41' });
        opts.dataset = ds; ptree.rebuild(opts);
        NodeMenu.openMerge(opts, ds, family.mergePlan(ds, 'dup', '1'));
      });
      await page.waitForSelector('#merge_dialog');
      assert.match(await page.textContent('#merge_dialog'), /The index case is always the person kept/);
      assert.ok(await page.isDisabled('#merge_dialog input[name=merge_keep][value="dup"]'));
      await page.click('.nm-merge-ok');
      await page.waitForTimeout(400);
      const ds = await page.evaluate(() => gtHistory.current(opts));
      assert.ok(!ds.find(p => p.name === 'dup') && ds.find(p => p.name === '1').age === '41');
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    });
    await browser.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
