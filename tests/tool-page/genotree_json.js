// The JSON {individuals} and pedigree-mcp 1.x's dataset (js/genotree-json.js): read into the table, written from it.
//   node tests/tool-page/genotree_json.js [http://localhost:8000/GeneTree/tool.html]
// Without the url, only the tests without a browser.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const gt = require('../../js/genotree-json.js');

const url = process.argv[2];
const ROOT = path.join(__dirname, '../..');
const EX = path.join(__dirname, 'fixtures/genotree-examples');
const MCP = path.join(__dirname, 'fixtures/pedigree-mcp-v1.json');
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 6).join('\n     ')); }
}
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const by = (list, field, value) => list.find(p => p[field] === value);

(async () => {
  await test('1. the format is recognised: {individuals}, {dataset}, a bare list with conditions; not GeneTree\'s rows nor the data of the drawing', () => {
    assert.ok(gt.isDataset(read(path.join(EX, '21-complex-pedigree.json'))));
    assert.ok(gt.isDataset(read(MCP)));
    assert.ok(gt.isDataset(read(MCP).dataset));
    assert.ok(!gt.isDataset([{ FamID: '1', IndivID: '1', FathID: '0' }]));
    assert.ok(!gt.isDataset([{ name: '1', sex: 'F', proband: true }]));
    assert.ok(!gt.isDataset({ resourceType: 'Bundle' }));
  });

  await test('2. GenoTree: numbers for ids, the index case 1; cancers to the table\'s keys in the language of the table; twins, divorce, carriers, gene tests', () => {
    const fr = gt.fromDataset(read(path.join(EX, '21-complex-pedigree.json')), { lang: 'fr' });
    assert.strictEqual(fr[0].name, '1');
    assert.strictEqual(fr[0].proband, true);
    assert.ok(fr.every(p => /^\d+$/.test(p.name)));
    const mother1 = by(fr, 'display_name', 'Mother1');
    assert.ok('cancer_sein_diagnosis_age' in mother1, JSON.stringify(mother1));
    const en = gt.fromDataset(read(path.join(EX, '21-complex-pedigree.json')), { lang: 'en' });
    assert.ok('breast_cancer_diagnosis_age' in by(en, 'display_name', 'Mother1'));
    const mz = fr.filter(p => p.mztwin), dz = fr.filter(p => p.dztwin);
    assert.deepStrictEqual([mz.length, dz.length], [2, 2]);
    const father = fr.find(p => p.proband);
    assert.strictEqual(father.carrier, true);
    // Mother1 divorced from the father: GeneTree writes the partner's id
    assert.strictEqual(mother1.divorced, father.name);
    assert.deepStrictEqual(by(fr, 'display_name', 'Child2').brca1_gene_test, { type: 'T', result: 'N' });
    // any other disease as written, its first letter in lower case
    assert.ok('depression_diagnosis_age' in by(fr, 'display_name', 'Child1'));
  });

  await test('3. GenoTree: pregnancy outcomes (FCS, IMG, MFIU) and their term in the comment; a missing parent added; no index case: the first person', () => {
    const r = gt.fromDataset(read(path.join(EX, '06-pregnancy-outcomes.json')), { lang: 'fr', term: 'SA' });
    assert.ok(by(r, 'display_name', 'SAB').miscarriage);
    assert.ok(by(r, 'display_name', 'TOP').termination && by(r, 'display_name', 'TOP').status === 1);
    assert.ok(by(r, 'display_name', 'Stillbirth').stillbirth && by(r, 'display_name', 'Stillbirth').status === 1);
    const kids = r.filter(p => p.mother === '1');
    assert.ok(kids.length >= 4 && kids.every(k => k.father), 'a father added: ' + JSON.stringify(kids));
    const added = by(r, 'name', kids[0].father);
    assert.deepStrictEqual([added.sex, added.display_name], ['M', '']);
    assert.strictEqual(r[0].proband, true);
    // a woman "pregnant" without a foetus: GeneTree's "Grossesse" (a child of unknown sex), with her partner, the term in its comment
    const d = gt.fromDataset(read(path.join(EX, '15-pregnancy-duration.json')), { lang: 'fr', term: 'SA' });
    const foetus = d.find(p => p.sex === 'U');
    assert.ok(foetus && foetus.comment === '28 SA' && by(d, 'name', foetus.mother).display_name === 'Mother' && by(d, 'name', foetus.father).display_name === 'Father', JSON.stringify(d));
  });

  await test('4. pedigree-mcp 1.x: its names (gene_copy_number, art_type, gender, obligate_carrier, terminated_age, adoption out, no_children_by_choice), yod', () => {
    const r = gt.fromDataset(read(MCP), { lang: 'fr', term: 'SA' });
    const P = n => by(r, 'display_name', n);
    assert.deepStrictEqual([P('Père').carrier, P('Père').copy_number], [true, 'het']);
    assert.deepStrictEqual(P('Père').brca2_gene_test, { type: 'T', result: 'P' });
    assert.strictEqual(P('Claire').gender_identity, 'NB');
    // the sex assigned at birth, when the file gives it: GeneTree's sex
    const trans = gt.fromDataset({ individuals: [{ name: 'a', sex: 'M', gender: 'TM', sex_assigned_at_birth: 'F', proband: true }] }, { lang: 'fr', term: 'SA' })[0];
    assert.deepStrictEqual([trans.sex, trans.gender_identity], ['F', 'TM']);
    const back = gt.toDataset([trans], {}).individuals[0];
    assert.deepStrictEqual([back.sex, back.gender, back.sex_assigned_at_birth], ['F', 'TM', 'F']);
    assert.deepStrictEqual([P('Sœur').carrier, P('Sœur').obligate, P('Sœur').donor_type, P('Sœur').divorced], [true, undefined, 'egg', P('Conjoint').name]);
    assert.strictEqual(P('Grand-mère').ashkenazi, 1);
    assert.deepStrictEqual([P('Grand-père').status, P('Grand-père').age, P('Grand-père').cancer_prostate_diagnosis_age], [1, '70', '66']);
    assert.strictEqual(P('Mère').cancer_sein_diagnosis_age, '45, 52');
    assert.ok('type 2 diabetes_diagnosis_age' in P('Mère'));
    const fcs = r.find(p => p.miscarriage), sb = r.find(p => p.stillbirth);
    assert.deepStrictEqual([fcs.comment, sb.comment, sb.status], ['11 SA', '26 SA', 1]);
    assert.ok(P('Adopté').adopted_out && P('Adopté').anticipation, 'kept as it is: ' + JSON.stringify(P('Adopté')));
    const bar = r.find(p => p.no_children);
    assert.ok(bar && [bar.father, bar.mother].sort().join() === [P('Conjoint').name, P('Sœur').name].sort().join(), JSON.stringify(bar));
  });

  await test('5. written back: GenoTree\'s fields with pedigree-mcp\'s beside them; read again, the same people', () => {
    const r = gt.fromDataset(read(MCP), { lang: 'fr', term: 'SA' });
    const out = gt.toDataset(JSON.parse(JSON.stringify(r)), {});
    const P = n => by(out.individuals, 'display_name', n);
    assert.deepStrictEqual(P('Mère').conditions, [{ name: 'Breast cancer', age: 45 }, { name: 'Breast cancer', age: 52 }, { name: 'type 2 diabetes' }]);
    assert.deepStrictEqual([P('Père').copy_number, P('Père').gene_copy_number], ['het', 'heterozygous']);
    assert.deepStrictEqual(P('Père').gene_tests, [{ gene: 'BRCA2', type: 'T', result: 'P' }]);
    assert.deepStrictEqual([P('Sœur').donor_type, P('Sœur').art_type, P('Sœur').carrier, P('Sœur').obligate_carrier, P('Sœur').divorced], ['egg', 'egg_donor', true, undefined, true]);
    const sb = out.individuals.find(p => p.terminated_type === 'SB');
    assert.deepStrictEqual([sb.pregnancy_weeks, sb.terminated_age, sb.pregnancy_outcome, sb.status], [26, 26, 'stillbirth', 1]);
    assert.deepStrictEqual([P('Adopté').adoption_type, P('Adopté').anticipation], ['out', true]);
    assert.ok(P('Sœur').no_children_by_choice && P('Conjoint').no_children_by_choice);
    assert.strictEqual(P('Grand-père').yod, 2010);
    const again = gt.fromDataset(out, { lang: 'fr', term: 'SA' });
    assert.strictEqual(again.length, r.length);
    assert.deepStrictEqual(again.map(p => p.display_name), r.map(p => p.display_name));
  });

  await test('6. every example of GenoTree is read and written without an error', () => {
    fs.readdirSync(EX).filter(f => f.endsWith('.json')).forEach(f => {
      const d = read(path.join(EX, f));
      if (!gt.isDataset(d)) return;
      const r = gt.fromDataset(d, { lang: 'fr' });
      assert.ok(r.length >= (d.individuals || d.dataset || d).length, f);
      assert.ok(r.filter(p => p.proband).length === 1, f + ': one index case');
      const back = gt.toDataset(r, {});
      assert.strictEqual(back.individuals.length, r.length, f);
    });
  });

  if (!url) { console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }

  const { chromium, openTool } = require('./harness');
  const browser = await chromium.launch();

  await test('7. in the tool: a GenoTree file opened (table, drawing, legend), exported as pedigree-mcp JSON, opened again: the same table', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await page.setInputFiles('#submitLoad', path.join(EX, '21-complex-pedigree.json'));
    await page.waitForTimeout(1200);
    const rows = await page.evaluate(() => hot.getSourceData().map(r => ({ Name: r.Name, Option: r.Option, D1: r.Disease1, A1: r.Age1 })));
    assert.strictEqual(rows.length, 16);
    assert.deepStrictEqual(by(rows, 'Name', 'Mother1'), { Name: 'Mother1', Option: '', D1: 'cancer_sein', A1: '45' });
    assert.strictEqual(by(rows, 'Name', 'MZTwin1').Option, 'JumMZ');
    assert.strictEqual(await page.locator('#pedigree .diagram > g').count() > 16, true);
    await page.evaluate(() => { const m = document.getElementById('exportMenu'); if (m) m.classList.add('open'); });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => $('#exportGenoTree').trigger('click'))]);
    assert.match(dl.suggestedFilename(), /^pedigree-mcp_.*\.json$/);
    const file = path.join(require('os').tmpdir(), 'genotree-export-test.json');
    await dl.saveAs(file);
    const out = read(file);
    assert.strictEqual(out.individuals.length, 16);
    assert.deepStrictEqual(by(out.individuals, 'display_name', 'Mother1').conditions, [{ name: 'Breast cancer', age: 45, color: await page.evaluate(() => opts.diseases.find(d => d.type === 'cancer_sein').colour) }]);
    assert.strictEqual(by(out.individuals, 'display_name', 'Mother1').divorced, true);
    await page.setInputFiles('#submitLoad', file);
    await page.waitForTimeout(1000);
    const again = await page.evaluate(() => hot.getSourceData().map(r => ({ Name: r.Name, Option: r.Option, D1: r.Disease1, A1: r.Age1 })));
    assert.deepStrictEqual(again, rows);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('8. in the tool: a pedigree-mcp 1.x dataset opened: GEU-free losses, the bar of a couple without children, divorce drawn', async () => {
    const { ctx, page, errors, alerts } = await openTool(browser, url);
    await page.setInputFiles('#submitLoad', MCP);
    await page.waitForTimeout(1200);
    const rows = await page.evaluate(() => hot.getSourceData().map(r => [r.Name, r.Option, r.comment || '']));
    assert.ok(rows.some(r => r[1] === 'FCS' && r[2] === '11 SA'), JSON.stringify(rows));
    assert.ok(rows.some(r => r[1] === 'MFIU' && r[2] === '26 SA'));
    assert.ok(rows.some(r => r[1] === 'SansEnfant'));
    // the two strokes of a divorce on the line of the couple
    const strokes = await page.evaluate(() => [...document.querySelectorAll('#pedigree path.partner')].some(p => (p.getAttribute('d').match(/M/g) || []).length >= 3));
    assert.ok(strokes, 'divorce drawn');
    assert.deepStrictEqual([errors, alerts], [[], []]);
    await ctx.close();
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
