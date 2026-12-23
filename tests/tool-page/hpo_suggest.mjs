// The proposals "à vérifier" of js/hpo-suggest.js (typing mistakes, other wordings), without a browser.
// usage: node tests/tool-page/hpo_suggest.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const ROOT = new URL('../../', import.meta.url), file = (p) => readFileSync(new URL(p, ROOT), 'utf8');
await import(new URL('js/phenotype-core.js', ROOT)); await import(new URL('js/hpo-suggest.js', ROOT));
const E = globalThis.GeneTreePhenotype, S = globalThis.GeneTreeHpoSuggest;
E.setCatalog(JSON.parse(file('data/phenotype-catalog.json')), file('data/hpo-expressions.txt'));
S.init(E, new Int8Array(readFileSync(new URL('data/hpo-suggest.bin', ROOT))), JSON.parse(file('data/hpo-suggest.json')));
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok   ' + name); };
// "+" present, "-" excluded, "r" relative; the first choice
const read = (text, lang = 'fr') => S.suggest(text, { lang }).map((x) => (x.isRelative ? 'r' : x.status === 'excluded' ? '-' : '+') + x.options[0].code);

test('typing mistakes, French and English: read by the rules once corrected', () => {
  for (const [text, want, lang] of [
    ['Amyotrofie des cuisses, ptosys bilatéral.', '+0003202 +0001488'],
    ['Suivi pour une cardiomyopatie dilatée.', '+0001644'],
    ["Pas d'arachnodactilie.", '-0001166'],
    ['Sa mère a une scolliose.', 'r0002650'],
    ['Hyperractivité. Troubles du someil.', '+0000752 +0002360'],
    ['Brain MRI: subependymal nodues. EEG: hypsarrhytmia.', '+0009716 +0002521', 'en'],
  ]) assert.deepEqual(read(text, lang), want.split(' '), text);
});
test('other wordings: the trained model', () => {
  for (const [text, want, lang] of [
    ['Kystes du foie.', '+0001407'], ['Saccades oculaires ralenties.', '+0000514'],
    ['Swallowing is difficult.', '+0002015', 'en'], ['Her muscles are stiff.', '+0003552', 'en'],
  ]) assert.ok(read(text, lang).includes(want), text + ' ' + read(text, lang));
});
test('the passage given is that of the text, also after a correction; three choices at most, none already read', () => {
  const text = 'Scoliose. Ptosys bilatéral, puis hyperractivité et kystes du foie.';
  const seen = new Set(E.extractHpoFromText(text, { lang: 'fr' }).terms.map((t) => t.code)), list = S.suggest(text, { lang: 'fr' });
  assert.ok(list.length >= 3);
  for (const x of list) {
    assert.equal(text.slice(x.start, x.end), x.evidence);
    assert.ok(x.uncertain && x.options.length >= 1 && x.options.length <= 3);
    assert.ok(!x.options.some((o) => seen.has(o.code)), x.evidence);
  }
  assert.equal(list[0].evidence, 'Ptosys bilatéral');
});
test('a sign already read: the next ones of the list are not proposed instead', () => {
  assert.deepEqual(read('Crise convulsive. Durée de la crise : 3 minutes.'), []);
});
test('ordinary sentences: nothing proposed', () => {
  for (const text of ['Le grand-père maternel est décédé à 80 ans.', 'Je propose de revoir l’enfant dans un an.', 'Clarté nucale à 1,4 mm.',
    'Les reins sont de taille normale, le cervelet est de taille normale, marche normale.', 'Her father died of ovarian cancer at 60.', 'Seen in the epilepsy clinic.',
    'Conclusion : poursuite de la rééducation, autonomie conservée.', 'Reconsulter en cas de convulsions ou de céphalées.',
    'Régression complète des symptômes en trois jours.', 'Œdème jusqu’à mi-mollet, sonde posée aux urgences.', 'Présentation céphalique, clarté nucale mesurée, col court.', 'Murmure vésiculaire diminué.', ''])
    assert.deepEqual(read(text), [], text);
  const lines = file('scripts/hpo-suggest-not-signs.txt').split('\n').filter((l) => l && l[0] !== '#');
  const wrong = lines.filter((l) => read(l).length);
  assert.ok(wrong.length <= 3, wrong.join('\n'));
});
test('the corpus, read in full by the rules (typing mistakes aside): at most one other proposal in four texts', () => {
  const dir = new URL('tests/tool-page/hpo-corpus/', ROOT), texts = readdirSync(dir).filter((f) => /^\d+.*\.txt$/.test(f) && !/attendu/.test(f));
  const all = texts.flatMap((f) => S.suggest(readFileSync(new URL(f, dir), 'utf8'), { lang: /^\d+-en-/.test(f) ? 'en' : 'fr' }).filter((x) => x.kind === 'model').map((x) => f + ' ' + x.evidence));
  assert.ok(all.length <= texts.length / 4, all.join('\n'));
});
test('the rules are left alone: a doubtful word changes nothing in extractHpoFromText', () => {
  assert.deepEqual(E.extractHpoFromText('Amyotrofie des cuisses.', { lang: 'fr' }).terms, []);
});
console.log(`${n}/${n}`);
