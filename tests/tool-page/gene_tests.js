// Genetic tests of the family (js/gene-tests.js): the variant, its class, a VUS, a test awaited, the repeats, the analyses
// that are not of one gene, who carries what, and what goes in the files.
//   node tests/tool-page/gene_tests.js [http://localhost:8000/GeneTree/tool.html]
// Without the url, only the tests without a browser.
const assert = require('assert');
const fs = require('fs');
const T = require('../../js/gene-tests.js');

const url = process.argv[2];
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.stack || String(e)).split('\n').slice(0, 7).join('\n     ')); }
}
const B2 = 'brca2_gene_test';
const V = 'c.68_69del';
const family = () => [
  { name: '1', display_name: 'Index', sex: 'F', father: '2', mother: '3', [B2]: { type: 'S', result: 'P', variant: V, acmg: 5 } },
  { name: '2', display_name: 'Père', sex: 'M', [B2]: { type: 'T', result: 'N', variant: V, acmg: 5 } },
  { name: '3', display_name: 'Mère', sex: 'F', [B2]: { type: 'T', result: 'P', variant: 'NM_000059.4:c.68_69delAG p.(Glu23fs)', acmg: 5 } },
  { name: '4', display_name: 'Sœur', sex: 'F', father: '2', mother: '3' }
];

(async () => {
  await test('1. result and class kept in agreement: class 3 is a VUS, 4 and 5 positive, 1 and 2 negative though the variant is there', () => {
    const ds = [{ name: '1' }], t = () => ds[0][B2];
    T.add(ds, '1', B2, 'brca2');
    assert.deepStrictEqual(t(), { type: 'S', result: '-', pending: true }, 'awaited by default');
    T.set(ds, '1', B2, 'result', '-');
    assert.deepStrictEqual(t(), { type: 'S', result: '-' });
    T.set(ds, '1', B2, 'result', 'W');
    assert.deepStrictEqual(t(), { type: 'S', result: '-', pending: true }, 'awaited: no result for the older versions');
    T.set(ds, '1', B2, 'result', 'V');
    assert.deepStrictEqual(t(), { type: 'S', result: 'V', acmg: 3 });
    T.set(ds, '1', B2, 'acmg', '5');
    assert.deepStrictEqual(t(), { type: 'S', result: 'P', acmg: 5 });
    T.set(ds, '1', B2, 'acmg', '2');
    assert.deepStrictEqual(t(), { type: 'S', result: 'N', acmg: 2, present: true });
    T.set(ds, '1', B2, 'acmg', '3');
    assert.deepStrictEqual(t(), { type: 'S', result: 'V', acmg: 3 });
    T.set(ds, '1', B2, 'result', 'P');
    assert.deepStrictEqual(t(), { type: 'S', result: 'P' }, 'positive is not a class 3');
    T.set(ds, '1', B2, 'result', 'W'); T.set(ds, '1', B2, 'acmg', '5');
    assert.deepStrictEqual(t(), { type: 'S', result: 'P', acmg: 5 }, 'a class is a result');
    T.add(ds, '1', 'htt_gene_test', 'HTT'); T.set(ds, '1', 'htt_gene_test', 'repeats', '17/42');
    assert.deepStrictEqual(ds[0].htt_gene_test, { type: 'S', result: '-', repeats: '17/42' }, 'so are the repeats');
    T.set(ds, '1', B2, 'year', '3024'); assert.strictEqual(t().year, undefined);
    T.set(ds, '1', B2, 'year', '2024'); assert.strictEqual(t().year, '2024');
  });

  await test('2. a reclassified variant: everyone who carries it follows, however it was written; the one tested without it stays negative', () => {
    const ds = family();
    ['1', '3'].forEach((n, i) => { ds[i * 2][B2].result = 'V'; ds[i * 2][B2].acmg = 3; }); ds[1][B2].acmg = 3;
    assert.deepStrictEqual(T.set(ds, '1', B2, 'acmg', '4'), ['2', '3']);
    assert.deepStrictEqual(ds.slice(0, 3).map(p => p[B2].result + p[B2].acmg), ['P4', 'N4', 'P4']);
    // another variant of the same gene is not touched
    ds[3][B2] = { type: 'S', result: 'V', variant: 'c.7G>A', acmg: 3 };
    T.set(ds, '1', B2, 'acmg', '5');
    assert.strictEqual(ds[3][B2].acmg, 3);
  });

  await test('3. a relative tested after a known variant: targeted, with the variant and its class; the whole gene otherwise', () => {
    const ds = family();
    T.add(ds, '4', B2, 'BRCA2');
    assert.deepStrictEqual(ds[3][B2], { type: 'T', result: '-', pending: true, variant: V, acmg: 5 });
    T.add(ds, '4', 'nkx25_gene_test', 'NKX2-5');
    assert.strictEqual(T.list(ds[3])[1].gene, 'NKX2-5');
    assert.strictEqual(T.geneOf('c9orf72_gene_test'), 'C9orf72');
  });

  await test('4. CanRisk: a VUS, an awaited test and the targeted search of a VUS are never positive nor negative', () => {
    const f = t => { const r = T.canrisk(t); return r && r.type + r.result; };
    assert.strictEqual(f({ type: 'S', result: 'V', acmg: 3 }), null);
    assert.strictEqual(f({ type: 'S', result: '-', pending: true }), null);
    assert.strictEqual(f({ type: 'T', result: 'N', acmg: 3 }), null);
    assert.strictEqual(f({ type: 'T', result: 'N', acmg: 5 }), 'TN');
    assert.strictEqual(f({ type: 'T', result: 'N' }), 'TN');
    assert.strictEqual(f({ type: 'S', result: 'N', acmg: 2, present: true }), 'SN');
    assert.strictEqual(f({ type: 'S', result: 'P', acmg: 5 }), 'SP');
  });

  await test('5. who carries the variant: carriers, tested without it, and where it comes from; nothing said of who was not tested', () => {
    const [v, ...rest] = T.segregation(family());
    assert.deepStrictEqual([v.gene, v.carriers, v.without, v.origin, rest.length], ['BRCA2', ['1', '3'], ['2'], { 1: 'mother' }, 0]);
    const ds = family(); ds[2][B2].result = 'N';
    assert.deepStrictEqual(T.segregation(ds)[0].origin, { 1: 'none' });
    delete ds[1][B2];
    assert.deepStrictEqual(T.segregation(ds)[0].origin, {}, 'a parent not tested: no origin');
  });

  await test('6. Phenopacket: the variant, its class, no causality claimed', () => {
    const [g] = T.genomic(Object.assign(family()[2], { copy_number: 'het' }), '3');
    assert.strictEqual(g.interpretationStatus, 'UNKNOWN_STATUS');
    assert.strictEqual(g.variantInterpretation.acmgPathogenicityClassification, 'PATHOGENIC');
    assert.deepStrictEqual(g.variantInterpretation.variationDescriptor.expressions, [{ syntax: 'hgvs.c', value: 'NM_000059.4:c.68_69delAG' }]);
    assert.strictEqual(g.variantInterpretation.variationDescriptor.allelicState.id, 'GENO:0000135');
    assert.deepStrictEqual(T.genomic(family()[1], '2'), [], 'tested without the variant');
  });

  // ---- a result as the laboratory wrote it, several variants of a gene (invented variants)
  const LAB = 'NM_000059.4(BRCA2):c.1234dup p.(Leu412ProfsTer9)';
  await test('6b. a pasted result: the gene, the variant, the class and the answer are read, nothing written is lost', () => {
    const one = t => { const [r, ...more] = T.parse(t); assert.strictEqual(more.length, 0, t); return r; };
    assert.deepStrictEqual(one(LAB), { gene: 'BRCA2', variant: LAB });
    assert.deepStrictEqual(one(LAB + ' classe 5'), { gene: 'BRCA2', variant: LAB, acmg: 5 });
    assert.deepStrictEqual(one('NM_000059.4(BRCA2):c.1234dup;p.(Leu412ProfsTer9) (C4)'), { gene: 'BRCA2', variant: LAB, acmg: 4 });
    assert.deepStrictEqual(one('PALB2(NM_024675.4):c.12G>A, hétérozygote, VAF 48 %'), { gene: 'PALB2', variant: 'NM_024675.4:c.12G>A', note: 'hétérozygote, VAF 48 %' });
    assert.deepStrictEqual(one('brca2 c.7G>A p.(Gly3Arg) VUS'), { gene: 'BRCA2', variant: 'c.7G>A p.(Gly3Arg)', acmg: 3 });
    assert.deepStrictEqual(one('Variation probablement pathogène du gène ATM : c.10del'), { gene: 'ATM', variant: 'c.10del', acmg: 4 });
    assert.deepStrictEqual(one('c.1234-2A>G BRIP1 absente'), { gene: 'BRIP1', variant: 'c.1234-2A>G', found: 'no' });
    assert.deepStrictEqual(one('BRCA1 délétion des exons 3 à 5 classe 5'), { gene: 'BRCA1', variant: 'délétion des exons 3 à 5', acmg: 5 });
    assert.deepStrictEqual(one('c.10del'), { variant: 'c.10del' }, 'no gene: none is made up');
    assert.deepStrictEqual(one('BRCA2+'), { gene: 'BRCA2', found: 'yes' });
    assert.deepStrictEqual(T.parse('MUTYH c.1A>G p.(Met1Val) et c.20G>A p.(Gly7Asp)').map(r => r.gene + ' ' + r.variant), ['MUTYH c.1A>G p.(Met1Val)', 'MUTYH c.20G>A p.(Gly7Asp)']);
    assert.deepStrictEqual(T.parse('exome trio'), []);
  });

  await test('6c. the first of the family: the whole gene; a relative: targeted, there or not, with the class of the family', () => {
    const ds = [{ name: '1' }, { name: '2' }, { name: '3' }];
    T.record(ds, '1', T.parse(LAB + ' classe 5')[0]);
    assert.deepStrictEqual(ds[0][B2], { type: 'S', result: 'P', variant: LAB, acmg: 5 });
    assert.deepStrictEqual(T.toLookFor(ds, '1'), []);
    const [v] = T.toLookFor(ds, '2');
    T.record(ds, '2', { key: v.key, variant: v.variant, type: 'T', found: 'no' });
    assert.deepStrictEqual(ds[1][B2], { type: 'T', result: 'N', variant: LAB, acmg: 5 });
    assert.deepStrictEqual(T.toLookFor(ds, '2'), [], 'answered');
    T.record(ds, '3', T.parse('c.1234dup')[0]);            // without its gene: the one of the family
    assert.deepStrictEqual(ds[2][B2], { type: 'T', result: 'P', variant: 'c.1234dup', acmg: 5 });
    T.record(ds, '1', T.parse(LAB)[0]);
    assert.strictEqual(ds[0][B2].type, 'S', 'written again: still the whole gene');
    assert.strictEqual(T.record(ds, '3', T.parse('c.99del')[0]), null, 'which gene?');
    // a VUS looked for and found is a VUS, not a positive test
    T.set(ds, '1', B2, 'acmg', '3');
    T.set(ds, '2', B2, 'found', 'yes');
    assert.strictEqual(ds[1][B2].result, 'V');
  });

  await test('6d. two variants of one gene in a family: each has its answer; the one carried counts for CanRisk; reclassified apart', () => {
    const W = 'c.7G>A', ds = [{ name: '1', [B2]: { type: 'S', result: 'P', variant: V, acmg: 5 } }, { name: '2', [B2]: { type: 'S', result: 'P', variant: W, acmg: 4 } }, { name: '3' }, { name: '4' }];
    assert.deepStrictEqual(T.toLookFor(ds, '3').map(v => v.variant), [V, W]);
    T.record(ds, '3', { key: B2, variant: V, type: 'T', found: 'no' });
    T.record(ds, '3', { key: B2, variant: W, type: 'T', found: 'W' });
    assert.deepStrictEqual(ds[2][B2], { type: 'T', result: 'N', variant: V, acmg: 5, more: [{ type: 'T', result: '-', pending: true, variant: W, acmg: 4 }] });
    assert.strictEqual(T.canrisk(ds[2][B2]), null, 'negative only once both are known');
    T.set(ds, '3', B2, 'found', 'yes', 1);
    assert.deepStrictEqual(ds[2][B2], { type: 'T', result: 'P', variant: W, acmg: 4, more: [{ type: 'T', result: 'N', variant: V, acmg: 5 }] }, 'the one carried first');
    assert.deepStrictEqual(T.canrisk(ds[2][B2]), { type: 'T', result: 'P', hom: false });
    assert.deepStrictEqual(T.segregation(ds).map(v => [v.variant, v.carriers, v.without]), [[V, ['1'], ['2', '3']], [W, ['2', '3'], ['1']]]);
    assert.deepStrictEqual(T.setClass(ds, B2, W, 3), ['2', '3']);
    assert.deepStrictEqual([ds[0][B2].result, ds[2][B2].result, ds[2][B2].more[0].result], ['P', 'V', 'N']);
    assert.strictEqual(T.genomic(ds[2], 'x').length, 1);
    T.remove(ds[2], B2, 0);
    assert.deepStrictEqual(ds[2][B2], { type: 'T', result: 'N', variant: V, acmg: 5 });
    T.remove(ds[2], B2, 0); assert.ok(!(B2 in ds[2]));
    T.add(ds, '4', B2, 'BRCA2');
    assert.deepStrictEqual(T.entries(ds[3]).map(x => [x.type, x.t.variant, x.result]), [['T', V, 'W'], ['T', W, 'W']], 'both proposed');
  });

  await test('6h. the variants that the legend names, numbered when a gene has several; the same numbers under the symbols', () => {
    const W = 'c.7G>A', at = ds => T.legendVariants(ds).map(v => [v.symbol, v.variant, v.vus, v.n]), under = ds => ds.map(p => T.labels(p, T.legendVariants(ds)).join(' | '));
    // one variant, written in two ways: the most complete one; no number
    const ds = family();
    assert.deepStrictEqual(at(ds), [['BRCA2', 'NM_000059.4:c.68_69delAG p.(Glu23fs)', false, 0]]);
    assert.deepStrictEqual(under(ds), ['BRCA2+', 'BRCA2\u2212', 'BRCA2+', '']);
    // a second one in the same gene: both numbered, whoever has them
    ds[1][B2] = { type: 'S', result: 'P', variant: W, acmg: 4 };
    ds[0][B2].more = [{ type: 'T', result: 'P', variant: W, acmg: 4 }];
    ds[3][B2] = { type: 'T', result: 'N', variant: W, acmg: 4, more: [{ type: 'T', result: '-', pending: true, variant: V, acmg: 5 }] };
    assert.deepStrictEqual(at(ds).map(v => [v[1], v[3]]), [[W, 1], ['NM_000059.4:c.68_69delAG p.(Glu23fs)', 2]], 'by the place in the gene');
    assert.deepStrictEqual(at(ds.slice().reverse()), at(ds), 'whatever the order of the people');
    assert.deepStrictEqual(under(ds), ['BRCA2+ (1, 2)', 'BRCA2+ (1)', 'BRCA2+ (2)', 'BRCA2\u2212 (1) | BRCA2 (2) en cours']);
    assert.deepStrictEqual(ds.map(p => T.labels(p).join(' | '))[1], 'BRCA2+', 'without the legend: no number');
    // the whole gene read, nothing found: of no variant in particular
    ds[3][B2] = { type: 'S', result: 'N' };
    assert.strictEqual(under(ds)[3], 'BRCA2\u2212');
    // a VUS is named and said so; a benign variant, one that nobody has, a positive test without its variant are not named
    const other = [{ name: '1', palb2_gene_test: { type: 'S', result: 'V', variant: W, acmg: 3 }, atm_gene_test: { type: 'S', result: 'N', variant: W, acmg: 1, present: true }, chek2_gene_test: { type: 'T', result: 'N', variant: W, acmg: 5 }, tp53_gene_test: { type: 'S', result: 'P' } }];
    assert.deepStrictEqual(at(other), [['PALB2', W, true, 0]]);
  });

  await test('6e. a family saved before: the results written in the words of an analysis are put with their gene', () => {
    const ds = [{ name: '1', genetic_analyses: [{ method: 'other', result: 'P', note: LAB }] },
                { name: '2', genetic_analyses: [{ method: 'cma', result: 'P', note: 'arr[GRCh38] 16p11.2(1_2)x1' }, { method: 'panel', panel: 'Lyon', year: '2024', result: 'P', note: LAB }] },
                { name: '3', genetic_analyses: [{ method: 'panel', result: 'N', note: LAB }, { method: 'exome', result: 'P', note: 'trio' }] }];
    assert.strictEqual(T.toFile(ds), 2);
    assert.strictEqual(T.fileAll(ds), 2);
    assert.deepStrictEqual(ds[1], { name: '2', genetic_analyses: [{ method: 'cma', result: 'P', note: 'arr[GRCh38] 16p11.2(1_2)x1' }], [B2]: { type: 'S', result: 'P', variant: LAB, method: 'panel', panel: 'Lyon', year: '2024' } });
    assert.deepStrictEqual(ds[0], { name: '1', [B2]: { type: 'T', result: 'P', variant: LAB } });
    assert.strictEqual(ds[2].genetic_analyses.length, 2, 'nothing found, or no variant: left as they are');
    assert.strictEqual(T.toFile(ds), 0);
  });

  await test('6f. the cancer panel of Nancy: negative, its genes are negative for CanRisk, written nowhere else; a test of one of them comes first', () => {
    const p = { name: '1', genetic_analyses: [{ method: 'panel_nancy', result: '-', pending: true }] }, f = g => { const r = T.canrisk(T.testOf(p, g + '_gene_test')); return r && r.type + r.result; };
    assert.deepStrictEqual([T.byPanel(p), f('brca1'), T.label(p)], [[], null, 'panel_nancy en cours']);
    T.setAnalysis(p, 0, 'result', 'N');
    assert.deepStrictEqual(T.byPanel(p), ['BRCA1', 'BRCA2', 'PALB2', 'CHEK2', 'ATM', 'RAD51C', 'RAD51D', 'BRIP1', 'BARD1']);
    assert.deepStrictEqual(['brca1', 'brip1', 'bard1', 'hoxb13', 'tp53'].map(f), ['SN', 'SN', 'SN', null, null]);
    assert.deepStrictEqual(Object.keys(p), ['name', 'genetic_analyses'], 'nothing written in the data');
    p[B2] = { type: 'S', result: 'V', acmg: 3 }; p.atm_gene_test = { type: 'S', result: 'P' }; p.palb2_gene_test = { type: 'S', result: '-', pending: true }; p.chek2_gene_test = { type: 'S', result: '-' };
    assert.deepStrictEqual(['brca2', 'atm', 'palb2', 'chek2'].map(f), [null, 'SP', null, 'SN']);
    assert.deepStrictEqual(T.byPanel(p), ['BRCA1', 'CHEK2', 'RAD51C', 'RAD51D', 'BRIP1', 'BARD1']);
    for (const other of [{ method: 'panel', result: 'N' }, { method: 'panel_nancy', result: 'P' }, { method: 'panel_nancy', result: 'V' }]) assert.deepStrictEqual(T.byPanel({ name: '1', genetic_analyses: [other] }), []);
    // a relative: the whole gene was read, the variant of the family is not to be looked for
    const ds = family(); ds[3].genetic_analyses = [{ method: 'panel_nancy', result: 'N' }];
    assert.deepStrictEqual([T.toLookFor(ds, '4'), T.segregation(ds)[0].without], [[], ['2', '4']]);
    // what it found goes with its gene
    const found = [{ name: '1', genetic_analyses: [{ method: 'panel_nancy', result: 'P', note: LAB }] }];
    T.fileAll(found);
    assert.deepStrictEqual(found[0], { name: '1', [B2]: { type: 'S', result: 'P', variant: LAB, method: 'panel', panel: 'oncogénétique Nancy' } });
    assert.ok(!T.ANALYSES.includes('methylation') && T.ANALYSES.includes('clinical_exome'));
  });

  await test('6g. variant-toolbox: what it can read, never anything else', () => {
    const at = (gene, t) => { const u = T.toolboxUrl(gene, t); return u && [...new URL(u).searchParams].map(x => x.join('=')).join(' '); };
    assert.strictEqual(at('BRCA2', { variant: 'NM_000059.4(BRCA2):c.1234dup p.(Thr412AsnfsTer13)', acmg: 5 }), 'v=NM_000059.4:c.1234dup class=5 lang=fr');
    assert.strictEqual(at('NKX2-5', { variant: 'c.73C > T' }), 'v=NKX2-5:c.73C>T lang=fr', 'no transcript: the gene');
    assert.strictEqual(at('ATM', { variant: 'c.*12A>G', acmg: 2 }), 'v=ATM:c.*12A>G lang=fr', 'it knows the classes 3 to 5');
    assert.strictEqual(at('TP53', { variant: 'chr17:g.7675088C>T', acmg: 3 }), 'v=chr17:g.7675088C>T class=3 lang=fr');
    ['', 'délétion des exons 3 à 5', 'p.Gly3Arg', 'c.[10del];[20G>A]', 'c.(80+1_81-1)_(134+1_135-1)del', 'g.123A>G', 'chr17:c.12A>G', 'NM_000059.4:g.12A>G', 'ENST00000380152.8:c.7G>A', 'LRG_293t1:c.7G>A',
      'chr17(GRCh37):g.7578406C>T', "c.7G>A'><img src=x>"].forEach(v => assert.strictEqual(at('BRCA2', { variant: v }), null, v));
    assert.strictEqual(at('TP53', { variant: 'chr17:g.7578406C>T', note: 'hg19' }), null, 'another assembly');
  });

  if (!url) { console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }

  const { chromium, openTool } = require('./harness');
  const browser = await chromium.launch();
  const rows = () => [
    { FamID: '1', Name: 'Claire', IndivID: '1', FathID: '2', MothID: '3', Sex: 'F', Affected: '1', Deceased: '0', Age: '40', Yob: '1986', proband: true, Disease1: 'cancer_sein', Age1: '38' },
    { FamID: '1', Name: 'Paul', IndivID: '2', FathID: '0', MothID: '0', Sex: 'M', Affected: '1', Deceased: '0', Age: '70', Yob: '1956' },
    { FamID: '1', Name: 'Anne', IndivID: '3', FathID: '0', MothID: '0', Sex: 'F', Affected: '1', Deceased: '0', Age: '68', Yob: '1958', Disease1: 'cancer_ovaire', Age1: '60' },
    { FamID: '1', Name: 'Julie', IndivID: '4', FathID: '2', MothID: '3', Sex: 'F', Affected: '1', Deceased: '0', Age: '36', Yob: '1990' }
  ];
  async function open(change, lang) {
    const t = await openTool(browser, url, lang), data = rows();
    if (change) change(data);
    await t.page.evaluate(d => { gtView.set({ draw: true }); hot.loadData(rowsInPageLanguage(d)); tableTreeSync.toTree(); }, data);
    await t.page.waitForTimeout(700);
    return t;
  }
  const click = async (page, name) => {
    const box = await page.evaluate(n => {
      const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data && g.__data__.data.display_name === n && !g.__data__.data.hidden);
      const r = g.querySelector('path').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, name);
    await page.mouse.click(box.x, box.y);
    await page.waitForSelector('#person_details'); await page.waitForTimeout(300);
  };
  const row = (page, name) => page.evaluate(n => { tableTreeSync.toTable(); return hot.getSourceData().find(r => r.Name === n); }, name);
  const labels = (page, id) => page.evaluate(i => [...document.querySelectorAll(`#pedigree .gt-labels[data-person="${i}"] text`)].map(t => t.textContent), id);
  const gene = f => `#person_details .nm-gene[data-gene="brca2_gene_test"] ${f}`;
  const story = page => page.evaluate(() => { tableTreeSync.toTable(); loadStory(); return document.getElementById('story').innerText; });
  const settle = page => page.waitForTimeout(400);

  await test('7. the form: a VUS typed with its variant and its year, drawn, told, one Undo step each; then reclassified in the list for the family', async () => {
    const { ctx, page, errors } = await open();
    assert.ok(!await page.isVisible('.gt-tests-btn'), 'no button without a test');
    await click(page, 'Claire');
    await page.fill('#id_gene_new', 'brca2'); await page.press('#id_gene_new', 'Enter'); await settle(page);
    await page.selectOption(gene('.nm-gene-result'), 'W'); await settle(page);
    assert.ok((await labels(page, '1')).includes('BRCA2 en cours'));
    assert.match(await page.textContent('.gt-tests-btn'), /Tests \(1 en cours\)/);
    await page.selectOption(gene('.nm-gene-result'), 'V'); await settle(page);
    await page.fill(gene('[data-field="variant"]'), 'c.7G>A <b>x</b>'); await page.press(gene('[data-field="variant"]'), 'Tab'); await settle(page);
    assert.match(await story(page), /BRCA2 \(c\.7G>A <b>x<\/b>\)/, 'written as text, not as HTML');
    await page.fill(gene('[data-field="variant"]'), 'c.7G>A'); await page.press(gene('[data-field="variant"]'), 'Tab'); await settle(page);
    await page.fill(gene('[data-field="year"]'), '2024'); await page.press(gene('[data-field="year"]'), 'Tab'); await settle(page);
    await page.selectOption(gene('[data-field="method"]'), 'panel'); await settle(page);
    assert.deepStrictEqual((await row(page, 'Claire'))[B2], { type: 'S', result: 'V', acmg: 3, variant: 'c.7G>A', year: '2024', method: 'panel' });
    assert.ok((await labels(page, '1')).includes('BRCA2 VUS'));
    assert.match(await story(page), /variation de signification incertaine de BRCA2 \(c\.7G>A\)/);
    await page.click('#pedigree_history .fa-undo'); await settle(page);
    assert.strictEqual((await row(page, 'Claire'))[B2].method, undefined, 'one step back');
    await page.click('#pedigree_history .fa-repeat, #pedigree_history .fa-redo'); await settle(page);
    // the mother: targeted, the variant of the family proposed
    await click(page, 'Anne');
    await page.fill('#id_gene_new', 'BRCA2'); await page.press('#id_gene_new', 'Enter'); await settle(page);
    assert.deepStrictEqual((await row(page, 'Anne'))[B2], { type: 'T', result: '-', pending: true, variant: 'c.7G>A', acmg: 3 });
    await page.selectOption(gene('.nm-gene-result'), 'P'); await settle(page);
    await page.click('.gt-tests-btn');
    assert.match(await page.textContent('.gt-tests-variant'), /Variation présente : Anne \(.*ovaire 60\), Claire \(.*sein 38\)/);
    await page.selectOption('.gt-tests-variant select', '5'); await settle(page);
    assert.deepStrictEqual([(await row(page, 'Claire'))[B2].result, (await row(page, 'Anne'))[B2].result], ['P', 'P']);
    assert.ok(await page.isVisible('#gtTestsPanel'), 'the list stays open');
    assert.match(await story(page), /BRCA2\+ \(c\.7G>A, classe 5\)/);
    await page.click('#gtTestsPanel tbody tr:has-text("Claire") .gt-tests-person'); await settle(page);
    assert.strictEqual(await page.inputValue('#id_display_name'), 'Claire');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('8. analyses that are not of one gene, repeats, source of a diagnosis: typed, drawn, kept by a save of the form and a reload of the file', async () => {
    const { ctx, page, errors } = await open();
    await click(page, 'Claire');
    await page.selectOption('#id_analysis_new', 'exome'); await settle(page);
    assert.ok((await labels(page, '1')).includes('Exome en cours'));
    await page.selectOption('.nm-analysis [data-field="result"]', 'N'); await settle(page);
    await page.fill('.nm-analysis [data-field="note"]', 'trio'); await page.press('.nm-analysis [data-field="note"]', 'Tab'); await settle(page);
    await page.fill('#id_gene_new', 'HTT'); await page.press('#id_gene_new', 'Enter'); await settle(page);
    await page.selectOption('.nm-gene[data-gene="htt_gene_test"] .nm-gene-result', 'P'); await settle(page);
    await page.fill('.nm-gene[data-gene="htt_gene_test"] [data-field="repeats"]', '17/42'); await page.press('.nm-gene[data-gene="htt_gene_test"] [data-field="repeats"]', 'Tab'); await settle(page);
    await page.click('.nm-disease.nm-filled .nm-dx-proof'); await settle(page);
    await page.fill('#id_comment', 'note'); await page.press('#id_comment', 'Tab'); await settle(page);
    const r = await row(page, 'Claire');
    assert.deepStrictEqual([r.genetic_analyses, r.htt_gene_test, r.cancer_sein_diagnosis_proof, r.comment],
      [[{ method: 'exome', result: 'N', note: 'trio' }], { type: 'S', result: 'P', repeats: '17/42' }, 'doc', 'note']);
    const said = (await labels(page, '1')).join(' | ');
    assert.match(said, /HTT\+ 17\/42, Exome\u2212/); assert.match(said, /38\*/);
    await page.click('.nm-disease.nm-filled .nm-dx-proof'); await settle(page);
    assert.doesNotMatch((await labels(page, '1')).join(' | '), /38\*/, 'told by the family: no mark');
    // the file, opened again in English: the source follows the disease
    const en = await page.evaluate(() => familyInLanguage(hot.getSourceData(), [], 'fr', 'eng', {}).rows[0]);
    assert.strictEqual(en.breast_cancer_diagnosis_proof, 'said');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('8b. a panel: which one and where, for a gene and for an analysis; offered again, shown in the list, gone with the technique', async () => {
    const { ctx, page, errors } = await open();
    await click(page, 'Claire');
    await page.selectOption('#id_analysis_new', 'exome'); await settle(page);
    assert.ok(!(await page.$('.nm-analysis [data-field="panel"]')), 'an exome has no panel');
    await page.click('.nm-analysis-del'); await settle(page);
    await page.selectOption('#id_analysis_new', 'panel'); await settle(page);
    const which = '.nm-analysis [data-field="panel"]';
    await page.fill(which, 'digestif, Nancy <b>'); await page.press(which, 'Tab'); await settle(page);
    assert.deepStrictEqual((await row(page, 'Claire')).genetic_analyses, [{ method: 'panel', result: '-', pending: true, panel: 'digestif, Nancy <b>' }]);
    assert.strictEqual(await page.inputValue(which), 'digestif, Nancy <b>');
    assert.deepStrictEqual(await page.$$eval('#id_panel_list option', l => l.map(o => o.value)), ['digestif, Nancy <b>']);
    await page.fill('#id_gene_new', 'ATM'); await page.press('#id_gene_new', 'Enter'); await settle(page);
    const atm = '.nm-gene[data-gene="atm_gene_test"] ';
    await page.click(atm + '.nm-gene-more'); await settle(page);
    assert.ok(!(await page.$(atm + '[data-field="panel"]')));
    await page.selectOption(atm + '[data-field="method"]', 'panel'); await settle(page);
    await page.fill(atm + '[data-field="panel"]', 'sein-ovaire, Lyon'); await page.press(atm + '[data-field="panel"]', 'Tab'); await settle(page);
    assert.strictEqual((await row(page, 'Claire')).atm_gene_test.panel, 'sein-ovaire, Lyon');
    const text = await page.textContent('#gtTestsPanel');
    assert.ok(text.includes('Panel (digestif, Nancy <b>)') && text.includes('Panel (sein-ovaire, Lyon)'), text);
    await page.selectOption(atm + '[data-field="method"]', 'sanger'); await settle(page);
    assert.deepStrictEqual((await row(page, 'Claire')).atm_gene_test, { type: 'S', result: '-', pending: true, method: 'sanger' });
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('8c. a result pasted for one person, then one click for the relatives: in the form and in the list of the family', async () => {
    const { ctx, page, errors } = await open();
    await click(page, 'Claire');
    assert.ok(!(await page.$('.nm-known')), 'no variant in the family yet');
    await page.fill('#id_gene_new', LAB); await page.press('#id_gene_new', 'Enter'); await settle(page);
    assert.deepStrictEqual((await row(page, 'Claire'))[B2], { type: 'S', result: 'P', variant: LAB });
    await page.selectOption(gene('[data-field="acmg"]'), '5'); await settle(page);
    assert.ok(!(await page.$(gene('[data-field="repeats"]'))), 'no repeats for this gene');
    await click(page, 'Anne');
    assert.match(await page.textContent('.nm-known'), /BRCA2 c\.1234dup p\.\(Leu412ProfsTer9\) classe 5/);
    await page.click('.nm-known-set[data-found="no"]'); await settle(page);
    assert.deepStrictEqual((await row(page, 'Anne'))[B2], { type: 'T', result: 'N', variant: LAB, acmg: 5 });
    assert.ok(!(await page.$('.nm-known')), 'answered');
    assert.deepStrictEqual(await page.$$eval(gene('.nm-gene-result option'), l => l.map(o => o.textContent)), ['Résultat ?', 'Présente', 'Absente', 'En cours']);
    await page.selectOption(gene('.nm-gene-result'), 'P'); await settle(page);
    assert.strictEqual((await row(page, 'Anne'))[B2].result, 'P');
    await page.click('.gt-tests-btn');
    assert.match(await page.textContent('#gtTestsPanel table'), /Anne\s*BRCA2 \(ciblé\)\s*Présente/);
    const who = await page.$eval('.gt-tests-tell select', s => s.options[1].textContent);
    await page.selectOption('.gt-tests-tell select', { index: 1 });
    await page.click('.gt-tests-tell [data-found="W"]'); await settle(page);
    assert.deepStrictEqual((await row(page, who))[B2], { type: 'T', result: '-', pending: true, variant: LAB, acmg: 5 });
    await page.click('#pedigree_history .fa-undo'); await settle(page);
    assert.ok(!(await row(page, who))[B2], 'one Undo step');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('8d. a variant typed in the words of a panel goes with its gene; without its gene it is asked for; targeted; a panel finds something or not', async () => {
    const { ctx, page, errors } = await open();
    await click(page, 'Claire');
    await page.selectOption('#id_analysis_new', 'panel'); await settle(page);
    assert.deepStrictEqual(await page.$$eval('.nm-analysis [data-field="result"] option', l => l.map(o => o.textContent)), ['Résultat ?', 'Positif', 'VUS', 'RAS', 'En cours']);
    const note = '.nm-analysis [data-field="note"]';
    await page.fill(note, LAB + ' classe 4 <i>'); await page.press(note, 'Tab'); await settle(page);
    const r = await row(page, 'Claire');
    assert.deepStrictEqual([r.genetic_analyses, r[B2]], [undefined, { type: 'S', result: 'P', variant: LAB, acmg: 4, method: 'panel', note: '<i>' }]);
    assert.match(await page.textContent('#id_gene_warn'), /BRCA2/);
    await page.selectOption('#id_analysis_new', 'cma'); await settle(page);
    assert.ok((await page.$$eval('.nm-analysis [data-field="result"] option', l => l.map(o => o.textContent))).includes('Anormal'));
    await page.fill('#id_gene_new', 'c.99del'); await page.press('#id_gene_new', 'Enter'); await settle(page);
    assert.match(await page.textContent('#id_gene_warn'), /De quel gène/);
    assert.strictEqual(await page.inputValue('#id_gene_new'), 'c.99del', 'still there, to be completed');
    await page.selectOption('#id_analysis_new', 'targeted');
    await page.fill('#id_gene_new', 'ATM c.99del'); await page.press('#id_gene_new', 'Enter'); await settle(page);
    assert.deepStrictEqual((await row(page, 'Claire')).atm_gene_test, { type: 'T', result: '-', pending: true, variant: 'c.99del' });
    // a second variant of the same gene: its own line
    await page.fill('#id_gene_new', 'BRCA2 c.7G>A VUS'); await page.press('#id_gene_new', 'Enter'); await settle(page);
    assert.strictEqual(await page.$$eval('.nm-gene[data-gene="brca2_gene_test"]', l => l.length), 2);
    assert.ok((await labels(page, '1')).join(' ').includes('BRCA2+ (2), BRCA2 VUS (1)'), (await labels(page, '1')).join('|'));
    assert.match(await story(page), /c\.7G>A, VUS/);
    await page.click('.nm-gene[data-n="1"] .nm-gene-del'); await settle(page);
    assert.ok(!(await row(page, 'Claire'))[B2].more);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('8g. a result already entered is completed: the panel of a city, its variant, then the year forgotten, by the line under the gene', async () => {
    const { ctx, page, errors } = await open();
    await click(page, 'Claire');
    await page.selectOption('#id_analysis_new', 'panel'); await settle(page);
    await page.fill('.nm-analysis [data-field="panel"]', 'Lyon'); await page.press('.nm-analysis [data-field="panel"]', 'Tab'); await settle(page);
    await page.fill('.nm-analysis [data-field="note"]', LAB + ' classe 5'); await page.press('.nm-analysis [data-field="note"]', 'Tab'); await settle(page);
    assert.match(await page.textContent(gene('.nm-gene-edit')), /classe 5 · Panel \(Lyon\)$/);
    assert.match(await page.getAttribute(gene('.nm-gene-more'), 'title'), /^Modifier/);
    await page.click(gene('.nm-gene-edit')); await settle(page);
    assert.strictEqual(await page.inputValue(gene('[data-field="panel"]')), 'Lyon');
    await page.fill(gene('[data-field="year"]'), '2024'); await page.press(gene('[data-field="year"]'), 'Tab'); await settle(page);
    await page.fill(gene('[data-field="note"]'), 'hétérozygote'); await page.press(gene('[data-field="note"]'), 'Tab'); await settle(page);
    assert.deepStrictEqual((await row(page, 'Claire'))[B2], { type: 'S', result: 'P', variant: LAB, acmg: 5, method: 'panel', panel: 'Lyon', year: '2024', note: 'hétérozygote' });
    await page.click(gene('.nm-gene-more')); await settle(page);
    assert.match(await page.textContent(gene('.nm-gene-edit')), /Panel \(Lyon\) · 2024 · hétérozygote$/);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('8e. a family saved before: one button puts the results with their gene', async () => {
    const { ctx, page, errors } = await open(d => { d[0].genetic_analyses = [{ method: 'panel', panel: 'Lyon', result: 'P', note: LAB }]; d[2].genetic_analyses = [{ method: 'other', result: 'P', note: LAB }]; });
    await page.click('.gt-tests-btn');
    assert.match(await page.textContent('.gt-tests-file'), /2 résultats/);
    await page.click('.gt-tests-file button'); await settle(page);
    assert.deepStrictEqual([(await row(page, 'Claire'))[B2].type, (await row(page, 'Anne'))[B2].type], ['S', 'T']);
    assert.ok(!(await page.$('.gt-tests-file')));
    assert.match(await page.textContent('.gt-tests-variant'), /Variation présente :.*Claire/);
    assert.match(await story(page), /BRCA2\+/);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('8f. the cancer panel of Nancy, in the list of analyses: awaited, then negative; nine genes negative in the files and in the detailed form, not on the drawing', async () => {
    const { ctx, page, errors } = await open();
    await click(page, 'Claire');
    assert.strictEqual(await page.getAttribute('#id_gene_new', 'placeholder'), 'Gène testé ou variation');
    const list = await page.$$eval('#id_analysis_new option', l => l.map(o => o.textContent));
    assert.ok(list.includes('Panel oncogénétique Nancy') && list.includes('Exome clinique') && !list.includes('Méthylation'), list.join());
    assert.ok(!(await page.$('#id_gene_panel')));
    await page.selectOption('#id_analysis_new', 'panel_nancy'); await settle(page);
    assert.ok((await labels(page, '1')).includes('Panel onco en cours'), (await labels(page, '1')).join('|'));
    assert.match(await story(page), /panel oncogénétique en cours/);
    assert.ok(!(await page.$('.nm-canrisk-said')));
    await page.selectOption('.nm-analysis [data-field="result"]', 'N'); await settle(page);
    assert.strictEqual(await page.textContent('.nm-canrisk-said'), 'Gènes CanRisk mis à jour (9 négatifs)');
    const r = await row(page, 'Claire');
    assert.deepStrictEqual([r.genetic_analyses, Object.keys(r).filter(k => /_gene_test$/.test(k)), r.comment || ''], [[{ method: 'panel_nancy', result: 'N' }], [], '']);
    assert.ok((await labels(page, '1')).includes('Panel onco\u2212'), (await labels(page, '1')).join('|'));
    const told = await story(page);
    assert.match(told, /panel oncogénétique négatif/); assert.doesNotMatch(told, /BRCA/);
    const files = async () => {
      const out = [];
      for (const button of ['#save_canrisk_fromHot', '#exportBOADICEA']) {
        const [d] = await Promise.all([page.waitForEvent('download'), page.evaluate(b => { tableTreeSync.toTable(); $(b).click(); }, button)]);
        out.push(fs.readFileSync(await d.path(), 'utf8')); await page.waitForTimeout(300);
      }
      return out;
    };
    let [canrisk, boadicea] = await files();
    // BRCA1 BRCA2 PALB2 ATM CHEK2 BARD1 RAD51D RAD51C BRIP1 HOXB13
    assert.match(canrisk, /\tS:N\tS:N\tS:N\tS:N\tS:N\tS:N\tS:N\tS:N\tS:N\t0:0\t/);
    assert.strictEqual(canrisk.match(/S:N/g).length, 9, 'nobody else');
    assert.match(boadicea, /(\tS\tN){5}\t/);
    // the detailed form shows them; saved without a change there, nothing is written
    await page.evaluate(() => openPersonInfoById('1', 'canrisk')); await settle(page);
    await page.click('#tablist a[href="#gene_test"]');
    assert.match(await page.textContent('#gene_panel_note'), /BRCA1, BRCA2, PALB2/);
    assert.deepStrictEqual([await page.inputValue('#brca1_gene_test'), await page.inputValue('#brca1_gene_test_result'), await page.inputValue('#bard1_gene_test')], ['S', 'N', 'S']);
    await page.selectOption('#atm_gene_test_result', 'P');
    await page.click('.ui-dialog-buttonset button >> nth=0'); await settle(page);
    const after = await row(page, 'Claire');
    assert.deepStrictEqual([Object.keys(after).filter(k => /_gene_test$/.test(k)), after.atm_gene_test], [['atm_gene_test'], { type: 'S', result: 'P' }]);
    [canrisk] = await files();
    assert.match(canrisk, /\tS:N\tS:N\tS:N\tS:P\tS:N\tS:N\t/);
    await page.evaluate(() => openPersonInfoById('2', 'canrisk')); await settle(page);
    assert.strictEqual(await page.textContent('#gene_panel_note'), '', 'someone else: no note');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('9. CanRisk and BOADICEA: a VUS is written as not tested, and said; the positive one is written', async () => {
    const { ctx, page, alerts, errors } = await open(d => {
      d[0].brca2_gene_test = { type: 'S', result: 'V', acmg: 3, variant: 'c.7G>A' }; d[0].brca1_gene_test = { type: 'S', result: 'P', variant: V, acmg: 5 };
      d[2].brca2_gene_test = { type: 'T', result: 'N', acmg: 3, variant: 'c.7G>A' };
    });
    for (const [button, line] of [['#save_canrisk_fromHot', /\tS:P\t0:0\t/], ['#exportBOADICEA', /\tS\tP\t0\t0\t/]]) {
      alerts.length = 0;
      const [d] = await Promise.all([page.waitForEvent('download'), page.evaluate(b => { tableTreeSync.toTable(); $(b).click(); }, button)]);
      const text = fs.readFileSync(await d.path(), 'utf8');
      assert.match(text, line, button); assert.doesNotMatch(text, /\tV\t|:V|T:N|\tT\tN\t/, button);
      await page.waitForTimeout(300);
      assert.match(alerts.join('\n'), /Claire : BRCA2 VUS/); assert.match(alerts.join('\n'), /Anne : BRCA2 recherche ciblée/);
    }
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('10. the detailed form (CanRisk) shows a VUS and keeps the variant when only the type changes; pedigree-mcp and the report keep it too', async () => {
    const { ctx, page, errors } = await open(d => { d[2].brca2_gene_test = { type: 'S', result: 'V', acmg: 3, variant: 'c.7G>A', year: '2023' }; d[2].palb2_gene_test = { type: 'S', result: 'P', variant: 'c.1del', acmg: 5 }; });
    await page.evaluate(() => openPersonInfoById('3', 'canrisk')); await settle(page);
    await page.click('#tablist a[href="#gene_test"]');
    assert.deepStrictEqual([await page.inputValue('#brca2_gene_test'), await page.inputValue('#brca2_gene_test_result')], ['S', 'V']);
    await page.selectOption('#brca2_gene_test', 'T');
    await page.click('.ui-dialog-buttonset button >> nth=0'); await settle(page);
    assert.deepStrictEqual((await row(page, 'Anne')).brca2_gene_test, { type: 'T', result: 'V', acmg: 3, variant: 'c.7G>A', year: '2023' });
    const [list, back] = await page.evaluate(() => {
      tableTreeSync.toTable();
      const file = gtGenoTree.toDataset(FormatToDrawing(JSON.parse(JSON.stringify(hot.getSourceData())), false), genoTreeEnv());
      const anne = p => p.display_name === 'Anne';
      return [file.individuals.find(anne).gene_tests, gtGenoTree.fromDataset(file, genoTreeEnv()).find(anne).brca2_gene_test];
    });
    assert.deepStrictEqual(list, [{ gene: 'BRCA2', type: 'T', result: '-' }, { gene: 'PALB2', type: 'S', result: 'P' }], 'no VUS in the file of another tool');
    assert.deepStrictEqual(back, { type: 'T', result: 'V', acmg: 3, variant: 'c.7G>A', year: '2023' });
    await page.waitForTimeout(500);
    assert.deepStrictEqual([await page.inputValue('#report_gene'), await page.inputValue('#report_variant')], ['PALB2', 'c.1del'], 'the report');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('11. in English; the texts of the list exist', async () => {
    const { ctx, page, errors } = await open(d => { d[0].atm_gene_test = { type: 'S', result: '-', pending: true }; d[0].brca2_gene_test = { type: 'S', result: 'P', variant: V, acmg: 5 }; }, 'eng');
    assert.ok((await labels(page, '1')).includes('BRCA2+, ATM pending'), (await labels(page, '1')).join('|'));
    await page.click('.gt-tests-btn');
    const text = await page.textContent('#gtTestsPanel');
    assert.match(text, /Pending/); assert.match(text, /5: pathogenic/); assert.doesNotMatch(text, /undefined|gt_|ed_/);
    assert.match(await story(page), /BRCA2\+ \(c\.68_69del, class 5\), awaited for ATM/);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('12. a variant opened in variant-toolbox, from the record and from the list: the gene, the variant and the class only, and no trace of the page', async () => {
    const { ctx, page, errors } = await open(d => {
      d[0].brca2_gene_test = { type: 'S', result: 'P', variant: 'NM_000059.4(BRCA2):c.68_69del p.(Glu23fs)', acmg: 5, note: 'vue avec sa sœur' };
      d[0].brca1_gene_test = { type: 'S', result: 'P', variant: 'délétion des exons 3 à 5', acmg: 5 };
    });
    const asked = [];
    await ctx.route('https://jimouse.github.io/**', r => { asked.push([r.request().url(), r.request().headers().referer]); return r.fulfill({ contentType: 'text/html', body: 'ok' }); });
    const wanted = 'https://jimouse.github.io/variant-toolbox/?v=NM_000059.4%3Ac.68_69del&class=5&lang=fr';
    const follow = async link => { const [other] = await Promise.all([ctx.waitForEvent('page'), page.click(link)]); await other.waitForLoadState(); assert.strictEqual(await other.evaluate(() => window.opener), null); await other.close(); };
    await click(page, 'Claire');
    assert.strictEqual(await page.locator('#person_details .gt-toolbox').count(), 1, 'none for a deletion of exons');
    await follow(gene('.gt-toolbox'));
    await page.click('.gt-tests-btn');
    assert.strictEqual(await page.locator('#gtTestsPanel .gt-tests-variant').count(), 2);
    await follow('#gtTestsPanel .gt-toolbox');
    assert.deepStrictEqual(asked, [[wanted, undefined], [wanted, undefined]]);
    assert.ok(await page.isVisible('#gtTestsPanel'), 'the list stays open');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await test('13. the box of variant-toolbox on the home page, in both languages', async () => {
    for (const lang of ['fr', 'eng']) {
      const { ctx, page, errors } = await openTool(browser, url, lang);
      await page.goto(url.replace(/tool\.html.*$/, ''), { waitUntil: 'networkidle' });
      const box = page.locator('a.tool-card[href="https://jimouse.github.io/variant-toolbox/"]');
      assert.match(await box.innerText(), lang === 'fr' ? /autre site[^]*envoyée à des bases publiques[^]*Ouvrir/i : /other site[^]*sent to public databases[^]*Open/i);
      assert.strictEqual(await page.evaluate(() => [...document.querySelectorAll('.lang[id]')].filter(e => !e.textContent.trim()).length), 0, 'a text is missing');
      assert.deepStrictEqual(errors, []);
      await ctx.close();
    }
  });

  await test('14. the list moved by its title: in the drawing and to its end, in place after a change, a record opened or a closing; a double-click puts it back', async () => {
    const { ctx, page, errors } = await open(d => { d.forEach((p, i) => { p.brca2_gene_test = { type: 'S', result: i ? '-' : 'P', pending: i ? true : undefined, variant: 'c.7G>A', acmg: 5 }; }); });
    const box = s => page.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), r: Math.round(r.right), b: Math.round(r.bottom) }; }, s);
    const list = '#gtTestsPanel', area = '#pedigrees', title = list + ' .gt-checks-head > span';
    const drag = async (dx, dy) => {
      const t = await box(title), x = t.x + 40, y = (t.y + t.b) / 2;
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2); await page.mouse.move(x + dx, y + dy); await page.mouse.up();
    };
    const family = () => page.evaluate(() => JSON.stringify(gtHistory.current(opts)));
    await page.click('.gt-tests-btn');
    const start = await box(list), before = await family();
    await drag(2, 1);
    assert.deepStrictEqual(await box(list), start, 'a click that shakes');
    await drag(-300, 120);
    const moved = await box(list);
    assert.deepStrictEqual([moved.x, moved.y], [start.x - 300, start.y + 120]);
    assert.strictEqual(await family(), before, 'the family is not touched');
    await page.selectOption(list + ' .gt-tests-variant select', '4'); await settle(page);
    assert.deepStrictEqual([(await box(list)).x, (await box(list)).y], [moved.x, moved.y], 'after a change');
    await page.click(list + ' .gt-icon-btn'); await page.click('.gt-tests-btn');
    assert.deepStrictEqual([(await box(list)).x, (await box(list)).y], [moved.x, moved.y], 'closed, then opened');
    // never out of the drawing; at the bottom its title is left
    await drag(3000, 3000);
    const end = await box(list), all = await box(area), head = await box(list + ' .gt-checks-head');
    assert.ok(end.r <= all.r && end.b <= all.b && head.b <= all.b, JSON.stringify([end, all, head]));
    await page.click('.gt-tests-btn');
    await click(page, 'Claire');
    await page.click('.gt-tests-btn'); await settle(page);
    assert.ok((await box(list)).r <= (await box(area)).r, 'beside the record');
    await drag(-3000, -3000);
    assert.deepStrictEqual([(await box(list)).x, (await box(list)).y], [(await box(area)).x, (await box(area)).y]);
    // half-way down: shorter, its end still reached, its title still there
    await drag(0, 700); await page.evaluate(q => { const p = document.querySelector(q); p.scrollTop = p.scrollHeight; }, list);
    assert.ok((await box(list + ' .gt-checks-hint')).b <= (await box(area)).b);
    assert.ok((await box(title)).y >= (await box(list)).y);
    await page.dblclick(title);
    assert.strictEqual((await box(list)).y, start.y);
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
