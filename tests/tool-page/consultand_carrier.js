// Consultands, index case and carriers: the boxes of the person editor, the drawing (Bennett: an arrow for each consultand, with
// a P for the index case; a hatched section for a carrier, a vertical line for a positive test without a disease), the table and the files.
//   node tests/tool-page/consultand_carrier.js http://localhost:8000/GeneTree/tool.html
const assert = require('assert');
const { chromium, openTool, settled } = require('./harness');

const url = process.argv[2] || 'http://localhost:8000/GeneTree/tool.html';
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 14).join('\n     ')); }
}

// a click on a person of the drawing, found by the name the table gives him/her: the editor opens docked
async function openPerson(page, name) {
  // (again when the click fell beside the person: the drawing moves when the editor opens)
  for (let left = 3; left; left--) {
    await settled(page);
    const b = await page.evaluate(n => {
      const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data && g.__data__.data.display_name === n);
      g.scrollIntoView({ block: 'center' });
      const r = g.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 12 };
    }, name);
    await page.mouse.click(b.x, b.y);
    try { return await page.waitForFunction(n => $('#person_details').is(':visible') && $('#id_display_name').val() === n, name, { timeout: 2000 }); }
    catch (e) { if (left === 1) throw e; }
  }
}
const drawn = (page) => page.evaluate(() => {
  const who = (el) => { let g = el.closest('g'); while (g && !(g.__data__ && g.__data__.data)) g = g.parentNode.closest('g'); return g ? g.__data__.data.display_name : null; };
  const near = (line) => {      // the person whose symbol the arrow points to
    const x = +line.getAttribute('x2'), y = +line.getAttribute('y2');
    let best = null, d = Infinity;
    document.querySelectorAll('#pedigree .diagram > g').forEach(g => { const n = g.__data__; if (!n || !n.data || n.data.hidden) return;
      const e = Math.hypot(n.x - x, n.y - y); if (e < d) { d = e; best = n.data.display_name; } });
    return best;
  };
  return {
    carrier: [...document.querySelectorAll('#pedigree path.carrier')].map(who),
    consultand: [...document.querySelectorAll('#pedigree line.consultand-arrow')].map(near),
    proband: [...document.querySelectorAll('#pedigree line.proband-arrow')].map(near),
    index: [...document.querySelectorAll('#pedigree line.index-arrow')].map(near),
    left: [...document.querySelectorAll('#pedigree line[class$="-arrow"]')].every(l => +l.getAttribute('x1') < +l.getAttribute('x2')),
    P: document.querySelectorAll('#pedigree text.index-case-p').length,
  };
});
// (the section of the box opened first: folded while nothing is filled in it)
const tick = async (page, id) => {
  const title = page.locator('#person_details .nm-section:has(+ .nm-part #' + id + ') .nm-fold[aria-expanded="false"]');
  if (await title.count()) await title.click();
  await page.click('label.nm-chip:has(#' + id + ')');
};
const answer = async (page, text) => { await page.click('.ui-dialog-buttonset button:visible:has-text("' + text + '")'); await page.waitForTimeout(500); };
const row = (page, name) => page.evaluate(n => { tableTreeSync.toTable(); return hot.getSourceData().find(r => r.Name === n); }, name);

(async () => {
  const browser = await chromium.launch();

  await test('1. the editor: consultand, carrier; drawn, in the table, one Undo step each', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await openPerson(page, 'Père');
    assert.match(await page.textContent('#person_details'), /Consultant, cas index et conducteur/);
    assert.deepStrictEqual(await page.$$eval('#person_details .nm-chip input[name="consultand"], #person_details .nm-chip input[name="index_case"], #person_details .nm-chip input[name="carrier"], #person_details .nm-chip input[name="obligate"]',
      bs => bs.map(b => b.closest('label').textContent.trim())), ['Consultant(e)', 'Cas index', 'Conducteur/trice']);
    await tick(page, 'id_consultand');
    await answer(page, 'Ajouter');
    let d = await drawn(page);
    assert.deepStrictEqual(d.consultand, ['Père'], 'the arrow of the consultand');
    assert.deepStrictEqual(d.proband, ['Consultant(e)'], 'the arrow of the first consultand kept');
    assert.strictEqual((await row(page, 'Père')).consultand, true);
    await openPerson(page, 'Mère');
    await tick(page, 'id_carrier');
    await page.waitForTimeout(300);
    d = await drawn(page);
    assert.deepStrictEqual(d.carrier, ['Mère']);
    assert.strictEqual((await row(page, 'Mère')).carrier, true);
    // Undo: one step
    await page.click('#pedigree_history .fa-undo');
    await page.waitForTimeout(300);
    d = await drawn(page);
    assert.deepStrictEqual([d.carrier, d.consultand], [[], ['Père']], 'one Undo step');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('2. kept in the GeneTree file, read back from it; the table\'s other columns unchanged', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    const rows = await page.evaluate(() => hot.getSourceData());
    const father = rows.find(r => r.Name === 'Père'), mother = rows.find(r => r.Name === 'Mère');
    father.carrier = true; mother.obligate = true;     // "Conducteur/trice obligatoire", of the files saved before 2027: a carrier
    rows.find(r => r.Name === 'Consultant(e)').consultand = true; mother.index_case = true;     // the first consultand ticked too, as before 0.9: one arrow
    await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, rows);
    await page.waitForTimeout(300);
    const d = await drawn(page);
    assert.deepStrictEqual([d.carrier, d.consultand, d.proband, d.index, d.P], [['Père', 'Mère'], [], ['Consultant(e)'], ['Mère'], 1]);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportJson0')]);
    const saved = JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8'));
    const by = n => saved.find(r => r.Name === n);
    assert.ok(by('Père').carrier === true && by('Mère').obligate === true && by('Consultant(e)').consultand === true && by('Mère').index_case === true, JSON.stringify(saved));
    // opened again: the same drawing
    await page.evaluate(() => sessionStorage.clear());
    await page.setInputFiles('#submitLoad', await dl.path());
    await page.waitForTimeout(800);
    const again = await drawn(page);
    assert.deepStrictEqual([again.carrier, again.consultand, again.proband, again.index, again.P], [['Père', 'Mère'], [], ['Consultant(e)'], ['Mère'], 1]);
    assert.deepStrictEqual(await page.evaluate(() => hot.getSourceData().map(r => [r.Name, r.carrier === true, 'obligate' in r])), [['Consultant(e)', false, false], ['Père', true, false], ['Mère', true, false]], 'opened: one kind of carrier in the table');
    // the box unticked: no longer a carrier (the legend, over the mother here, out of the way)
    await page.evaluate(() => gtView.setDrawing({ show_legend: false }));
    await openPerson(page, 'Mère'); await tick(page, 'id_carrier'); await page.waitForTimeout(400);
    assert.deepStrictEqual((await drawn(page)).carrier, ['Père']);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('3. in English', async () => {
    const { ctx, page, errors } = await openTool(browser, url, 'eng');
    await openPerson(page, 'Father');
    assert.match(await page.textContent('#person_details'), /Consultand, index case and carrier/);
    assert.deepStrictEqual(await page.$$eval('#person_details input[name="consultand"], #person_details input[name="index_case"], #person_details input[name="carrier"], #person_details input[name="obligate"]',
      bs => bs.map(b => b.closest('label').textContent.trim())), ['Consultand', 'Index case', 'Carrier']);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('4. two consultands: the files and the letters in the name of one, then of the other, in one click and one Undo step', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await page.evaluate(() => { const r = JSON.parse(JSON.stringify(hot.getSourceData())); r[0].civil_name = 'DUPONT Marie'; r[0].Name = 'Marie'; r[2].civil_name = 'DUPONT Anne'; r[2].Name = 'Anne'; hot.loadData(r); tableTreeSync.toTree(); });
    await page.waitForTimeout(400);
    const name = () => page.evaluate(() => { tableTreeSync.toTable(); return familyIdentifier(hot.getSourceData()); });
    const who = () => page.evaluate(() => { tableTreeSync.toTable(); return hot.getSourceData().map(r => (r.proband ? 'first' : '') + (r.consultand ? 'also' : '')).join(); });
    await openPerson(page, 'Marie');
    assert.strictEqual(await page.locator('.nm-consultand').count(), 0, 'one consultand: nothing more to read');
    await page.waitForTimeout(500); await openPerson(page, 'Anne'); await page.waitForTimeout(500);
    await tick(page, 'id_consultand');
    assert.match(await page.textContent('#msgDialog'), /DUPONT Marie[^]*DUPONT Anne/);
    await answer(page, 'Ajouter');
    assert.deepStrictEqual([await who(), await name()], ['first,,also', 'DUPONT_Marie']);
    let d = await drawn(page);
    assert.deepStrictEqual([d.proband, d.consultand, d.left, d.P], [['Marie'], ['Anne'], true, 0]);
    assert.match(await page.textContent('.nm-consultand'), /au nom de DUPONT Marie/);
    await page.click('#id_first_consultand'); await page.waitForTimeout(500);
    assert.deepStrictEqual([await who(), await name()], ['also,,first', 'DUPONT_Anne']);
    assert.match(await page.textContent('.nm-consultand'), /à son nom/);
    await page.click('#pedigree_history .fa-undo'); await page.waitForTimeout(400);
    assert.deepStrictEqual([await who(), await name()], ['first,,also', 'DUPONT_Marie']);
    // no longer seen: unticked without a question
    await openPerson(page, 'Anne'); await page.waitForTimeout(500); await tick(page, 'id_consultand'); await page.waitForTimeout(400);
    assert.strictEqual(await who(), 'first,,');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('5. the index case: one in a family, a P by the arrow and in the legend; also the consultand', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await openPerson(page, 'Mère'); await tick(page, 'id_index_case'); await page.waitForTimeout(400);
    let d = await drawn(page);
    assert.deepStrictEqual([d.index, d.proband, d.P], [['Mère'], ['Consultant(e)'], 1]);
    assert.match(await page.evaluate(() => ptree.legend_entries(opts).map(e => e.letter + ' ' + e.label).join()), /P Cas index/);
    await openPerson(page, 'Consultant(e)'); await tick(page, 'id_index_case'); await page.waitForTimeout(400);
    d = await drawn(page);
    assert.deepStrictEqual([d.index, d.proband, d.P], [[], ['Consultant(e)'], 1], 'the mother no longer, one arrow for the consultand');
    assert.ok(!(await row(page, 'Mère')).index_case && (await row(page, 'Consultant(e)')).index_case === true);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('6. the detailed form of the table: added, replaced, unticked', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    const open = async (n) => { await page.evaluate(n => { hot.selectCell(n, 0); $('#cancerList').dialog('close'); $('#supp_edit_info').click(); }, n); await page.waitForTimeout(400); };
    const save = async () => { await page.click('.gt-info-dialog:visible .ui-dialog-buttonset button:first-child'); await page.waitForTimeout(500); };
    const who = () => page.evaluate(() => hot.getSourceData().map(r => (r.proband ? 'first' : '') + (r.consultand ? 'also' : '')).join());
    await open(2); await page.click('#proband'); await answer(page, 'Ajouter'); assert.ok(await page.isChecked('#proband')); await save();
    assert.strictEqual(await who(), 'first,,also');
    await open(2); assert.ok(await page.isChecked('#proband') && await page.isEnabled('#proband')); await page.click('#proband'); await save();
    assert.strictEqual(await who(), 'first,,');
    await open(1); await page.click('#proband'); await answer(page, 'Remplacer'); await save();
    assert.strictEqual(await who(), ',first,');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('7. a positive test and no disease: a vertical line (Bennett 2022), the genes in the legend', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    const draw = change => page.evaluate(([change]) => {
      const r = JSON.parse(JSON.stringify(hot.getSourceData()));
      Object.keys(change).forEach(n => Object.assign(r.find(x => x.Name === n), change[n])); hot.loadData(r); tableTreeSync.toTree();
    }, [change]).then(() => page.waitForTimeout(500));
    const lines = () => page.evaluate(() => [...document.querySelectorAll('#pedigree line.presymptomatic')].map(l => l.closest('g').parentNode.__data__.data.display_name).sort());
    const legend = () => page.$$eval('#pedigree g.gt-legend text', t => t.map(x => x.textContent));
    const P = { type: 'T', result: 'P' };
    await draw({ 'Consultant(e)': { brca1_gene_test: P }, 'Père': { brca2_gene_test: { type: 'S', result: 'V' } }, 'Mère': { brca1_gene_test: P, Disease1: 'cancer_sein', Age1: '44' } });
    assert.deepStrictEqual(await lines(), ['Consultant(e)'], 'neither a VUS, nor someone who is ill');
    assert.deepStrictEqual(await legend(), ['Légende', 'Cancer du sein', 'Test positif, pas de maladie : BRCA1']);
    // the picture and the print have it too
    assert.strictEqual(await page.evaluate(() => gtExport.exportSvg(opts).get(0).querySelectorAll('line.presymptomatic').length), 1);
    assert.ok(await page.evaluate(() => /pas de maladie : BRCA1/.test(gtExport.exportSvg(opts).get(0).querySelector('.gt-legend-export').textContent)));
    // a sign of the phenotype, a carrier, a negative test, a loss: no line
    await draw({ 'Consultant(e)': { phenotype: { hpo: [{ code: 'HP:0001250', label: 'Crises', status: 'present' }] } } });
    assert.deepStrictEqual(await lines(), []);
    await draw({ 'Consultant(e)': { phenotype: { hpo: [{ code: 'HP:0001250', label: 'Crises', status: 'excluded' }] } } });
    assert.deepStrictEqual(await lines(), ['Consultant(e)']);
    await draw({ 'Consultant(e)': { carrier: true } });
    assert.deepStrictEqual(await lines(), []);
    await draw({ 'Consultant(e)': { carrier: undefined, brca1_gene_test: { type: 'T', result: 'N' } }, 'Père': { brca2_gene_test: P } });
    assert.deepStrictEqual(await lines(), ['Père']);
    assert.ok((await legend()).includes('Test positif, pas de maladie : BRCA2'));
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('8. a carrier: a hatched section for each gene, named in the legend (Bennett 2022); beside a disease; not a pattern of the diseases', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    const P = { type: 'T', result: 'P' };
    const draw = change => page.evaluate(([change]) => {
      const r = JSON.parse(JSON.stringify(hot.getSourceData()));
      Object.keys(change).forEach(n => Object.assign(r.find(x => x.Name === n), change[n])); hot.loadData(r); tableTreeSync.toTree();
    }, [change]).then(() => page.waitForTimeout(500));
    const sections = (root = '#pedigree') => page.evaluate(root => { const out = {}; document.querySelectorAll(root + ' path.pienode').forEach(p => {
      let g = p; while (!(g.__data__ && g.__data__.data && g.__data__.data.name)) g = g.parentNode; (out[g.__data__.data.display_name] = out[g.__data__.data.display_name] || []).push(p.style.fill.replace(/^url\("?#|"?\)$/g, '')); }); return out; }, root);
    const legend = () => page.evaluate(() => [...document.querySelectorAll('#pedigree .gt-legend-mark')].map(m => [m.nextSibling.textContent, m.style.fill.replace(/^url\("?#|"?\)$/g, '')]));
    await draw({ 'Consultant(e)': { carrier: true, cftr_gene_test: P, hexa_gene_test: P }, 'Père': { carrier: true }, 'Mère': { carrier: true, atm_gene_test: P, Disease1: 'cancer_sein', Age1: '44' } });
    const s = await sections(), l = await legend(), of = name => l.find(x => x[0] === name)[1];
    assert.deepStrictEqual(l.map(x => x[0]).sort(), ['Conducteur/trice', 'Conducteur/trice : ATM', 'Conducteur/trice : CFTR', 'Conducteur/trice : HEXA']);
    assert.strictEqual(new Set(l.map(x => x[1])).size, 4, 'one hatching for each');
    assert.deepStrictEqual(s['Consultant(e)'], [of('Conducteur/trice : CFTR'), of('Conducteur/trice : HEXA')]);
    assert.ok(s['Père'].length === 2 && s['Père'][1] === of('Conducteur/trice') && !/hatch/.test(s['Père'][0]), 'no gene entered: half of the symbol');
    assert.ok(s['Mère'].length === 2 && s['Mère'][1] === of('Conducteur/trice : ATM') && !/hatch/.test(s['Mère'][0]), 'the disease, then the gene');
    assert.strictEqual(await page.locator('#pedigree line.presymptomatic').count(), 0);
    // the picture has the hatchings it uses
    assert.deepStrictEqual(await page.evaluate(() => { const svg = gtExport.exportSvg(opts).get(0), ids = [...new Set(svg.outerHTML.match(/gt-hatch-[\w-]+/g))]; return ids.filter(id => !svg.querySelector('pattern[id="' + id + '"]')); }), []);
    // a disease drawn with a pattern: the carriers have others
    const like = await page.evaluate(() => { opts.use_patterns = true; ptree.rebuild(opts); return [...document.querySelectorAll('#pedigree .gt-legend-colour')].map(c => c.style.fill); });
    assert.strictEqual(like.length, 1);
    assert.strictEqual(new Set((await legend()).map(x => x[1])).size, 4);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('9. gender identity (Bennett 2022): the symbol follows it, the sex assigned at birth under it and in the legend; the words of the texts; CanRisk keeps the sex', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await page.evaluate(() => {
      const r = JSON.parse(JSON.stringify(hot.getSourceData())), c = (id, n, s, g) => Object.assign({}, r[0], { IndivID: id, Name: n, Sex: s, gender_identity: g, Age: '30', Yob: '1996' });
      Object.assign(r[0], { gender_identity: 'TM', Age: '34', Yob: '1992', civil_name: 'DUPONT Paul' });
      r.push(c('4', 'Trans woman', 'M', 'TF'), c('5', 'Non-binary', 'F', 'NB'), c('6', 'To correct', 'M', 'TM'), c('7', 'Cis', 'F'));
      r.slice(3).forEach(x => { delete x.proband; }); hot.loadData(r); tableTreeSync.toTree();
    });
    await page.waitForTimeout(600);
    const shown = await page.evaluate(() => { const out = {}; document.querySelectorAll('#pedigree .diagram > g').forEach(g => { const d = g.__data__; if (!d || !d.data || d.data.hidden) return;
      const n = g.querySelector('path.node'), arc = /A/i.test(n.getAttribute('d')), turned = /rotate\(45\)/.test(n.getAttribute('transform') || '');
      out[d.data.display_name] = [arc ? 'circle' : turned ? 'diamond' : 'square', [...g.querySelectorAll('text')].map(t => t.textContent).filter(t => /^A[MF]AB$/.test(t)).join()]; }); return out; });
    assert.deepStrictEqual(shown, { 'Consultant(e)': ['square', 'AFAB'], 'Père': ['square', ''], 'Mère': ['circle', ''], 'Trans woman': ['circle', 'AMAB'], 'Non-binary': ['diamond', 'AFAB'], 'To correct': ['square', ''], Cis: ['circle', ''] });
    assert.ok(/AFAB.*Sexe féminin assigné à la naissance.*AMAB.*Sexe masculin/.test(await page.textContent('#pedigree g.gt-legend')));
    const story = await page.textContent('#story');
    assert.ok(/^\s*Monsieur DUPONT Paul/.test(story) && /Il ne présente pas/.test(story), story);
    // the CanRisk file: the sex assigned at birth
    const file = await page.evaluate(() => get_non_anon_pedigree(gtHistory.current(opts), []));
    const head = file.split('\n').find(l => /^##\s*FamID/.test(l)).replace(/^##\s*/, '').split(/\s+/), lines = file.split('\n').filter(l => l && !/^#/.test(l)).map(l => l.split('\t'));
    assert.strictEqual(lines.map(l => l[head.indexOf('Sex')]).join(''), 'FMFMFMF', file);
    // a trans man entered as a man: said in the record, no longer once corrected
    await openPerson(page, 'To correct');
    assert.match(await page.getAttribute('#nm_assigned', 'class'), /nm-warn/);
    assert.match(await page.textContent('#nm_assigned'), /mettez « Femme »/);
    await page.click('#id_sex label:has(input[value="F"])'); await page.waitForTimeout(500);
    assert.doesNotMatch(await page.getAttribute('#nm_assigned', 'class'), /nm-warn/);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('10. assisted reproduction (Bennett 2022): D for a donor, S for a surrogate, in the symbol and the legend; no line of couple, a line of descent from each', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await page.evaluate(() => {
      const base = JSON.parse(JSON.stringify(hot.getSourceData()))[1], c = (id, n, s, f, m, o) => Object.assign({}, base, { IndivID: String(id), Name: n, Sex: s, FathID: String(f || 0), MothID: String(m || 0), Age: '', Yob: '' }, o || {});
      hot.loadData([c(1, 'Consultant(e)', 'F', 2, 3, { proband: true }), c(2, 'Père', 'M'), c(3, 'Mère', 'F'), c(4, 'Donor', 'M', 0, 0, { donor_type: 'sperm' }), c(5, 'Conjoint', 'M'), c(6, '', 'U', 5, 1, { Option: 'SansEnfant' }), c(7, 'Fils', 'M', 4, 1), c(8, 'Fille', 'F', 4, 1),
        c(9, 'Frère', 'M', 2, 3), c(10, 'Surrogate', 'F', 0, 0, { donor_type: 'surrogate' }), c(11, 'Nièce', 'F', 9, 10)]);
      tableTreeSync.toTree();
    });
    await page.waitForTimeout(600);
    const d = await page.evaluate(() => ({
      letters: [...document.querySelectorAll('#pedigree text.art-letter')].map(t => t.parentNode.__data__.data.display_name + ' ' + t.textContent).sort(),
      donors: [...document.querySelectorAll('#pedigree path.partner.donor')].map(p => [p.__data__.father.data.display_name + '+' + p.__data__.mother.data.display_name, (p.getAttribute('d').match(/M/g) || []).length]).sort(),
      couples: [...document.querySelectorAll('#pedigree path.partner:not(.donor)')].map(p => p.__data__.father.data.display_name + '+' + p.__data__.mother.data.display_name).sort(),
      // the lines of the donors meet where the line to the children starts
      meet: [...document.querySelectorAll('#pedigree path.partner.donor')].every(p => { const ends = p.getAttribute('d').match(/L([-\d.]+),([-\d.]+)/g).map(x => x.slice(1)); const kids = [...document.querySelectorAll('#pedigree path.link')].filter(l => l.__data__.source.data.father === p.__data__.father.data && l.__data__.source.data.mother === p.__data__.mother.data);
        return ends[0] === ends[1] && kids.length && kids.every(l => l.getAttribute('d').startsWith('M' + ends[0])); }),
    }));
    assert.deepStrictEqual(d, { letters: ['Donor D', 'Surrogate S'], donors: [['Donor+Consultant(e)', 2], ['Frère+Surrogate', 2]], couples: ['Conjoint+Consultant(e)', 'Père+Mère'], meet: true });
    assert.ok(/D.*Don de gamètes ou d'embryon.*S.*Gestatrice/.test(await page.textContent('#pedigree g.gt-legend')));
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('11. a pregnancy whose sex is known (Bennett 2022): a square or a circle with a P; the sheet, the table, the history, the files; born, no P', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await page.evaluate(() => {
      const base = JSON.parse(JSON.stringify(hot.getSourceData()))[1], c = (id, n, s, f, m, o) => Object.assign({}, base, { IndivID: String(id), Name: n, Sex: s, FathID: String(f || 0), MothID: String(m || 0), Age: '', Yob: '' }, o || {});
      hot.loadData([c(1, 'Consultant(e)', 'F', 2, 3, { proband: true, Age: '34', Yob: '1992' }), c(2, 'Père', 'M'), c(3, 'Mère', 'F'), c(4, 'Conjoint', 'M'), c(5, 'Fetus', 'U', 4, 1, { Option: 'Grossesse', comment: '16 SA' }), c(6, 'Fils', 'M', 4, 1, { Age: '3', Yob: '2023' })]);
      tableTreeSync.toTree();
    });
    await page.waitForTimeout(600);
    const shape = () => page.evaluate(() => { const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data && g.__data__.data.display_name === 'Fetus'), n = g.querySelector('path.node');
      return (/A/i.test(n.getAttribute('d')) ? 'circle' : /rotate\(45\)/.test(n.getAttribute('transform') || '') ? 'diamond' : 'square') + ' ' + [...g.querySelectorAll('text.pregnancy-mark')].map(t => t.textContent).join(); });
    assert.strictEqual(await shape(), 'diamond P');
    await openPerson(page, 'Fetus');
    for (const [sex, drawnAs, said] of [['F', 'circle P', 'féminin'], ['M', 'square P', 'masculin']]) {
      await page.click('#id_sex label:has(input[value="' + sex + '"])'); await page.waitForTimeout(500);
      assert.strictEqual(await shape(), drawnAs);
      assert.ok(await page.isChecked('#id_ongoing'), 'still a pregnancy');
      const r = await row(page, 'Fetus');
      assert.deepStrictEqual([r.Sex, r.Option], [sex, 'Grossesse']);
      await page.waitForTimeout(400);
      assert.ok((await page.textContent('#story')).includes('Elle a un fils né en 2023 (3 ans). Grossesse en cours (16 SA, fœtus ' + said + ')'), await page.textContent('#story'));
    }
    // not a member of the CanRisk family; the same after the GeneTree file and the FHIR file
    assert.ok(await page.evaluate(() => !canriskMembers(gtHistory.current(opts)).people.some(p => p.display_name === 'Fetus')));
    for (const button of ['#exportJson0', '#exportFHIR']) {
      const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(b => $(b).click(), button)]);
      const file = await dl.path() + (button === '#exportFHIR' ? '-fhir.json' : '-gt.json'); await dl.saveAs(file);
      await page.setInputFiles('#submitLoad', file); await page.waitForTimeout(800);
      assert.strictEqual(await shape(), 'square P', button);
    }
    // the box unticked: a boy, no longer a pregnancy
    await openPerson(page, 'Fetus'); await tick(page, 'id_ongoing'); await page.waitForTimeout(400);
    assert.strictEqual(await shape(), 'square ');
    assert.strictEqual((await row(page, 'Fetus')).Option, '');
    // someone with an age is not a pregnancy
    await openPerson(page, 'Fils'); await tick(page, 'id_ongoing'); await page.waitForTimeout(400);
    assert.ok(!(await page.isChecked('#id_ongoing')));
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('12. two women, two men (Bennett 2022): a couple from the card, no bar; an adopted child; a pregnancy with a donor; the same after the file; a child of both not adopted is refused, said why', async () => {
    const { ctx, page, errors, alerts } = await openTool(browser, url);
    const all = () => page.evaluate(() => ({
      couples: [...document.querySelectorAll('#pedigree path.partner')].map(p => [p.__data__.father.data, p.__data__.mother.data].map(q => q.display_name).sort().join('+') + (p.classList.contains('donor') ? ' D' : '')).sort(),
      kids: [...document.querySelectorAll('#pedigree path.link')].map(l => l.__data__.target.data.display_name + (l.getAttribute('stroke-dasharray') ? ' dashed' : '')).sort(),
      problem: $('#syncProblem').is(':visible') ? $('#syncProblem').text().replace(/\s+/g, ' ') : '' }));
    const card = async (name, button) => { await openPerson(page, name); await page.click('#node_menu ' + button); await page.waitForTimeout(500); };
    await card('Consultant(e)', '.nm-samesex');
    let d = await all();
    const partner = await page.evaluate(() => { const ds = gtHistory.current(opts), i = ds.find(p => p.proband), q = family.get(ds, family.partnersOf(ds, i.name)[0]); return [q.sex, q.display_name]; });
    assert.strictEqual(partner[0], 'F');
    assert.deepStrictEqual(d, { couples: [['Consultant(e)', partner[1]].sort().join('+'), 'Mère+Père'].sort(), kids: ['Consultant(e)'], problem: '' }, 'the line of the couple, no bar');
    // a son: adopted by both; the box stays ticked
    assert.ok(/enfant adopté/.test(await page.textContent('#node_menu .nm-samesex-hint')));
    await page.click('#node_menu button:has-text("Fils")'); await page.waitForTimeout(500);
    d = await all();
    assert.ok(d.kids.length === 2 && d.kids.some(k => / dashed$/.test(k)) && !d.problem, JSON.stringify(d));
    const son = d.kids.find(k => / dashed$/.test(k)).replace(' dashed', '');
    await openPerson(page, son); await tick(page, 'id_adopted_in'); await page.waitForTimeout(400);
    assert.ok(await page.isChecked('#id_adopted_in') && /même sexe/.test(await page.textContent('#id_adopted_warn')));
    // a pregnancy: with a donor
    await openPerson(page, 'Consultant(e)'); await page.evaluate(() => { const b = [...document.querySelectorAll('#node_menu button')].find(x => /grossesse/i.test(x.textContent)); b.click(); }); await page.waitForTimeout(300);
    await page.evaluate(() => { const b = [...document.querySelectorAll('#node_menu button')].filter(x => x.offsetParent && /^Ajouter$/.test(x.textContent.trim()))[0]; if (b) b.click(); }); await page.waitForTimeout(500);
    d = await all();
    assert.ok(d.couples.includes('Consultant(e)+Donneur D') && !d.problem, JSON.stringify(d));
    const story = await page.evaluate(() => { tableTreeSync.toTable(); return storyOfTable(); });
    assert.ok(/Don de sperme : une grossesse en cours/.test(story) && !/undefined/.test(story), story);
    // the file saved and opened: the same drawing
    const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => $('#exportJson0').click())]);
    const file = await dl.path() + '-gt.json'; await dl.saveAs(file);
    await page.setInputFiles('#submitLoad', file); await page.waitForTimeout(800);
    assert.deepStrictEqual(await all(), d);
    // typed in the table: a child of two women, not adopted
    await page.evaluate(n => { const r = JSON.parse(JSON.stringify(hot.getSourceData())); r.find(x => x.Name === n).Option = ''; hot.loadData(r); tableTreeSync.toTree(); }, son); await page.waitForTimeout(500);
    assert.match((await all()).problem, /deux personnes de même sexe/);
    assert.deepStrictEqual([errors, alerts], [[], []]);
    await ctx.close();
  });

  await test('13. a child adopted by two men: the words of the history; two men in the file of the table', async () => {
    const { ctx, page, errors } = await openTool(browser, url);
    await page.evaluate(() => { const r = JSON.parse(JSON.stringify(hot.getSourceData())); r[0].Option = 'Adopté'; r[2].Sex = 'M'; r[2].Name = 'Père 2'; r[2].Disease1 = 'cancer_prostate'; r[2].Age1 = '60'; hot.loadData(r); tableTreeSync.toTree(); });
    await page.waitForTimeout(800);
    const story = await page.textContent('#story');
    assert.ok(/Un de ses pères : antécédents non renseignés/.test(story) && /Son autre père a présenté un cancer de la prostate à 60 ans/.test(story) && !/Sa mère/.test(story), story);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('14. the variants in the legend, without the "+" of a person; two of the same gene numbered, there and under the symbols; the picture and the print', async () => {
    for (const lang of ['fr', 'eng']) {
      const { ctx, page, errors } = await openTool(browser, url, lang), fr = lang === 'fr';
      const draw = tests => page.evaluate(([tests]) => {
        const r = JSON.parse(JSON.stringify(hot.getSourceData()));
        r.forEach((x, i) => { Object.keys(x).forEach(k => { if (/_gene_test$/.test(k)) delete x[k]; }); Object.assign(x, tests[i]); }); hot.loadData(r); tableTreeSync.toTree();
      }, [tests]).then(() => page.waitForTimeout(500));
      const legend = () => page.$$eval('#pedigree g.gt-legend text', t => t.map(x => x.textContent));
      const under = () => page.evaluate(() => [...document.querySelectorAll('#pedigree .diagram > g')].filter(g => g.__data__ && g.__data__.data && !g.__data__.data.hidden)
        .map(g => [g.__data__.data.name, [...g.querySelectorAll('text.ped_label')].map(t => t.textContent).filter(t => /CFTR|BRCA|PALB2/.test(t)).join()]).sort().map(x => x[1]));
      const A = 'NM_007294.4(BRCA1):c.68_69del p.(Glu23ValfsTer17)', long = 'c.123_124ins' + 'ACGT'.repeat(20);
      await draw([{ brca1_gene_test: { type: 'T', result: 'P', variant: A, acmg: 5 } }, { brca1_gene_test: { type: 'T', result: 'N', variant: A, acmg: 5 } }, { palb2_gene_test: { type: 'S', result: 'V', variant: long, acmg: 3 } }]);
      const l = await legend(), name = (g, more = '') => (fr ? 'Variation ' + g : g + ' variant') + more;
      assert.deepStrictEqual(l.slice(1, 5), [fr ? 'Test positif, pas de maladie : BRCA1' : 'Positive test, no disease: BRCA1', name('BRCA1'), 'NM_007294.4:c.68_69del', 'p.(Glu23ValfsTer17)']);
      assert.strictEqual(l[5], name('PALB2', ' (VUS)'));
      assert.ok(l.slice(6).join('') === long && l.length === 9, 'a long insertion in several lines: ' + l.slice(6));
      assert.deepStrictEqual(await under(), ['BRCA1+', 'BRCA1\u2212', 'PALB2 VUS']);
      // every text inside the frame
      assert.ok(await page.evaluate(() => { const f = document.querySelector('#pedigree .gt-legend-frame').getBoundingClientRect(); return [...document.querySelectorAll('#pedigree g.gt-legend text')].every(t => { const r = t.getBoundingClientRect(); return r.left >= f.left && r.right <= f.right && r.bottom <= f.bottom; }); }));
      // two variants of the same gene, one from each parent
      const C1 = { type: 'S', result: 'P', variant: 'NM_000492.4:c.1521_1523del p.(Phe508del)', acmg: 5 }, C2 = { type: 'S', result: 'P', variant: 'NM_000492.4:c.1624G>T p.(Gly542Ter)', acmg: 5 };
      await draw([{ Disease1: 'mucoviscidose', cftr_gene_test: { ...C1, more: [C2] } }, { carrier: true, cftr_gene_test: C1 }, { carrier: true, cftr_gene_test: C2 }]);
      assert.deepStrictEqual(await under(), ['CFTR+ (1, 2)', 'CFTR+ (1)', 'CFTR+ (2)']);
      assert.deepStrictEqual((await legend()).slice(-6), [name('CFTR', ' (1)'), 'NM_000492.4:c.1521_1523del', 'p.(Phe508del)', name('CFTR', ' (2)'), 'NM_000492.4:c.1624G>T', 'p.(Gly542Ter)']);
      const both = /\(1\)NM_000492\.4:c\.1521_1523del.*\(2\)NM_000492\.4:c\.1624G>T/;
      assert.match(await page.evaluate(() => gtExport.exportSvg(opts).find('.gt-legend-export').text()), both, 'the picture');
      const printed = () => page.evaluate(() => { const was = gtExport.print; let out; gtExport.print = c => { out = [$(c).find('.gt-legend-print').text(), $(c).find('.diagram').text()]; }; try { gtExport.printPedigree(opts); } finally { gtExport.print = was; } return out; });
      const p = await printed();
      assert.match(p[0], both, 'the print'); assert.ok(p[1].includes('CFTR+ (1, 2)'));
      // without the legend, no number to explain
      await page.evaluate(() => gtView.setDrawing({ show_legend: false })); await page.waitForTimeout(500);
      assert.deepStrictEqual(await under(), ['CFTR+', 'CFTR+', 'CFTR+']);
      const q = await printed();
      assert.ok(q[0] === '' && !/\(1/.test(q[1]), q.join(' / '));
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    }
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
