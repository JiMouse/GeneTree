// Complex families, and consultations outside cancer genetics: several unions, a couple without a child, related couples,
// in js/family.js, in the clinical history (storyFamily in js/main.js, lang/story.*.js) and, with a url, in the tool.
//   node complex_families.js [http://localhost:8000/GeneTree/tool.html]
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '../..');
const F = require(path.join(ROOT, 'js/family.js'));
const url = process.argv[2];
const expect = (c, m) => { if (!c) throw new Error(m); };
const same = (got, want) => { if (String(got) !== String(want)) throw new Error('\n     got  ' + got + '\n     want ' + want); };
let failed = 0;
const unit = (name, fn) => { try { fn(); console.log('PASS ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); } };

// the clinical history without a page, as in story_relatives.js
function tool(code) {
  const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : any), apply: () => any, construct: () => any });
  const ctx = { console, window: any, document: any, $: any, jQuery: any, navigator: {}, localStorage: any, setTimeout() {}, alert() {}, d3: any,
    hot: any, family: F, gtHistory: any, colsDiseases: ['Disease1', 'Disease2', 'Disease3'], colsAges: ['Age1', 'Age2', 'Age3'] };
  vm.createContext(ctx);
  for (const f of [`lang/lang.${code}.js`, `lang/story.${code}.js`, 'js/gene-tests.js', 'js/oncology.js', 'js/biometry-core.js', 'js/measures.js', 'js/main.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return ctx;
}
const fr = tool('fr'), eng = tool('eng');
const story = (t, ds) => t.buildStoryText(t.storyFamily(JSON.parse(JSON.stringify(ds)), F)).split('<br>').map(s => s.trim());
const P = (name, sex, father, mother, more) => Object.assign({ name: String(name), sex, yob: '', age: '' }, father ? { father: String(father), mother: String(mother) } : { top_level: true }, more);
// 1 the index case, 2-3 her parents, 4-5 the father's parents, 6 a paternal uncle, 7 his wife, 8 their son
const base = (...others) => [P(1, 'F', 2, 3, { proband: true }), P(2, 'M', 4, 5), P(3, 'F'), P(4, 'M'), P(5, 'F'), P(6, 'M', 4, 5), P(7, 'F'), P(8, 'M', 6, 7)].concat(others);

unit('a child with the partner named, of someone who has had two; the first partner by default', () => {
  const ds = base(P(20, 'M'), P(21, 'M', 20, 1), P(22, 'M'), P(23, 'F', 22, 1));
  same(F.addChild(ds, '1', 'F', 1, undefined, '22')[0].father, '22');
  same(F.addChild(ds, '1', 'F', 1)[0].father, '20');
});
unit('a partner without a child: a "SansEnfant" row, which leaves with their first child', () => {
  const ds = base(), [q, c] = F.addPartner(ds, '1', true);
  expect(c.no_children && !c.ongoing && c.mother === '1' && c.father === q.name && F.partnersOf(ds, '1').join() === q.name, JSON.stringify(c));
  F.addChild(ds, '1', 'M', 1);
  expect(!ds.some(p => p.no_children) && F.childrenOf(ds, '1').length === 1, JSON.stringify(ds.slice(0, 3)));
});
unit('clinical history: the index case related to the partner, in the tree; a couple without a child', () => {
  const ds = base({ name: '9', sex: 'U', no_children: true, father: '8', mother: '1' });
  same(story(fr, ds)[2], 'Elle est apparentée à son conjoint (cousins germains).');
  same(story(eng, ds).find(l => /relative/.test(l)), 'Her partner is a relative (first cousins).');
  expect(!/rossesse/.test(story(fr, ds).join()), 'a pregnancy told');
});
unit('clinical history: the parents related, in the tree or by the box "Consanguins" alone', () => {
  const ds = [P(1, 'M', 2, 3, { proband: true }), P(2, 'M', 4, 5), P(3, 'F', 6, 7), P(4, 'M', 10, 11), P(5, 'F'), P(6, 'M'), P(7, 'F', 12, 13), P(10, 'M', 14, 15), P(11, 'F'), P(12, 'M', 14, 15), P(13, 'F'), P(14, 'M'), P(15, 'F')];
  expect(story(fr, ds).includes('Ses parents sont apparentés (cousins issus de germains).'), story(fr, ds).join('\n'));
  const box = base(); box[1].consanguineous = '3';
  expect(story(fr, box).includes('Ses parents sont apparentés.') && story(eng, box).includes('Her parents are related.'), story(fr, box).join('\n'));
  expect(!/apparenté/.test(story(fr, base()).join()), 'told of an unrelated couple');
});
unit('clinical history: the partner of the index case, with a disease only', () => {
  const ds = base(P(20, 'M', 0, 0, { age: '32', 'épilepsie_diagnosis_age': '12' }), P(21, 'M', 20, 1));
  expect(/^Son conjoint est âgé de 32 ans\. Il présente une épilepsie diagnostiquée à 12 ans\.$/.test(story(fr, ds)[2]), story(fr, ds).join('\n'));
  same(story(fr, base(P(20, 'M', 0, 0, { age: '32' }), P(21, 'M', 20, 1))).filter(l => /conjoint/.test(l)).length, 0);
});
unit('clinical history: the children of two unions told apart', () => {
  const ds = base(P(20, 'M'), P(21, 'M', 20, 1), P(24, 'M', 20, 1), P(22, 'M'), P(23, 'F', 22, 1, { age: '3' }));
  same(story(fr, ds)[1], 'Elle a trois enfants de deux unions : deux fils ; une fille (3 ans).');
});
unit('clinical history: the age at death is not told as the age of a diagnosis, but for a cancer', () => {
  const dead = (k) => story(fr, base().map(p => p.name === '4' ? Object.assign(p, { status: '1', age: '62', death_cause: k, [k + '_diagnosis_age']: '62' }) : p)).find(l => /grand-père/.test(l));
  same(dead('maladie de Huntington'), "Son grand-père paternel est décédé à 62 ans d'une maladie de Huntington.");
  expect(/diagnostiqué à 62 ans/.test(dead('cancer_colon')), dead('cancer_colon'));
});
unit('clinical history: "mort subite" in the comment, not after "pas de pathologie notable"', () => {
  same(story(fr, base().map(p => p.name === '2' ? Object.assign(p, { status: '1', age: '39', comment: 'mort subite' }) : p)).find(l => /^Son père/.test(l)).split(' Il ')[0], 'Son père est décédé à 39 ans (mort subite).');
});
unit('colours: the diseases added are far from one another', () => {
  let list = []; for (let i = 0; i < 12; i++) list.push({ type: 'd' + i, colour: fr.newDiseaseColour(list) });
  same(new Set(list.map(d => d.colour)).size, 12);
  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), far = (a, b) => Math.hypot(...rgb(a).map((x, i) => x - rgb(b)[i]));
  list.forEach((a, i) => list.slice(0, i).forEach(b => expect(far(a.colour, b.colour) > 60, a.colour + ' and ' + b.colour)));
});

unit('clinical history: related parents, a relative who is also a parent of the index case is named, not told again', () => {
  // the father is the brother of the maternal grandmother
  const ds = [P(1, 'M', 2, 3, { proband: true, age: '5', yob: '2021' }), P(2, 'M', 4, 5), P(3, 'F', 7, 6), P(4, 'M'), P(5, 'F'), P(6, 'F', 4, 5), P(7, 'M'), P(8, 'M', 2, 3)];
  const f = story(fr, ds), e = story(eng, ds);
  expect(f.includes('Ses parents sont apparentés (oncle et nièce).'), f.join('\n'));
  expect(f.some(l => /^Sa grand-mère maternelle .* : un frère \(père du consultant\)\.$/.test(l)) && f.some(l => /^Son père .* : une sœur \(grand-mère maternelle du consultant\)\.$/.test(l)), f.join('\n'));
  expect(e.some(l => /a brother \(father of the consultand\)\./.test(l)), e.join('\n'));
  expect(f.join(' ').split("L'enfant").length === 2, 'the index case told twice: ' + f.join('\n'));
});
unit('clinical history: a father and his daughter', () => {
  const ds = [P(1, 'M', 2, 3, { proband: true, age: '4' }), P(2, 'M'), P(3, 'F', 2, 4), P(4, 'F'), P(5, 'F', 2, 4)], f = story(fr, ds);
  expect(f.includes('Ses parents sont apparentés (père et fille).') && f.some(l => /une sœur de père \(mère du consultant\)/.test(l)) && f.some(l => /un frère de père \(le consultant\)/.test(l)), f.join('\n'));
  expect(story(eng, ds).includes('His parents are related (father and daughter).'), story(eng, ds).join('\n'));
});
unit('clinical history: the affected family of the partner, which no other line told', () => {
  // 20 the partner: his father a carrier, his brother and his nephew with cystic fibrosis, a half-sister, a son of another union
  const ds = base(P(20, 'M', 30, 31), P(21, 'M', 20, 1), P(30, 'M', 0, 0, { carrier: true }), P(31, 'F'), P(32, 'M', 30, 31, { status: '1', age: '24', 'mucoviscidose_diagnosis_age': '0' }),
    P(33, 'F', 30, 31), P(34, 'M'), P(35, 'M', 34, 33, { age: '6', 'mucoviscidose_diagnosis_age': '' }), P(36, 'F', 30, 37, { comment: 'test négatif' }), P(37, 'F'), P(38, 'F'), P(39, 'M', 20, 38, { status: '1', age: '12', comment: 'mort subite' }));
  same(story(fr, ds).filter(l => /conjoint/.test(l)).join('|'), ['Le père de son conjoint est conducteur.', 'Un fils de son conjoint (autre union) est décédé à 12 ans (mort subite).',
    'Un frère de son conjoint est décédé à 24 ans. Il avait présenté une mucoviscidose diagnostiquée avant 1 an.', 'Une sœur de père de son conjoint : test négatif.', 'Un neveu de son conjoint est âgé de 6 ans. Il présente une mucoviscidose.'].join('|'));
  same(story(eng, ds).filter(l => /partner/.test(l)).length, 5);
  expect(story(eng, ds).includes('The father of her partner is a carrier.'), story(eng, ds).join('\n'));
  // related partners: the family they share is not told twice
  const cousins = base(P(21, 'M', 8, 1)); cousins.find(p => p.name === '6')['mucoviscidose_diagnosis_age'] = '';
  expect(!story(fr, cousins).some(l => /(?:père|oncle) .*de son conjoint/.test(l)), story(fr, cousins).join('\n'));
});
unit('clinical history: carriers, adoption, gamete donors, from the boxes of the sheet', () => {
  const ds = base(P(9, 'M', 2, 3, { adopted_in: true, age: '2' }), P(10, 'M', 2, 3, { adopted_out: true }));
  Object.assign(ds[0], { carrier: true, copy_number: 'het' }); Object.assign(ds[1], { donor_type: 'sperm' }); Object.assign(ds[2], { carrier: true, comment: 'conductrice DMD' }); Object.assign(ds[4], { obligate: true });
  const f = story(fr, ds), e = story(eng, ds);
  expect(/ Elle est conductrice, à l'état hétérozygote\. Elle est née d'un don de sperme\.$/.test(f[0]) && /un frère \(2 ans, adopté\), un frère \(confié à l'adoption\)/.test(f[1]), f.join('\n'));
  expect(f.some(l => /^Le donneur de sperme : antécédents non renseignés\./.test(l)) && f.includes('Sa grand-mère paternelle est conductrice.'), f.join('\n'));
  expect(!/Elle est conductrice/.test(f.find(l => /^Sa mère/.test(l))), 'a carrier told twice: ' + f.join('\n'));
  expect(/ She is a carrier \(heterozygous\)\. She was born of a sperm donation\.$/.test(e[0]) && e.some(l => /^The sperm donor: medical history not documented\./.test(l)) && e.includes('Her paternal grandmother is a carrier.'), e.join('\n'));
});
unit('clinical history: a parent who is a donor is not "son père"; a half-brother born of a donation; the marks of an unborn child', () => {
  const ds = base(P(20, 'M', 21, 3), P(21, 'M', undefined, undefined, { donor_type: 'sperm' }), P(22, 'U', 2, 3, { termination: true, comment: '22 SA' }));
  const f = story(fr, ds), e = story(eng, ds);
  expect(/Elle a un frère de mère \(né d'un don de sperme\)\./.test(f.join(' ')) && /a half-brother on her mother's side \(born of a sperm donation\)\./.test(e.join(' ')), f.concat(e).join('\n'));
  expect(/Ses parents ont eu une interruption médicale de grossesse à 22 SA\./.test(f.join(' ')) && /Her parents had one termination \(22 weeks\)\./.test(e.join(' ')), f.concat(e).join('\n'));
});
unit('clinical history: two sisters, the grandmothers: their link told once; twins of whom the same is known told together', () => {
  const ds = [P(1, 'F', 2, 3, { proband: true }), P(2, 'M', 4, 5), P(3, 'F', 6, 7), P(4, 'M'), P(5, 'F', 8, 9), P(6, 'M'), P(7, 'F', 8, 9), P(8, 'M'), P(9, 'F'),
    P(30, 'M', 4, 5, { mztwin: '1', yob: '2000', age: '26' }), P(31, 'M', 4, 5, { mztwin: '1', yob: '2000', age: '26' })];
  const f = story(fr, ds), e = story(eng, ds);
  same(f.filter(l => /^Sa grand-mère/.test(l)).length, 1); same(e.filter(l => /^Her (?:pat|mat)ernal grandmother/.test(l)).length, 1);
  expect(/deux frères jumeaux monozygotes nés en 2000 \(26 ans\)/.test(f.join(' ')) && /two monozygotic twin brothers born in 2000 \(26 years old\)/.test(e.join(' ')), f.concat(e).join('\n'));
  // not the same: each on his own, as before
  ds[9].comment = 'AVC'; expect(/jumeau monozygote.*jumeau monozygote/.test(story(fr, ds).join(' ')), story(fr, ds).join('\n'));
});
unit('clinical history: a donor, a surrogate are not partners', () => {
  const ds = [P(1, 'F', 2, 3, { proband: true }), P(2, 'M'), P(3, 'F'), P(4, 'M', undefined, undefined, { donor_type: 'sperm', cancer_colon_diagnosis_age: '40' }), P(5, 'M', undefined, undefined, { cancer_prostate_diagnosis_age: '60' }), P(6, 'M', 4, 1), P(7, 'M', 4, 1), P(8, 'F', 5, 1)];
  const f = story(fr, ds), e = story(eng, ds);
  expect(f.includes('Don de sperme : deux fils.') && f.some(l => /^Le donneur a présenté un cancer du côlon/.test(l)) && f.some(l => /^Son conjoint a présenté un cancer de la prostate/.test(l)) && !f.some(l => /un de ses conjoints/i.test(l)), f.join('\n'));
  expect(e.includes('Sperm donation: 2 sons.') && e.some(l => /^The donor had a? ?col/i.test(l) || /^The donor /.test(l)) && !e.some(l => /One of her partners/.test(l)), e.join('\n'));
});
unit('clinical history: two brothers married to two sisters: their child told once; double first cousins; twins of the family', () => {
  const ds = [P(1, 'M', 2, 3, { proband: true }), P(2, 'M', 4, 5), P(3, 'F', 6, 7), P(4, 'M', 10, 11), P(5, 'F', 12, 13), P(6, 'M', 10, 11), P(7, 'F', 12, 13), P(10, 'M'), P(11, 'F'), P(12, 'M'), P(13, 'F'),
    P(20, 'M', 4, 5), P(21, 'F', 6, 7), P(22, 'F', 20, 21, { age: '1', 'surdité_diagnosis_age': '0' }), P(23, 'M', 2, 3, { mztwin: '1' }), P(24, 'M', 2, 3, { mztwin: '1' })];
  const f = story(fr, ds);
  expect(f.includes('Ses parents sont apparentés (doubles cousins germains).') && story(eng, ds).includes('His parents are related (double first cousins).'), f.join('\n'));
  same(f.join(' ').split('surdité').length - 1, 1); expect(/une fille \(déjà citée\)/.test(f.join(' ')) && /a daughter \(already mentioned\)/.test(story(eng, ds).join(' ')), f.join('\n'));
  same(f[1], "Il est issu d'une fratrie de trois enfants : deux frères jumeaux monozygotes.");
});
unit('clinical history: a disease found before one year is not said to be the cause of a death before one year, unless written', () => {
  const ds = base(P(9, 'M', 2, 3, { status: '1', age: '0', 'épilepsie_diagnosis_age': '0' }));
  expect(/un frère décédé avant 1 an, ayant présenté une épilepsie/.test(story(fr, ds)[1]) && /died before the age of 1, with a history of épilepsie/.test(story(eng, ds).join(' ')), story(fr, ds)[1] + story(eng, ds).join(' '));
  ds[8].death_cause = 'épilepsie'; expect(/décédé avant 1 an d'une épilepsie/.test(story(fr, ds)[1]), story(fr, ds)[1]);
});
unit('clinical history: a parent of whom only a comment is known: a sentence, not a name and brackets', () => {
  const ds = base(); ds[1].comment = 'AVC : vers 60 ans'; ds[2].comment = 'goitre'; ds[2].age = '60';
  const f = story(fr, ds), e = story(eng, ds.map(p => p.name === '2' ? Object.assign({}, p, { comment: 'stroke: around 60' }) : p));
  expect(f.some(l => /^Son père : AVC, vers 60 ans\. Il est issu/.test(l)) && f.includes('Sa mère est âgée de 60 ans (goitre).') && e.some(l => /^Her father: stroke, around 60\./.test(l)), f.concat(e).join('\n'));
});
unit('clinical history: the term and the reason of a termination or a stillbirth', () => {
  const ds = base(P(20, 'M'), P(21, 'M', 20, 1), P(22, 'U', 20, 1, { termination: true, comment: '23 SA, trisomie 21', 'trisomie 21_diagnosis_age': '' }), P(23, 'U', 20, 1, { miscarriage: true }), P(24, 'U', 20, 1, { miscarriage: true, comment: '9 SA' }),
    P(25, 'U', 2, 3, { stillbirth: true, comment: '32 SA' }));
  same(story(fr, ds)[1], 'Ses parents ont eu une mort fœtale in utero à 32 SA.');
  same(story(fr, ds)[2], 'Elle a un fils, 2 fausses-couches (dont 1 : 9 SA), 1 IMG (23 SA, trisomie 21).');
  expect(/one termination \(23 weeks, trisomie 21\)/.test(story(eng, ds).join(' ')) && /one stillbirth \(32 weeks\)/.test(story(eng, ds).join(' ')), story(eng, ds).join('\n'));
});
const L = require(path.join(ROOT, 'js/layout.js'));
unit('drawing: a parent and a child with a child together, on two generations; nobody where their line comes down', () => {
  const father = L.compute([P(1, 'M', 2, 3, { proband: true }), P(2, 'M'), P(3, 'F', 2, 4), P(4, 'F'), P(5, 'F', 2, 4, { yob: '1990' })]);
  same([1, 2, 3, 4, 5].map(n => father.gen[n]).join(), '2,0,1,0,1');
  expect(father.x[3] < father.x[5] && father.x[2] < father.x[4], JSON.stringify(father.x));
  const mother = L.compute([P(1, 'F', 2, 3, { proband: true }), P(2, 'M', 9, 3), P(3, 'F', 4, 5), P(4, 'M'), P(5, 'F'), P(9, 'M'), P(10, 'F', 9, 3), P(11, 'M', 2, 3)]);
  same([1, 2, 3, 4].map(n => mother.gen[n]).join(), '3,2,1,0');
});
unit('drawing: both parents married again, one of them twice: everyone beside his or her partner', () => {
  const r = L.compute([P(1, 'M', 2, 3, { proband: true }), P(2, 'M'), P(3, 'F'), P(30, 'F'), P(31, 'F', 2, 30), P(33, 'F'), P(34, 'M', 2, 33), P(40, 'M'), P(41, 'M', 40, 3)]);
  const row = r.order[0].find(b => b.length === 5), at = n => row.indexOf(String(n)), over = [[2, 3], [2, 30], [2, 33], [40, 3]].reduce((n, [a, b]) => n + Math.abs(at(a) - at(b)) - 1, 0);
  same(over, 1);
});

if (!url) { console.log(failed ? failed + ' failed' : 'all passed'); process.exit(failed ? 1 : 0); }
(async () => {
  const { chromium, openTool } = require('./harness');
  const b = await chromium.launch();
  const test = async (name, fn) => {
    const { ctx, page, errors } = await openTool(b, url, 'fr');
    try { await fn(page); expect(!errors.length, 'page errors: ' + errors.join(' | ')); console.log('PASS ' + name); }
    catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e.message).slice(0, 700)); }
    await ctx.close();
  };
  const click = async (page, name) => {
    const s = await page.evaluate(n => { const g = $('#pedigree .diagram > g').filter(function () { const x = this.__data__; return x && x.data && !x.data.hidden && String(x.data.name) === n; }).get(0); g.scrollIntoView({ block: 'center' }); const r = g.querySelector('path').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, name);
    await page.mouse.click(s.x, s.y); await page.waitForTimeout(350);
  };
  const menu = async (page, label) => { await page.locator('#node_menu .nm-btn', { hasText: label }).first().click(); await page.waitForTimeout(500); };
  const rows = (page) => page.evaluate(() => hot.getSourceData().map(r => ({ id: String(r.IndivID), name: r.Name, father: String(r.FathID), mother: String(r.MothID), sex: r.Sex, option: r.Option || '' })));
  const told = (page) => page.evaluate(() => document.getElementById('story').innerText);

  await test('an uncle in one click from the father; his son linked to the index case: related, no pregnancy; the whole family in view', async (page) => {
    await click(page, '2'); await menu(page, 'Frère'); await page.keyboard.press('Escape');       // the father has no parents in the tree
    let r = await rows(page); const uncle = r.find(x => /^Oncle pat/.test(x.name));
    expect(uncle && uncle.father !== '0' && r.find(x => x.id === '2').father === uncle.father, JSON.stringify(r));
    await click(page, uncle.id); await menu(page, 'Fils'); await page.keyboard.press('Escape');
    const cousin = (await rows(page)).find(x => x.father === uncle.id);
    await click(page, '1'); await menu(page, 'Lier à un conjoint existant'); await click(page, cousin.id); await page.waitForTimeout(500);
    r = await rows(page);
    expect(r.some(x => x.option === 'SansEnfant' && x.father === cousin.id && x.mother === '1') && !r.some(x => x.option === 'Grossesse'), JSON.stringify(r));
    expect(/apparentée à son conjoint \(cousins germains\)/.test(await told(page)) && !/rossesse/.test(await told(page)), await told(page));
    await click(page, '1'); await menu(page, 'Fille');
    r = await rows(page);
    expect(!r.some(x => x.option === 'SansEnfant') && r.some(x => x.father === cousin.id && x.mother === '1' && x.sex === 'F'), JSON.stringify(r));
    expect(await page.evaluate(() => gtZoom.fitsInView(opts) && !gtZoom.userMoved), 'someone outside the drawing area');
  });

  await test('two unions: the partner of the next child chosen in the menu', async (page) => {
    await click(page, '1'); await menu(page, 'Conjoint et un enfant'); await menu(page, 'Conjoint sans enfant');
    const partners = await page.evaluate(() => $('#node_menu .nm-with .nm-choice').map(function () { return $(this).attr('data-partner') + ($(this).hasClass('nm-on') ? '*' : ''); }).get());
    const last = (await rows(page)).find(x => x.option === 'SansEnfant').father;
    expect(partners.length === 2 && partners.includes(last + '*'), 'the last one added is not chosen: ' + partners);
    await page.locator('#node_menu > .nm-row .nm-m', { hasText: /^Fils$/ }).click(); await page.waitForTimeout(500);
    const first = partners.find(p => p !== last + '*').replace('*', '');
    await page.locator(`#node_menu .nm-with [data-partner="${first}"]`).click();
    await page.locator('#node_menu > .nm-row .nm-f', { hasText: /^Fille$/ }).click(); await page.waitForTimeout(500);
    const r = await rows(page);
    expect(r.filter(x => x.father === last && x.sex === 'M' && x.mother === '1').length === 1 && r.filter(x => x.father === first && x.mother === '1').map(x => x.sex).sort().join('') === 'FM', JSON.stringify(r));
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    expect(/trois enfants de deux unions/.test(await told(page)), await told(page));
  });

  const LONG = [['1', 'Index', '2', '3', 'F', 'déficience intellectuelle'], ['2', 'Père', '4', '5', 'M', 'dissection aortique', '40'], ['3', 'Mère', '0', '0', 'F'],
    ['4', '', '0', '0', 'M'], ['5', '', '0', '0', 'F'], ['6', 'Oncle pat', '4', '5', 'M', "rupture d'anévrisme de l'aorte", '33'], ['7', 'Tante pat', '4', '5', 'F', 'cardiopathie congénitale opérée', '7'], ['8', 'Frère', '2', '3', 'M', 'retard global de développement']];
  await test('long names of diseases: in lines, no text over the one of the person beside; the cancers folded in the editor', async (page) => {
    await page.evaluate(l => { hot.loadData(l.map(r => ({ FamID: '1', IndivID: r[0], Name: r[1], FathID: r[2], MothID: r[3], Sex: r[4], Affected: '1', Deceased: '0', Age: '', Yob: '', Disease1: r[5] || '', Age1: r[6] || '', proband: r[0] === '1' }))); tableTreeSync.toTree(); }, LONG);
    await page.waitForTimeout(900);
    const over = await page.evaluate(() => {
      const all = $('#pedigree .diagram > g').filter(function () { return this.__data__ && !this.__data__.data.hidden; }).get().map(g => ({ who: g.__data__.data.name, boxes: [...g.querySelectorAll('.indi_details')].map(t => t.getBoundingClientRect()).filter(r => r.width) })), out = [];
      all.forEach((a, i) => all.slice(0, i).forEach(c => a.boxes.forEach(p => c.boxes.forEach(q => { if (p.left < q.right - 1 && p.right > q.left + 1 && p.top < q.bottom - 2 && p.bottom > q.top + 2) out.push(a.who + '/' + c.who); }))));
      return out;
    });
    expect(!over.length, 'texts over each other: ' + over);
    const text = await page.evaluate(() => $('#pedigree .indi_details').map(function () { return this.textContent; }).get());
    expect(text.includes("rupture d'anévrisme de l'aorte: 33"), JSON.stringify(text));
    await click(page, '1');
    const ed = await page.evaluate(() => ({ folded: $('#node_properties .nm-dx-more .nm-disease').length, open: $('#node_properties .nm-diseases > .nm-disease').length, shown: $('#node_properties .nm-dx-more').prop('open') }));
    expect(ed.folded === 14 && ed.open === 5 && !ed.shown, JSON.stringify(ed));
    expect(/Sa mère : antécédents non renseignés/.test(await told(page)) && !/cancéreuse|prédisposition/.test(await told(page)), await told(page));
  });
  const load = (page, list) => page.evaluate(l => { hot.loadData(l.map(r => ({ FamID: '1', IndivID: r[0], Name: r[1], FathID: r[2], MothID: r[3], Sex: r[4], Deceased: '0', Age: '', Yob: '', Disease1: '', Age1: '', proband: r[0] === '1' }))); tableTreeSync.toTree(); }, list);
  await test('a father and his daughter: drawn, each person once; someone among his own ancestors: said by name', async (page) => {
    await load(page, [['1', 'Index', '2', '3', 'M'], ['2', 'Père', '0', '0', 'M'], ['3', 'Mère', '2', '4', 'F'], ['4', 'GM', '0', '0', 'F']]);
    await page.waitForTimeout(600);
    const drawn = await page.evaluate(() => [...document.querySelectorAll('#pedigree .diagram > g')].filter(g => g.__data__ && !g.__data__.data.hidden).map(g => g.__data__.data.name).sort().join());
    expect(drawn === '1,2,3,4' && !await page.isVisible('#syncProblem'), drawn);
    await load(page, [['1', 'Index', '2', '3', 'M'], ['2', 'Paul', '1', '3', 'M'], ['3', 'Mère', '0', '0', 'F']]);
    await page.waitForTimeout(600);
    const said = await page.innerText('#syncProblem');
    expect(/est son propre ascendant/.test(said) && !/stack|null/.test(said), said);
  });

  await test("the partner's family, entered with the mouse: named after the partner in the table, an ill brother told in the clinical history", async (page) => {
    await click(page, '1'); await menu(page, 'Conjoint et un enfant'); await page.keyboard.press('Escape');
    const partner = (await rows(page)).find(r => r.name === 'Conjoint(e)').id;
    await click(page, partner); await menu(page, 'Frère'); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    let r = await rows(page); const names = r.map(x => x.name);
    expect(['Père-Conjoint(e)', 'Mère-Conjoint(e)', 'Frère-Conjoint(e)'].every(n => names.includes(n)), names.join());
    const at = r.findIndex(x => x.name === 'Frère-Conjoint(e)');
    await page.evaluate(i => { hot.setDataAtRowProp(i, 'Disease1', 'mucoviscidose'); }, at); await page.waitForTimeout(700);
    expect(/Un frère de son conjoint présente une mucoviscidose\./.test(await told(page)), await told(page));
    expect(await page.evaluate(() => isDefaultName('Frère-Conjoint(e)', {}) && isDefaultName('Mère-Conjoint(e)', {}) && !isDefaultName('Marie-Claude', {})), 'a default name shown on the drawing');
    await page.evaluate(() => document.getElementById('barLanguage').click()); await page.waitForTimeout(900);
    r = await rows(page); expect(r.some(x => x.name === 'Brother-Partner'), r.map(x => x.name).join());
  });

  await test('the mode HPO kept after a reload; PED and Phenopacket in view, BOADICEA and CanRisk in the menu', async (page) => {
    const seen = () => page.evaluate(() => ({ hpo: document.getElementById('myCheckHPO').checked, shown: $('[data-gt-section="table"] button:visible').map(function () { return $(this).text().trim(); }).get().filter(t => /^(BOADICEA|CanRisk|PED|Phenopacket)$/.test(t)).join() }));
    let s = await seen(); expect(!s.hpo && s.shown === 'BOADICEA,CanRisk', JSON.stringify(s));
    await page.click('#export'); await page.waitForTimeout(200);
    const cut = await page.evaluate(() => $('#exportMenu .dropdown-menu .btn:visible').filter(function () { return this.scrollWidth > this.clientWidth + 1; }).map(function () { return $(this).text().trim(); }).get());
    expect(!cut.length, 'lines cut in the menu: ' + cut); await page.click('#export');
    await page.click('#dropdownView'); await page.click('#viewHpo'); await page.keyboard.press('Escape');
    s = await seen(); expect(s.hpo && s.shown === 'PED,Phenopacket', JSON.stringify(s));
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
    s = await seen(); expect(s.hpo && s.shown === 'PED,Phenopacket', 'after a reload: ' + JSON.stringify(s));
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-gt-section="table"] [data-gt-export="savePed"]').click()]);
    expect(/ped/i.test(file.suggestedFilename()), file.suggestedFilename());
  });

  await b.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
