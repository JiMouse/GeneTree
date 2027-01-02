// HPO signs in the family free text: js/text-family.js read with the phenotype engine (js/phenotype-core.js).
// usage: node free_text_hpo.js [<tool url>]   (without a url, the tests without a browser only)
//
// 1. Each sign goes to the person whose words hold it; a doubt or a sign of nobody placed is listed, not written.
// 2. Non-regression: every text known to the repository (the two corpora, the fixtures, the texts of free_text.js),
//    read with and without the engine, gives the same rows, preview and list, but for the HPO signs.
// 3. In the tool: the signs in the preview, then in the table: free columns Pathologie 1..3 (drawn), else the comment.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '../..');
const E = require(path.join(ROOT, 'js/phenotype-core.js'));
E.setCatalog(JSON.parse(fs.readFileSync(path.join(ROOT, 'data/phenotype-catalog.json'), 'utf8')), fs.readFileSync(path.join(ROOT, 'data/hpo-expressions.txt'), 'utf8'));
const { parseFamilyText, planFamilyText } = require(path.join(ROOT, 'js/text-family.js'));
const [url] = process.argv.slice(2);
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };

function language(code) {
  const c = {};
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(ROOT, `lang/lang.${code}.js`), 'utf8') + ';this.L = lang; this.K = onco_full(); this.D = myData;', c);
  return c;
}
const LG = { fr: language('fr'), en: language('eng') };
const ctxOf = (lc) => ({ L: LG[lc].L, cancerKeys: LG[lc].K, year: 2026, today: new Date('2026-11-11T10:00:00'), lang: lc });
const plan = (text, lc = 'fr', rows = LG[lc].D, engine = E) => planFamilyText(rows, parseFamilyText(text, { phenotype: engine, lang: lc }), ctxOf(lc));
// "Consultant(e): Épilepsie, NOT Microcéphalie / Frère: Hypoacousie ! ptosis"
function signs(p, lc = 'fr') {
  const s = p.rows.filter(r => r.phenotype && r.phenotype.hpo && r.phenotype.hpo.length)
    .map(r => r.Name + ': ' + r.phenotype.hpo.map(h => (h.status === 'excluded' ? 'NOT ' : '') + (lc === 'en' ? h.labelEn : h.label)).join(', ')).join(' / ');
  const listed = p.unhandled.filter(u => u.reason === 'hpo').map(u => u.text);
  return s + (listed.length ? ' ! ' + listed.join(' | ') : '');
}

const units = [];
const unit = (name, fn) => units.push({ name, fn });
const same = (text, expected, lc = 'fr') => unit(text.replace(/\s+/g, ' ').slice(0, 100), () => {
  const s = signs(plan(text, lc), lc); expect(s === expected, '\n       got      ' + s + '\n       expected ' + expected);
});

// ---- 1. whose sign
same("Elle présente une déficience intellectuelle et une épilepsie depuis l'âge de 3 ans. Pas de microcéphalie.",
  'Consultant(e): Déficience intellectuelle, Épilepsie, NOT Microcéphalie');
same('Son frère a une surdité de perception. Sa mère a eu un cancer du sein à 45 ans.', 'Frère: Hypoacousie de perception');   // the cancer: a disease of the table, not repeated in HPO
same('Sa sœur présente une hypotonie et un retard de langage. Son père est en bonne santé.', 'Sœur: Hypotonie musculaire, Retard développemental du langage et de la parole');
same('Fratrie de 3 : un frère avec une épilepsie, une sœur avec une scoliose.', 'Frère: Épilepsie / Sœur: Scoliose');
same('Hypotonie axiale, strabisme. Son oncle maternel avait une déficience intellectuelle.', 'Consultant(e): hypotonie musculaire du tronc, Strabisme / Oncle mat: Déficience intellectuelle');
same('Ses deux fils ont une macrocéphalie.', 'Fils: Macrocéphalie / Fils2: Macrocéphalie');
same('Possible ptosis. Son père est en bonne santé.', ' ! ptosis');   // a doubt: the clinician decides
same("deux sœurs décédées à 63 ans d'un diabète pour l'une, sans raison connue pour l'autre", 'Sœur: Diabète sucré');
same("Deux sœurs jumelles de 5 ans, l'une sourde, l'autre entendante.", 'Sœur: Hypoacousie');   // one of the two
same("Adolescente de 15 ans, scoliose. Son père a 45 ans.", 'Consultant(e): Scoliose');
same('Sa mère a une sclérose en plaques.', '');   // a disease, not a sign
same('Elle a eu une IMG à 22 SA pour hydrocéphalie et fente palatine. Elle a une épilepsie.', 'Consultant(e): Épilepsie');   // the signs of the fetus: in the comment of the IMG, not the woman's
same('Her brother has epilepsy. She has hypotonia.', 'Consultand: Hypotonia / Brother: Seizure', 'en');
// the cancers stay the table's: no HPO term of the Neoplasm branch
unit('cancers: no HPO term (Neoplasm), the table as without the engine', () => {
  const t = "Sa mère a eu un cancer du sein à 45 ans et un cancer de l'ovaire à 60 ans. Son père : mélanome à 50 ans.";
  const a = plan(t), b = plan(t, 'fr', LG.fr.D, null);
  expect(!a.rows.some(r => r.phenotype), signs(a));
  expect(JSON.stringify(a.rows) === JSON.stringify(b.rows), 'rows differ');
});
// Always visible in the table: a sign present in the first free column Pathologie 1..3, pinned (drawn, and the
// Phénotype HPO window keeps it); one already written as a disease by the text ("épilepsie") pinned where it is;
// the columns taken (cancers first): in the comment (drawn under the symbol); a sign excluded: in the record only.
// The preview says each with "(HPO)".
unit('in a free column (pinned), or already there as a disease; in the preview with "(HPO)"', () => {
  const p = plan('Son frère a une épilepsie et une hypotonie.');
  const r = p.rows.find(x => x.Name === 'Frère');
  expect(r.Disease1 === 'épilepsie' && r.Disease2 === 'Hypotonie musculaire' && r.Age2 === '' && !r.Disease3 && !r.comment, JSON.stringify(r));
  expect(r.phenotype.hpo.map(h => h.id + ':' + h.pin).join() === 'HP:0001250:true,HP:0001252:true' && r.phenotype.hpo.every(h => h.status === 'present' && h.labelEn), JSON.stringify(r.phenotype));
  // the window, from these rows: the same two columns
  const conds = E.buildPinnedConditions(r.phenotype, [{ name: r.Disease1 }, { name: r.Disease2 }], 'fr');
  expect(conds.map(c => c.name).join() === 'Épilepsie,Hypotonie musculaire', JSON.stringify(conds));
  const line = p.lines.find(l => l.name === 'Frère');
  expect(line.details.includes('Épilepsie (HPO)') && line.details.includes('Hypotonie musculaire (HPO)'), JSON.stringify(line));
  const en = plan('Her brother has epilepsy and hypotonia.', 'en');
  const enr = en.rows.find(x => x.Name === 'Brother');
  expect(en.lines.find(l => l.name === 'Brother').details.includes('Hypotonia (HPO)') && enr.Disease2 === 'hypotonia' && enr.phenotype.hpo[1].pin, JSON.stringify(enr));
});
unit('the three columns taken (a cancer first): in the comment; an excluded sign: in the record only', () => {
  const p = plan("Elle présente une hypotonie, un strabisme et une scoliose. Pas de microcéphalie. Elle a eu un cancer du sein à 40 ans.");
  const r = p.rows.find(x => x.proband === true || x.proband === 'true');
  expect([r.Disease1, r.Disease2, r.Disease3].join('|') === 'hypotonie|cancer_sein|Strabisme', JSON.stringify(r));
  expect(r.comment === 'Scoliose (HPO)', r.comment);
  expect(r.phenotype.hpo.map(h => h.label + ':' + h.status + ':' + h.pin).join() === 'Hypotonie musculaire:present:true,Strabisme:present:true,Scoliose:present:false,Microcéphalie:excluded:false', JSON.stringify(r.phenotype.hpo));
});
// the same text applied twice: nothing more; a sign already recorded kept as it is
unit('the same text applied twice adds nothing (D4)', () => {
  const t = 'Elle a une épilepsie. Son frère a une surdité.';
  const a = plan(t), b = plan(t, 'fr', a.rows);
  expect(JSON.stringify(a.rows) === JSON.stringify(b.rows) && !b.lines.length, JSON.stringify(b.lines));
});
unit('a sign recorded before (pinned in the HPO window) kept as it is', () => {
  const rows = JSON.parse(JSON.stringify(LG.fr.D));
  rows[0].phenotype = { diseases: [], hpo: [{ id: 'HP:0001250', label: 'Épilepsie', labelEn: 'Seizure', status: 'present', pin: true }] };
  const p = plan('Elle a une épilepsie et une hypotonie.', 'fr', rows);
  const h = p.rows[0].phenotype.hpo;
  expect(h.length === 2 && h[0].pin === true && h[1].id === 'HP:0001252' && h[1].pin === true && p.rows[0].Disease2 === 'Hypotonie musculaire', JSON.stringify(p.rows[0]));
});
unit('without the engine, or its catalogue not loaded: no sign, the reading of before', () => {
  const t = 'Elle présente une épilepsie. Son frère a une surdité.';
  const without = planFamilyText(LG.fr.D, parseFamilyText(t), ctxOf('fr'));
  const unloaded = planFamilyText(LG.fr.D, parseFamilyText(t, { phenotype: { extractHpoFromText: E.extractHpoFromText, isLoaded: () => false }, lang: 'fr' }), ctxOf('fr'));
  expect(!without.rows.some(r => r.phenotype) && JSON.stringify(without) === JSON.stringify(unloaded), 'differs');
});

// D102: "fœtus masculin, agénésie rénale": of the fetus or of her? Listed, never given to the person seen
unit('a sign after the fetus, in the same sentence: listed, not the index case\'s; one with "avec": of the pregnancy', () => {
  const index = p => ((p.rows.find(r => String(r.IndivID) === '1').phenotype || {}).hpo || []).length;
  const a = plan('Elle est enceinte de 22 SA, fœtus masculin, agénésie rénale bilatérale.', 'fr');
  expect(!index(a) && a.unhandled.some(u => u.reason === 'hpo' && /agénésie/.test(u.text)), JSON.stringify(a.unhandled));
  const b = plan('Elle est enceinte de 22 SA, fœtus masculin avec microcéphalie. Elle a une scoliose.', 'fr');
  expect(index(b) === 1 && b.rows.some(r => r.Option === 'Grossesse' && r.Disease1 === 'microcéphalie'), JSON.stringify(b.rows.map(r => [r.Name, r.Disease1])));
});

// the rule shared with the Phénotype HPO window (js/phenotype-core.js)
unit('hasFreeColumn and commentWithHpo: the comment holds the signs present not pinned, the rest of it as written', () => {
  const ph = { diseases: [], hpo: [
    { id: 'HP:1', label: 'Scoliose', labelEn: 'Scoliosis', status: 'present', pin: false },
    { id: 'HP:2', label: 'Petit nez court, triangulaire', labelEn: 'Short nose', status: 'present', pin: false },
    { id: 'HP:3', label: 'Strabisme', labelEn: 'Strabismus', status: 'present', pin: true },
    { id: 'HP:4', label: 'Microcéphalie', labelEn: 'Microcephaly', status: 'excluded', pin: false }] };
  expect(E.hasFreeColumn(ph, [{ name: 'cancer_sein' }]) && !E.hasFreeColumn(ph, [{ name: 'a' }, { name: 'b' }]), 'free column');
  const cases = [['', 'Scoliose (HPO), Petit nez court, triangulaire (HPO)'], ['suivie,AVP', 'suivie,AVP, Scoliose (HPO), Petit nez court, triangulaire (HPO)'],
    ['suivie, Scoliose (HPO), Strabisme (HPO), Petit nez court, triangulaire (HPO), Ancien (HPO)', 'suivie, Scoliose (HPO), Petit nez court, triangulaire (HPO)']];
  for (const [c, want] of cases) { const got = E.commentWithHpo(c, ph, 'fr'); expect(got === want, JSON.stringify([c, got])); }
  expect(E.commentWithHpo('suivie, Scoliose (HPO)', { diseases: [], hpo: [] }, 'fr', ph) === 'suivie', 'a sign removed');
  expect(E.commentWithHpo('', ph, 'en') === 'Scoliosis (HPO), Short nose (HPO)', 'English');
});

// ---- 2. every text known to the repository: the same reading with the engine, but for the signs
function allTexts() {
  const texts = [];
  const add = (dir, re) => fs.readdirSync(dir).filter(f => re.test(f)).forEach(f => texts.push([path.basename(dir) + '/' + f, fs.readFileSync(path.join(dir, f), 'utf8')]));
  add(path.join(__dirname, 'free-text-corpus'), /^\d.*\.txt$/);
  add(path.join(__dirname, 'hpo-corpus'), /^\d.*\.txt$/);
  add(path.join(__dirname, 'fixtures'), /\.txt$/);
  const src = fs.readFileSync(path.join(__dirname, 'free_text.js'), 'utf8');
  for (const m of src.matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n]){12,}?)\1/g)) texts.push(['free_text.js', m[2].replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\(.)/g, '$1')]);
  return texts.filter(([n]) => !/\.(expected|attendu)\.txt$/.test(n));
}
// the signs taken out: the phenotype, the columns Pathologie filled with a sign (nothing was there without the
// engine), the comment's "... (HPO)"
const withoutSigns = (r, base) => {
  const x = Object.assign({}, r); delete x.phenotype;
  const labels = ((r.phenotype && r.phenotype.hpo) || []).map(h => [h.label, h.labelEn]).flat();
  for (let j = 1; j <= 3; j++) if (!(base && base['Disease' + j]) && labels.includes(x['Disease' + j]) && x['Age' + j] === '') { x['Disease' + j] = base ? base['Disease' + j] : ''; x['Age' + j] = base ? base['Age' + j] : ''; }
  if (x.comment != null) {
    let c = String(x.comment);
    for (const l of labels) for (const said of ['pas de ' + l + ' (HPO)', 'no ' + l + ' (HPO)', l + ' (HPO)']) c = c.split(said).join('');
    c = c.split(/\s*,\s*/).filter(Boolean).join(', ');
    if (c || (base && base.comment != null)) x.comment = c; else delete x.comment;
  }
  return x;
};
unit('every text of the repository: the same rows, preview and list with the engine, but for the HPO signs', () => {
  const strip = (p, base) => JSON.stringify({
    rows: p.rows.map((r, i) => withoutSigns(r, base ? base.rows[i] : null)),
    lines: p.lines.map(l => ({ name: l.name, isNew: l.isNew, details: l.details.filter(d => !/\(HPO\)$/.test(d)) })).filter(l => l.isNew || l.details.length),
    unhandled: p.unhandled.filter(u => u.reason !== 'hpo').map(u => ({ text: u.text, reason: u.reason, places: u.places })),       // what is shown
  });
  const bad = [];
  let n = 0, withSigns = 0;
  for (const [name, text] of allTexts()) for (const lc of ['fr', 'en']) {
    n++;
    const a = planFamilyText(LG[lc].D, parseFamilyText(text), ctxOf(lc)), b = plan(text, lc);
    if (strip(a, a) !== strip(b, a)) bad.push(name + ' (' + lc + '): ' + text.slice(0, 80).replace(/\s+/g, ' '));
    if (b.rows.some(r => r.phenotype)) withSigns++;
  }
  expect(!bad.length, bad.length + ' texts read otherwise:\n       ' + bad.slice(0, 8).join('\n       '));
  expect(n > 700 && withSigns > 100, n + ' readings, ' + withSigns + ' with signs');
});

let failed = 0;
for (const u of units) {
  try { u.fn(); console.log('ok   ' + u.name); }
  catch (e) { failed++; console.log('FAIL ' + u.name + ' ' + e.message); }
}
console.log(`${units.length - failed}/${units.length} without a browser`);

// ---- 3. in the tool
if (url) (async () => {
  const { chromium, openTool } = require('./harness');
  const b = await chromium.launch();
  const tests = [];
  const test = (name, lang, fn) => tests.push({ name, lang, fn });
  const data = (page) => page.evaluate(() => JSON.parse(JSON.stringify(hot.getSourceData())));
  test('GeneTree: the signs in the preview, then in the rows: free columns (drawn), else the comment', 'fr', async (page) => {
    await page.fill('#freeText', "Elle présente une épilepsie. Pas de microcéphalie. Son frère a une surdité de perception. Possible ptosis.");
    await page.click('#freeTextAnalyse');
    // read at once without the signs, then again once the catalogue is there
    await page.waitForFunction(() => /\(HPO\)/.test(document.querySelector('#freeTextResult').textContent) && !document.querySelector('.freeTextHpoWait'), null, { timeout: 30000 });
    const preview = await page.textContent('#freeTextResult');
    expect(/Consultant\(e\) : .*Épilepsie \(HPO\), pas de Microcéphalie \(HPO\)/.test(preview) && /Frère \(nouveau\) : surdité de perception, Hypoacousie de perception \(HPO\)/.test(preview) && /ptosis \(signe HPO/.test(preview), preview);
    const before = await page.evaluate(() => document.querySelector('#pedigrees svg').textContent);
    await page.click('#freeTextApply');
    await page.waitForFunction(() => hot.getSourceData().some(r => r.phenotype), null, { timeout: 15000 });
    const d = await data(page);
    const idx = d.find(r => r.proband === true || r.proband === 'true'), bro = d.find(r => r.Name === 'Frère');
    expect(idx.phenotype.hpo.map(h => h.id + h.status).join() === 'HP:0001250present,HP:0000252excluded', JSON.stringify(idx.phenotype));
    // the diseases written as the text says them ("épilepsie", "surdité de perception"), their signs pinned;
    // the excluded sign in the record only: not in the comment, not drawn
    expect(bro.phenotype.hpo[0].id === 'HP:0000407' && bro.phenotype.hpo[0].pin === true && bro.Disease1 === 'surdité de perception' && idx.Disease1 === 'épilepsie' && !idx.Disease2, JSON.stringify([idx, bro]));
    expect(!idx.comment, idx.comment);
    const after = await page.evaluate(() => document.querySelector('#pedigrees svg').textContent);
    expect(/épilepsie/i.test(after) && !/Microcéphalie/i.test(after) && /Frère/.test(after) && before !== after, after);
  });
  test('GeneTree: an oncology letter read as before (the courrier fixture: the same rows, no sign)', 'fr', async (page) => {
    const text = fs.readFileSync(path.join(__dirname, 'fixtures/courrier-oncogenetique.txt'), 'utf8');
    await page.fill('#freeText', text);
    await page.click('#freeTextAnalyse');
    await page.waitForSelector('#freeTextApply', { state: 'visible', timeout: 30000 });
    await page.waitForFunction(() => !document.querySelector('.freeTextHpoWait'), null, { timeout: 30000 });
    await page.click('#freeTextApply');
    await page.waitForTimeout(800);
    const d = await data(page), want = require('./fixtures/courrier-oncogenetique.json').map((r, i) => i ? r : Object.assign({}, r, { Name: 'DUPONT Marie' }));   // her name, in the place of "Consultant(e)"
    const key = r => [r.Name, r.Sex, r.Deceased, r.Age, r.Disease1, r.Age1, r.Disease2, r.Age2, r.Disease3, r.Age3].join('|');
    expect(JSON.stringify(d.map(key)) === JSON.stringify(want.map(key)), JSON.stringify(d.map(key)));
    expect(!d.some(r => r.phenotype && r.phenotype.hpo && r.phenotype.hpo.length), 'no sign');
  });
  test('GeneTree in English', 'eng', async (page) => {
    await page.fill('#freeText', 'Her brother has epilepsy.');
    await page.click('#freeTextAnalyse');
    await page.waitForFunction(() => /\(HPO\)/.test(document.querySelector('#freeTextResult').textContent), null, { timeout: 30000 });
    expect(/Seizure \(HPO\)/.test(await page.textContent('#freeTextResult')), await page.textContent('#freeTextResult'));
  });
  test('GeneTree, drawing: the comment cut into lines (4 at most, "…"), its HPO signs counted; the table keeps it whole', 'fr', async (page) => {
    const lines = () => page.evaluate(() => [...document.querySelectorAll('#pedigrees .ped_comment')].map(t => [...t.querySelectorAll('tspan')].map(x => x.textContent)));
    const long = 'suivie en neurologie depuis 2015 pour des céphalées, IRM normale en 2019, bilan ophtalmologique prévu au printemps prochain';
    await page.evaluate(c => { hot.setDataAtRowProp([[0, 'comment', c]]); }, long);
    await page.waitForTimeout(600);
    let l = (await lines())[0];
    expect(l.length === 4 && l.every(x => x.length <= 15) && /…$/.test(l[3]) && l[0] === 'suivie en', JSON.stringify(l));
    expect((await data(page))[0].comment === long, 'the table keeps the comment');
    // the clinical letter of the HPO corpus: three signs in the columns, the others counted
    await page.fill('#freeText', fs.readFileSync(path.join(__dirname, 'hpo-corpus/01-neuro-consultation.txt'), 'utf8'));
    await page.click('#freeTextAnalyse');
    await page.waitForFunction(() => /\(HPO\)/.test(document.querySelector('#freeTextResult').textContent) && !document.querySelector('.freeTextHpoWait'), null, { timeout: 30000 });
    await page.click('#freeTextApply');
    await page.waitForTimeout(800);
    const idx = (await data(page)).find(r => r.proband === true || r.proband === 'true');
    const n = (String(idx.comment).match(/\(HPO\)/g) || []).length;
    // the count on a last line of its own, never cut; the rest of the comment on three lines
    l = (await lines()).find(x => x.join(' ').includes('signes HPO'));
    expect(n === 7 && l && l.length === 4 && l[3] === '+ 7 signes HPO' && /…$/.test(l[2]) && !/Hyperréflexie/.test(l.join(' ')), JSON.stringify([idx.comment, l]));
  });
  test('GeneTree: a sign read in the name of a disease told once in the clinical history; the sign of someone not placed is not the index case\'s', 'fr', async (page) => {
    const read = async (text) => {
      await page.fill('#freeText', text);
      await page.click('#freeTextAnalyse');
      await page.waitForFunction(() => /\(HPO\)/.test(document.querySelector('#freeTextResult').textContent) && !document.querySelector('.freeTextHpoWait'), null, { timeout: 30000 });
      await page.click('#freeTextApply');
      await page.waitForTimeout(800);
      return page.evaluate(() => document.getElementById('story').innerText);
    };
    const story = await read("Enfant de 4 ans, vu pour une surdité bilatérale. Il a un frère épileptique. Son premier enfant, issu d'une première union, a une fente palatine.");
    expect(/surdité bilatérale/.test(story) && !/hypoacousie/i.test(story), story);
    expect(/présentant une épilepsie/.test(story) && !/épileptique|fente/.test(story), story);
  });
  test('GeneTree: the catalogue not reachable: the text read as before, no sign, no error', 'fr', async (page) => {
    await page.route('**/data/phenotype-catalog.json', r => r.abort());
    await page.evaluate(() => console.warn = () => {});
    await page.fill('#freeText', 'Son frère a une épilepsie.');
    await page.click('#freeTextAnalyse');
    expect(/Frère \(nouveau\) : épilepsie$/.test((await page.textContent('.freeTextLine')).trim()), await page.textContent('#freeTextResult'));
    await page.waitForFunction(() => !document.querySelector('.freeTextHpoWait'), null, { timeout: 30000 });
    await page.click('#freeTextApply');
    await page.waitForTimeout(500);
    const d = await data(page);
    expect(d.find(r => r.Name === 'Frère').Disease1 === 'épilepsie' && !d.some(r => r.phenotype), JSON.stringify(d));
  });
  for (const t of tests) {
    const { ctx, page, errors } = await openTool(b, url, t.lang);
    try { await t.fn(page); expect(!errors.length, 'page errors: ' + errors.join(' | ')); console.log('PASS ' + t.name); }
    catch (e) { failed++; console.log('FAIL ' + t.name + '\n     ' + e.message.slice(0, 600)); }
    await ctx.close();
  }
  await b.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})(); else process.exit(failed ? 1 : 0);
