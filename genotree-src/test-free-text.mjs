/**
 * Free-text family history in GenoTree (src/utils/freeTextFamily.js, with GeneTree's
 * js/text-family.js): the pedigree that "Ajouter à l'arbre" would give, without a browser.
 *
 * Run with: node test-free-text.mjs   (npm run test:free-text)
 */

import { readFileSync } from 'fs';

globalThis.window = globalThis;   // text-family.js puts its functions on window
const { planFreeText, freeTextUpdated } = await import('./src/utils/freeTextFamily.js');

let failed = 0;
const test = (name, fn) => {
  try { fn(); console.log('PASS ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); }
};
const expect = (ok, msg) => { if (!ok) throw new Error(msg); };

const base = () => ({
  familyId: 'F1',
  individuals: [
    { name: 'p1', display_name: 'Père', sex: 'M', top_level: true, proband: false, status: 0 },
    { name: 'p2', display_name: 'Mère', sex: 'F', top_level: true, proband: false, status: 0, canrisk: { menarche: 12 } },
    { name: 'p3', display_name: 'Index', sex: 'F', top_level: false, proband: true, father: 'p1', mother: 'p2', status: 0,
      conditions: [{ name: 'Cancer du sein', age: 40 }], comment: 'suivie' },
  ],
});
const by = (d, n) => d.individuals.find(i => i.display_name === n);

test('date of the reader', () => expect(/^\d{4}-\d\d-\d\d$/.test(freeTextUpdated()), freeTextUpdated()));

test('no index case: nothing done', () => {
  const d = base(); d.individuals[2].proband = false;
  expect(planFreeText(d, 'Elle a une sœur.', 'fr').error === 'noProband', 'no error');
});

test('sisters, a cancer, a death; existing parents reused; other fields kept', () => {
  const r = planFreeText(base(), "Elle a 2 sœurs dont une décédée d'un cancer du sein à 45 ans. Sa mère : K ovaire à 52 ans, DCD à 60 ans.", 'fr');
  expect(r.lines.length === 3, JSON.stringify(r.lines));
  const d = r.data;
  expect(d.familyId === 'F1' && d.individuals.length === 5, d.individuals.map(i => i.name + ':' + i.display_name).join(','));
  const sisters = d.individuals.filter(i => /^Sœur/.test(i.display_name));
  expect(sisters.length === 2 && sisters.every(s => s.father === 'p1' && s.mother === 'p2' && /^p\d+$/.test(s.name) && !s.top_level), JSON.stringify(sisters));
  const ill = sisters.find(s => s.status === 1);
  expect(ill && ill.conditions[0].name === 'Cancer du sein' && ill.conditions[0].age === 45, JSON.stringify(ill));
  const m = by(d, 'Mère');
  expect(m.status === 1 && m.age === 60 && m.conditions[0].name === "Cancer de l'ovaire" && m.conditions[0].age === 52 && m.canrisk.menarche === 12, JSON.stringify(m));
  const i = by(d, 'Index');
  expect(i.conditions.length === 1 && i.comment === 'suivie', 'index changed: ' + JSON.stringify(i));
});

test('the same text twice: "son frère" is the brother already there, no disease twice', () => {
  const t = 'Son frère a eu un cancer du côlon à 50 ans.';
  const once = planFreeText(base(), t, 'fr').data;
  const twice = planFreeText(once, t, 'fr');
  expect(twice.data === null, 'changed again: ' + JSON.stringify(twice.lines));
  expect(by(once, 'Frère').conditions.length === 1, 'disease');
});

test('grandparents, half-sibling, uncle: new parents linked by GenoTree ids', () => {
  const d = planFreeText(base(), 'Il a un demi-frère paternel. Grand-mère paternelle : K pancréas à 70 ans. Son père a 2 frères.', 'fr').data;
  const ids = new Set(d.individuals.map(i => i.name));
  expect(d.individuals.every(i => (!i.father || ids.has(i.father)) && (!i.mother || ids.has(i.mother))), 'dangling parent');
  const father = by(d, 'Père');
  expect(father.father && father.mother && father.top_level === false, JSON.stringify(father));
  const gm = d.individuals.find(i => i.name === father.mother);
  expect(gm.conditions[0].name === 'Cancer du pancréas' && gm.conditions[0].age === 70, JSON.stringify(gm));
  expect(d.individuals.filter(i => i.father === father.father && i.mother === father.mother && i.name !== father.name).length === 2, 'uncles');
  expect(d.individuals.some(i => i.father === 'p1' && i.mother !== 'p2'), 'half-brother');
});

test('names of 13 characters at most, as GenoTree validates them', () => {
  const t = readFileSync('../tests/tool-page/fixtures/histoire-familiale-telegraphique.txt', 'utf8');
  const d = planFreeText(base(), t, 'fr').data;
  const long = d.individuals.filter(i => (i.display_name || '').length > 13);
  expect(!long.length, long.map(i => i.display_name).join(', '));
  expect(d.individuals.some(i => i.display_name === 'GP pat.') && d.individuals.some(i => /^AG[PM] (pat|mat)\.$/.test(i.display_name)), d.individuals.map(i => i.display_name).join(', '));
});

test('twins: one GenoTree twin group each', () => {
  const d = planFreeText(base(), 'Elle a une sœur jumelle. Elle a deux fils, de vrais jumeaux.', 'fr').data;
  const dz = d.individuals.filter(i => i.dztwin), mz = d.individuals.filter(i => i.mztwin);
  expect(dz.length === 2 && dz[0].dztwin === dz[1].dztwin && mz.length === 2 && mz[0].mztwin === mz[1].mztwin && mz[0].mztwin !== dz[0].dztwin,
    JSON.stringify(d.individuals.map(i => [i.display_name, i.mztwin, i.dztwin])));
});

test("the index case's identity: name and date of birth", () => {
  const d = planFreeText(base(), 'Madame DUPONT Marie, née le 21/11/1960, consulte.', 'fr').data;
  const i = d.individuals.find(x => x.proband);
  expect(i.display_name === 'DUPONT Marie' && i.dob === '1960-11-21' && i.yob === 1960, JSON.stringify(i));
});

test('English: English names, English cancer keys mapped back', () => {
  const b = base(); b.individuals[2].conditions = [];
  const r = planFreeText(b, 'Her mother had breast cancer at 45. She has a brother.', 'en');
  expect(r.lines.some(l => l.name === 'Brother' && l.isNew), JSON.stringify(r.lines));
  expect(by(r.data, 'Mère').conditions[0].name === 'Cancer du sein', JSON.stringify(by(r.data, 'Mère')));
});

test('a disease that is not a cancer is kept as written', () => {
  const d = planFreeText(base(), "Son père a une maladie d'Alzheimer.", 'fr').data;
  expect(/alzheimer/i.test(by(d, 'Père').conditions[0].name), JSON.stringify(by(d, 'Père')));
});

test('the oncogenetics letter of GeneTree\'s tests: no error, every parent exists', () => {
  const text = readFileSync('../tests/tool-page/fixtures/courrier-oncogenetique.txt', 'utf8');
  const r = planFreeText(base(), text, 'fr');
  const ids = new Set(r.data.individuals.map(i => i.name));
  expect(r.data.individuals.length >= 8 && r.data.individuals.every(i => (!i.father || ids.has(i.father)) && (!i.mother || ids.has(i.mother))), 'pedigree');
  expect(r.data.individuals.find(i => i.proband).conditions.filter(c => c.name === 'Mélanome').length === 2, 'two melanomas');
});

test('pregnancy outcomes: FCS, MFIU with its term, ongoing pregnancy (D8, D11, D12); not added twice', () => {
  const t = "Elle a fait 2 fausses couches et une mort fœtale in utero à 26 SA (fœtus féminin). Elle est enceinte de 14 SA.";
  const once = planFreeText(base(), t, 'fr').data;
  const kids = once.individuals.filter(i => i.mother === 'p3' || i.father === 'p3');
  const sab = kids.filter(i => i.terminated && i.terminated_type === 'SAB');
  const sb = kids.filter(i => i.terminated_type === 'SB');
  const fo = kids.filter(i => i.foetus);
  expect(sab.length === 2 && sb.length === 1 && fo.length === 1, JSON.stringify(kids));
  expect(sb[0].status === 1 && sb[0].pregnancy_weeks === 26 && sb[0].sex === 'F', JSON.stringify(sb[0]));
  expect(by(once, 'Index').pregnant === true, 'mother not pregnant');
  const twice = planFreeText(once, t, 'fr');
  expect(twice.data === null, 'changed again: ' + JSON.stringify(twice.lines));
});

test('English: the stillbirth row in English', () => {
  const d = planFreeText(base(), 'She had a stillbirth at 30 weeks.', 'en').data;
  const sb = d.individuals.find(i => i.terminated_type === 'SB');
  expect(sb && sb.pregnancy_weeks === 30 && sb.comment === '30 wk', JSON.stringify(sb));
});

// HPO signs (GeneTree's js/phenotype-core.js, the catalogue of data/): in each person's phenotype
await import('../js/phenotype-core.js');
const E = globalThis.GeneTreePhenotype;
E.setCatalog(JSON.parse(readFileSync('../data/phenotype-catalog.json', 'utf8')), readFileSync('../data/hpo-expressions.txt', 'utf8'));
test('HPO signs: in the phenotype of the index case and of a new brother; not without the engine; twice: nothing more', () => {
  const t = "Elle présente une hypotonie. Pas de microcéphalie. Son frère a une épilepsie.";
  const r = planFreeText(base(), t, 'fr', E);
  const ix = by(r.data, 'Index'), bro = by(r.data, 'Frère');
  // "présente une hypotonie": a disease of the table as before, its sign pinned; the excluded sign not pinned
  expect(ix.phenotype.hpo.map(h => h.id + h.status + h.pin).join() === 'HP:0001252presenttrue,HP:0000252excludedfalse', JSON.stringify(ix.phenotype));
  expect(ix.conditions.map(c => c.name).join() === 'Cancer du sein,hypotonie' && ix.comment === 'suivie', JSON.stringify(ix));
  // a sign the text does not write as a disease: in a free column, so drawn
  const s2 = planFreeText(base(), 'Son frère a une épilepsie et une scoliose.', 'fr', E);
  expect(by(s2.data, 'Frère').conditions.map(c => c.name).join() === 'épilepsie,Scoliose', JSON.stringify(by(s2.data, 'Frère')));
  expect(bro.phenotype.hpo[0].id === 'HP:0001250' && bro.phenotype.hpo[0].pin === true && bro.conditions.map(c => c.name).join() === 'épilepsie', JSON.stringify(bro));
  const without = planFreeText(base(), t, 'fr');
  expect(!without.data.individuals.some(i => i.phenotype), 'no engine: no sign');
  const twice = planFreeText(r.data, t, 'fr', E);
  expect(twice.data === null && twice.lines.length === 0, JSON.stringify(twice.lines));
});

const { commentOnDrawing } = await import('./src/utils/commentText.js');
test('drawn comment: its HPO signs counted, the rest kept', () => {
  const ind = { comment: 'suivie, Petit nez court, triangulaire (HPO), Scoliose (HPO)', phenotype: { hpo: [{ label: 'Petit nez court, triangulaire', status: 'present' }] } };
  expect(commentOnDrawing(ind, 'fr') === 'suivie + 2 signes HPO', commentOnDrawing(ind, 'fr'));
  expect(commentOnDrawing({ comment: 'Scoliose (HPO)' }, 'en') === '+ 1 HPO sign' && commentOnDrawing({ comment: 'suivie' }) === 'suivie', 'en');
});

test('nothing recognised: no change', () => {
  const r = planFreeText(base(), 'Consultation pour conseil génétique.', 'fr');
  expect(r.data === null && r.lines.length === 0, JSON.stringify(r));
});

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
